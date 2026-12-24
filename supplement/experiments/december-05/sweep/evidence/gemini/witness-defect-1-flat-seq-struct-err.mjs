// Minimal decisive public-API witness for Defect #1:
// Sequential flat() on an existing permanent STRUCTURAL_ERROR slot consumes
// irrelevant depth, overwrites the existing structural Error cause (E1 -> E2),
// and stalls slot/query/export/cursor progress on pending depth.
//
// Source: src/array-flat-stream.js:202,215
//   Line 202 skips depth only for CHAIN_MODE.Unordered, not CHAIN_MODE.Sequential.
//   Line 215 replaces the existing STRUCTURAL_ERROR(E1) with marker(limit) = E2.
//
// Exit code:
//   Prints observed vs expected divergence and exits 1 while the defect is present
//   (exits 0 only if the defect is fixed).

import assert from "node:assert/strict"
import {
    Chain, CHAIN_MODE,
    Execution,
    run, lookupPath, repairPath,
    hasError, getErrors,
    isPoisonError, iterate,
} from "../../checkouts/gemini/src/index.js"
import { OrderedThenable } from "../../checkouts/gemini/test/ordered-thenable.js"

function makeCtx(tag) {
    const fatals = []
    const execution = new Execution(err => fatals.push(err))
    const op = (name) => ({ execution, errorContext: { source: `${tag}:${name}` } })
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
const errSources = e => !e ? [] : (e.errors ?? [e]).map(x => x.cause?.message ?? x.errorContext?.source ?? x.kind)

let defectsObserved = 0

// =========================================================================
// PART 1: ALL-READY (ZERO-PROMISE) PURE-SEQUENTIAL REPRODUCTION + CONTROL
// =========================================================================
{
    const { op, fatals } = makeCtx("p1-all-ready")
    function runMode(mode, label) {
        // Pure single-mode construction: ["A"].splice!(0, Symbol()) -> [StructErr(E1)] synchronously
        const src = new Chain(["A"], op(`${label}-src`), mode)
        run(src, [], "splice", [0, Symbol("E1-count")], op(`${label}-E1-splice`), { mutationScopeDepth: 0 })

        const f0 = new Chain(run(src, [], "flat", [0], op(`${label}-f0`), {}), op(`${label}-f0c`), mode)
        const f1 = new Chain(run(src, [], "flat", [1], op(`${label}-f1`), {}), op(`${label}-f1c`), mode)
        const fInf = new Chain(run(src, [], "flat", [Infinity], op(`${label}-fInf`), {}), op(`${label}-fInfc`), mode)
        const fBad = new Chain(run(src, [], "flat", [Symbol("E2-depth")], op(`${label}-E2-flat`), {}), op(`${label}-fBadc`), mode)

        return {
            d0: lookupPath(f0, [0], op(`${label}-l0`)),
            d1: lookupPath(f1, [0], op(`${label}-l1`)),
            dInf: lookupPath(fInf, [0], op(`${label}-lInf`)),
            dBad: lookupPath(fBad, [0], op(`${label}-lBad`)),
            dBadErrs: getErrors(fBad, [], op(`${label}-geBad`)),
        }
    }

    const seq = runMode(CHAIN_MODE.Sequential, "seq")
    const unord = runMode(CHAIN_MODE.Unordered, "unord")
    await flush()

    const s0 = (await seq.d0).errorContext?.source
    const s1 = (await seq.d1).errorContext?.source
    const sInf = (await seq.dInf).errorContext?.source
    const sBad = (await seq.dBad).errorContext?.source
    const uBad = (await unord.dBad).errorContext?.source

    // Verify all legal depths produce the exact same E1 from splice
    assert.equal(s0, "p1-all-ready:seq-E1-splice")
    assert.equal(s1, "p1-all-ready:seq-E1-splice")
    assert.equal(sInf, "p1-all-ready:seq-E1-splice")
    // Verify opposite control (only mode changed to Unordered) preserves E1
    assert.equal(uBad, "p1-all-ready:unord-E1-splice")

    console.log("[Part 1: All-ready zero-Promise [StructErr(E1)].flat(Symbol())]")
    console.log("  Sequential d=0/1/Inf source :", s0, "/", s1, "/", sInf)
    console.log("  Sequential d=Symbol() source:", sBad, "(EXPECTED: p1-all-ready:seq-E1-splice)")
    console.log("  Unordered  d=Symbol() source:", uBad, "(opposite control: PASS)")
    if (sBad !== "p1-all-ready:seq-E1-splice") defectsObserved++
    assert.equal(fatals.length, 0)
}

// =========================================================================
// PART 2: DELIVERY TIMING MATRIX (sync OrderedThenable, native Promise,
//         deferred forward E1->E2, deferred reverse E2->E1)
// =========================================================================
{
    const { op, fatals } = makeCtx("p2-timing")
    const schedules = [
        ["sync-thenable", () => {
            const p1 = new OrderedThenable(), p2 = new OrderedThenable()
            p1.reject(new Error("E1")); p2.reject(new Error("E2"))
            return { p1, p2, trigger() {} }
        }],
        ["native-promise", () => ({
            p1: rejected(new Error("E1")),
            p2: rejected(new Error("E2")),
            trigger() {},
        })],
        ["deferred-E1-then-E2", () => {
            const p1 = new OrderedThenable(), p2 = new OrderedThenable()
            return { p1, p2, async trigger() { p1.reject(new Error("E1")); await flush(); p2.reject(new Error("E2")) } }
        }],
        ["deferred-E2-then-E1", () => {
            const p1 = new OrderedThenable(), p2 = new OrderedThenable()
            return { p1, p2, async trigger() { p2.reject(new Error("E2")); await flush(); p1.reject(new Error("E1")) } }
        }],
    ]

    console.log("[Part 2: Timing matrix on ['A'].concat(p1).flat(p2)]")
    for (const [name, make] of schedules) {
        const out = {}
        for (const [mName, mode] of [["Seq", CHAIN_MODE.Sequential], ["Unord", CHAIN_MODE.Unordered]]) {
            const { p1, p2, trigger } = make()
            const base = new Chain(["A"], op(`${name}-${mName}-b`), mode)
            const src = new Chain(run(base, [], "concat", [p1], op(`${name}-${mName}-c`), {}), op(`${name}-${mName}-cC`), mode)
            const fl = new Chain(run(src, [], "flat", [p2], op(`${name}-${mName}-f`), {}), op(`${name}-${mName}-fC`), mode)
            await trigger()
            await flush()
            const slot1 = await lookupPath(fl, [1], op(`${name}-${mName}-l1`))
            out[mName] = isPoisonError(slot1) ? slot1.cause?.message : slot1
        }
        console.log(`  ${name.padEnd(20)} Seq=${out.Seq} (EXPECTED: E1) | Unord=${out.Unord} (control)`)
        assert.equal(out.Unord, "E1")
        if (out.Seq !== "E1") defectsObserved++
    }
    assert.equal(fatals.length, 0)
}

// =========================================================================
// PART 3: CAUSAL STALL WITNESS ON PENDING DEPTH (lookup, hasError, getErrors, cursor)
// =========================================================================
{
    const { op, fatals } = makeCtx("p3-stall")
    function setup(mode, label) {
        const pDepth = new OrderedThenable()
        const src = new Chain(["A"], op(`${label}-src`), mode)
        const withSe = new Chain(run(src, [], "concat", [rejected(new Error("E1"))], op(`${label}-c`), {}), op(`${label}-cC`), mode)
        const fl = new Chain(run(withSe, [], "flat", [pDepth], op(`${label}-f`), {}), op(`${label}-fC`), mode)
        const pLookup = probe(lookupPath(fl, [1], op(`${label}-l1`)))
        const pHasErr = probe(hasError(fl, [], op(`${label}-he`)))
        const pGetErr = probe(getErrors(fl, [], op(`${label}-ge`)))
        const cur = iterate(fl, [], op(`${label}-it`))
        return { pDepth, pLookup, pHasErr, pGetErr, cur }
    }

    const seq = setup(CHAIN_MODE.Sequential, "seq")
    const unord = setup(CHAIN_MODE.Unordered, "unord")
    // Pull first item ("A"), then second item (the structural error slot)
    const seqStep0 = await seq.cur.next()
    assert.equal(seqStep0.done, false)
    const seqStep1 = probe(seq.cur.next())
    const unordStep0 = await unord.cur.next()
    const unordStep1 = probe(unord.cur.next())
    await flush()

    console.log("[Part 3: Causal stall on ['A', StructErr(E1)].flat(pendingDepth)]")
    console.log("  Before resolving pDepth:")
    console.log("    Sequential: lookup=", seq.pLookup.settled, "hasError=", seq.pHasErr.settled,
        "getErrors=", seq.pGetErr.settled, "cursorStep1=", seqStep1.settled, "(EXPECTED: all true)")
    console.log("    Unordered : lookup=", unord.pLookup.settled, "hasError=", unord.pHasErr.settled,
        "getErrors=", unord.pGetErr.settled, "cursorStep1=", unordStep1.settled, "(opposite control: all true)")

    assert.equal(unord.pLookup.settled && unord.pLookup.value.cause?.message === "E1", true)
    assert.equal(unord.pHasErr.settled && unord.pHasErr.value === true, true)
    assert.equal(unord.pGetErr.settled && errSources(unord.pGetErr.value)[0] === "E1", true)
    assert.equal(unordStep1.settled, true)

    const stalledBefore = !seq.pLookup.settled && !seq.pHasErr.settled && !seq.pGetErr.settled && !seqStep1.settled
    // Prove causality: resolving pDepth to 0 immediately unblocks ALL FOUR to E1!
    seq.pDepth.resolve(0)
    await flush()
    console.log("  After resolving pDepth -> 0:")
    console.log("    Sequential: lookup=", seq.pLookup.value?.cause?.message, "hasError=", seq.pHasErr.value,
        "getErrors=", errSources(seq.pGetErr.value), "cursorStep1=", seqStep1.status)
    assert.equal(seq.pLookup.value?.cause?.message, "E1")
    assert.equal(seq.pHasErr.value, true)
    assert.equal(errSources(seq.pGetErr.value)[0], "E1")
    if (stalledBefore) defectsObserved++
    assert.equal(fatals.length, 0)
}

// =========================================================================
// PART 4: WITH FOLLOWING SIBLING ([StructErr(E1), "B"] in Sequential mode)
//   Slot 0 is StructErr(E1) at EVERY depth (d=0 AND d>=1); only slot 1's flag varies.
//   Yet flat(rejected(E2)) erases E1 from slot 0 and getErrors, and flat(never) stalls slot 0!
// =========================================================================
{
    const { op, fatals } = makeCtx("p4-sibling")
    const e1 = new Error("E1"), e2 = new Error("E2")
    const makePair = (tag) => {
        // Pure Sequential: start empty, concat(rejected(E1), "B"), then repairPath([1]) so "B" is clean
        const base = new Chain([], op(`${tag}-b`), CHAIN_MODE.Sequential)
        const c = new Chain(run(base, [], "concat", [rejected(e1), "B"], op(`${tag}-c`), {}), op(`${tag}-cC`), CHAIN_MODE.Sequential)
        repairPath(c, [1], op(`${tag}-rep`))
        return c
    }
    const f0 = new Chain(run(makePair("0"), [], "flat", [0], op("f0"), {}), op("f0C"), CHAIN_MODE.Sequential)
    const f1 = new Chain(run(makePair("1"), [], "flat", [1], op("f1"), {}), op("f1C"), CHAIN_MODE.Sequential)
    const fBad = new Chain(run(makePair("bad"), [], "flat", [rejected(e2)], op("fBad"), {}), op("fBadC"), CHAIN_MODE.Sequential)
    const pNev = new OrderedThenable()
    const fNev = new Chain(run(makePair("nev"), [], "flat", [pNev], op("fNev"), {}), op("fNevC"), CHAIN_MODE.Sequential)
    const pNev0 = probe(lookupPath(fNev, [0], op("lNev0")))
    await flush()

    const s0_d0 = (await lookupPath(f0, [0], op("l00"))).cause?.message
    const s1_d0 = await lookupPath(f0, [1], op("l01"))
    const s0_d1 = (await lookupPath(f1, [0], op("l10"))).cause?.message
    const s1_d1 = (await lookupPath(f1, [1], op("l11"))).cause?.message
    const s0_bad = (await lookupPath(fBad, [0], op("lb0"))).cause?.message
    const errs_bad = errSources(await getErrors(fBad, [], op("geBad")))

    assert.equal(s0_d0, "E1"); assert.equal(s1_d0, "B")
    assert.equal(s0_d1, "E1"); assert.equal(s1_d1, "E1")

    console.log("[Part 4: Pure-Sequential [StructErr(E1), 'B'].flat(d)]")
    console.log("  d=0          :", [s0_d0, s1_d0])
    console.log("  d=1          :", [s0_d1, `flagged(${s1_d1})`])
    console.log("  d=rejected(E2): slot0=", s0_bad, "getErrors=", errs_bad, "(EXPECTED: slot0=E1, E1 preserved in getErrors)")
    console.log("  d=pending    : slot0 settled=", pNev0.settled, "(EXPECTED: true with E1)")
    if (s0_bad !== "E1" || !pNev0.settled) defectsObserved++
    assert.equal(fatals.length, 0)
}

// =========================================================================
// PART 5: SOLO OBSERVER CHECK (no co-attached queries/verifiers) + WATCHDOG
// =========================================================================
{
    const { op, fatals } = makeCtx("p5-solo")
    const makeSolo = (label, mode) => {
        const pDepth = new OrderedThenable()
        const base = new Chain(["A"], op(`${label}-b`), mode)
        const src = new Chain(run(base, [], "concat", [rejected(new Error("E1"))], op(`${label}-c`), {}), op(`${label}-cC`), mode)
        const fl = new Chain(run(src, [], "flat", [pDepth], op(`${label}-f`), {}), op(`${label}-fC`), mode)
        return { fl, pDepth }
    }
    const soloSeq = makeSolo("seq", CHAIN_MODE.Sequential)
    const soloUnord = makeSolo("unord", CHAIN_MODE.Unordered)
    const seqOnly = probe(lookupPath(soloSeq.fl, [1], op("solo-seq-l1")))
    const unordOnly = probe(lookupPath(soloUnord.fl, [1], op("solo-unord-l1")))
    // Bounded watchdog (50ms) + flush
    await Promise.race([
        new Promise(r => setTimeout(r, 50)),
        new Promise(r => { /* watchdog bounds wait */ }),
    ])
    const seqStalledSolo = !seqOnly.settled
    assert.equal(unordOnly.settled && unordOnly.value.cause?.message === "E1", true)
    // Manually resolve pDepth -> 1 (positive depth) and verify it finishes to E1
    soloSeq.pDepth.resolve(1)
    await flush()
    assert.equal(seqOnly.settled && seqOnly.value.cause?.message === "E1", true)
    console.log("[Part 5: Solo lookupPath observer (50ms watchdog, no extra verifiers)]")
    console.log("  Sequential solo stalled before pDepth->1:", seqStalledSolo, "| after pDepth->1:", seqOnly.value?.cause?.message)
    console.log("  Unordered  solo settled immediately     :", unordOnly.settled, "| cause:", unordOnly.value?.cause?.message)
    if (seqStalledSolo) defectsObserved++
    assert.equal(fatals.length, 0)
}

console.log(`\nDefect #1 checks triggered: ${defectsObserved}/8`)
process.exit(defectsObserved > 0 ? 1 : 0)
