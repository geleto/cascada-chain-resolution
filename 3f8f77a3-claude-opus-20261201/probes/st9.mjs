// Seed 1030 reduction: includes("A") behind end removals over open concats.
import { r, canon, peek, drain, ctxOf, poison, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const V = process.argv[2] ?? "full"
const by = new Map()
for (const mode of ["Unordered", "Sequential", "Complete"]) for (const variant of ["full", "noPayload", "noFirstConcat", "noPop", "noSplice"]) for (const which of ["early", "fresh"]) {
  const ctx = ctxOf("st9"), m = r.CHAIN_MODE[mode]
  const T1 = Promise.withResolvers(), P = Promise.withResolvers(), T2 = Promise.withResolvers()
  const base = new r.Chain(["C", "A", variant === "noPayload" ? "P1" : P.promise], ctx, m)
  const h0 = variant === "noFirstConcat" ? base : new r.Chain(r.run(base, [], "concat", [T1.promise], ctx, {}), ctx, m)
  const h1 = new r.Chain(r.run(h0, [], "concat", [T2.promise, ["Z"]], ctx, {}), ctx, m)
  if (variant !== "noSplice") r.run(h1, [], "splice", [-1, 1], ctx, M)
  if (variant !== "noPop") r.run(h1, [], "pop", [], ctx, M)
  const early = which === "early" ? r.run(h1, [], "includes", ["A"], ctx, {}) : undefined
  await drain(2)
  T1.resolve([]); P.resolve("P1")
  await drain(6)
  const q = early ?? r.run(h1, [], "includes", ["A"], ctx, {})
  await drain(6)
  const k = `${mode} ${variant}`
  ;(by.get(k) ?? by.set(k, {}).get(k))[which] = canon(await peek(q))
}
for (const [k, v] of by) console.log(k.padEnd(30), "early", v.early.padEnd(6), "fresh", v.fresh, v.early === "HELD" && v.fresh !== "HELD" ? " <== STALL" : "")
