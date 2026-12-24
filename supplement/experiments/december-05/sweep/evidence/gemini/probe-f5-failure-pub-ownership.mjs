import assert from "node:assert/strict"
import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, ContextChain, CHAIN_MODE, Execution,
    import: importValue, export: exportValue, run, iterate,
    assignPath, deletePath, lookupPath, capturePath, poisonPath, repairPath,
    appendMissingOutput, hasError, getErrors, isPoisoned, isPoisonError,
    createPoisonError, externalState, ERROR_KIND,
} = api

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

// F5.1: Direct results vs point reads vs isPoisoned / hasError / getErrors / export + hidden payload behind invalid resize + nested Complete scope controls
await test("F5.1 queries/export on same capture, invalid resize hides pending payload, nested scope controls", async () => {
    const { op, fatals } = makeCtx("f5.1")
    const pNever = new OrderedThenable()
    const eHidden = createPoisonError(new Error("hidden-e"), op("eh"), ERROR_KIND.OperationInputFailed)

    // a = [pNever, eHidden]; a.length = -1 -> getErrors & export report InvalidArrayLength WITHOUT waiting on pNever or collecting eHidden!
    const a = new Chain([pNever, eHidden], op("a"), CHAIN_MODE.Complete)
    assignPath(a, ["length"], -1, op("bad-len"), 0)
    const ge = probe(getErrors(a, [], op("ge")))
    const ex = probe(exportValue(a, [], op("ex")))
    await flush()
    assert.equal(ge.settled && isPoisonError(ge.value) && ge.value.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(ex.settled && isPoisonError(ex.value) && ex.value.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(await isPoisoned(a, [], op("ip")), true)
    assert.equal(await hasError(a, [], op("he")), true)

    // Opposite control: a2.length = 0 -> healthy [] without waiting on pNever!
    const a2 = new Chain([pNever, eHidden], op("a2"), CHAIN_MODE.Complete)
    assignPath(a2, ["length"], 0, op("len0"), 0)
    assert.deepEqual(await exportValue(a2, [], op("ex2")), [])
    assert.equal(await hasError(a2, [], op("he2")), false)

    // Nested Complete scope controls on { a: [2, E], tag: 0 } at root scope 0
    // Control 1: pop! removes E -> mutation succeeds, sibling tag=9 commits!
    const rPop = new Chain({ a: [2, eHidden], tag: 0 }, op("rp"), CHAIN_MODE.Complete)
    const popVal = await run(rPop, ["a"], "pop", [], op("pop-e"), { mutationScopeDepth: 0 })
    assert.equal(popVal, eHidden)
    assignPath(rPop, ["tag"], 9, op("tag-p"))
    assert.deepEqual(await exportValue(rPop, [], op("erp")), { a: [2], tag: 9 })

    // Control 2: push! on already-flagged child a at root scope 0 -> pre-existing blocker propagates without flagging r, tag=9 commits!
    const rPre = new Chain({ a: [2, 1], tag: 0 }, op("rpre"), CHAIN_MODE.Complete)
    poisonPath(rPre, ["a"], eHidden, op("pa-pre"))
    const pushPre = await run(rPre, ["a"], "push", [3], op("pu-pre"), { mutationScopeDepth: 0 })
    assert.equal(pushPre, eHidden)
    assignPath(rPre, ["tag"], 9, op("tag-pre"))
    assert.equal(await lookupPath(rPre, ["tag"], op("lt-pre")), 9, "pre-existing child blocker does not flag root r")

    // Positive failure: fresh splice(0, rejected) at root scope 0 flags root r and blocks tag=9!
    const rFail = new Chain({ a: [2, 1], tag: 0 }, op("rf"), CHAIN_MODE.Complete)
    const eSp = new Error("sp-root")
    const spFail = await run(rFail, ["a"], "splice", [0, rejected(eSp)], op("spf"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(spFail) && spFail.cause === eSp, true)
    assignPath(rFail, ["tag"], 9, op("tag-f"))
    assert.equal(await isPoisoned(rFail, [], op("ip-rf")), true)
    await repairPath(rFail, [], op("rep-rf"))
    assert.deepEqual(await exportValue(rFail, [], op("erf")), { a: [2, 1], tag: 0 })
    assert.equal(fatals.length, 0)
})

// F5.2: Cross-mode handoff (capturePath) & owner-isolated repair vs raw extracted Error Chain
await test("F5.2 cross-mode capturePath handoff, owner-isolated repair vs extracted Error Chain", async () => {
    const { op, fatals } = makeCtx("f5.2")
    // Streaming splice captured into Complete holder before pDel settles -> Complete holder CAN read index 0!
    const pDel1 = new OrderedThenable()
    const sProd = new Chain(["A", "B"], op("sp1"), CHAIN_MODE.Unordered)
    run(sProd, [], "splice", [1, pDel1], op("spl1"), { mutationScopeDepth: 0 })
    const cCons = capturePath(sProd, [], op("cc1"), CHAIN_MODE.Complete)
    assignPath(sProd, [], null, op("clr1"))
    const rA = probe(lookupPath(cCons, [0], op("ra1")))
    await flush()
    assert.equal(rA.settled && rA.value === "A", true, "Complete consumer of streaming splice reads A while pDel open")
    pDel1.reject(new Error("s-fail"))
    await flush()
    assert.equal(await isPoisoned(cCons, [], op("cc1-ip")), false)
    assert.equal(await isPoisoned(cCons, [1], op("cc1-ip1")), true)

    // Opposite control: Complete splice captured into Unordered holder before pDel settles -> Unordered holder WAITS even at index 0!
    const pDel2 = new OrderedThenable()
    const cProd = new Chain(["A", "B"], op("cp2"), CHAIN_MODE.Complete)
    run(cProd, [], "splice", [1, pDel2], op("spl2"), { mutationScopeDepth: 0 })
    const uCons = capturePath(cProd, [], op("uc2"), CHAIN_MODE.Unordered)
    assignPath(cProd, [], null, op("clr2"))
    const rA2 = probe(lookupPath(uCons, [0], op("ra2")))
    await flush()
    assert.equal(rA2.settled, false, "Unordered consumer of Complete splice waits even at index 0")
    pDel2.reject(new Error("c-fail"))
    await flush()
    assert.equal(isPoisonError(rA2.value), true)
    assert.equal(await isPoisoned(uCons, [], op("uc2-ip")), true)
    await repairPath(uCons, [], op("rep-uc2"))
    assert.deepEqual(await exportValue(uCons, [], op("e-uc2")), ["A", "B"])

    // Failed mutating sort(42): capturePath transfers repairable status (isolated to receiver); raw lookupPath Chain does NOT!
    const srcSort = new Chain([2, 1], op("ss"), CHAIN_MODE.Complete)
    await run(srcSort, [], "sort", [42], op("ss42"), { mutationScopeDepth: 0 })
    const capHolder = capturePath(srcSort, [], op("capS"))
    const rawHolder = new Chain(lookupPath(srcSort, [], op("rawS")), op("rawSC"), CHAIN_MODE.Complete)
    await repairPath(capHolder, [], op("rep-cap"))
    await repairPath(rawHolder, [], op("rep-raw"))
    assert.deepEqual(await exportValue(capHolder, [], op("ecap")), [2, 1], "capturePath holder repairs to [2,1]")
    assert.equal(await isPoisoned(srcSort, [], op("ip-src")), true, "source stays blocked (owner isolation)")
    assert.equal(await isPoisoned(rawHolder, [], op("ip-raw")), true, "raw extracted Error Chain cannot be repaired")

    // Sequential failed-position insertion transferred to Unordered -> flags still obstruct; repair index 2 exposes X!
    const seqIns = new Chain(["A", "B"], op("si"), CHAIN_MODE.Sequential)
    run(seqIns, [], "splice", [rejected(new Error("pos")), 0, "X"], op("sisp"), { mutationScopeDepth: 0 })
    const unFromSeq = capturePath(seqIns, [], op("ufs"), CHAIN_MODE.Unordered)
    await repairPath(unFromSeq, [2], op("rep-ufs2"))
    const curU = iterate(unFromSeq, [], op("cur-ufs"))
    const step0 = await curU.next()
    assert.equal(await exportValue(step0.value, [], op("eufs0")), "X", "repaired index 2 delivers X in Unordered")
    let uErr
    try { await curU.next() } catch (e) { uErr = e }
    assert.equal(isPoisonError(uErr), true, "other 2 flags still reject terminal step")
    assert.equal(fatals.length, 0)
})

// F5.3: poisonPath with pending cause (isPoisoned/hasError/repair before cause settles) + appendMissingOutput on Record
await test("F5.3 poisonPath with pending cause + appendMissingOutput on Record target", async () => {
    const { op, fatals } = makeCtx("f5.3")
    const pCause = new OrderedThenable()
    const c = new Chain(["KEEP", "OTHER"], op("c"), CHAIN_MODE.Sequential)
    poisonPath(c, [0], pCause, op("pp0"))
    const snap = capturePath(c, [], op("snap"))

    const ip = probe(isPoisoned(snap, [0], op("ip0")))
    const he = probe(hasError(snap, [], op("he")))
    const l0 = probe(lookupPath(snap, [0], op("l0")))
    const rep = probe(repairPath(c, [0], op("rep0")))
    const afterRep = probe(lookupPath(c, [0], op("after0")))
    await flush()

    assert.equal(ip.settled && ip.value === true, true, "isPoisoned true while poisonPath cause pending")
    assert.equal(he.settled && he.value === true, true, "hasError true while poisonPath cause pending")
    assert.equal(rep.settled && rep.value === undefined, true, "repair finishes while poisonPath cause pending")
    assert.equal(afterRep.settled && afterRep.value === "KEEP", true, "repaired slot exposes KEEP while old cause pending")
    assert.equal(l0.settled, false, "pre-repair snapshot lookup still waits for exact cause")

    const err = new Error("late-cause")
    pCause.resolve(createPoisonError(err, op("lc"), ERROR_KIND.OperationInputFailed))
    await flush()
    assert.equal(isPoisonError(l0.value) && l0.value.cause === err, true)

    // appendMissingOutput on Record target -> InvalidArrayOperation, repair reveals record
    const rec = new Chain({ k: 1 }, op("rec"), CHAIN_MODE.Unordered)
    const amoRes = await appendMissingOutput(rec, createPoisonError(new Error("mo"), op("mo"), ERROR_KIND.OperationInputFailed), op("amo-rec"))
    assert.equal(isPoisonError(amoRes) && amoRes.kind === ERROR_KIND.InvalidArrayOperation, true)
    await repairPath(rec, [], op("rep-rec"))
    assert.deepEqual(await exportValue(rec, [], op("erec")), { k: 1 })
    assert.equal(fatals.length, 0)
})

// F5.4: Imported-data protection — Proxy write-attempt detector across all mutating Array methods + handoff
await test("F5.4 imported-data protection: zero physical write attempts across all mutators & handoff", async () => {
    const { op, fatals } = makeCtx("f5.4")
    const writes = []
    const hostRaw = ["a", "b", "c", "d"]
    const hostProxy = new Proxy(hostRaw, {
        set(t, p, v, r) { writes.push(["set", String(p)]); return Reflect.set(t, p, v, r) },
        defineProperty(t, p, d) { writes.push(["define", String(p)]); return Reflect.defineProperty(t, p, d) },
        deleteProperty(t, p) { writes.push(["delete", String(p)]); return Reflect.deleteProperty(t, p) },
    })
    const c = new Chain(importValue(hostProxy, op("imp")), op("c"), CHAIN_MODE.Unordered)
    const h = capturePath(c, [], op("h"), CHAIN_MODE.Complete)
    await run(c, [], "push", ["e"], op("pu"), { mutationScopeDepth: 0 })
    await run(c, [], "unshift", ["z"], op("un"), { mutationScopeDepth: 0 })
    await run(c, [], "pop", [], op("po"), { mutationScopeDepth: 0 })
    await run(c, [], "shift", [], op("sh"), { mutationScopeDepth: 0 })
    await run(c, [], "reverse", [], op("rv"), { mutationScopeDepth: 0 })
    await run(c, [], "fill", ["x", 1, 3], op("fi"), { mutationScopeDepth: 0 })
    await run(c, [], "copyWithin", [0, 2, 4], op("cw"), { mutationScopeDepth: 0 })
    await run(c, [], "splice", [1, 1, "m"], op("sp"), { mutationScopeDepth: 0 })
    await run(c, [], "sort", [], op("so"), { mutationScopeDepth: 0 })
    assignPath(h, [0], "H0", op("ah0"))
    deletePath(h, [1], op("dh1"))
    assignPath(h, ["length"], 2, op("lh2"))
    await exportValue(c, [], op("ec"))
    await exportValue(h, [], op("eh"))
    assert.deepEqual(writes, [], "imported Array must NEVER be physically written")
    assert.deepEqual(hostRaw, ["a", "b", "c", "d"], "host Array contents must stay untouched")
    assert.equal(fatals.length, 0)
})

// F5.5: Registered external identity off-path in Array: inert iterate vs direct extraction (at/pop/shift) vs splice removed Array
await test("F5.5 registered external identity off-path: inert iterate vs direct extraction escape vs splice transfer", async () => {
    const { op, fatals } = makeCtx("f5.5")
    const ext = externalState({ count: 0, inc() { return ++this.count } })
    const ctxChain = new ContextChain({ db: ext }, op("ctx"), { db: {} }, CHAIN_MODE.Unordered)

    // Store ext inertly inside a managed Array via import
    const arr1 = new Chain(importValue([ext], op("i1")), op("a1"), CHAIN_MODE.Unordered)
    // 1. iterate transfers inertly!
    const cur = iterate(arr1, [], op("cur"))
    const step0 = await cur.next()
    assert.equal(step0.done, false, "iterate transfers registered external identity inertly")
    const expElem = await exportValue(step0.value, [], op("exp-elem"))
    assert.equal(isPoisonError(expElem) && expElem.kind === ERROR_KIND.ExternalLocationConflict, true, "exporting inert elem root reports ExternalLocationConflict")
    const wrappedElem = new Chain([lookupPath(step0.value, [], op("wrap-l"))], op("wrap-c"), CHAIN_MODE.Unordered)
    // Also check contained export inside a wrapper via capturePath/splice below:

    // 2. at(0) direct extraction reports ExternalCapabilityEscape
    const atRes = await run(arr1, [], "at", [0], op("at0"), {})
    assert.equal(isPoisonError(atRes) && atRes.kind === ERROR_KIND.ExternalCapabilityEscape, true)

    // 3. pop!() direct extraction reports ExternalCapabilityEscape AND still contracts receiver to []!
    const popRes = await run(arr1, [], "pop", [], op("pop"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(popRes) && popRes.kind === ERROR_KIND.ExternalCapabilityEscape, true)
    assert.deepEqual(await exportValue(arr1, [], op("ea1")), [], "pop! still contracts receiver to []")

    // 4. shift!() direct extraction reports ExternalCapabilityEscape AND contracts receiver to []!
    const arr2 = new Chain(importValue([ext], op("i2")), op("a2"), CHAIN_MODE.Unordered)
    const shiftRes = await run(arr2, [], "shift", [], op("sh"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(shiftRes) && shiftRes.kind === ERROR_KIND.ExternalCapabilityEscape, true)
    assert.deepEqual(await exportValue(arr2, [], op("ea2")), [])

    // 5. splice!(0, 1) retains inert ext in removed Array; exporting removed Array reports ExternalCapabilityEscape!
    const arr3 = new Chain(importValue([ext], op("i3")), op("a3"), CHAIN_MODE.Unordered)
    const remArr = new Chain(run(arr3, [], "splice", [0, 1], op("sp"), { mutationScopeDepth: 0 }), op("remC"), CHAIN_MODE.Unordered)
    assert.equal(await isPoisoned(remArr, [], op("rem-ip")), false, "splice removed Array root is NOT poisoned")
    const expRem = await exportValue(remArr, [], op("exp-rem"))
    assert.equal(isPoisonError(expRem) && expRem.kind === ERROR_KIND.ExternalCapabilityEscape, true)
    assert.deepEqual(await exportValue(arr3, [], op("ea3")), [])
    assert.equal(await lookupPath(ctxChain, ["db", "count"], op("dbc")), 0)
    assert.equal(fatals.length, 0)
})

const failed = results.filter(r => !r.pass)
console.log(`\nF5 Summary: ${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
