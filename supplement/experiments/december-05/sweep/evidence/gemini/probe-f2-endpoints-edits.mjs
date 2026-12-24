import assert from "node:assert/strict"
import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, CHAIN_MODE, Execution, ContextChain,
    import: importValue, export: exportValue, run, iterate,
    assignPath, deletePath, lookupPath, capturePath, poisonPath, repairPath,
    hasError, getErrors, isPoisoned, isPoisonError, createPoisonError, ERROR_KIND,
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

async function sameIdentity(chainA, chainB, op, tag) {
    const box = new Chain([lookupPath(chainA, [], op(`box-${tag}`))], op(`boxC-${tag}`), CHAIN_MODE.Complete)
    return await run(box, [], "includes", [lookupPath(chainB, [], op(`q-${tag}`))], op(`inc-${tag}`), {})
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

// F2.1: at() — end-relative behind pending splice, empty irrelevant arg vs nonempty poison, flagged hole
await test("F2.1 at(): end-relative pending, empty irrelevant arg vs nonempty control, flagged hole", async () => {
    const { op, fatals } = makeCtx("f2.1")
    const pDel = new OrderedThenable()
    const c = new Chain(["A", "B"], op("c"), CHAIN_MODE.Sequential)
    run(c, [], "splice", [1, pDel], op("sp"), { mutationScopeDepth: 0 })
    run(c, [], "push", ["Z"], op("pu"), { mutationScopeDepth: 0 })
    const last = probe(run(c, [], "at", [-1], op("at-1"), {}))
    await flush()
    assert.equal(last.settled && last.value === "Z", true, "at(-1) must resolve to Z while pDel pending")

    // Empty Array ignores rejected index; nonempty fails
    const empty = new Chain([], op("e"), CHAIN_MODE.Complete)
    assert.equal(await run(empty, [], "at", [rejected(new Error("ign"))], op("at-e"), {}), undefined)
    const nonEmpty = new Chain(["A"], op("ne"), CHAIN_MODE.Complete)
    const errRes = await run(nonEmpty, [], "at", [rejected(new Error("req"))], op("at-ne"), {})
    assert.equal(isPoisonError(errRes), true)

    // Flagged hole vs clean hole
    const sparse = new Chain(importValue(new Array(2), op("is")), op("sp2"), CHAIN_MODE.Sequential)
    poisonPath(sparse, [0], createPoisonError(new Error("fh"), op("ef"), ERROR_KIND.OperationInputFailed), op("pfh"))
    assert.equal(isPoisonError(await run(sparse, [], "at", [0], op("at-fh"), {})), true)
    assert.equal(await run(sparse, [], "at", [1], op("at-ch"), {}), undefined)
    assert.equal(fatals.length, 0)
})

// F2.2: push/pop/shift/unshift — observation copies vs ! mutations, zero-arg identity, pending removed payload
await test("F2.2 push/pop/shift/unshift: observation vs mutation, zero-arg identity, pending pop payload", async () => {
    const { op, fatals } = makeCtx("f2.2")
    // Zero-arg push! on empty advances identity
    const e1 = new Chain([], op("e1"), CHAIN_MODE.Complete)
    const e1Snap = capturePath(e1, [], op("e1s"))
    assert.equal(await run(e1, [], "push", [], op("p0"), { mutationScopeDepth: 0 }), 0)
    assert.equal(await sameIdentity(e1Snap, e1, op, "push0"), false, "push!() must advance identity")

    // Pop! on [pVal] commits length 0 immediately while result waits for pVal
    const pVal = new OrderedThenable()
    const c = new Chain([pVal], op("c"), CHAIN_MODE.Complete)
    const popped = probe(run(c, [], "pop", [], op("pop"), { mutationScopeDepth: 0 }))
    const pushedLen = await run(c, [], "push", ["NEXT"], op("pushN"), { mutationScopeDepth: 0 })
    assert.equal(pushedLen, 1, "push after pop! sees length 0 immediately")
    assert.deepEqual(await exportValue(c, [], op("exp-c")), ["NEXT"])
    await flush()
    assert.equal(popped.settled, false, "pop! direct result waits for pVal")
    pVal.resolve("OLD")
    await flush()
    assert.equal(popped.value, "OLD")

    // Observational forms preserve source and return copies
    const orig = new Chain([1, 2], op("orig"), CHAIN_MODE.Complete)
    assert.deepEqual(await exportValue(new Chain(run(orig, [], "push", [3], op("op1"), {}), op("r1"), CHAIN_MODE.Complete), [], op("er1")), [1, 2, 3])
    assert.deepEqual(await exportValue(new Chain(run(orig, [], "pop", [], op("op2"), {}), op("r2"), CHAIN_MODE.Complete), [], op("er2")), [1])
    assert.deepEqual(await exportValue(new Chain(run(orig, [], "shift", [], op("op3"), {}), op("r3"), CHAIN_MODE.Complete), [], op("er3")), [2])
    assert.deepEqual(await exportValue(new Chain(run(orig, [], "unshift", [0], op("op4"), {}), op("r4"), CHAIN_MODE.Complete), [], op("er4")), [0, 1, 2])
    assert.deepEqual(await exportValue(orig, [], op("eo")), [1, 2])
    assert.equal(fatals.length, 0)
})

// F2.3: reverse / toReversed — flagged hole moves + identity, toReversed densifies with flag, pending-length endpoint reverse
await test("F2.3 reverse / toReversed: flagged hole identity, densification, pending endpoint", async () => {
    const { op, fatals } = makeCtx("f2.3")
    const eFlag = createPoisonError(new Error("rfh"), op("ef"), ERROR_KIND.OperationInputFailed)

    // [flagged hole, clean hole].reverse!() moves flag to index 1 and advances identity
    const a = new Chain(importValue(new Array(2), op("ia")), op("a"), CHAIN_MODE.Sequential)
    poisonPath(a, [0], eFlag, op("pa"))
    const aSnap = capturePath(a, [], op("as"))
    await run(a, [], "reverse", [], op("rev"), { mutationScopeDepth: 0 })
    assert.equal(await isPoisoned(a, [0], op("ip0")), false)
    assert.equal(await isPoisoned(a, [1], op("ip1")), true)
    assert.equal(await sameIdentity(aSnap, a, op, "rev-fh"), false, "reversing [flagged hole, clean hole] MUST advance identity")
    // Repair index 1 -> remains hole!
    await repairPath(a, [1], op("rep1"))
    const expA = await exportValue(a, [], op("expA"))
    assert.equal(0 in expA, false)
    assert.equal(1 in expA, false)

    // Opposite control: [clean hole, clean hole].reverse!() preserves identity
    const b = new Chain(importValue(new Array(2), op("ib")), op("b"), CHAIN_MODE.Sequential)
    const bSnap = capturePath(b, [], op("bs"))
    await run(b, [], "reverse", [], op("revb"), { mutationScopeDepth: 0 })
    assert.equal(await sameIdentity(bSnap, b, op, "rev-ch"), true, "reversing [clean hole, clean hole] MUST preserve identity")

    // toReversed densifies [flagged hole] to present undefined with flag
    const c = new Chain(importValue(new Array(1), op("ic")), op("c"), CHAIN_MODE.Sequential)
    poisonPath(c, [0], eFlag, op("pc"))
    const tr = new Chain(run(c, [], "toReversed", [], op("tr"), {}), op("trC"), CHAIN_MODE.Sequential)
    assert.equal(await isPoisoned(tr, [0], op("trip0")), true)
    await repairPath(tr, [0], op("reptr"))
    const expTr = await exportValue(tr, [], op("expTr"))
    assert.equal(0 in expTr, true, "repaired toReversed flagged hole must be present undefined")
    assert.equal(expTr[0], undefined)

    // Pending splice then push Z then reverse -> index 0 is immediately Z!
    const pDel = new OrderedThenable()
    const d = new Chain(["A", "B"], op("d"), CHAIN_MODE.Unordered)
    run(d, [], "splice", [1, pDel], op("spd"), { mutationScopeDepth: 0 })
    run(d, [], "push", ["Z"], op("pud"), { mutationScopeDepth: 0 })
    const dRev = new Chain(run(d, [], "reverse", [], op("revd"), {}), op("dRev"), CHAIN_MODE.Unordered)
    const d0 = probe(lookupPath(dRev, [0], op("d0")))
    await flush()
    assert.equal(d0.settled && d0.value === "Z", true, "reversed pending splice + push(Z) exposes Z at index 0 immediately")
    assert.equal(fatals.length, 0)
})

// F2.4: concat — streaming part failure & second sequential concat keeps C healthy, Complete root failure vs inherited marker
await test("F2.4 concat: streaming part failure, second concat C healthy, Complete inherited marker", async () => {
    const { op, fatals } = makeCtx("f2.4")
    // Sequential: [A].concat(pPart, [B]) then .concat([C]) — test BOTH ready failure and delayed rejection!
    for (const delayed of [false, true]) {
        const pPart = delayed ? new OrderedThenable() : rejected(new Error("part-fail"))
        const base = new Chain(["A"], op(`b-${delayed}`), CHAIN_MODE.Sequential)
        const c1 = new Chain(run(base, [], "concat", [pPart, ["B"]], op(`c1-${delayed}`), {}), op(`ch1-${delayed}`), CHAIN_MODE.Sequential)
        const c2 = new Chain(run(c1, [], "concat", [["C"]], op(`c2-${delayed}`), {}), op(`ch2-${delayed}`), CHAIN_MODE.Sequential)
        if (delayed) {
            assert.equal(await lookupPath(c1, [0], op("a0")), "A")
            pPart.reject(new Error("part-fail"))
            await flush()
        }
        assert.equal(await lookupPath(c2, [0], op(`r0-${delayed}`)), "A")
        assert.equal(await isPoisoned(c2, [1], op(`r1-${delayed}`)), true, "slot 1 is missing-output marker")
        assert.equal(await isPoisoned(c2, [2], op(`r2-${delayed}`)), true, "slot 2 (B) is position-flagged in Sequential")
        assert.equal(await isPoisoned(c2, [3], op(`r3-${delayed}`)), false, `delayed=${delayed}: C in second concat MUST stay healthy`)
        assert.equal(await lookupPath(c2, [3], op(`v3-${delayed}`)), "C")
        // Repairing B reveals "B"; repairing marker at 1 leaves Error
        await repairPath(c2, [2], op(`repB-${delayed}`))
        assert.equal(await lookupPath(c2, [2], op(`v2-${delayed}`)), "B")
        await repairPath(c2, [1], op(`repM-${delayed}`))
        assert.equal(await isPoisoned(c2, [1], op(`mStill-${delayed}`)), true)
    }

    // Complete mode receiving inherited structural marker via concat keeps healthy Array root!
    const sSrc = new Chain(["A"], op("ss"), CHAIN_MODE.Unordered)
    const withMarker = new Chain(run(sSrc, [], "concat", [rejected(new Error("m")), ["B"]], op("wm"), {}), op("wmC"), CHAIN_MODE.Complete)
    const compCat = new Chain(run(withMarker, [], "concat", [["C"]], op("cc"), {}), op("ccC"), CHAIN_MODE.Complete)
    assert.equal(await isPoisoned(compCat, [], op("ccRoot")), false, "Complete concat of inherited marker keeps healthy root")
    assert.equal(await lookupPath(compCat, [0], op("cc0")), "A")
    assert.equal(await isPoisoned(compCat, [1], op("cc1")), true)
    assert.equal(await lookupPath(compCat, [3], op("cc3")), "C")
    assert.equal(fatals.length, 0)
})

// F2.5: slice — slice(rejected, 0), slice(P, P) independent controls vs equal resolved p, opposing signs on open length
await test("F2.5 slice: irrelevant arg, independent slice(P,P) controls, opposing signs on open length", async () => {
    const { op, fatals } = makeCtx("f2.5")
    // slice(rejected, 0) -> []
    const a = new Chain(["A", "B"], op("a"), CHAIN_MODE.Complete)
    const emptySl = new Chain(run(a, [], "slice", [rejected(new Error("ign")), 0], op("sl0"), {}), op("sl0c"), CHAIN_MODE.Complete)
    assert.deepEqual(await exportValue(emptySl, [], op("e0")), [])

    // slice(P, P) with same rejected Promise -> independent controls!
    const pSame = new OrderedThenable()
    const seq = new Chain(["A", "B", "C"], op("seq"), CHAIN_MODE.Sequential)
    const slSeq = new Chain(run(seq, [], "slice", [pSame, pSame], op("slpp-s"), {}), op("slpp-sc"), CHAIN_MODE.Sequential)
    const comp = new Chain(["A", "B", "C"], op("comp"), CHAIN_MODE.Complete)
    const slComp = new Chain(run(comp, [], "slice", [pSame, pSame], op("slpp-c"), {}), op("slpp-cc"), CHAIN_MODE.Complete)
    pSame.reject(new Error("same-p"))
    await flush()
    assert.equal(await isPoisoned(slComp, [], op("sc-ip")), true, "Complete slice(P,P) fails root")
    assert.equal(await isPoisoned(slSeq, [], op("ss-ip")), false, "Sequential slice(P,P) uses fallback Array")
    assert.equal(await lookupPath(slSeq, ["length"], op("ss-len")), 3, "Sequential slice(P,P) fallback length is full 3")
    assert.equal(await isPoisoned(slSeq, [0], op("ss-0")), true)
    assert.equal(await isPoisoned(slSeq, [2], op("ss-2")), true)

    // Opposite control: same Promise resolving to 1 gives []
    const pOk = new OrderedThenable()
    const slOk = new Chain(run(comp, [], "slice", [pOk, pOk], op("slok"), {}), op("slokc"), CHAIN_MODE.Complete)
    pOk.resolve(1)
    assert.deepEqual(await exportValue(slOk, [], op("eok")), [])
    assert.equal(fatals.length, 0)
})

// F2.6: splice / toSpliced — failed pure insertion across 3 modes, zero-insertion splice(P,0), splice(P,P,X), empty splice(P,P,X), direct result vs receiver
await test("F2.6 splice / toSpliced: pure insertion failure, zero-insertion no-poison, splice(P,P,X), removed status transfer", async () => {
    const { op, fatals } = makeCtx("f2.6")
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const pStart = new OrderedThenable()
        const c = new Chain(["A", "B"], op(`c-${mName}`), mode)
        const res = probe(run(c, [], "splice", [pStart, 0, "X"], op(`sp-${mName}`), { mutationScopeDepth: 0 }))
        pStart.reject(new Error("bad-start"))
        await flush()
        // Direct result MUST report start failure in ALL 3 modes (including Unordered!)
        assert.equal(isPoisonError(res.value), true, `${mName}: direct result reports start failure`)
        if (mode === CHAIN_MODE.Complete) {
            assert.equal(await isPoisoned(c, [], op(`ip-${mName}`)), true)
            await repairPath(c, [], op(`rep-${mName}`))
            assert.deepEqual(await exportValue(c, [], op(`e-${mName}`)), ["A", "B"])
        } else if (mode === CHAIN_MODE.Sequential) {
            assert.equal(await isPoisoned(c, [], op(`ip-${mName}`)), false)
            assert.equal(await lookupPath(c, ["length"], op(`len-${mName}`)), 3)
            for (const i of [0, 1, 2]) assert.equal(await isPoisoned(c, [i], op(`ip${i}-${mName}`)), true)
            for (const i of [0, 1, 2]) await repairPath(c, [i], op(`rep${i}-${mName}`))
            assert.deepEqual(await exportValue(c, [], op(`e-${mName}`)), ["A", "B", "X"])
        } else {
            // Unordered: healthy [A, B, X], hasError === false!
            assert.equal(await hasError(c, [], op("u-he")), false, "Unordered pure insertion failure hasError=false on receiver")
            assert.deepEqual(await exportValue(c, [], op("u-e")), ["A", "B", "X"])
        }
    }

    // Zero-insertion splice!(failedStart, 0) succeeds and advances identity!
    const z = new Chain(["A", "B"], op("z"), CHAIN_MODE.Complete)
    const zSnap = capturePath(z, [], op("zs"))
    const zRes = await run(z, [], "splice", [rejected(new Error("ign")), 0], op("zsp"), { mutationScopeDepth: 0 })
    assert.deepEqual(await exportValue(new Chain(zRes, op("zr"), CHAIN_MODE.Complete), [], op("ezr")), [])
    assert.deepEqual(await exportValue(z, [], op("ez")), ["A", "B"])
    assert.equal(await sameIdentity(zSnap, z, op, "zsp-id"), false, "splice!(P,0) prescribes length write and advances identity")

    // Empty [].splice!(rejected, rejected, "X") -> ["X"], removed []
    const em = new Chain([], op("em"), CHAIN_MODE.Complete)
    const emRes = await run(em, [], "splice", [rejected(new Error("e1")), rejected(new Error("e2")), "X"], op("emsp"), { mutationScopeDepth: 0 })
    assert.deepEqual(await exportValue(new Chain(emRes, op("emr"), CHAIN_MODE.Complete), [], op("eemr")), [])
    assert.deepEqual(await exportValue(em, [], op("eem")), ["X"])

    // splice(P, P, "X") on length 3 in Sequential vs Unordered
    const pPP = rejected(new Error("pp"))
    const ppU = new Chain(["A", "B", "C"], op("ppu"), CHAIN_MODE.Unordered)
    run(ppU, [], "splice", [pPP, pPP, "X"], op("spppu"), { mutationScopeDepth: 0 })
    assert.equal(await lookupPath(ppU, ["length"], op("lppu")), 4)
    for (const i of [0, 1, 2]) assert.equal(await isPoisoned(ppU, [i], op(`ppu-${i}`)), true)
    assert.equal(await lookupPath(ppU, [3], op("ppu-3")), "X")

    // Mutating splice(0,1) transfers flagged slot status into removed Array; repair reveals hidden value!
    const fl = new Chain(["SECRET"], op("fl"), CHAIN_MODE.Sequential)
    poisonPath(fl, [0], createPoisonError(new Error("slot-flag"), op("sf"), ERROR_KIND.OperationInputFailed), op("pfl"))
    const rem = new Chain(run(fl, [], "splice", [0, 1], op("spfl"), { mutationScopeDepth: 0 }), op("remC"), CHAIN_MODE.Sequential)
    assert.equal(await isPoisoned(rem, [0], op("rem-ip0")), true)
    await repairPath(rem, [0], op("rep-rem0"))
    assert.equal(await lookupPath(rem, [0], op("rem-v0")), "SECRET")
    assert.equal(fatals.length, 0)
})

// F2.7: with() — index validity before handoff, bounds proof on pending length, two-error hasError while index pending
await test("F2.7 with(): bounds validity on pending length, empty invalid index, two-error hasError while index pending", async () => {
    const { op, fatals } = makeCtx("f2.7")
    // Empty [].with(0, "X") and [].with(rejected, "X") -> InvalidArrayOperation
    const em = new Chain([], op("em"), CHAIN_MODE.Unordered)
    const w0 = await run(em, [], "with", [0, "X"], op("w0"), {})
    assert.equal(isPoisonError(w0) && w0.kind === ERROR_KIND.InvalidArrayOperation, true)
    const wRej = await run(em, [], "with", [rejected(new Error("idx-fail")), "X"], op("wRej"), {})
    assert.equal(isPoisonError(wRej) && wRej.kind === ERROR_KIND.InvalidArrayOperation, true, "empty with(rejected) reports InvalidArrayOperation without consuming rejected")

    // Pending length [2, 3]: with(1, "X") valid immediately, with(2, "X") waits!
    const pDel = new OrderedThenable()
    const c = new Chain(["A", "B", "C"], op("c"), CHAIN_MODE.Unordered)
    run(c, [], "splice", [2, pDel], op("sp"), { mutationScopeDepth: 0 })
    const w1 = probe(run(c, [], "with", [1, "X"], op("w1"), {}))
    const w2 = probe(run(c, [], "with", [2, "X"], op("w2"), {}))
    await flush()
    assert.equal(w1.settled, true, "with(1) proved valid from minLength=2 while pDel pending")
    assert.equal(w2.settled, false, "with(2) must wait for pDel")
    pDel.resolve(1)
    await flush()
    assert.equal(isPoisonError(w2.value) && w2.value.kind === ERROR_KIND.InvalidArrayOperation, true)

    // hasError while index pending: 2 distinct erroneous positions -> true immediately; 1 erroneous position -> waits!
    const e1 = createPoisonError(new Error("e1"), op("e1"), ERROR_KIND.OperationInputFailed)
    const e2 = createPoisonError(new Error("e2"), op("e2"), ERROR_KIND.OperationInputFailed)
    const pIdx = new OrderedThenable()
    const twoErr = new Chain([e1, e2], op("te"), CHAIN_MODE.Unordered)
    const wTwo = new Chain(run(twoErr, [], "with", [pIdx, "OK"], op("wTwo"), {}), op("wTwoC"), CHAIN_MODE.Unordered)
    const oneErr = new Chain([e1, "OK"], op("oe"), CHAIN_MODE.Unordered)
    const wOne = new Chain(run(oneErr, [], "with", [pIdx, "OK"], op("wOne"), {}), op("wOneC"), CHAIN_MODE.Unordered)
    const heTwo = probe(hasError(wTwo, [], op("heTwo")))
    const heOne = probe(hasError(wOne, [], op("heOne")))
    await flush()
    assert.equal(heTwo.settled && heTwo.value === true, true, "2 erroneous positions prove hasError=true while with index pending")
    assert.equal(heOne.settled, false, "1 erroneous position waits for with index")
    pIdx.resolve(0)
    await flush()
    assert.equal(heOne.value, false)
    assert.equal(fatals.length, 0)
})

// F2.8: fill & copyWithin — empty/self-copy no-op identity, coupled coordinates, hasError, hole copy, fill superseding copyWithin
await test("F2.8 fill & copyWithin: self-copy identity, coupled splice+copyWithin, hasError, hole copy, fill superseding copyWithin", async () => {
    const { op, fatals } = makeCtx("f2.8")
    // Empty fill & self-copy copyWithin preserve identity and ignore rejected args
    const a = new Chain(["A", "B"], op("a"), CHAIN_MODE.Complete)
    const aSnap = capturePath(a, [], op("as"))
    await run(a, [], "fill", [rejected(new Error("f1")), rejected(new Error("f2")), 0], op("fill0"), { mutationScopeDepth: 0 })
    assert.equal(await sameIdentity(aSnap, a, op, "fill0-id"), true, "empty fill preserves identity")
    await run(a, [], "copyWithin", [0, 0, rejected(new Error("cw1"))], op("cw00"), { mutationScopeDepth: 0 })
    assert.equal(await sameIdentity(aSnap, a, op, "cw00-id"), true, "copyWithin(0,0,P) preserves identity")
    const pNever = new OrderedThenable()
    await run(a, [], "copyWithin", [0, pNever, 1], op("cw0p1"), { mutationScopeDepth: 0 })
    assert.equal(await sameIdentity(aSnap, a, op, "cw0p1-id"), true, "[A,B].copyWithin(0,never,1) proved self-copy preserves identity")

    // Witness from spec: [X,X,X].splice(2,p) then copyWithin(0,-2): p=1 -> self-copy (same id), p=0 -> write (new id)!
    for (const delVal of [0, 1]) {
        const pDel = new OrderedThenable()
        const c = new Chain(["X", "X", "X"], op(`c-${delVal}`), CHAIN_MODE.Sequential)
        run(c, [], "splice", [2, pDel], op(`sp-${delVal}`), { mutationScopeDepth: 0 })
        const beforeCW = capturePath(c, [], op(`bcw-${delVal}`))
        run(c, [], "copyWithin", [0, -2], op(`cw-${delVal}`), { mutationScopeDepth: 0 })
        pDel.resolve(delVal)
        await flush()
        const same = await sameIdentity(beforeCW, c, op, `cw-sp-${delVal}`)
        assert.equal(same, delVal === 1, `del=${delVal}: copyWithin(0,-2) identity expected same=${delVal === 1}`)
    }

    // Whole-Array hasError on [A, E, F, Z].copyWithin(1, 0, pEnd) vs [A, E, Z].copyWithin(1, 0, pEnd)
    const e1 = createPoisonError(new Error("ce1"), op("ce1"), ERROR_KIND.OperationInputFailed)
    const e2 = createPoisonError(new Error("ce2"), op("ce2"), ERROR_KIND.OperationInputFailed)
    const pEnd = new OrderedThenable()
    const cwTwo = new Chain(["A", e1, e2, "Z"], op("cwt"), CHAIN_MODE.Unordered)
    const cwTwoRes = new Chain(run(cwTwo, [], "copyWithin", [1, 0, pEnd], op("cwtr"), {}), op("cwtrC"), CHAIN_MODE.Unordered)
    const cwOne = new Chain(["A", e1, "Z"], op("cwo"), CHAIN_MODE.Unordered)
    const cwOneRes = new Chain(run(cwOne, [], "copyWithin", [1, 0, pEnd], op("cwor"), {}), op("cworC"), CHAIN_MODE.Unordered)
    const heT = probe(hasError(cwTwoRes, [], op("heT")))
    const heO = probe(hasError(cwOneRes, [], op("heO")))
    await flush()
    assert.equal(heT.settled && heT.value === true, true, "[A,E,F,Z].copyWithin(1,0,p) hasError=true while p pending")
    assert.equal(heO.settled, false, "[A,E,Z].copyWithin(1,0,p) waits for p")
    pEnd.resolve(1)
    await flush()
    assert.equal(heO.value, false)

    // Clean hole copied over flagged hole clears status and advances identity
    const sp = new Chain(importValue(new Array(2), op("isp")), op("sp"), CHAIN_MODE.Sequential)
    poisonPath(sp, [0], createPoisonError(new Error("fh2"), op("fh2"), ERROR_KIND.OperationInputFailed), op("pfh2"))
    const spSnap = capturePath(sp, [], op("sps"))
    await run(sp, [], "copyWithin", [0, 1, 2], op("cwh"), { mutationScopeDepth: 0 })
    assert.equal(await isPoisoned(sp, [0], op("ipsp0")), false)
    assert.equal(await sameIdentity(spSnap, sp, op, "cwh-id"), false, "copying clean hole over flagged hole advances identity")

    // copyWithin!(1, p) followed by fill!("X", q): delivering q=1 exports ["C","X","X","X"] while p stays pending!
    const pHeld = new OrderedThenable()
    const qStart = new OrderedThenable()
    const sup = new Chain(["C", "A", "B", "D"], op("sup"), CHAIN_MODE.Unordered)
    run(sup, [], "copyWithin", [1, pHeld], op("sup-cw"), { mutationScopeDepth: 0 })
    run(sup, [], "fill", ["X", qStart], op("sup-fill"), { mutationScopeDepth: 0 })
    const supExp = probe(exportValue(sup, [], op("sup-exp")))
    await flush()
    assert.equal(supExp.settled, false)
    qStart.resolve(1)
    await flush()
    assert.equal(supExp.settled, true, "fill('X', 1) supersedes pending copyWithin(1, p)")
    assert.deepEqual(supExp.value, ["C", "X", "X", "X"])
    assert.equal(fatals.length, 0)
})

const failed = results.filter(r => !r.pass)
console.log(`\nF2 Summary: ${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
