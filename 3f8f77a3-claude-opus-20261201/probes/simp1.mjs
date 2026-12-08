// Simplification check: F-B witness plus counterexamples needing an early Boolean true.
import { r, canon, peek, drain, ctxOf, poison, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const out = []
{ // F-B witness (early hasError after T)
  const ctx = ctxOf("s"), T = Promise.withResolvers(), C = Promise.withResolvers()
  const b = new r.Chain(r.run(new r.Chain(["A"], ctx), [], "concat", [T.promise], ctx, {}), ctx)
  r.run(b, [], "splice", [-1, C.promise, "Y"], ctx, M); r.assignPath(b, [2], "X", ctx)
  const early = r.hasError(b, [], ctx); await drain(2); T.resolve(["X"]); await drain(6)
  out.push(["F-B early hasError (want false)", canon(await peek(early))])
}
{ // counterexample 1: known Error in a prefix of an open unbounded concat
  const ctx = ctxOf("s"), T = Promise.withResolvers()
  const b = new r.Chain(r.run(new r.Chain([poison("E", ctx), "A"], ctx), [], "concat", [T.promise], ctx, {}), ctx)
  const h = r.hasError(b, [], ctx); await drain(4)
  out.push(["[E,A].concat(T held) hasError (want true)", canon(await peek(h))])
  out.push(["  getErrors (may wait)", canon(await peek(r.getErrors(b, [], ctx)))])
}
{ // counterexample 2: splice! with failed start and held count, Sequential (spec 10: true while causes wait)
  const ctx = ctxOf("s"), C = Promise.withResolvers()
  const b = new r.Chain(["A", "B"], ctx, r.CHAIN_MODE.Sequential)
  const T = Promise.withResolvers()
  const o = new r.Chain(r.run(b, [], "concat", [T.promise], ctx, {}), ctx, r.CHAIN_MODE.Sequential)
  r.run(o, [], "splice", [poison("S", ctx), C.promise, "X"], ctx, M)
  const h = r.hasError(o, [], ctx); await drain(4)
  out.push(["Seq open.splice!(failedStart, held count, X) hasError (want true)", canon(await peek(h))])
}
for (const [k, v] of out) console.log(k.padEnd(70), v)
