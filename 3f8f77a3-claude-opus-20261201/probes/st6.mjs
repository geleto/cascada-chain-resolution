// Early vs fresh hasError: [ ,A].concat(T); splice!(-1, count, "Y"); b[3] = W.  Hold count; deliver W then T.
import { r, canon, peek, drain, ctxOf, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const variants = [
  { name: "full", base: [, "A"], write: true },
  { name: "dense base", base: ["Z", "A"], write: true },
  { name: "no write", base: [, "A"], write: false },
  { name: "write ready", base: [, "A"], write: true, writeReady: true },
  { name: "tail ready", base: [, "A"], write: true, tailReady: true },
]
for (const v of variants) for (const mode of ["Complete", "Sequential", "Unordered"]) for (const which of ["early", "fresh", "both"]) for (const order of ["W,T", "T,W"]) {
  const ctx = ctxOf("st6"), m = r.CHAIN_MODE[mode]
  const T = Promise.withResolvers(), C = Promise.withResolvers(), W = Promise.withResolvers()
  const a = new r.Chain(v.base.slice(), ctx, m)
  const b = new r.Chain(r.run(a, [], "concat", [v.tailReady ? "X" : T.promise], ctx, {}), ctx, m)
  r.run(b, [], "splice", [-1, C.promise, "Y"], ctx, M)
  if (v.write) r.assignPath(b, [3], v.writeReady ? "X" : W.promise, ctx)
  const early = which !== "fresh" ? r.hasError(b, [], ctx) : undefined
  await drain(2)
  for (const s of order.split(",")) { if (s === "W") W.resolve("X"); else T.resolve("X"); await drain(3) }
  const fresh = which !== "early" ? r.hasError(b, [], ctx) : undefined
  await drain(6)
  const e = early && canon(await peek(early)), f = fresh && canon(await peek(fresh))
  C.resolve(0); await drain(6)
  const ef = early && canon(await peek(early))
  console.log(`${v.name} ${mode} ${which} ${order}`.padEnd(40), "early@k2", String(e).padEnd(6), "fresh@k2", String(f).padEnd(6), "early@end", ef)
}
