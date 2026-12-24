import assert from "node:assert/strict"
import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, CHAIN_MODE, Execution,
    import: importValue, export: exportValue, run, iterate,
    assignPath, lookupPath, capturePath, poisonPath, repairPath,
    hasError, getErrors, isPoisoned, isPoisonError, createPoisonError, ERROR_KIND,
    CompoundPoisonError,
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

// F3.1: Searches — positive/negative splice frontier, mismatch masks failed bound, flagged hole, directional obstruction before never
await test("F3.1 includes/indexOf/lastIndexOf: splice frontier, mismatch vs failed bound, flagged hole, directional obstruction", async () => {
    const { op, fatals } = makeCtx("f3.1")
    // Streaming vs Complete splice(2, pCount, "X")
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Unordered", CHAIN_MODE.Unordered]]) {
        const pCount = new OrderedThenable()
        const c = new Chain(["A", "B", "C", "D"], op(`c-${mName}`), mode)
        run(c, [], "splice", [2, pCount, "X"], op(`sp-${mName}`), { mutationScopeDepth: 0 })
        const incX = probe(run(c, [], "includes", ["X"], op(`incX-${mName}`), {}))
        const incD = probe(run(c, [], "includes", ["D"], op(`incD-${mName}`), {}))
        const incZ = probe(run(c, [], "includes", ["Z"], op(`incZ-${mName}`), {}))
        await flush()
        if (mode === CHAIN_MODE.Complete) {
            assert.equal(incX.settled, false, "Complete includes(X) waits on access gate")
        } else {
            assert.equal(incX.settled && incX.value === true, true, "Unordered includes(X) finishes true immediately")
        }
        assert.equal(incD.settled, false, `${mName}: includes(D) waits`)
        assert.equal(incZ.settled, false, `${mName}: includes(Z) waits because pCount could fail`)
        pCount.resolve(1)
        await flush()
        assert.equal(incX.value, true)
        assert.equal(incD.value, true)
        assert.equal(incZ.value, false)
    }

    // Mismatch excludes failed/never bound
    const single = new Chain([1], op("s1"), CHAIN_MODE.Complete)
    assert.equal(await run(single, [], "indexOf", [2, rejected(new Error("b"))], op("io-m"), {}), -1)
    assert.equal(await run(single, [], "lastIndexOf", [2, rejected(new Error("b"))], op("lio-m"), {}), -1)
    assert.equal(await run(single, [], "includes", [2, rejected(new Error("b"))], op("inc-m"), {}), false)

    // Flagged hole: indexOf/lastIndexOf skip definite hole -> -1; includes(undefined) -> poison; includes("X") -> true
    const fh = new Chain(importValue(new Array(2), op("ifh")), op("fh"), CHAIN_MODE.Sequential)
    assignPath(fh, [1], "X", op("set1"))
    poisonPath(fh, [0], createPoisonError(new Error("fhe"), op("fhe"), ERROR_KIND.OperationInputFailed), op("pfh"))
    assert.equal(await run(fh, [], "indexOf", [undefined], op("io-fh"), {}), -1)
    assert.equal(await run(fh, [], "lastIndexOf", [undefined], op("lio-fh"), {}), -1)
    assert.equal(isPoisonError(await run(fh, [], "includes", [undefined], op("inc-fh"), {})), true)
    assert.equal(await run(fh, [], "includes", ["X"], op("inc-fhx"), {}), true)

    // Directional obstruction before never-settling candidate
    const pNever = new OrderedThenable()
    const obs = new Chain(["A", pNever], op("obs"), CHAIN_MODE.Unordered)
    run(obs, [], "fill", ["Y", 0, rejected(new Error("obs0"))], op("obs-f"), { mutationScopeDepth: 0 })
    // obs is [StructErr, pNever] (Wait: fill(Y, 0, rejected) poisons 0 and 1! Use slice or concat instead!)
    const obsBase = new Chain(["A"], op("obsb"), CHAIN_MODE.Unordered)
    run(obsBase, [], "fill", ["Y", 0, rejected(new Error("obs0"))], op("obsb-f"), { mutationScopeDepth: 0 })
    const obsArr = new Chain(run(obsBase, [], "concat", [[pNever]], op("obsc"), {}), op("obsArr"), CHAIN_MODE.Unordered)
    const ioObs = probe(run(obsArr, [], "indexOf", ["X"], op("io-obs"), {}))
    const lioObs = probe(run(obsArr, [], "lastIndexOf", ["X"], op("lio-obs"), {}))
    const incObs = probe(run(obsArr, [], "includes", ["X"], op("inc-obs"), {}))
    await flush()
    assert.equal(ioObs.settled && isPoisonError(ioObs.value), true, "[StructErr, never].indexOf(X) fails immediately without waiting for never")
    assert.equal(lioObs.settled, false, "[StructErr, never].lastIndexOf(X) waits for never")
    assert.equal(incObs.settled, false, "[StructErr, never].includes(X) waits for never")

    // NaN SameValueZero vs Strict Equality + repeated span with pending fromIndex
    const nans = new Chain([NaN, -0], op("nans"), CHAIN_MODE.Complete)
    assert.equal(await run(nans, [], "includes", [NaN], op("inc-nan"), {}), true)
    assert.equal(await run(nans, [], "indexOf", [NaN], op("io-nan"), {}), -1)
    assert.equal(await run(nans, [], "indexOf", [+0], op("io-0"), {}), 1)

    const pFrom = new OrderedThenable()
    const rep = new Chain(importValue(new Array(6), op("irep")), op("rep"), CHAIN_MODE.Unordered)
    run(rep, [], "fill", ["X", 0, 6], op("rep-fill"), { mutationScopeDepth: 0 })
    const ioSpan = probe(run(rep, [], "indexOf", ["X", pFrom], op("io-sp"), {}))
    const lioSpan = probe(run(rep, [], "lastIndexOf", ["X", pFrom], op("lio-sp"), {}))
    pFrom.resolve(3)
    await flush()
    assert.equal(ioSpan.value, 3, "indexOf on repeated span with pending fromIndex=3")
    assert.equal(lioSpan.value, 3, "lastIndexOf on repeated span with pending fromIndex=3")

    // Check lastIndexOf with explicit undefined vs omitted fromIndex
    assert.equal(await run(rep, [], "lastIndexOf", ["X", undefined], op("lio-undef"), {}), 0, "lastIndexOf(X, undefined) -> 0")
    assert.equal(await run(rep, [], "lastIndexOf", ["X"], op("lio-omit"), {}), 5, "lastIndexOf(X) -> 5")
    assert.equal(fatals.length, 0)
})

// F3.2: join & toString — separator precedence, single-element ignores sep, Symbol dedup, cyclic join, pending null/undefined in region
await test("F3.2 join / toString: separator precedence, Symbol dedup, cyclic join, pending null/undefined in region", async () => {
    const { op, fatals } = makeCtx("f3.2")
    const eF = createPoisonError(new Error("elemF"), op("ef"), ERROR_KIND.OperationInputFailed)
    const eS = createPoisonError(new Error("sepE"), op("es"), ERROR_KIND.OperationInputFailed)
    const pNever = new OrderedThenable()

    // [F, never].join(E) -> E immediately!
    const j2 = new Chain([eF, pNever], op("j2"), CHAIN_MODE.Unordered)
    const j2Res = probe(run(j2, [], "join", [eS], op("j2r"), {}))
    await flush()
    assert.equal(j2Res.settled && j2Res.value === eS, true, "[F, never].join(E) returns E immediately")

    // [F].join(E) -> F (separator unused!)
    const j1 = new Chain([eF], op("j1"), CHAIN_MODE.Unordered)
    assert.equal(await run(j1, [], "join", [eS], op("j1r"), {}), eF)
    const j0 = new Chain([], op("j0"), CHAIN_MODE.Unordered)
    assert.equal(await run(j0, [], "join", [eS], op("j0r"), {}), "")

    // Repeated Symbol conversion -> single leaf (not CompoundPoisonError)
    const pEnd = new OrderedThenable()
    const symArr = new Chain(importValue(new Array(2), op("isy")), op("sy"), CHAIN_MODE.Unordered)
    run(symArr, [], "fill", [Symbol("s"), 0, pEnd], op("syf"), { mutationScopeDepth: 0 })
    const jSym = probe(run(symArr, [], "join", [], op("jsy"), {}))
    pEnd.resolve(2)
    await flush()
    assert.equal(isPoisonError(jSym.value), true)
    assert.equal(jSym.value instanceof CompoundPoisonError, false, "repeated Symbol failure must deduplicate to 1 leaf")
    assert.equal(jSym.value.kind, ERROR_KIND.ScalarConversionFailed)

    // Cyclic [c, c].join("|") and .toString() across all 3 modes
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const rawC = ["x"]
        rawC[1] = rawC
        const cyc = new Chain(importValue([rawC, rawC], op(`icyc-${mName}`)), op(`cyc-${mName}`), mode)
        assert.equal(await run(cyc, [], "join", ["|"], op(`cj-${mName}`), {}), "x,|x,")
        assert.equal(await run(cyc, [], "toString", [], op(`ct-${mName}`), {}), "x,,x,")
    }

    // Pending null & undefined inside a region-backed Array joined via joinLayout!
    const pNull = new OrderedThenable()
    const pUndef = new OrderedThenable()
    const regBase = new Chain(["A"], op("rb"), CHAIN_MODE.Unordered)
    const pPart = new OrderedThenable()
    const regArr = new Chain(run(regBase, [], "concat", [pPart], op("rcat"), {}), op("ra"), CHAIN_MODE.Unordered)
    const jReg = probe(run(regArr, [], "join", ["-"], op("jr"), {}))
    pPart.resolve([pNull, pUndef, "B"])
    await flush()
    pNull.resolve(null)
    pUndef.resolve(undefined)
    await flush()
    assert.equal(jReg.value, "A---B", "pending null & undefined in region join must render as empty strings")
    assert.equal(fatals.length, 0)
})

// F3.3: sort / toSorted — all-mode whole-Array failure, explicit root scope vs stream, flagged hole sort, certain failure + repair while pending, [2,1,never].sort(42)
await test("F3.3 sort / toSorted: all-mode whole-Array failure, scope ownership, flagged hole, certain failure while pending", async () => {
    const { op, fatals } = makeCtx("f3.3")
    // Explicit root scope { a: [2, 1], tag: 0 }, sort!(42) across all 3 modes
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const r = new Chain({ a: [2, 1], tag: 0 }, op(`r-${mName}`), mode)
        const sortRes = probe(run(r, ["a"], "sort", [42], op(`s-${mName}`), { mutationScopeDepth: 0 }))
        const cur = iterate(r, ["a"], op(`cur-${mName}`))
        const step0 = probe(cur.next())
        assignPath(r, ["tag"], 9, op(`tag-${mName}`))
        await flush()
        assert.equal(isPoisonError(sortRes.value) && sortRes.value.kind === ERROR_KIND.NotAFunction, true)
        assert.equal(step0.status, "rejected", `${mName}: cursor rejects on failed sort with 0 items`)
        if (mode === CHAIN_MODE.Complete) {
            assert.equal(await isPoisoned(r, [], op(`ipr-${mName}`)), true)
            await repairPath(r, [], op(`repr-${mName}`))
            assert.deepEqual(await exportValue(r, [], op(`er-${mName}`)), { a: [2, 1], tag: 0 })
        } else {
            assert.equal(await isPoisoned(r, [], op(`ipr-${mName}`)), false, `${mName}: stream sort failure belongs to a, not r`)
            assert.equal(await isPoisoned(r, ["a"], op(`ipa-${mName}`)), true)
            assert.equal(await lookupPath(r, ["tag"], op(`lt-${mName}`)), 9, `${mName}: sibling write commits`)
            await repairPath(r, ["a"], op(`repa-${mName}`))
            assert.deepEqual(await exportValue(r, [], op(`er-${mName}`)), { a: [2, 1], tag: 9 })
        }
    }

    // Copying sort(42) and toSorted(42) return root poison in Unordered and preserve source
    const uSrc = new Chain([2, 1], op("usrc"), CHAIN_MODE.Unordered)
    assert.equal(isPoisonError(await run(uSrc, [], "sort", [42], op("us1"), {})), true)
    assert.equal(isPoisonError(await run(uSrc, [], "toSorted", [42], op("us2"), {})), true)
    assert.deepEqual(await exportValue(uSrc, [], op("eusrc")), [2, 1])

    // Flagged hole [, "A"] with invalid comparator 42 -> comparison-free!
    const spRaw = new Array(2)
    spRaw[1] = "A"
    const fhSort = new Chain(importValue(spRaw, op("ifhs")), op("fhs"), CHAIN_MODE.Unordered)
    poisonPath(fhSort, [0], createPoisonError(new Error("fh-s"), op("efhs"), ERROR_KIND.OperationInputFailed), op("pfhs"))
    const toSortedFh = new Chain(run(fhSort, [], "toSorted", [42], op("tsfh"), {}), op("tsfhC"), CHAIN_MODE.Unordered)
    await run(fhSort, [], "sort", [42], op("sfh"), { mutationScopeDepth: 0 })
    assert.equal(await lookupPath(fhSort, [0], op("fhs0")), "A")
    assert.equal(await isPoisoned(fhSort, [1], op("fhs1")), true)
    await repairPath(fhSort, [1], op("repfhs1"))
    const expFhs = await exportValue(fhSort, [], op("efhs2"))
    assert.equal(expFhs[0], "A")
    assert.equal(1 in expFhs, false, "repaired sparse sort flagged hole stays hole")
    await repairPath(toSortedFh, [1], op("reptsfh1"))
    const expTsfh = await exportValue(toSortedFh, [], op("etsfh2"))
    assert.equal(1 in expTsfh, true, "repaired toSorted flagged hole becomes present undefined")
    assert.equal(expTsfh[1], undefined)

    // Certain sort failure with unfinished diagnostic: [Symbol(), 2, pNever].sort!()
    const pNever = new OrderedThenable()
    const cert = new Chain({ a: [Symbol("x"), 2, pNever], tag: 0 }, op("cert"), CHAIN_MODE.Complete)
    const certRes = probe(run(cert, ["a"], "sort", [], op("cert-s"), { mutationScopeDepth: 0 }))
    const certIsP = probe(isPoisoned(cert, [], op("cert-ip")))
    const certHasE = probe(hasError(cert, [], op("cert-he")))
    const certGetE = probe(getErrors(cert, [], op("cert-ge")))
    assignPath(cert, ["tag"], 1, op("cert-tag"))
    const certRep = probe(repairPath(cert, [], op("cert-rep")))
    const tagAfterRep = probe(lookupPath(cert, ["tag"], op("cert-tag-after")))
    await flush()
    assert.equal(certIsP.settled && certIsP.value === true, true, "isPoisoned true while pNever pending")
    assert.equal(certHasE.settled && certHasE.value === true, true, "hasError true while pNever pending")
    assert.equal(certRep.settled && certRep.value === undefined, true, "repair finishes while pNever pending")
    assert.equal(tagAfterRep.settled && tagAfterRep.value === 0, true, "post-repair tag is 0 while pNever pending")
    assert.equal(certRes.settled, false, "direct sort result still waits for pNever")
    assert.equal(certGetE.settled, false, "getErrors still waits for pNever")

    // Opposite control: [Symbol(), pNever].sort!() MUST WAIT for pNever (could be undefined -> comparison-free!)
    const cond = new Chain([Symbol("y"), pNever], op("cond"), CHAIN_MODE.Complete)
    run(cond, [], "sort", [], op("cond-s"), { mutationScopeDepth: 0 })
    const condIsP = probe(isPoisoned(cond, [], op("cond-ip")))
    await flush()
    assert.equal(condIsP.settled, false, "[Symbol(), pNever].sort!() waits because pNever could be undefined")

    // [2, 1, pNever].sort(42) fails immediately without waiting for pNever
    const fast = new Chain([2, 1, pNever], op("fast"), CHAIN_MODE.Complete)
    const fastRes = probe(run(fast, [], "sort", [42], op("fast-s"), {}))
    await flush()
    assert.equal(fastRes.settled && isPoisonError(fastRes.value) && fastRes.value.kind === ERROR_KIND.NotAFunction, true)

    // Comparator returning Promise -> InvalidCallbackResult; alias identity preserved
    const obj = { k: 1 }
    let sawSameRef = null
    const aliasArr = new Chain(importValue([obj, obj], op("ial")), op("al"), CHAIN_MODE.Complete)
    await run(aliasArr, [], "sort", [(a, b) => { sawSameRef = (a === b); return 0 }], op("al-s"), {})
    assert.equal(sawSameRef, true, "sort comparator must preserve alias identity")
    const asyncCmpRes = await run(aliasArr, [], "sort", [() => Promise.resolve(0)], op("async-cmp"), {})
    assert.equal(isPoisonError(asyncCmpRes) && asyncCmpRes.kind === ERROR_KIND.InvalidCallbackResult, true)
    assert.equal(fatals.length, 0)
})

// F3.4: flat — flagged hole dropped, two-root mutual cycle, finite 2**54 singleton cycle, failed depth skeleton, repeated alias, Candidate C1 check!
await test("F3.4 flat: flagged hole, two-root cycle, 2**54 finite cycle, failed depth, Candidate C1 check", async () => {
    const { op, fatals } = makeCtx("f3.4")
    // Flagged hole dropped even while cause pending!
    const pCause = new OrderedThenable()
    const sp = new Array(2)
    sp[1] = "A"
    const fh = new Chain(importValue(sp, op("ifh")), op("fh"), CHAIN_MODE.Sequential)
    poisonPath(fh, [0], pCause, op("pfh"))
    for (const d of [0, 1, Infinity]) {
        const res = probe(exportValue(new Chain(run(fh, [], "flat", [d], op(`fl-${d}`), {}), op(`flc-${d}`), CHAIN_MODE.Sequential), [], op(`efl-${d}`)))
        await flush()
        assert.equal(res.settled, true, `flat(${d}) drops flagged hole without awaiting pending cause`)
        assert.deepEqual(res.value, ["A"])
    }

    // Two-root mutual cycle A=['a',B], B=['b',A] -> streaming ['a','b',marker,'b','a',marker]
    const rawA = ["a"], rawB = ["b", rawA]
    rawA.push(rawB)
    const cycS = new Chain(importValue([rawA, rawB], op("ics")), op("cs"), CHAIN_MODE.Unordered)
    const flatS = new Chain(run(cycS, [], "flat", [Infinity], op("fls"), {}), op("flsC"), CHAIN_MODE.Unordered)
    assert.equal(await lookupPath(flatS, ["length"], op("fls-len")), 6)
    assert.equal(await lookupPath(flatS, [0], op("f0")), "a")
    assert.equal(await lookupPath(flatS, [1], op("f1")), "b")
    assert.equal(await isPoisoned(flatS, [2], op("f2")), true)
    assert.equal(await lookupPath(flatS, [3], op("f3")), "b")
    assert.equal(await lookupPath(flatS, [4], op("f4")), "a")
    assert.equal(await isPoisoned(flatS, [5], op("f5")), true)
    // Complete mode returns root InvalidArrayOperation
    const cycC = new Chain(importValue([rawA, rawB], op("icc")), op("cc"), CHAIN_MODE.Complete)
    const flatC = await run(cycC, [], "flat", [Infinity], op("flc"), {})
    assert.equal(isPoisonError(flatC) && flatC.kind === ERROR_KIND.InvalidArrayOperation, true)

    // Singleton cycle at finite depth 2**54 -> succeeds and retains cycle!
    const self = []
    self[0] = self
    const selfC = new Chain(importValue(self, op("iself")), op("selfC"), CHAIN_MODE.Complete)
    const flatBig = new Chain(run(selfC, [], "flat", [2 ** 54], op("flbig"), {}), op("flbigC"), CHAIN_MODE.Complete)
    const expBig = await exportValue(flatBig, [], op("ebig"))
    assert.equal(expBig.length, 1)
    assert.equal(expBig[0], expBig[0][0], "singleton cycle at 2**54 retains cyclic element")

    // [[A,B], C].flat(failedDepth) -> Sequential [StructErr, flag(C)], Unordered [StructErr, C], Complete root Error
    const errDepth = new Error("bad-depth")
    const dSeq = new Chain([["A", "B"], "C"], op("dseq"), CHAIN_MODE.Sequential)
    const fSeq = new Chain(run(dSeq, [], "flat", [rejected(errDepth)], op("fseq"), {}), op("fseqC"), CHAIN_MODE.Sequential)
    assert.equal(await lookupPath(fSeq, ["length"], op("fs-len")), 2)
    assert.equal(await isPoisoned(fSeq, [0], op("fs0")), true)
    assert.equal(await isPoisoned(fSeq, [1], op("fs1")), true, "Sequential flags C")
    await repairPath(fSeq, [1], op("rep-fs1"))
    assert.equal(await lookupPath(fSeq, [1], op("fs1-v")), "C")

    const dUn = new Chain([["A", "B"], "C"], op("dun"), CHAIN_MODE.Unordered)
    const fUn = new Chain(run(dUn, [], "flat", [rejected(errDepth)], op("fun"), {}), op("funC"), CHAIN_MODE.Unordered)
    assert.equal(await isPoisoned(fUn, [0], op("fu0")), true)
    assert.equal(await isPoisoned(fUn, [1], op("fu1")), false, "Unordered keeps C healthy")
    assert.equal(await lookupPath(fUn, [1], op("fu1-v")), "C")

    // Repeated non-cyclic alias [sub, sub].flat(Infinity)
    const sub = [1, [2]]
    const aliasC = new Chain(importValue([sub, sub], op("ias")), op("as"), CHAIN_MODE.Complete)
    assert.deepEqual(await exportValue(new Chain(run(aliasC, [], "flat", [Infinity], op("fla"), {}), op("flaC"), CHAIN_MODE.Complete), [], op("efla")), [1, 2, 1, 2])

    // Candidate C1 check: [structuralError(E1)].flat(failedDepth(E2)) and .flat(never) in Sequential vs Unordered!
    const e1 = new Error("struct-E1")
    const e2 = new Error("depth-E2")
    const s1Base = new Chain(["X"], op("s1b"), CHAIN_MODE.Sequential)
    run(s1Base, [], "fill", ["Y", 0, rejected(e1)], op("s1f"), { mutationScopeDepth: 0 })
    const s1FlatD0 = await lookupPath(new Chain(run(s1Base, [], "flat", [0], op("s1-d0"), {}), op("s1c0"), CHAIN_MODE.Sequential), [0], op("s1l0"))
    const s1FlatD1 = await lookupPath(new Chain(run(s1Base, [], "flat", [1], op("s1-d1"), {}), op("s1c1"), CHAIN_MODE.Sequential), [0], op("s1l1"))
    const s1FlatBad = await lookupPath(new Chain(run(s1Base, [], "flat", [rejected(e2)], op("s1-bad"), {}), op("s1cb"), CHAIN_MODE.Sequential), [0], op("s1lb"))
    const pNever = new OrderedThenable()
    const s1FlatNever = probe(lookupPath(new Chain(run(s1Base, [], "flat", [pNever], op("s1-nev"), {}), op("s1cn"), CHAIN_MODE.Sequential), [0], op("s1ln")))
    await flush()
    console.log("  [C1 diagnostic] Sequential [StructErr(E1)].flat:",
        "d0=", s1FlatD0?.cause?.message,
        "d1=", s1FlatD1?.cause?.message,
        "failedDepth(E2)=", s1FlatBad?.cause?.message,
        "neverSettling=", s1FlatNever.settled ? s1FlatNever.value?.cause?.message : "PENDING")

    // Opposite control: Unordered [StructErr(E1)].flat(failedDepth(E2)) and .flat(never)
    const u1Base = new Chain(["X"], op("u1b"), CHAIN_MODE.Unordered)
    run(u1Base, [], "fill", ["Y", 0, rejected(e1)], op("u1f"), { mutationScopeDepth: 0 })
    const u1FlatBad = await lookupPath(new Chain(run(u1Base, [], "flat", [rejected(e2)], op("u1-bad"), {}), op("u1cb"), CHAIN_MODE.Unordered), [0], op("u1lb"))
    const u1FlatNever = probe(lookupPath(new Chain(run(u1Base, [], "flat", [pNever], op("u1-nev"), {}), op("u1cn"), CHAIN_MODE.Unordered), [0], op("u1ln")))
    await flush()
    console.log("  [C1 control]    Unordered  [StructErr(E1)].flat:",
        "failedDepth(E2)=", u1FlatBad?.cause?.message,
        "neverSettling=", u1FlatNever.settled ? u1FlatNever.value?.cause?.message : "PENDING")

    // Assert C1: Every valid depth 0..Infinity in Sequential [StructErr(E1)] yields [StructErr(E1)] — irrelevant depth MUST NOT overwrite E1 with E2 or stall on never!
    assert.equal(s1FlatD0.cause, e1)
    assert.equal(s1FlatD1.cause, e1)
    assert.equal(s1FlatBad.cause, e1, "C1: Sequential [StructErr(E1)].flat(failedDepth(E2)) must preserve E1 (irrelevant depth!)")
    assert.equal(s1FlatNever.settled && s1FlatNever.value.cause === e1, true, "C1: Sequential [StructErr(E1)].flat(never) must resolve to E1 without waiting")
    assert.equal(fatals.length, 0)
})

const failed = results.filter(r => !r.pass)
console.log(`\nF3 Summary: ${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
