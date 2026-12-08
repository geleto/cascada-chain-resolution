// Complete splice Error evidence with non-integer / unusual known starts while the count is held.
import { r, canon, peek, drain, ctxOf, poison, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
for (const start of [1, 1.5, 1.9, "1", true, -2, -1.5, NaN, Infinity]) for (const mut of [true, false]) for (const countV of [1, 0]) {
  const ctx = ctxOf("st5"), E = poison("E", ctx)
  const c = Promise.withResolvers()
  const a = new r.Chain(["A", E, "C"], ctx, r.CHAIN_MODE.Complete)
  const res = r.run(a, [], "splice", [start, c.promise], ctx, mut ? M : {})
  const succ = mut ? a : new r.Chain(res, ctx, r.CHAIN_MODE.Complete)
  const early = r.hasError(succ, [], ctx)
  await drain(3)
  const before = canon(await peek(early))
  c.resolve(countV)
  await drain(6)
  const after = canon(await peek(early))
  const fresh = canon(await peek(r.hasError(succ, [], ctx)))
  const exp = canon(await peek(r.export(succ, [], ctx)))
  const flag = before !== "HELD" && before !== after ? "  <== PREMATURE" : ""
  console.log(`splice${mut ? "!" : ""}(${JSON.stringify(start)}, ->${countV})`.padEnd(28), "early", before.padEnd(6), "after", after.padEnd(6), "fresh", fresh.padEnd(6), "export", exp, flag)
}
