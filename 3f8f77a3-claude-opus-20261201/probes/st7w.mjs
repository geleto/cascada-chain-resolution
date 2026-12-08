import { r, canon, peek, drain, ctxOf, M } from "./h.mjs"
for (const which of ["has", "errs"]) {
  globalThis.__waits = new Map()
  const ctx = ctxOf("st7w"), m = r.CHAIN_MODE.Unordered
  const T = Promise.withResolvers(), C = Promise.withResolvers()
  const a = new r.Chain(["A"], ctx, m)
  const b = new r.Chain(r.run(a, [], "concat", [T.promise], ctx, {}), ctx, m)
  r.run(b, [], "splice", [-1, C.promise, "Y"], ctx, M)
  r.assignPath(b, [2], "X", ctx)
  globalThis.__QTRACE = true
  const early = which === "has" ? r.hasError(b, [], ctx) : r.getErrors(b, [], ctx)
  globalThis.__QTRACE = false
  await drain(2)
  T.resolve(["X"]); await drain(6)
  console.log("=====", which, canon(await peek(early)))
  for (const [k, v] of globalThis.__waits) if (v) console.log("  open wait x" + v, k.slice(0, 600))
}
