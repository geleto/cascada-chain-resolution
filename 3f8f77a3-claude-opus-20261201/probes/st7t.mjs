import { r, canon, peek, drain, ctxOf, M } from "./h.mjs"
for (const which of ["early", "fresh"]) {
  console.log("=====", which)
  const ctx = ctxOf("st7t"), m = r.CHAIN_MODE.Unordered
  const T = Promise.withResolvers(), C = Promise.withResolvers()
  const a = new r.Chain(["A"], ctx, m)
  const b = new r.Chain(r.run(a, [], "concat", [T.promise], ctx, {}), ctx, m)
  r.run(b, [], "splice", [-1, C.promise, "Y"], ctx, M)
  r.assignPath(b, [2], "X", ctx)
  globalThis.__TRACE = true
  const early = which === "early" ? r.hasError(b, [], ctx) : undefined
  await drain(2)
  console.log("-- deliver T")
  T.resolve(["X"]); await drain(4)
  const p = early ?? r.hasError(b, [], ctx)
  await drain(6)
  console.log("result", canon(await peek(p)))
  globalThis.__TRACE = false
}
