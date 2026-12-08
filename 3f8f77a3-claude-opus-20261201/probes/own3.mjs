// Focused retention witnesses (imported data): mutating fill!(X,0,1) and reverse!+slice(0,-1) on an open concat.
import { r, ctxOf, drain, canon, peek, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const SHAPES = {
  "fill!(X,0,1)": { excl: (o, ctx) => r.run(o, [], "fill", ["X", 0, 1], ctx, M), incl: (o, ctx) => r.run(o, [], "fill", ["X", 1, 2], ctx, M), keep: "o" },
  "reverse!;slice(0,-1)": { excl: (o, ctx) => { r.run(o, [], "reverse", [], ctx, M); return r.run(o, [], "slice", [0, -1], ctx, {}) },
                            incl: (o, ctx) => { r.run(o, [], "reverse", [], ctx, M); return r.run(o, [], "slice", [-1], ctx, {}) }, keep: "result" },
  "toReversed;slice(0,-1)": { excl: (o, ctx) => r.run(new r.Chain(r.run(o, [], "toReversed", [], ctx, {}), ctx), [], "slice", [0, -1], ctx, {}),
                            incl: (o, ctx) => r.run(new r.Chain(r.run(o, [], "toReversed", [], ctx, {}), ctx), [], "slice", [-1], ctx, {}), keep: "result", leaky: true },
  "splice!(0,1,X)": { excl: (o, ctx) => { new r.Chain(r.run(o, [], "splice", [0, 1, "X"], ctx, M), ctx) }, incl: (o, ctx) => r.run(o, [], "splice", [1, 1, "X"], ctx, M), keep: "o" },
  "with copy ready": { excl: (o, ctx) => r.run(o, [], "with", [0, "X"], ctx, {}), incl: (o, ctx) => r.run(o, [], "with", [1, "X"], ctx, {}), keep: "result" },
}
async function trial(shape, variant, mode, settleTail, snapshot) {
  let ref, firstRead
  const live = []
  await (async () => {
    const ctx = ctxOf("own3"), T = Promise.withResolvers()
    const child = { tag: "c" }; ref = new WeakRef(child)
    const a = new r.Chain(r.import([child, "B", "C"], ctx), ctx, r.CHAIN_MODE[mode])
    const o = new r.Chain(r.run(a, [], "concat", [T.promise], ctx, {}), ctx, r.CHAIN_MODE[mode])
    const snap = snapshot ? r.capturePath(o, [], ctx) : undefined
    const res = SHAPES[shape][variant](o, ctx)
    let out
    if (SHAPES[shape].keep === "o") out = o
    else { out = new r.Chain(res, ctx, r.CHAIN_MODE[mode]); r.deletePath(o, [], ctx) }
    r.deletePath(a, [], ctx)
    firstRead = r.lookupPath(out, [0], ctx)
    live.push(out, T, ctx); if (snap) live.push(snap)
    if (settleTail) T.resolve([])
  })()
  await drain(6); for (let i = 0; i < 4; i++) { globalThis.gc(); await drain(1) }
  const v = canon(await peek(firstRead))
  return [ref.deref() ? "retained" : "collected", v]
}
for (const mode of ["Unordered", "Sequential"]) for (const shape of Object.keys(SHAPES)) {
  const e = await trial(shape, "excl", mode, false, false), c = await trial(shape, "incl", mode, false, false)
  const s = await trial(shape, "excl", mode, false, true), t = await trial(shape, "excl", mode, true, false)
  console.log(`${mode} ${shape}`.padEnd(36), "excluded(tail held):", e.join(" first="), "| include-control:", c[0], "| excluded+live snapshot:", s[0], "| excluded, tail settled:", t[0])
}
