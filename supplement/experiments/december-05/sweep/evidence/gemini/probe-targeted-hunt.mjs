import assert from "node:assert/strict"
import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, CHAIN_MODE, Execution,
    import: importValue, export: exportValue, run, iterate, enter,
    assignPath, deletePath, lookupPath, capturePath, poisonPath, repairPath,
    appendMissingOutput, hasError, getErrors, isPoisoned, isPoisonError,
    createPoisonError, ERROR_KIND,
} = api

const MAX_ARRAY_LENGTH = 0xffffffff
const MAX_COUNT = Number.MAX_SAFE_INTEGER

function makeCtx(tag) {
    const fatals = []
    const execution = new Execution(e => fatals.push(e))
    return {
        execution, fatals,
        op: name => ({ execution, errorContext: { source: `${tag}:${name}` } }),
    }
}

async function flush(n = 30) {
    for (let i = 0; i < n; i++) await Promise.resolve()
    await new Promise(r => setImmediate(r))
    for (let i = 0; i < n; i++) await Promise.resolve()
}

function probe(v) {
    if (v === null || (typeof v !== "object" && typeof v !== "function") || typeof v.then !== "function")
        return { settled: true, status: "sync", value: v }
    const s = { settled: false, status: "pending", value: undefined, reason: undefined }
    v.then(val => { s.settled = true; s.status = "fulfilled"; s.value = val },
        err => { s.settled = true; s.status = "rejected"; s.reason = err })
    return s
}

const results = []
async function test(name, fn) {
    try {
        await fn()
        results.push({ name, pass: true })
        console.log(`PASS: ${name}`)
    } catch (err) {
        results.push({ name, pass: false, error: err })
        console.error(`FAIL: ${name}\n  ${err.stack || err}`)
    }
}

// H1: 2-cycle A=[B], B=[A] nested in [A].flat(2**53) vs [A].flat(2**53 - 1) vs Promise.resolve(2**53)
await test("H1 2-cycle A=[B],B=[A]: [A].flat(2**53) parity check (exact binary subtraction)", async () => {
    const { op, fatals } = makeCtx("h1")
    // Distinguish A vs B via length? No, singleton 2-cycle A=[B], B=[A] has identical shape; use [A, "markA"]? No, that grows exponentially!
    // Wait: how to distinguish A from B in a singleton 2-cycle?
    // Give A and B distinct managed identities! Put [A, B, res] in an array and check includes!
    const rawA = [], rawB = [rawA]
    rawA[0] = rawB
    // Wrap [rawA] -> at depth 0: [rawA]; depth 1: [rawB]; depth 2: [rawA]; depth 3: [rawB] ...
    // So at EVEN depth (2**53): [rawA].flat(2**53) -> [rawA] (0=rawA, 1=rawB, 2=rawA -> even=rawA, odd=rawB)!
    // WAIT: let's check native JS at small depths:
    // d=0: [rawA] -> [0] === rawA
    // d=1: [rawA].flat(1) -> [rawB] -> [0] === rawB
    // d=2: [rawA].flat(2) -> [rawA] -> [0] === rawA
    // d=3: [rawA].flat(3) -> [rawB] -> [0] === rawB
    const root = new Chain(importValue({ a: rawA, b: rawB, wrap: [rawA] }, op("i")), op("r"), CHAIN_MODE.Complete)
    for (const [label, dArg, expectA] of [
        ["d=0", 0, true],
        ["d=1", 1, false],
        ["d=2", 2, true],
        ["d=3", 3, false],
        ["d=2**53-1 (odd)", 2 ** 53 - 1, false],
        ["d=2**53 (even)", 2 ** 53, true],
        ["d=2**54 (even)", 2 ** 54, true],
        ["d=Promise(2**53-1)", Promise.resolve(2 ** 53 - 1), false],
        ["d=Promise(2**53)", Promise.resolve(2 ** 53), true],
        ["d=Promise(2**54)", Promise.resolve(2 ** 54), true],
    ]) {
        const fl = new Chain(run(root, ["wrap"], "flat", [dArg], op(`fl-${label}`), {}), op(`flc-${label}`), CHAIN_MODE.Complete)
        const box = new Chain([lookupPath(fl, [0], op(`l0-${label}`))], op(`bx-${label}`), CHAIN_MODE.Complete)
        const isA = await run(box, [], "includes", [lookupPath(root, ["a"], op(`la-${label}`))], op(`ia-${label}`), {})
        const isB = await run(box, [], "includes", [lookupPath(root, ["b"], op(`lb-${label}`))], op(`ib-${label}`), {})
        assert.equal(isA, expectA, `${label}: expected isA=${expectA}, got isA=${isA}, isB=${isB}`)
        assert.equal(isB, !expectA, `${label}: expected isB=${!expectA}, got isA=${isA}, isB=${isB}`)
    }
    assert.equal(fatals.length, 0)
})

// H2: appendMissingOutput batch [E, F] at K-1 (MAX_COUNT - 1)
await test("H2 appendMissingOutput batch [E, F] at MAX_COUNT - 1: E enters, F clipped, direct capacity error, pop returns E", async () => {
    const { op, fatals } = makeCtx("h2")
    const eInit = new Error("init-M")
    const eE = new Error("skip-E"), eF = new Error("skip-F")
    // Build a target of exact length K - 1 via 52 doublings of 2-slot array then pop!
    const m0 = new Chain(["x"], op("m0"), CHAIN_MODE.Unordered)
    run(m0, [], "fill", ["_", 0, rejected(eInit)], op("fm0"), { mutationScopeDepth: 0 })
    let s = new Chain(run(m0, [], "concat", [lookupPath(m0, [], op("lm0"))], op("s0"), {}), op("sC0"), CHAIN_MODE.Unordered)
    for (let i = 0; i < 52; i++) {
        s = new Chain(run(s, [], "concat", [lookupPath(s, [], op(`ls-${i}`))], op(`cat-${i}`), {}), op(`sC-${i + 1}`), CHAIN_MODE.Unordered)
    }
    assert.equal(await lookupPath(s, ["length"], op("lenK")), MAX_COUNT)
    await run(s, [], "pop", [], op("pop1"), { mutationScopeDepth: 0 })
    assert.equal(await lookupPath(s, ["length"], op("lenKm1")), MAX_COUNT - 1)

    // Source with 2 consecutive structural errors [E, F] -> B=1 cursor emits batched markers!
    const aE = new Chain(["a"], op("aE"), CHAIN_MODE.Unordered)
    run(aE, [], "fill", ["_", 0, rejected(eE)], op("fE"), { mutationScopeDepth: 0 })
    const aF = new Chain(["b"], op("aF"), CHAIN_MODE.Unordered)
    run(aF, [], "fill", ["_", 0, rejected(eF)], op("fF"), { mutationScopeDepth: 0 })
    const src = new Chain(run(aE, [], "concat", [lookupPath(aF, [], op("laF"))], op("catEF"), {}), op("src"), CHAIN_MODE.Unordered)

    let r = 1, amoResults = []
    const cur = iterate(src, [], op("cur"), {
        windowEnd: r,
        onSkip(_f, _e, cause, count, markers) {
            amoResults.push(appendMissingOutput(s, cause, op("amo"), markers))
            r += count
            cur.setWindow(0, r)
        },
    })
    let termErr
    try { await cur.next() } catch (e) { termErr = e }
    assert.equal(isPoisonError(termErr), true)
    assert.equal(await lookupPath(s, ["length"], op("lenAfter")), MAX_COUNT)
    // At least one appendMissingOutput must report InvalidArrayLength (for F clipped beyond K)!
    const settledAmo = await Promise.all(amoResults)
    assert.equal(settledAmo.some(v => isPoisonError(v) && v.kind === ERROR_KIND.InvalidArrayLength), true,
        `expected InvalidArrayLength in amo results, got ${JSON.stringify(settledAmo.map(x => x?.kind ?? x))}`)
    // Popping from s MUST return E!
    const popped = await run(s, [], "pop", [], op("popE"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(popped) && popped.cause === eE, true, `expected pop to return E, got ${popped?.cause?.message ?? popped?.kind}`)
    assert.equal(fatals.length, 0)
})

// H3: sortOpenSequence — copying & mutating sort on [Symbol(), 2].concat(pNever) and [E, 2].concat(pNever) with pending cmp
await test("H3 sortOpenSequence: [Symbol(), 2].concat(never) copying isPoisoned/hasError + [E, 2].concat(never).sort!(pendingCmp) repair", async () => {
    const { op, fatals } = makeCtx("h3")
    const pNever = new OrderedThenable()
    const base = new Chain([Symbol("s"), 2], op("b"), CHAIN_MODE.Unordered)
    const open = new Chain(run(base, [], "concat", [pNever], op("cat"), {}), op("open"), CHAIN_MODE.Unordered)

    // Copying toSorted() on [Symbol(), 2].concat(pNever)
    const ts = new Chain(run(open, [], "toSorted", [], op("ts"), {}), op("tsC"), CHAIN_MODE.Unordered)
    const tsHe = probe(hasError(ts, [], op("ts-he")))
    const tsIp = probe(isPoisoned(ts, [], op("ts-ip")))
    await flush()
    console.log("  [H3 copying toSorted on [Sym,2]+never]", { hasError: tsHe.settled ? tsHe.value : "PENDING", isPoisoned: tsIp.settled ? tsIp.value : "PENDING" })
    assert.equal(tsHe.settled && tsHe.value === true, true, "hasError=true immediately on [Symbol(), 2]+never toSorted()")

    // Mutating sort!(pCmp) on [E, 2].concat(pNever) while BOTH pCmp and pNever stay pending
    const pCmp = new OrderedThenable()
    const e1 = createPoisonError(new Error("e1"), op("e1"), ERROR_KIND.OperationInputFailed)
    const base2 = new Chain([e1, 2], op("b2"), CHAIN_MODE.Unordered)
    const open2 = new Chain(run(base2, [], "concat", [pNever], op("cat2"), {}), op("open2"), CHAIN_MODE.Unordered)
    const sortRes = probe(run(open2, [], "sort", [pCmp], op("s2"), { mutationScopeDepth: 0 }))
    const ip2 = probe(isPoisoned(open2, [], op("ip2")))
    const he2 = probe(hasError(open2, [], op("he2")))
    const rep2 = probe(repairPath(open2, [], op("rep2")))
    const afterRep1 = probe(lookupPath(open2, [1], op("ar1")))
    await flush()
    console.log("  [H3 mutating sort!(pCmp) on [E,2]+never]", {
        isPoisoned: ip2.settled ? ip2.value : "PENDING",
        hasError: he2.settled ? he2.value : "PENDING",
        repair: rep2.settled ? rep2.status : "PENDING",
        afterRepSlot1: afterRep1.settled ? afterRep1.value : "PENDING",
        directResult: sortRes.settled ? sortRes.status : "PENDING",
    })
    assert.equal(ip2.settled && ip2.value === true, true, "isPoisoned true immediately on [E, 2]+never.sort!(pCmp)")
    assert.equal(he2.settled && he2.value === true, true, "hasError true immediately")
    assert.equal(rep2.settled && rep2.value === undefined, true, "repair finishes while pCmp & pNever pending")
    assert.equal(afterRep1.settled && afterRep1.value === 2, true, "repaired slot 1 is 2 while pCmp & pNever pending")
    assert.equal(sortRes.settled, false, "direct sort result still waits for pCmp")
    assert.equal(fatals.length, 0)
})

// H4: Check Complete concat with full MAX receiver + unclassified pending operand vs classified open-width Array
await test("H4 Complete concat at MAX: full receiver + unclassified pending operand vs classified open-width Array", async () => {
    const { op, fatals } = makeCtx("h4")
    const full = new Array(MAX_ARRAY_LENGTH); full[0] = "H"
    // Case A: full.concat(["X"], pUnclassified) -> hasError=true immediately, exact result waits for pUnclassified!
    const pUn = new OrderedThenable()
    const c1 = new Chain(importValue(full, op("i1")), op("c1"), CHAIN_MODE.Complete)
    const res1 = new Chain(run(c1, [], "concat", [["X"], pUn], op("cat1"), {}), op("r1"), CHAIN_MODE.Complete)
    const he1 = probe(hasError(res1, [], op("he1")))
    const ip1 = probe(isPoisoned(res1, [], op("ip1")))
    const ge1 = probe(getErrors(res1, [], op("ge1")))
    await flush()
    assert.equal(he1.settled && he1.value === true, true, "hasError=true immediately once prefix > MAX")
    assert.equal(ip1.settled && ip1.value === true, true, "isPoisoned=true immediately once prefix > MAX")
    assert.equal(ge1.settled, false, "exact error waits for unclassified pUn")
    const errP = new Error("p-part-fail")
    pUn.reject(errP)
    await flush()
    assert.equal(ge1.value.cause, errP, "pUn classification failure wins over capacity")

    // Case B: full.concat(["X"], openHealthyArray) where openHealthyArray is already classified Array with open append-only width -> capacity fails IMMEDIATELY without closing openHealthyArray!
    const gate = new OrderedThenable()
    const openArr = new Chain([], op("oa"), CHAIN_MODE.Unordered)
    enter(openArr, [], op("ent"), { mayPoisonScope: false, maximumCount: 1 }, async entered => {
        await gate
        run(entered, [], "push", ["Y"], op("py"), { mutationScopeDepth: 0 })
    })
    const c2 = new Chain(importValue(full, op("i2")), op("c2"), CHAIN_MODE.Complete)
    const res2 = probe(run(c2, [], "concat", [["X"], lookupPath(openArr, [], op("loa"))], op("cat2"), {}))
    await flush()
    console.log("  [H4 Case B] full.concat(['X'], openHealthyArray):", res2.settled ? res2.value?.kind : "PENDING")
    assert.equal(res2.settled && isPoisonError(res2.value) && res2.value.kind === ERROR_KIND.InvalidArrayLength, true,
        "classified healthy open Array lets full.concat(['X'], open) fail with InvalidArrayLength immediately")
    assert.equal(fatals.length, 0)
})

// H5: Check join / toString / sort on inherited oversized Array with pending prefix vs failed separator
await test("H5 oversized streaming Array: join with failed separator wins; join with valid separator stops without waiting on pending prefix", async () => {
    const { op, fatals } = makeCtx("h5")
    const pNever = new OrderedThenable()
    const full = new Array(MAX_ARRAY_LENGTH); full[0] = pNever
    const c = new Chain(importValue(full, op("i")), op("c"), CHAIN_MODE.Unordered)
    await run(c, [], "push", ["OVER"], op("pu"), { mutationScopeDepth: 0 })

    // Valid separator -> immediately InvalidArrayLength without waiting on pNever!
    const jOk = probe(run(c, [], "join", [""], op("jok"), {}))
    // Failed separator -> separator failure wins over InvalidArrayLength!
    const eSep = createPoisonError(new Error("sep-boom"), op("esep"), ERROR_KIND.OperationInputFailed)
    const jBad = probe(run(c, [], "join", [eSep], op("jbad"), {}))
    // Full getErrors -> immediately InvalidArrayLength without waiting on pNever!
    const ge = probe(getErrors(c, [], op("ge")))
    await flush()
    assert.equal(jOk.settled && isPoisonError(jOk.value) && jOk.value.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(jBad.settled && jBad.value === eSep, true, "failed required separator wins before oversized check")
    assert.equal(ge.settled && isPoisonError(ge.value) && ge.value.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(fatals.length, 0)
})

// H6: Check flat() with pending depth on [StructErr(E1)] in Complete, Sequential, Unordered (full comparison!)
await test("H6 flat() on [StructErr(E1)] and [A, StructErr(E1)] across all 3 modes with failed/never depth", async () => {
    const { op, fatals } = makeCtx("h6")
    const e1 = new Error("E1"), e2 = new Error("E2")
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const src = new Chain(["X"], op(`s-${mName}`), CHAIN_MODE.Unordered)
        run(src, [], "fill", ["Y", 0, rejected(e1)], op(`f-${mName}`), { mutationScopeDepth: 0 })
        const holder = capturePath(src, [], op(`h-${mName}`), mode)
        const d0 = new Chain(run(holder, [], "flat", [0], op(`d0-${mName}`), {}), op(`c0-${mName}`), mode)
        const d1 = new Chain(run(holder, [], "flat", [1], op(`d1-${mName}`), {}), op(`c1-${mName}`), mode)
        const dFail = new Chain(run(holder, [], "flat", [rejected(e2)], op(`df-${mName}`), {}), op(`cf-${mName}`), mode)
        const pNever = new OrderedThenable()
        const dNev = new Chain(run(holder, [], "flat", [pNever], op(`dn-${mName}`), {}), op(`cn-${mName}`), mode)
        const rNev = probe(lookupPath(dNev, [0], op(`rn-${mName}`)))
        await flush()
        console.log(`  [H6 ${mName}]`, {
            d0_rootPoison: await isPoisoned(d0, [], op(`ip0-${mName}`)),
            d0_slot0: (await lookupPath(d0, [0], op(`l0-${mName}`)))?.cause?.message,
            d1_rootPoison: await isPoisoned(d1, [], op(`ip1-${mName}`)),
            d1_slot0: (await lookupPath(d1, [0], op(`l1-${mName}`)))?.cause?.message,
            dFail_rootPoison: await isPoisoned(dFail, [], op(`ipf-${mName}`)),
            dFail_slot0: (await lookupPath(dFail, [0], op(`lf-${mName}`)))?.cause?.message,
            dNev_slot0: rNev.settled ? rNev.value?.cause?.message : "PENDING",
        })
    }
    assert.equal(fatals.length, 0)
})

const failed = results.filter(r => !r.pass)
console.log(`\nTargeted Hunt Summary: ${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
