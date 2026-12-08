// Minimal forms: [A].concat(T); splice!(-1, C, "Y"); b[2] = "X". C held forever. Early vs fresh per reader.
import { r, canon, peek, drain, ctxOf, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const READ = {
  has: (b, ctx) => r.hasError(b, [], ctx), errs: (b, ctx) => r.getErrors(b, [], ctx), exp: (b, ctx) => r.export(b, [], ctx),
  len: (b, ctx) => r.lookupPath(b, ["length"], ctx), lk2: (b, ctx) => r.lookupPath(b, [2], ctx),
  join: (b, ctx) => r.run(b, [], "join", [], ctx, {}), incX: (b, ctx) => r.run(b, [], "includes", ["X"], ctx, {}),
  idxX: (b, ctx) => r.run(b, [], "indexOf", ["X"], ctx, {}), atm1: (b, ctx) => r.run(b, [], "at", [-1], ctx, {}),
}
for (const tailShape of ["array", "scalar"]) for (const mode of ["Sequential", "Unordered"]) for (const [name, read] of Object.entries(READ)) {
  const res = {}
  for (const which of ["early", "fresh"]) {
    const ctx = ctxOf("st7"), m = r.CHAIN_MODE[mode]
    const T = Promise.withResolvers(), C = Promise.withResolvers()
    const a = new r.Chain(["A"], ctx, m)
    const b = new r.Chain(r.run(a, [], "concat", [T.promise], ctx, {}), ctx, m)
    r.run(b, [], "splice", [-1, C.promise, "Y"], ctx, M)
    r.assignPath(b, [2], "X", ctx)
    const early = which === "early" ? read(b, ctx) : undefined
    await drain(2)
    T.resolve(tailShape === "array" ? ["X"] : "X"); await drain(4)
    const p = early ?? read(b, ctx)
    await drain(6)
    res[which] = canon(await peek(p))
  }
  const flag = res.early === "HELD" && res.fresh !== "HELD" ? "  <== STALL" : ""
  console.log(`${tailShape} ${mode} ${name}`.padEnd(28), "early", res.early.padEnd(22), "fresh", res.fresh, flag)
}
