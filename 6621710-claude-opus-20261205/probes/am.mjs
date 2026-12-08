// appendMissingOutput differential: ready vs deferred cause, markers and plain, through cursor windows,
// toReversed, concat, searches, hasError/getErrors, export and repair. Compare each delayed delivery
// against the ready run (all modes), plus STALL after settlement.
import { r, MODES, MODE_NAME, context, control, turns, show, track, fmt } from "./lib.mjs"

async function program({ mode, kind, markers, then, survivor = ["S1", "S2"], pre }) {
    const ctx = context("am")
    const cause = r.validationError("M", ctx, r.ERROR_KIND.OperationInputFailed)
    const C = control(kind, { value: cause })
    let src = new r.Chain(survivor.slice(), ctx, mode)
    if (pre === "push") r.run(src, [], "push", ["P"], ctx, { mutationScopeDepth: 0 })
    r.appendMissingOutput(src, C.input, ctx)
    if (pre === "after") r.run(src, [], "push", ["Q"], ctx, { mutationScopeDepth: 0 })
    let pipe
    if (markers) {
        // Forward the source through a bounded cursor into a target, carrying skip markers.
        const target = new r.Chain([], ctx, mode)
        let wend = 1
        const fsrc = new r.Chain(r.run(src, [], "toReversed", [], ctx, {}), ctx, mode)
        const fwd = r.iterate(fsrc, [], ctx, { windowEnd: wend, onSkip(_f, _e, c, n, m) { globalThis.__amSkips = (globalThis.__amSkips ?? 0) + 1; r.appendMissingOutput(target, c, ctx, m); fwd.setWindow(0, wend += n) } })
        pipe = (async () => { for (;;) { const st = await fwd.next(); if (st.done) return "done"; r.run(target, [], "push", [r.lookupPath(st.value, [], ctx)], ctx, { mutationScopeDepth: 0 }); fwd.setWindow(0, ++wend) } })().catch(e => "REJECT:" + fmt(e))
        src = target
    }
    const out = {}
    const wrap = v => new r.Chain(v, ctx, mode)
    const t = then === "toReversed" ? wrap(r.run(src, [], "toReversed", [], ctx, {})) :
        then === "concat" ? wrap(r.run(src, [], "concat", [["C"]], ctx, {})) : src
    out.has = track(r.hasError(t, [], ctx))
    out.errs = track(r.getErrors(t, [], ctx))
    out.len = track(r.lookupPath(t, ["length"], ctx))
    out.inc = track(r.run(t, [], "includes", ["S1"], ctx, {}))
    out.idx = track(r.run(t, [], "indexOf", ["Q"], ctx, {}))
    out.exp = track(r.export(t, [], ctx))
    // bounded cursor with skip credits
    const items = [], skips = []
    let end = 1
    const cursor = r.iterate(t, [], ctx, { windowEnd: end, metadata: ["index0"], onSkip(f, e, c, n) { skips.push(`${f}-${e}:${n}:${fmt(c)}`); end += n; cursor.setWindow(0, end) } })
    const pull = (async () => { for (;;) { const s = await cursor.next(); if (s.done) return "done"; items.push(String(await r.lookupPath(s.value, [], ctx)) + "@" + await s.metadata.index0); end += 1; cursor.setWindow(0, end) } })()
    out.cur = track(pull.then(x => x, e => Promise.reject(e)))
    if (pipe) out.pipe = track(pipe)
    await turns(3)
    C.settle()
    await turns(10)
    // repair the missing output position(s) and re-read
    const n = await r.lookupPath(src, ["length"], ctx)
    out.after = track(Promise.resolve(r.repairPath(src, [Number(n) - 1], ctx)).then(() => r.export(src, [], ctx)))
    await turns(6)
    const o = Object.fromEntries(Object.entries(out).map(([k, b]) => [k, show(b)]))
    o.cur += ` items=${mode === r.CHAIN_MODE.Unordered ? items.slice().sort().join(",") : items.join(",")} skips=${skips.length}`
    return o
}
let diffs = 0
for (const mode of MODES) for (const markers of [false, true]) for (const then of ["self", "toReversed", "concat"]) for (const pre of [undefined, "push", "after"]) {
    const ref = await program({ mode, kind: "ready", markers, then, pre })
    for (const kind of ["sync", "native", "ordered"]) {
        const got = await program({ mode, kind, markers, then, pre })
        const bad = Object.keys(ref).filter(k => ref[k] !== got[k])
        if (bad.length) { diffs++; console.log(`${MODE_NAME[mode]} markers=${markers} ${then} pre=${pre} ${kind}: ` + bad.map(k => `${k}: ${got[k]} (ready ${ref[k]})`).join("; ")) }
    }
    if (process.env.V) console.log(`${MODE_NAME[mode]} markers=${markers} ${then} pre=${pre} ref`, JSON.stringify(ref))
}
console.log(`marker onSkip calls: ${globalThis.__amSkips ?? 0}`)
console.log(`appendMissingOutput differential: ${diffs} differing cases of ${3 * 2 * 3 * 3 * 3}`)
