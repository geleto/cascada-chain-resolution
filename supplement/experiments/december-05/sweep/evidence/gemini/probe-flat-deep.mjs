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

// 1. Check line 418 of array-flat-stream.js: open sequence of scalars + hostile/throwing thenable depth
{
    const { op, fatals } = makeCtx("flat-open-depth")
    let thenReadsReady = 0, thenReadsOpen = 0
    const badThenReady = { get then() { thenReadsReady++; throw new Error("then-boom-ready") } }
    const badThenOpen = { get then() { thenReadsOpen++; throw new Error("then-boom-open") } }

    // Ready ["A", "B"].flat(badThenReady)
    const rArr = new Chain(["A", "B"], op("r"), CHAIN_MODE.Unordered)
    const rFlat = new Chain(run(rArr, [], "flat", [badThenReady], op("rf"), {}), op("rfc"), CHAIN_MODE.Unordered)
    const rOut = await exportPath(rFlat, [], op("erf"))

    // Open ["A", "B"].splice(0, pDel->0).flat(badThenOpen)
    const pDel = new OrderedThenable()
    const oArr = new Chain(["A", "B"], op("o"), CHAIN_MODE.Unordered)
    run(oArr, [], "splice", [0, pDel], op("osp"), { mutationScopeDepth: 0 })
    const oFlat = new Chain(run(oArr, [], "flat", [badThenOpen], op("of"), {}), op("ofc"), CHAIN_MODE.Unordered)
    const thenBeforeSettle = thenReadsOpen
    pDel.resolve(0)
    await flush()
    const oOut = await exportPath(oFlat, [], op("eof"))
    console.log("[1 open-seq scalar flat(badThen)]", {
        rOut, oOut, thenReadsReady, thenBeforeSettle, thenReadsOpen, fatals: fatals.length
    })
}

// 2. Check [StructErr(E1), "A"].flat(d) in Sequential vs Unordered vs Complete!
{
    const { op, fatals } = makeCtx("flat-se-sibling")
    const e1 = new Error("E1-struct"), e2 = new Error("E2-depth")
    for (const [mName, mode] of [["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered], ["Complete", CHAIN_MODE.Complete]]) {
        const makeSrc = (tag) => {
            const base = new Chain(["X"], op(`b-${mName}-${tag}`), CHAIN_MODE.Unordered)
            const c = new Chain(run(base, [], "concat", [rejected(e1), "A"], op(`cc-${mName}-${tag}`), {}), op(`ccC-${mName}-${tag}`), CHAIN_MODE.Unordered)
            const sl = new Chain(run(c, [], "slice", [1], op(`sl-${mName}-${tag}`), {}), op(`slC-${mName}-${tag}`), CHAIN_MODE.Unordered)
            return capturePath(sl, [], op(`cap-${mName}-${tag}`), mode)
        }
        const f0 = new Chain(run(makeSrc("0"), [], "flat", [0], op(`f0-${mName}`), {}), op(`f0C-${mName}`), mode)
        const f1 = new Chain(run(makeSrc("1"), [], "flat", [1], op(`f1-${mName}`), {}), op(`f1C-${mName}`), mode)
        const fFail = new Chain(run(makeSrc("f"), [], "flat", [rejected(e2)], op(`ff-${mName}`), {}), op(`ffC-${mName}`), mode)
        const fNev = new Chain(run(makeSrc("n"), [], "flat", [new OrderedThenable()], op(`fn-${mName}`), {}), op(`fnC-${mName}`), mode)

        await flush()
        const s0_0 = await lookupPath(f0, [0], op(`l00-${mName}`))
        const s0_1 = await lookupPath(f0, [1], op(`l01-${mName}`))
        const s1_0 = await lookupPath(f1, [0], op(`l10-${mName}`))
        const s1_1 = await lookupPath(f1, [1], op(`l11-${mName}`))
        const sF_0 = await lookupPath(fFail, [0], op(`lf0-${mName}`))
        const sF_1 = await lookupPath(fFail, [1], op(`lf1-${mName}`))
        const sF_errs = await getErrors(fFail, [], op(`ge-${mName}`))
        const pN0 = probe(lookupPath(fNev, [0], op(`ln0-${mName}`)))
        const pN1 = probe(lookupPath(fNev, [1], op(`ln1-${mName}`)))
        await flush()
        const fmt = x => isPoisonError(x) ? `Poison(${x.cause?.message ?? x.kind})` : x
        console.log(`[2 [StructErr(E1), "A"] ${mName}]`, {
            d0: [fmt(s0_0), fmt(s0_1)],
            d1: [fmt(s1_0), fmt(s1_1)],
            dFail: [fmt(sF_0), fmt(sF_1)],
            dFail_getErrors: fmtErrs(sF_errs),
            dNev_slot0: pN0.settled ? fmt(pN0.value) : "PENDING",
            dNev_slot1: pN1.settled ? fmt(pN1.value) : "PENDING",
        })
    }
    assert.equal(fatals.length, 0)
}

// 3. Check finite cycle containing StructErr(E1) in Sequential & Unordered: a = [a, StructErr(E1), "X"]; a.flat(2)
{
    const { op, fatals } = makeCtx("flat-cycle-se")
    const e1 = new Error("E1-cyc")
    for (const [mName, mode] of [["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const base = new Chain([], op(`b-${mName}`), CHAIN_MODE.Unordered)
        const se = new Chain(run(base, [], "concat", [rejected(e1)], op(`cc-${mName}`), {}), op(`ccC-${mName}`), CHAIN_MODE.Unordered)
        const seArr = capturePath(se, [], op(`cap-${mName}`), mode)
        // Build cyclic array a = [a, StructErr(E1), "X"] using unshift! + push!
        // Put seArr into a via concat? No, make a = [seArr[0]] via splice!
        const a = capturePath(se, [], op(`a-${mName}`), mode) // a = [StructErr(E1)]
        run(a, [], "unshift", [a], op(`un-${mName}`), { mutationScopeDepth: 0 })
        run(a, [], "push", ["X"], op(`pu-${mName}`), { mutationScopeDepth: 0 })
        const f = new Chain(run(a, [], "flat", [2], op(`fl-${mName}`), {}), op(`flC-${mName}`), mode)
        await flush()
        // At depth 2 on a = [a, SE, X]:
        // level 0 -> [a, SE, X]
        // level 1 -> [a, SE, X, SE(marker), X] -> level 2 on first a -> [a, SE, X, SE, X, SE, X]
        const len = await lookupPath(f, ["length"], op(`len-${mName}`))
        const slots = []
        for (let i = 0; i < len; i++) {
            const v = await lookupPath(f, [i], op(`sl-${mName}-${i}`))
            slots.push(isPoisonError(v) ? `Poison(${v.cause?.message ?? v.kind})` : typeof v === "object" ? "Arr" : v)
        }
        console.log(`[3 finiteCycle [a, SE, X].flat(2) ${mName}]`, { len, slots })
    }
    assert.equal(fatals.length, 0)
}

// 4. Check ["A", StructErr(E1)].flat(rejected(E2)) in Sequential vs Unordered — including cursor & hasError & getErrors!
{
    const { op, fatals } = makeCtx("flat-trailing-se")
    const e1 = new Error("E1-trail"), e2 = new Error("E2-depth")
    for (const [mName, mode] of [["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const src0 = new Chain(["A"], op(`s0-${mName}`), CHAIN_MODE.Unordered)
        const src1 = new Chain(run(src0, [], "concat", [rejected(e1)], op(`s1-${mName}`), {}), op(`s1C-${mName}`), CHAIN_MODE.Unordered)
        const src = capturePath(src1, [], op(`cap-${mName}`), mode)
        const flFail = new Chain(run(src, [], "flat", [rejected(e2)], op(`ff-${mName}`), {}), op(`ffC-${mName}`), mode)
        const flNev = new Chain(run(src, [], "flat", [new OrderedThenable()], op(`fn-${mName}`), {}), op(`fnC-${mName}`), mode)
        await flush()
        const errsFail = fmtErrs(await getErrors(flFail, [], op(`ge-${mName}`)))
        const pGeNev = probe(getErrors(flNev, [], op(`gen-${mName}`)))
        const pHeNev = probe(hasError(flNev, [], op(`hen-${mName}`)))
        const pL1Nev = probe(lookupPath(flNev, [1], op(`l1n-${mName}`)))
        await flush()
        console.log(`[4 ["A", StructErr(E1)] ${mName}]`, {
            errsFail,
            pHeNev: pHeNev.settled ? pHeNev.value : "PENDING",
            pGeNev: pGeNev.settled ? fmtErrs(pGeNev.value) : "PENDING",
            pL1Nev: pL1Nev.settled ? (isPoisonError(pL1Nev.value) ? `Poison(${pL1Nev.value.cause?.message})` : pL1Nev.value) : "PENDING",
        })
    }
    assert.equal(fatals.length, 0)
}
