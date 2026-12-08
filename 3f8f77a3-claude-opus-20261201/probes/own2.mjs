// Isolate: does splice!(0,1) / shift! / pop! leave the removed child alive in the successor?
import { r, ctxOf, drain, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const OPS = {
  "splice!(0,1) keep successor": (a, P, ctx) => { r.run(a, [], "splice", [0, 1], ctx, M) },
  "splice!(0,1) recv+clear result": (a, P, ctx) => { const h = new r.Chain(r.run(a, [], "splice", [0, 1], ctx, M), ctx); r.deletePath(h, [], ctx) },
  "shift! keep successor": (a, P, ctx) => { r.run(a, [], "shift", [], ctx, M) },
  "splice!(0,1) then concat(T) held": (a, P, ctx) => { r.run(a, [], "splice", [0, 1], ctx, M); globalThis.__keep = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx) },
  "splice!(0,1) then concat(ready)": (a, P, ctx) => { r.run(a, [], "splice", [0, 1], ctx, M); globalThis.__keep = new r.Chain(r.run(a, [], "concat", [["Q"]], ctx, {}), ctx) },
  "splice!(0,1) then slice(P)": (a, P, ctx) => { r.run(a, [], "splice", [0, 1], ctx, M); globalThis.__keep = new r.Chain(r.run(a, [], "slice", [P], ctx, {}), ctx) },
  "splice!(0,1) then at(P)": (a, P, ctx) => { r.run(a, [], "splice", [0, 1], ctx, M); globalThis.__keep = new r.Chain(r.run(a, [], "at", [P], ctx, {}), ctx) },
}
for (const lit of ["literal", "imported"]) for (const [name, op] of Object.entries(OPS)) for (const clearA of [false, true]) {
  let ref
  await (async () => {
    const ctx = ctxOf("own2"), P = Promise.withResolvers()
    const child = { tag: "c" }; ref = new WeakRef(child)
    const data = [child, "B", "C"]
    const a = new r.Chain(lit === "imported" ? r.import(data, ctx) : data, ctx)
    op(a, P.promise, ctx)
    if (clearA) r.deletePath(a, [], ctx); else globalThis.__a = a
    globalThis.__P = P
  })()
  await drain(4); for (let i = 0; i < 4; i++) { globalThis.gc(); await drain(1) }
  console.log(`${lit} ${name}${clearA ? " (a cleared)" : ""}`.padEnd(56), ref.deref() ? "retained" : "collected")
  globalThis.__a = globalThis.__keep = globalThis.__P = undefined
}
