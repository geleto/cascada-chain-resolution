import assert from "node:assert/strict"
import {
    Chain, CHAIN_MODE,
    Execution,
    run, lookupPath, export as exportPath, capturePath, poisonPath, repairPath,
    hasError, isPoisoned, getErrors,
    isPoisonError, iterate,
} from "../../checkouts/gemini/src/index.js"
import { OrderedThenable } from "../../checkouts/gemini/test/ordered-thenable.js"

function makeCtx(tag) {
    const fatals = []
    const execution = new Execution(err => fatals.push(err))
    const op = (name) => ({ execution, source: `${tag}:${name}` })
    return { execution, op, fatals }
}
const flush = () => new Promise(r => setImmediate(r)).then(() => new Promise(r => setImmediate(r)))
function probe(v) {
    const s = { settled: false, status: "pending", value: undefined }
    if (!v || typeof v.then !== "function") { s.settled = true; s.status = "fulfilled"; s.value = v; return s }
    v.then(x => { s.settled = true; s.status = "fulfilled"; s.value = x },
        e => { s.settled = true; s.status = "rejected"; s.value = e })
    return s
}
const rejected = e => { const p = Promise.reject(e); p.catch(() => {}); return p }
const fmtErrs = e => !e ? [] : (e.errors ?? [e]).map(x => x.cause?.message ?? x.kind)
const fmt = x => isPoisonError(x) ? `Poison(${x.cause?.message ?? x.kind})` : x

// A: sort/toSorted on [StructErr(E1)], [StructErr(E1), undefined], [StructErr(E1), "A"] with invalid/never comparator
{
    const { op, fatals } = makeCtx("sort-se")
    const e1 = new Error("E1-se")
    const base = new Chain([], op("b"), CHAIN_MODE.Unordered)
    const se1 = new Chain(run(base, [], "concat", [rejected(e1)], op("c1"), {}), op("c1C"), CHAIN_MODE.Unordered)
    const se1u = new Chain(run(se1, [], "concat", [[undefined]], op("c2"), {}), op("c2C"), CHAIN_MODE.Unordered)
    const se1a = new Chain(run(se1, [], "concat", [["A"]], op("c3"), {}), op("c3C"), CHAIN_MODE.Unordered)

    // 1-defined [StructErr(E1)] and [StructErr(E1), undefined]: comparison-free -> ignores comparator 42 & never!
    const r1 = new Chain(run(se1, [], "toSorted", [42], op("s1"), {}), op("s1C"), CHAIN_MODE.Unordered)
    const r1n = new Chain(run(se1, [], "toSorted", [new OrderedThenable()], op("s1n"), {}), op("s1nC"), CHAIN_MODE.Unordered)
    const r1u = new Chain(run(se1u, [], "toSorted", [42], op("s1u"), {}), op("s1uC"), CHAIN_MODE.Unordered)
    // 2-defined [StructErr(E1), "A"]: comparator IS required -> 42 gives NotAFunction, default fails with E1!
    const r2_42 = new Chain(run(se1a, [], "toSorted", [42], op("s2_42"), {}), op("s2_42C"), CHAIN_MODE.Unordered)
    const r2_def = new Chain(run(se1a, [], "toSorted", [], op("s2_def"), {}), op("s2_defC"), CHAIN_MODE.Unordered)
    await flush()
    console.log("[A sort on StructErr]", {
        r1_rootPoison: await isPoisoned(r1, [], op("p1")),
        r1_slot0: fmt(await lookupPath(r1, [0], op("l1"))),
        r1n_slot0: fmt(await lookupPath(r1n, [0], op("l1n"))),
        r1u_slot0: fmt(await lookupPath(r1u, [0], op("l1u"))),
        r1u_slot1: await lookupPath(r1u, [1], op("l1u1")),
        r2_42_root: fmtErrs(await getErrors(r2_42, [], op("ge2_42"))),
        r2_def_root: fmtErrs(await getErrors(r2_def, [], op("ge2_def"))),
    })
    assert.equal(fatals.length, 0)
}

// B: [payloadError(E1)].flat(never) -> hasError in all 3 modes
{
    const { op, fatals } = makeCtx("flat-pe-never")
    const e1 = new Error("E1-pe")
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const a = new Chain([rejected(e1)], op(`a-${mName}`), mode)
        const f = new Chain(run(a, [], "flat", [new OrderedThenable()], op(`f-${mName}`), {}), op(`fC-${mName}`), mode)
        const he = probe(hasError(f, [], op(`he-${mName}`)))
        await flush()
        console.log(`[B [payloadErr].flat(never) ${mName}]`, { hasError: he.settled ? he.value : "PENDING" })
    }
    assert.equal(fatals.length, 0)
}

// C: Imported real JS cycle c = [c, "X"] with flat(2), flat(Infinity), and cycle containing flaggedHole
{
    const { op, fatals } = makeCtx("flat-real-cycle")
    const raw = []; raw[0] = raw; raw[1] = "X"
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const c = new Chain(raw, op(`c-${mName}`), mode)
        const f2 = new Chain(run(c, [], "flat", [2], op(`f2-${mName}`), {}), op(`f2C-${mName}`), mode)
        const fInf = new Chain(run(c, [], "flat", [Infinity], op(`fi-${mName}`), {}), op(`fiC-${mName}`), mode)
        await flush()
        const len2 = await lookupPath(f2, ["length"], op(`l2-${mName}`))
        const rootInfPoison = await isPoisoned(fInf, [], op(`pi-${mName}`))
        let infSlots = null
        if (!rootInfPoison) {
            const lenI = await lookupPath(fInf, ["length"], op(`li-${mName}`))
            infSlots = []
            for (let i = 0; i < lenI; i++) infSlots.push(fmt(await lookupPath(fInf, [i], op(`si-${mName}-${i}`))))
        }
        console.log(`[C real cycle c=[c,"X"] ${mName}]`, { len2, rootInfPoison, infSlots })
    }
    assert.equal(fatals.length, 0)
}

// D: NaN / -0 / Infinity / -Infinity on slice, fill, copyWithin, splice, toSpliced, at, with, indexOf, lastIndexOf, includes, flat
{
    const { op, fatals } = makeCtx("special-nums")
    const a = new Chain(["a", "b", "c"], op("a"), CHAIN_MODE.Complete)
    assert.deepEqual(await exportPath(new Chain(run(a, [], "slice", [NaN, Infinity], op("sl1"), {}), op("sl1c"), CHAIN_MODE.Complete), [], op("esl1")), ["a", "b", "c"])
    assert.deepEqual(await exportPath(new Chain(run(a, [], "slice", [-Infinity, -0], op("sl2"), {}), op("sl2c"), CHAIN_MODE.Complete), [], op("esl2")), [])
    assert.deepEqual(await exportPath(new Chain(run(a, [], "fill", ["Z", NaN, Infinity], op("fl1"), {}), op("fl1c"), CHAIN_MODE.Complete), [], op("efl1")), ["Z", "Z", "Z"])
    assert.deepEqual(await exportPath(new Chain(run(a, [], "copyWithin", [NaN, 1, Infinity], op("cw1"), {}), op("cw1c"), CHAIN_MODE.Complete), [], op("ecw1")), ["b", "c", "c"])
    assert.deepEqual(await exportPath(new Chain(run(a, [], "toSpliced", [NaN, NaN, "X"], op("ts1"), {}), op("ts1c"), CHAIN_MODE.Complete), [], op("ets1")), ["X", "a", "b", "c"])
    assert.equal(await run(a, [], "at", [NaN], op("at1"), {}), "a")
    assert.equal(await run(a, [], "at", [-0], op("at2"), {}), "a")
    assert.equal(await run(a, [], "at", [Infinity], op("at3"), {}), undefined)
    assert.equal(await run(a, [], "at", [-Infinity], op("at4"), {}), undefined)
    assert.deepEqual(await exportPath(new Chain(run(a, [], "with", [NaN, "Q"], op("w1"), {}), op("w1c"), CHAIN_MODE.Complete), [], op("ew1")), ["Q", "b", "c"])
    assert.equal(isPoisonError(await run(a, [], "with", [Infinity, "Q"], op("w2"), {})), true)
    assert.equal(isPoisonError(await run(a, [], "with", [-Infinity, "Q"], op("w3"), {})), true)
    assert.equal(await run(a, [], "indexOf", ["a", -Infinity], op("io1"), {}), 0)
    assert.equal(await run(a, [], "indexOf", ["a", NaN], op("io2"), {}), 0)
    assert.equal(await run(a, [], "lastIndexOf", ["c", Infinity], op("lio1"), {}), 2)
    assert.equal(await run(a, [], "lastIndexOf", ["c", -Infinity], op("lio2"), {}), -1)
    assert.equal(await run(a, [], "lastIndexOf", ["a", NaN], op("lio3"), {}), 0)
    assert.equal(await run(a, [], "includes", ["a", -Infinity], op("inc1"), {}), true)
    assert.equal(await run(a, [], "includes", ["a", Infinity], op("inc2"), {}), false)
    assert.deepEqual(await exportPath(new Chain(run(new Chain([[1]], op("fn"), CHAIN_MODE.Complete), [], "flat", [NaN], op("fln"), {}), op("flnc"), CHAIN_MODE.Complete), [], op("efln")), [[1]])
    assert.deepEqual(await exportPath(new Chain(run(new Chain([[1]], op("fn2"), CHAIN_MODE.Complete), [], "flat", [-5], op("fln2"), {}), op("flnc2"), CHAIN_MODE.Complete), [], op("efln2")), [[1]])
    console.log("[D special numbers] PASS")
    assert.equal(fatals.length, 0)
}

// E: Concurrent iterate.next() + return() mid-flight in Sequential & Unordered & Complete
{
    const { op, fatals } = makeCtx("iter-close")
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const pDel = new OrderedThenable()
        const a = new Chain(["A", "B", "C"], op(`a-${mName}`), mode)
        run(a, [], "splice", [0, pDel], op(`sp-${mName}`), { mutationScopeDepth: 0 })
        const cur = iterate(a, [], op(`it-${mName}`))
        const s1 = probe(cur.next())
        const ret = await cur.return()
        assert.deepEqual(ret, { done: true })
        pDel.resolve(1)
        await flush()
        const s2 = await cur.next()
        assert.deepEqual(s2, { done: true })
        console.log(`[E iter return mid-flight ${mName}]`, { s1_status: s1.status, s1_done: s1.value?.done, s2_done: s2.done })
    }
    assert.equal(fatals.length, 0)
}
