import assert from "node:assert/strict"
import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, CHAIN_MODE, Execution,
    import: importValue, export: exportValue, run, iterate, enter,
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
        console.error(`FAIL: ${name}\n  ${err.message || err}`)
    }
}

// D1: flat edge cases (negative/pending/string/Symbol/NaN/Infinity/2**54 depth, flagged hole, payload Error vs StructErr)
await test("D1 flat depth coercion, pending 2**54 & Infinity on cycles, payloadError vs flaggedHole", async () => {
    const { op, fatals } = makeCtx("d1")
    const nested = new Chain([[1, [2]]], op("n"), CHAIN_MODE.Complete)
    assert.deepEqual(await exportValue(new Chain(run(nested, [], "flat", [ready(-5)], op("f1"), {}), op("c1"), CHAIN_MODE.Complete), [], op("e1")), [[1, [2]]])
    assert.deepEqual(await exportValue(new Chain(run(nested, [], "flat", [Promise.resolve(-5)], op("f2"), {}), op("c2"), CHAIN_MODE.Complete), [], op("e2")), [[1, [2]]])
    assert.deepEqual(await exportValue(new Chain(run(nested, [], "flat", [Promise.resolve(undefined)], op("f3"), {}), op("c3"), CHAIN_MODE.Complete), [], op("e3")), [1, [2]])
    assert.deepEqual(await exportValue(new Chain(run(nested, [], "flat", [Promise.resolve(NaN)], op("f4"), {}), op("c4"), CHAIN_MODE.Complete), [], op("e4")), [[1, [2]]])
    assert.deepEqual(await exportValue(new Chain(run(nested, [], "flat", [Promise.resolve(null)], op("f5"), {}), op("c5"), CHAIN_MODE.Complete), [], op("e5")), [[1, [2]]])
    assert.deepEqual(await exportValue(new Chain(run(nested, [], "flat", ["2"], op("f6"), {}), op("c6"), CHAIN_MODE.Complete), [], op("e6")), [1, 2])
    const symErr = await run(nested, [], "flat", [Symbol("d")], op("f7"), {})
    assert.equal(isPoisonError(symErr) && symErr.kind === ERROR_KIND.ScalarConversionFailed, true)

    // Healthy leaves ignore Symbol depth
    const leaves = new Chain([1, 2], op("lv"), CHAIN_MODE.Complete)
    assert.deepEqual(await exportValue(new Chain(run(leaves, [], "flat", [Symbol("ign")], op("fl-lv"), {}), op("clv"), CHAIN_MODE.Complete), [], op("elv")), [1, 2])

    // Flagged hole with failed/never depth -> []
    const fh = new Chain(importValue(new Array(1), op("ifh")), op("fh"), CHAIN_MODE.Sequential)
    poisonPath(fh, [0], createPoisonError(new Error("fh"), op("efh"), ERROR_KIND.OperationInputFailed), op("pfh"))
    assert.deepEqual(await exportValue(new Chain(run(fh, [], "flat", [rejected(new Error("d"))], op("flfh"), {}), op("cfh"), CHAIN_MODE.Sequential), [], op("efh2")), [])
    const pNever = new OrderedThenable()
    assert.deepEqual(await exportValue(new Chain(run(fh, [], "flat", [pNever], op("flfh2"), {}), op("cfh2"), CHAIN_MODE.Sequential), [], op("efh3")), [])

    // Pending 2**54 and Infinity on singleton cycle
    const rawSelf = []
    rawSelf[0] = rawSelf
    const selfC = new Chain(importValue(rawSelf, op("iself")), op("sc"), CHAIN_MODE.Complete)
    const fBigP = new Chain(run(selfC, [], "flat", [Promise.resolve(2 ** 54)], op("fbp"), {}), op("cfbp"), CHAIN_MODE.Complete)
    const expBigP = await exportValue(fBigP, [], op("ebigp"))
    assert.equal(expBigP.length, 1)
    assert.equal(expBigP[0], expBigP[0][0])
    const fInfP = await run(selfC, [], "flat", [Promise.resolve(Infinity)], op("finfp"), {})
    assert.equal(isPoisonError(fInfP) && fInfP.kind === ERROR_KIND.InvalidArrayOperation, true)

    // Payload Error at depth 0 vs depth 1 in Sequential/Unordered/Complete
    const ePay = createPoisonError(new Error("pay"), op("ep"), ERROR_KIND.OperationInputFailed)
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const pe = new Chain([ePay], op(`pe-${mName}`), mode)
        const fd0 = new Chain(run(pe, [], "flat", [0], op(`fd0-${mName}`), {}), op(`cfd0-${mName}`), mode)
        // At depth 0, payload Error stays ordinary payload (iterable! body runs!)
        const cur0 = iterate(fd0, [], op(`cur0-${mName}`))
        const s0 = await cur0.next()
        assert.equal(s0.done, false, `${mName}: [ePay].flat(0) delivers ePay as ordinary payload`)
        assert.equal(await lookupPath(s0.value, [], op(`ls0-${mName}`)), ePay)

        const fd1 = new Chain(run(pe, [], "flat", [1], op(`fd1-${mName}`), {}), op(`cfd1-${mName}`), mode)
        const cur1 = iterate(fd1, [], op(`cur1-${mName}`))
        let err1
        try { await cur1.next() } catch (e) { err1 = e }
        assert.equal(err1, ePay, `${mName}: [ePay].flat(1) rejects cursor with ePay (structural/root)`)
    }
    assert.equal(fatals.length, 0)
})

// D1b: Check Sequential [StructErr(E1), "A"].flat(failedDepth(E2)) and .flat(never) specifically!
await test("D1b Sequential [StructErr(E1), A].flat(0 / 1 / failedDepth / never) slot-0 behavior", async () => {
    const { op, fatals } = makeCtx("d1b")
    const e1 = new Error("E1"), e2 = new Error("E2")
    const base = new Chain(["x"], op("b"), CHAIN_MODE.Sequential)
    run(base, [], "fill", ["_", 0, rejected(e1)], op("f"), { mutationScopeDepth: 0 })
    run(base, [], "push", ["A"], op("p"), { mutationScopeDepth: 0 })

    const f0 = new Chain(run(base, [], "flat", [0], op("f0"), {}), op("c0"), CHAIN_MODE.Sequential)
    const f1 = new Chain(run(base, [], "flat", [1], op("f1"), {}), op("c1"), CHAIN_MODE.Sequential)
    const fBad = new Chain(run(base, [], "flat", [rejected(e2)], op("fb"), {}), op("cb"), CHAIN_MODE.Sequential)
    const pNever = new OrderedThenable()
    const fNev = new Chain(run(base, [], "flat", [pNever], op("fn"), {}), op("cn"), CHAIN_MODE.Sequential)

    const f0_0 = await lookupPath(f0, [0], op("f00")), f0_1_ip = await isPoisoned(f0, [1], op("f01"))
    const f1_0 = await lookupPath(f1, [0], op("f10")), f1_1_ip = await isPoisoned(f1, [1], op("f11"))
    const fb_0 = await lookupPath(fBad, [0], op("fb0")), fb_1_ip = await isPoisoned(fBad, [1], op("fb1"))
    const fn_0 = probe(lookupPath(fNev, [0], op("fn0")))
    await flush()
    console.log("  [D1b]", {
        d0: { s0: f0_0?.cause?.message, s1Flagged: f0_1_ip },
        d1: { s0: f1_0?.cause?.message, s1Flagged: f1_1_ip },
        failedDepth: { s0: fb_0?.cause?.message, s1Flagged: fb_1_ip },
        neverDepth_s0: fn_0.settled ? fn_0.value?.cause?.message : "PENDING",
    })
    assert.equal(f0_0.cause, e1)
    assert.equal(f0_1_ip, false)
    assert.equal(f1_0.cause, e1)
    assert.equal(f1_1_ip, true)
    assert.equal(fatals.length, 0)
})

// D2: with() edge cases (shallow isPoisoned vs deep hasError, negative index on pending splice + reject, fractional/NaN/Infinity/Symbol)
await test("D2 with(): shallow vs deep with rejected replacement, negative index on pending splice, numeric coercion", async () => {
    const { op, fatals } = makeCtx("d2")
    const pIdx = new OrderedThenable()
    const eVal = new Error("val-boom")
    const a = new Chain(["A", "B"], op("a"), CHAIN_MODE.Unordered)
    const w = new Chain(run(a, [], "with", [pIdx, rejected(eVal)], op("w"), {}), op("wc"), CHAIN_MODE.Unordered)
    const he = probe(hasError(w, [], op("he")))
    const ip = probe(isPoisoned(w, [], op("ip")))
    await flush()
    assert.equal(he.settled && he.value === true, true, "hasError=true immediately when with replacement is rejected")
    assert.equal(ip.settled, false, "shallow isPoisoned MUST wait for pIdx (could be valid 0 -> root healthy, or 99 -> root poison)")
    pIdx.resolve(0)
    await flush()
    assert.equal(ip.value, false, "valid pIdx=0 leaves root healthy")

    // Fractional / NaN / undefined / Infinity / -Infinity / Symbol
    const n = new Chain(["a", "b"], op("n"), CHAIN_MODE.Complete)
    assert.deepEqual(await exportValue(new Chain(run(n, [], "with", [1.9, "X"], op("w1"), {}), op("c1"), CHAIN_MODE.Complete), [], op("e1")), ["a", "X"])
    assert.deepEqual(await exportValue(new Chain(run(n, [], "with", [-1.9, "X"], op("w2"), {}), op("c2"), CHAIN_MODE.Complete), [], op("e2")), ["a", "X"])
    assert.deepEqual(await exportValue(new Chain(run(n, [], "with", [NaN, "X"], op("w3"), {}), op("c3"), CHAIN_MODE.Complete), [], op("e3")), ["X", "b"])
    assert.deepEqual(await exportValue(new Chain(run(n, [], "with", [undefined, "X"], op("w4"), {}), op("c4"), CHAIN_MODE.Complete), [], op("e4")), ["X", "b"])
    assert.equal(isPoisonError(await run(n, [], "with", [Infinity, "X"], op("w5"), {})), true)
    assert.equal(isPoisonError(await run(n, [], "with", [-Infinity, "X"], op("w6"), {})), true)
    const symW = await run(n, [], "with", [Symbol("i"), "X"], op("w7"), {})
    assert.equal(isPoisonError(symW) && symW.kind === ERROR_KIND.ScalarConversionFailed, true)
    const emSymW = await run(new Chain([], op("em"), CHAIN_MODE.Complete), [], "with", [Symbol("i"), "X"], op("w8"), {})
    assert.equal(isPoisonError(emSymW) && emSymW.kind === ERROR_KIND.InvalidArrayOperation, true)

    // Negative index -1 on pending splice(2, pDel) -> valid immediately (min=2 >= 1)!
    for (const outcome of [0, 1, "reject"]) {
        const pDel = new OrderedThenable()
        const s = new Chain(["A", "B", "C"], op(`s-${outcome}`), CHAIN_MODE.Unordered)
        run(s, [], "splice", [2, pDel], op(`sp-${outcome}`), { mutationScopeDepth: 0 })
        const wn = new Chain(run(s, [], "with", [-1, "Z"], op(`wn-${outcome}`), {}), op(`wnc-${outcome}`), CHAIN_MODE.Unordered)
        const r0 = probe(lookupPath(wn, [0], op(`r0-${outcome}`)))
        const rLast = probe(run(wn, [], "at", [-1], op(`rl-${outcome}`), {}))
        await flush()
        assert.equal(r0.settled && r0.value === "A", true, `outcome=${outcome}: index 0 ready while pDel pending`)
        assert.equal(rLast.settled && rLast.value === "Z", true, `outcome=${outcome}: at(-1) is Z while pDel pending`)
        if (outcome === "reject") pDel.reject(new Error("d-fail"))
        else pDel.resolve(outcome)
        await flush()
        if (outcome === 0) assert.deepEqual(await exportValue(wn, [], op("e0")), ["A", "B", "Z"])
        else if (outcome === 1) assert.deepEqual(await exportValue(wn, [], op("e1")), ["A", "Z"])
        else {
            // pDel rejected -> s is ["A", "B", StructErr] -> with(-1, "Z") OVERWRITES index 2 (StructErr) with "Z"!
            // WAIT A SECOND!! CHECK THIS! Does ["A", "B", StructErr].with(-1, "Z") become HEALTHY ["A", "B", "Z"]?!
            const expRej = await exportValue(wn, [], op("er"))
            assert.deepEqual(expRej, ["A", "B", "Z"], "with(-1, 'Z') overwrites failed slot 2 -> healthy ['A','B','Z']!")
        }
    }
    assert.equal(fatals.length, 0)
})

// D3: copyWithin & fill & slice conditional empty-range irrelevance + all-hole copyWithin
await test("D3 copyWithin all-hole no-op, conditional empty-range irrelevance on fill/slice/copyWithin", async () => {
    const { op, fatals } = makeCtx("d3")
    // All-hole copyWithin with failed end across ALL 3 modes -> no-op, NO poison, preserves identity!
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const h = new Chain(importValue(new Array(3), op(`ih-${mName}`)), op(`h-${mName}`), mode)
        const hSnap = capturePath(h, [], op(`hs-${mName}`))
        const res = await run(h, [], "copyWithin", [0, 1, rejected(new Error("ign-hole"))], op(`cw-${mName}`), { mutationScopeDepth: 0 })
        assert.equal(isPoisonError(res), false, `${mName}: all-hole copyWithin(0,1,rejected) must NOT fail`)
        assert.equal(await hasError(h, [], op(`he-${mName}`)), false)
        assert.equal(await sameIdentity(hSnap, h, op, `cw-h-${mName}`), true, `${mName}: all-hole copyWithin preserves identity`)
    }

    // Pending length [1, 3] + copyWithin!(2, rejected, 3): when pDel->2 (length 1), target 2 >= 1 -> no-op, NO poison!
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Unordered", CHAIN_MODE.Unordered]]) {
        const pDel = new OrderedThenable()
        const src = new Chain(["A", "B", "C"], op(`sc-${mName}`), CHAIN_MODE.Unordered)
        run(src, [], "splice", [1, pDel], op(`spc-${mName}`), { mutationScopeDepth: 0 })
        const c = capturePath(src, [], op(`cc-${mName}`), mode)
        const cSnap = capturePath(c, [], op(`ccs-${mName}`))
        const res = probe(run(c, [], "copyWithin", [2, rejected(new Error("ign-t")), 3], op(`cwc-${mName}`), { mutationScopeDepth: 0 }))
        pDel.resolve(2)
        await flush()
        assert.equal(isPoisonError(res.value), false, `${mName}: copyWithin(2, rejected, 3) on length->1 must succeed`)
        assert.deepEqual(await exportValue(c, [], op(`ec-${mName}`)), ["A"])
        assert.equal(await sameIdentity(cSnap, c, op, `cwc-id-${mName}`), true)
    }

    // fill(rejected, pStart->0, pEnd->0) -> empty -> no poison!
    // fill("X", rejected, pEnd->0) -> empty -> no poison!
    // slice(rejected, pEnd->0) -> empty [] -> no poison!
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const pS = new OrderedThenable(), pE = new OrderedThenable()
        const f1 = new Chain(["A", "B"], op(`f1-${mName}`), mode)
        const r1 = probe(run(f1, [], "fill", [rejected(new Error("fp")), pS, pE], op(`rf1-${mName}`), { mutationScopeDepth: 0 }))
        const f2 = new Chain(["A", "B"], op(`f2-${mName}`), mode)
        const r2 = probe(run(f2, [], "fill", ["X", rejected(new Error("fs")), pE], op(`rf2-${mName}`), { mutationScopeDepth: 0 }))
        const sl = new Chain(["A", "B"], op(`sl-${mName}`), mode)
        const slRes = new Chain(run(sl, [], "slice", [rejected(new Error("ss")), pE], op(`rsl-${mName}`), {}), op(`slc-${mName}`), mode)
        pS.resolve(0); pE.resolve(0)
        await flush()
        assert.equal(isPoisonError(r1.value), false, `${mName}: fill(rejected, 0, 0) no poison`)
        assert.equal(isPoisonError(r2.value), false, `${mName}: fill(X, rejected, 0) no poison`)
        assert.deepEqual(await exportValue(slRes, [], op(`esl-${mName}`)), [], `${mName}: slice(rejected, 0) -> []`)
    }
    assert.equal(fatals.length, 0)
})

// D4: splice & toSpliced edge cases (rejected start + pending count->0, never start + count->0, pending start->end + rejected count, omitted vs undefined)
await test("D4 splice/toSpliced conditional irrelevance + omitted vs undefined + sparse vs dense", async () => {
    const { op, fatals } = makeCtx("d4")
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        // splice(rejected, pCount->0) -> no poison!
        const pC = new OrderedThenable()
        const a = new Chain(["A", "B"], op(`a-${mName}`), mode)
        const ra = probe(run(a, [], "splice", [rejected(new Error("s")), pC], op(`spa-${mName}`), { mutationScopeDepth: 0 }))
        // splice(pNever, pCount->0) -> resolves without waiting on pNever!
        const pNever = new OrderedThenable()
        const b = new Chain(["A", "B"], op(`b-${mName}`), mode)
        const rb = probe(run(b, [], "splice", [pNever, pC], op(`spb-${mName}`), { mutationScopeDepth: 0 }))
        pC.resolve(0)
        await flush()
        assert.equal(isPoisonError(ra.value), false, `${mName}: splice(rejected, pCount->0) succeeds`)
        assert.equal(rb.settled && !isPoisonError(rb.value), true, `${mName}: splice(pNever, pCount->0) finishes without pNever`)

        // splice(pStart->2, rejected) on length 2 -> count irrelevant -> succeeds!
        const pS = new OrderedThenable()
        const c = new Chain(["A", "B"], op(`c-${mName}`), mode)
        const rc = probe(run(c, [], "splice", [pS, rejected(new Error("c"))], op(`spc-${mName}`), { mutationScopeDepth: 0 }))
        pS.resolve(2)
        await flush()
        assert.equal(isPoisonError(rc.value), false, `${mName}: splice(pStart->2, rejected) succeeds`)
    }

    // Omitted vs explicit undefined vs pending undefined deleteCount + 0-arg splice identity
    const x1 = new Chain(["A", "B"], op("x1"), CHAIN_MODE.Complete)
    await run(x1, [], "splice", [0], op("s-omit"), { mutationScopeDepth: 0 })
    assert.deepEqual(await exportValue(x1, [], op("ex1")), [])

    const x2 = new Chain(["A", "B"], op("x2"), CHAIN_MODE.Complete)
    await run(x2, [], "splice", [0, undefined], op("s-undef"), { mutationScopeDepth: 0 })
    assert.deepEqual(await exportValue(x2, [], op("ex2")), ["A", "B"])

    const x3 = new Chain(["A", "B"], op("x3"), CHAIN_MODE.Complete)
    await run(x3, [], "splice", [0, Promise.resolve(undefined)], op("s-pundef"), { mutationScopeDepth: 0 })
    assert.deepEqual(await exportValue(x3, [], op("ex3")), ["A", "B"])

    const x4 = new Chain(["A", "B"], op("x4"), CHAIN_MODE.Complete)
    const x4Snap = capturePath(x4, [], op("x4s"))
    await run(x4, [], "splice", [], op("s-0arg"), { mutationScopeDepth: 0 })
    assert.equal(await sameIdentity(x4Snap, x4, op, "s0arg-id"), false, "0-arg splice! prescribes length write and advances identity")

    // Sparse observational splice vs dense toSpliced
    const sp = new Array(3); sp[0] = "A"; sp[2] = "C"
    const sChain = new Chain(importValue(sp, op("isp")), op("sc"), CHAIN_MODE.Complete)
    const obsSp = await exportValue(new Chain(run(sChain, [], "splice", [0, 1], op("osp"), {}), op("ospc"), CHAIN_MODE.Complete), [], op("eosp"))
    const tsSp = await exportValue(new Chain(run(sChain, [], "toSpliced", [0, 1], op("tsp"), {}), op("tspc"), CHAIN_MODE.Complete), [], op("etsp"))
    assert.equal(0 in obsSp, false, "observational splice preserves hole")
    assert.equal(0 in tsSp && tsSp[0] === undefined, true, "toSpliced densifies hole")
    assert.equal(fatals.length, 0)
})

// D5: sort / toSorted edge cases (stability, native equivalence, flagged hole with pending cause, [pE, pUndef], singleton vs all-hole identity)
await test("D5 sort/toSorted: stability, native match, flaggedHole pending cause, [pE,pUndef], singleton identity", async () => {
    const { op, fatals } = makeCtx("d5")
    // Stability with custom comparator
    const items = [{ k: 1, id: "a" }, { k: 2, id: "b" }, { k: 1, id: "c" }, { k: 2, id: "d" }]
    const st = new Chain(importValue(items, op("ist")), op("st"), CHAIN_MODE.Complete)
    const stRes = await exportValue(new Chain(run(st, [], "toSorted", [(a, b) => a.k - b.k], op("sts"), {}), op("stc"), CHAIN_MODE.Complete), [], op("est"))
    assert.deepEqual(stRes.map(x => x.id), ["a", "c", "b", "d"])

    // Default sort stability on equal-key records
    const eqRecs = new Chain([{ a: 1 }, { a: 2 }], op("eqr"), CHAIN_MODE.Complete)
    assert.deepEqual(await exportValue(new Chain(run(eqRecs, [], "toSorted", [], op("eqrs"), {}), op("eqrc"), CHAIN_MODE.Complete), [], op("eeqr")), [{ a: 1 }, { a: 2 }])

    // Native equivalence on mixed primitives + undefined + hole
    const mixed = [10, 2, 1, undefined, , null, "10", true]
    const nativeSorted = mixed.slice().sort()
    const mChain = new Chain(importValue(mixed, op("im")), op("mc"), CHAIN_MODE.Complete)
    const mRes = await exportValue(new Chain(run(mChain, [], "sort", [], op("ms"), {}), op("mrc"), CHAIN_MODE.Complete), [], op("em"))
    assert.equal(mRes.length, nativeSorted.length)
    for (let i = 0; i < nativeSorted.length; i++) {
        assert.equal(i in mRes, i in nativeSorted, `index ${i} presence mismatch`)
        assert.equal(mRes[i], nativeSorted[i], `index ${i} value mismatch`)
    }

    // [flaggedHole(pCause), "B", "A"].sort() completes WITHOUT awaiting pCause!
    const pCause = new OrderedThenable()
    const fhRaw = new Array(3); fhRaw[1] = "B"; fhRaw[2] = "A"
    const fhArr = new Chain(importValue(fhRaw, op("ifha")), op("fha"), CHAIN_MODE.Unordered)
    poisonPath(fhArr, [0], pCause, op("pfha"))
    const sortedFh = new Chain(run(fhArr, [], "sort", [], op("sfha"), {}), op("sfhaC"), CHAIN_MODE.Unordered)
    const s0 = probe(lookupPath(sortedFh, [0], op("sf0")))
    const s1 = probe(lookupPath(sortedFh, [1], op("sf1")))
    const s2ip = probe(isPoisoned(sortedFh, [2], op("sf2ip")))
    await flush()
    assert.equal(s0.settled && s0.value === "A", true, "sort moves A to 0 without awaiting flagged hole cause")
    assert.equal(s1.settled && s1.value === "B", true, "sort moves B to 1 without awaiting flagged hole cause")
    assert.equal(s2ip.settled && s2ip.value === true, true, "flagged hole moves to 2 with pending cause")

    // [pE, pUndef].sort(cmp) -> comparison-free when pUndef->undefined, comparator NOT called!
    let cmpCalls = 0
    const pE = new OrderedThenable(), pU = new OrderedThenable()
    const ce = new Chain([pE, pU], op("ce"), CHAIN_MODE.Complete)
    const ceRes = new Chain(run(ce, [], "toSorted", [() => { cmpCalls++; return 0 }], op("ces"), {}), op("cec"), CHAIN_MODE.Complete)
    const errE = new Error("e-only")
    pE.reject(errE)
    pU.resolve(undefined)
    await flush()
    assert.equal(cmpCalls, 0, "comparison-free [pE, pUndef] must NOT invoke comparator")
    assert.equal(await isPoisoned(ceRes, [], op("ce-ip")), false, "root is healthy Array [E, undefined]")
    assert.equal((await lookupPath(ceRes, [0], op("ce0"))).cause, errE)
    assert.equal(await lookupPath(ceRes, [1], op("ce1")), undefined)

    // Singleton sort! advances identity; empty & all-hole sort! preserve identity!
    const sg1 = new Chain([7], op("sg1"), CHAIN_MODE.Complete)
    const sg1Snap = capturePath(sg1, [], op("sg1s"))
    await run(sg1, [], "sort", [], op("sg1-s"), { mutationScopeDepth: 0 })
    assert.equal(await sameIdentity(sg1Snap, sg1, op, "sort-sg1"), false, "present singleton sort! advances identity")

    const sH = new Chain(importValue(new Array(2), op("isH")), op("sH"), CHAIN_MODE.Complete)
    const sHSnap = capturePath(sH, [], op("sHs"))
    await run(sH, [], "sort", [], op("sH-s"), { mutationScopeDepth: 0 })
    assert.equal(await sameIdentity(sHSnap, sH, op, "sort-sH"), true, "all-hole sort! preserves identity")
    assert.equal(fatals.length, 0)
})

// D6: Search + Join + Complete empty iteration + Read-only enter edge cases
await test("D6 search negative/hole/pending-bound, join undefined sep/array sep, Complete empty iteration, read-only enter", async () => {
    const { op, fatals } = makeCtx("d6")
    // All-hole search
    const holes = new Chain(importValue(new Array(3), op("ih")), op("h"), CHAIN_MODE.Complete)
    assert.equal(await run(holes, [], "indexOf", [undefined], op("hio"), {}), -1)
    assert.equal(await run(holes, [], "lastIndexOf", [undefined], op("hlio"), {}), -1)
    assert.equal(await run(holes, [], "includes", [undefined], op("hinc"), {}), true)

    // Pending-length ["X","X","X"].splice(2, pDel) -> includes("X", -10) true immediately!
    const pDel = new OrderedThenable()
    const pl = new Chain(["X", "X", "X"], op("pl"), CHAIN_MODE.Unordered)
    run(pl, [], "splice", [2, pDel], op("plsp"), { mutationScopeDepth: 0 })
    const incNeg = probe(run(pl, [], "includes", ["X", -10], op("inc-neg"), {}))
    await flush()
    assert.equal(incNeg.settled && incNeg.value === true, true, "includes('X', -10) on min=2 max=3 proves true while pDel pending")

    // join with pending undefined separator -> default ",", Array separator -> "a-,+b"
    const ab = new Chain(["a", "b"], op("ab"), CHAIN_MODE.Complete)
    assert.equal(await run(ab, [], "join", [Promise.resolve(undefined)], op("ju"), {}), "a,b")
    assert.equal(await run(ab, [], "join", [["-", "+"]], op("ja"), {}), "a-,+b")
    assert.equal(await run(holes, [], "join", [""], op("jh0"), {}), "")
    assert.equal(await run(holes, [], "join", [","], op("jh1"), {}), ",,")

    // Complete mode empty exhaustion behind pending splice MUST wait!
    const pEmpty = new OrderedThenable()
    const ce = new Chain(["A"], op("ce"), CHAIN_MODE.Complete)
    run(ce, [], "splice", [0, pEmpty], op("cesp"), { mutationScopeDepth: 0 })
    const curE = iterate(ce, [], op("curE"))
    const stepE = probe(curE.next())
    await flush()
    assert.equal(stepE.settled, false, "Complete cursor waits before empty exhaustion")
    pEmpty.resolve(1)
    await flush()
    assert.equal(stepE.status === "fulfilled" && stepE.value.done === true, true)

    // Read-only enter: rejects mutation (as FatalError on its own execution), preserves captured snapshot against later parent write!
    const ro = new Chain(["ORIG"], op("ro"), CHAIN_MODE.Complete)
    const gate = new OrderedThenable()
    let sawInRo
    const roDone = enter(ro, [], op("ent-ro"), false, async entered => {
        await gate
        sawInRo = await lookupPath(entered, [0], op("ro-0"))
    })
    assignPath(ro, [0], "AFTER", op("ro-after"))
    gate.resolve()
    await roDone
    assert.equal(sawInRo, "ORIG", "read-only enter sees pre-mutation snapshot")
    assert.equal(await lookupPath(ro, [0], op("ro-now")), "AFTER")
    assert.equal(fatals.length, 0)

    // Separate execution to verify mutating inside read-only enter raises FatalError
    const { op: opRo, fatals: fatalsRo } = makeCtx("d6-ro")
    const ro2 = new Chain(["ORIG"], opRo("ro2"), CHAIN_MODE.Complete)
    let mutFailed = false
    try {
        await enter(ro2, [], opRo("ent-ro2"), false, entered => {
            try { run(entered, [], "push", ["NO"], opRo("ro2-pu"), { mutationScopeDepth: 0 }) }
            catch { mutFailed = true }
        })
    } catch { mutFailed = true }
    assert.equal(mutFailed && fatalsRo.length === 1, true, "mutating inside read-only enter raises FatalError")
})

const failed = results.filter(r => !r.pass)
console.log(`\nDark Corners Summary: ${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
