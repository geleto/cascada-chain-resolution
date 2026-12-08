// Moving queue: push!(obj); shift!() N times; how many removed objects stay alive (backing bound)?
import { r, ctxOf, drain, M } from "./h.mjs"
for (const mode of ["Unordered", "Complete"]) for (const pattern of ["pushshift", "unshiftpop", "spliceFront", "concatShiftCopy"]) for (const N of [500, 2000]) {
  const refs = []
  let keep
  await (async () => {
    const ctx = ctxOf("q"); let a = new r.Chain([{ i: -1 }, { i: -2 }], ctx, r.CHAIN_MODE[mode])
    for (let i = 0; i < N; i++) {
      const o = { i }; refs.push(new WeakRef(o))
      if (pattern === "pushshift") { r.run(a, [], "push", [o], ctx, M); new r.Chain(r.run(a, [], "shift", [], ctx, M), ctx) }
      else if (pattern === "unshiftpop") { r.run(a, [], "unshift", [o], ctx, M); new r.Chain(r.run(a, [], "pop", [], ctx, M), ctx) }
      else if (pattern === "spliceFront") { r.run(a, [], "splice", [2, 0, o], ctx, M); r.run(a, [], "splice", [0, 1], ctx, M) }
      else { const b = new r.Chain(r.run(a, [], "concat", [[o]], ctx, {}), ctx, r.CHAIN_MODE[mode]); const c = new r.Chain(r.run(b, [], "shift", [], ctx, {}), ctx, r.CHAIN_MODE[mode]); r.deletePath(a, [], ctx); r.deletePath(b, [], ctx); a = c }
    }
    keep = [a, ctx]
  })()
  await drain(4); for (let i = 0; i < 4; i++) { globalThis.gc(); await drain(1) }
  const alive = refs.filter(w => w.deref()).length
  console.log(`${mode} ${pattern} N=${N}`.padEnd(40), "alive objects", alive, "(live range 2)")
  keep = undefined
}
