// Layout-biased differential fuzzer: a held structural source, optional
// orientation/permutation edits, point/range edits, then many consumers issued
// while inputs are held. Oracle: same issuance order with every input ready.
// Flags DIFF (value differs) and STALL (still pending 1.5s after every input settled).
// node probes/fuzz-layout.mjs <firstSeed> <count> [mode|all]
import * as h from "./lib.mjs"
const { r } = h
const [firstSeed = 1, count = 100] = process.argv.slice(2, 4).map(Number)
const modeArg = process.argv[4] ?? "all"
const modes = modeArg === "all" ? ["Complete", "Sequential", "Unordered"] : modeArg.split(",")
const LET = ["a", "b", "c", "d", "x"]
function rng(seed) {
    let a = seed >>> 0
    const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1))
    return { next, int, pick: l => l[int(0, l.length - 1)], chance: p => next() < p }
}
function generate(seed) {
    const g = rng(seed)
    let id = 0
    const held = (value, p = 0.85) => ({ id: id++, value, deferred: g.chance(p) })
    const base = Array.from({ length: g.int(1, 4) }, () => g.pick(LET))
    const src = g.pick(["concat", "concat2", "splice", "slice", "fill", "copyWithin", "pushPending"])
    const ctor = { src }
    if (src === "concat") ctor.args = [held(Array.from({ length: g.int(0, 2) }, () => g.pick(LET)))]
    if (src === "concat2") ctor.args = [held(Array.from({ length: g.int(0, 2) }, () => g.pick(LET))), Array.from({ length: g.int(1, 2) }, () => g.pick(LET))]
    if (src === "splice") ctor.args = [held(g.int(0, base.length)), held(g.int(0, 2), 0.5), g.pick(LET)]
    if (src === "slice") ctor.args = [held(g.int(0, 1), 0.4), held(g.int(0, base.length + 1))]
    if (src === "fill") ctor.args = [g.pick(LET), held(g.int(0, base.length)), held(g.int(0, base.length + 1), 0.5)]
    if (src === "copyWithin") ctor.args = [held(g.int(0, base.length - 1)), held(g.int(0, base.length - 1), 0.5)]
    if (src === "pushPending") ctor.args = [held(g.pick(LET))]
    const orient = []
    for (let i = g.int(0, 2); i > 0; i--) orient.push(g.pick(["reverse", "toReversed", "sort", "sortDesc", "with", "shift", "pop"]))
    const edits = []
    for (let i = g.int(0, 2); i > 0; i--) {
        const m = g.pick(["assign", "delete", "fill", "splice", "push", "unshift", "copyWithin", "length"])
        if (m === "assign") edits.push({ m, key: g.int(0, 6), value: g.pick(LET) })
        else if (m === "delete") edits.push({ m, key: g.int(0, 4) })
        else if (m === "fill") edits.push({ m, args: [g.pick(LET), g.int(0, 3), g.int(1, 5)] })
        else if (m === "splice") edits.push({ m, args: [g.int(-2, 3), g.int(0, 2), ...(g.chance(0.5) ? [g.pick(LET)] : [])] })
        else if (m === "copyWithin") edits.push({ m, args: [g.int(0, 3), g.int(0, 3), g.int(1, 4)] })
        else if (m === "length") edits.push({ m, value: g.int(0, 6) })
        else edits.push({ m, args: [g.pick(LET)] })
    }
    const needle = g.pick(LET.concat(["zz"]))
    return { seed, base, ctor, orient, edits, needle, at: g.int(-4, 5), sliceArgs: [g.int(-3, 2), g.int(1, 6)] }
}
async function race(p, ms = 1500) { let t; const v = await Promise.race([Promise.resolve(p), new Promise(res => { t = setTimeout(() => res("<STALL>"), ms) })]); clearTimeout(t); return v === "<STALL>" ? "STALL" : h.describe(v) }
async function drain(cursor, ctx) {
    const items = []
    for (let i = 0; i < 14; i++) {
        let t
        const s = await Promise.race([cursor.next(), new Promise(res => { t = setTimeout(() => res("<STALL>"), 1500) })]).catch(e => ({ rejected: e }))
        clearTimeout(t)
        if (s === "<STALL>") return items.sort().join(" ") + " STALL"
        if (s.rejected) return items.sort().join(" ") + " rejected:" + h.describe(s.rejected)
        if (s.done) return items.sort().join(" ") + " done"
        items.push(`${await race(s.metadata.index0)}=${await race(r.export(s.value, [], ctx))}`)
    }
    return items.sort().join(" ") + " (limit)"
}
async function execute(p, modeName, delivery) {
    const ctx = h.context("layout"), M = h.MODES[modeName]
    const controls = []
    const input = spec => {
        if (spec === null || typeof spec !== "object" || !("deferred" in spec)) return spec
        if (delivery === "ready" || !spec.deferred) return spec.value
        const c = h.control(delivery, ctx); controls.push([c, spec.value]); return c.value
    }
    const lit = new r.Chain(p.base.slice(), ctx, M)
    let S
    const args = p.ctor.args.map(input)
    switch (p.ctor.src) {
    case "concat": case "concat2": S = new r.Chain(r.run(lit, [], "concat", args, ctx, {}), ctx, M); break
    case "slice": S = new r.Chain(r.run(lit, [], "slice", args, ctx, {}), ctx, M); break
    case "pushPending": r.run(lit, [], "push", args, ctx, { mutationScopeDepth: 0 }); S = lit; break
    default: r.run(lit, [], p.ctor.src, args, ctx, { mutationScopeDepth: 0 }); S = lit
    }
    const mut = { mutationScopeDepth: 0 }
    for (const o of p.orient) {
        if (o === "reverse") r.run(S, [], "reverse", [], ctx, mut)
        else if (o === "toReversed") r.assignPath(S, [], r.run(S, [], "toReversed", [], ctx, {}), ctx, 0)
        else if (o === "sort") r.run(S, [], "sort", [], ctx, mut)
        else if (o === "sortDesc") r.run(S, [], "sort", [(x, y) => String(x) < String(y) ? 1 : String(x) > String(y) ? -1 : 0], ctx, mut)
        else if (o === "with") r.assignPath(S, [], r.run(S, [], "with", [0, "w"], ctx, {}), ctx, 0)
        else r.run(S, [], o, [], ctx, mut)
    }
    for (const e of p.edits) {
        if (e.m === "assign") r.assignPath(S, [e.key], e.value, ctx, 0)
        else if (e.m === "delete") r.deletePath(S, [e.key], ctx, 0)
        else if (e.m === "length") r.assignPath(S, ["length"], e.value, ctx, 0)
        else r.run(S, [], e.m, e.args, ctx, mut)
    }
    const obs = {}
    const holderOf = v => new r.Chain(v, ctx, M)
    const q = {
        includes: r.run(S, [], "includes", [p.needle], ctx, {}),
        indexOf: r.run(S, [], "indexOf", [p.needle], ctx, {}),
        lastIndexOf: r.run(S, [], "lastIndexOf", [p.needle], ctx, {}),
        at: holderOf(r.run(S, [], "at", [p.at], ctx, {})),
        slice: holderOf(r.run(S, [], "slice", p.sliceArgs, ctx, {})),
        join: r.run(S, [], "join", ["-"], ctx, {}),
        flat: holderOf(r.run(S, [], "flat", [], ctx, {})),
        toSorted: holderOf(r.run(S, [], "toSorted", [], ctx, {})),
        hasError: r.hasError(S, [], ctx),
        getErrors: r.getErrors(S, [], ctx),
        length: r.lookupPath(S, ["length"], ctx),
        point0: holderOf(r.lookupPath(S, [0], ctx)),
        snapshot: r.capturePath(S, [], ctx, M),
    }
    const cursors = {}
    for (const cm of ["Complete", "Sequential", "Unordered"]) cursors[cm] = r.iterate(r.capturePath(S, [], ctx, h.MODES[cm]), [], ctx, { metadata: ["index0"] })
    cursors.direct = r.iterate(S, [], ctx, { metadata: ["index0"] })
    for (const [c, v] of controls) c.resolve(v)
    await h.turns(3)
    for (const [k, v] of Object.entries(q)) obs[k] = v instanceof r.Chain ? await race(r.export(v, [], ctx)) : await race(v)
    for (const [k, c] of Object.entries(cursors)) obs["cursor:" + k] = await drain(c, ctx)
    obs.final = await race(r.export(S, [], ctx))
    obs.fatal = String(ctx.execution.fatalError)
    return obs
}
const describeP = p => `${JSON.stringify(p.base)}.${p.ctor.src}(${JSON.stringify(p.ctor.args.map(a => a && typeof a === "object" && "deferred" in a ? (a.deferred ? "~" : "") + JSON.stringify(a.value) : a))}) | ${p.orient.join(",")} | ${p.edits.map(e => e.m + JSON.stringify(e.args ?? [e.key, e.value])).join(",")} | needle=${p.needle}`
let fails = 0, runs = 0
for (let seed = firstSeed; seed < firstSeed + count; seed++) {
    const p = generate(seed)
    for (const modeName of modes) {
        const oracle = await execute(p, modeName, "ready")
        for (const delivery of ["native", "ordered"]) {
            runs++
            const got = await execute(p, modeName, delivery)
            const diffs = Object.keys(oracle).filter(k => got[k] !== oracle[k]).map(k => `${k}: ${got[k]} vs ready ${oracle[k]}`)
            if (diffs.length) { fails++; console.log(JSON.stringify({ seed, mode: modeName, delivery, program: describeP(p), diffs })) }
        }
    }
}
console.log(JSON.stringify({ summary: true, firstSeed, count, modes, runs, fails }))
