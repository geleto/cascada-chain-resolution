// Seed 702 reduction: [E].concat(T,["Z"]); fill!(V,-2); early hasError; T rejects; V held.
import { r, canon, peek, drain, ctxOf, poison, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const cases = []
for (const mode of ["Sequential", "Unordered", "Complete"]) for (const tOut of ["F", ["Q"], []]) for (const rest of [["Z"], []]) for (const which of ["early", "fresh"]) {
  const ctx = ctxOf("st8"), m = r.CHAIN_MODE[mode]
  const T = Promise.withResolvers(), V = Promise.withResolvers()
  const b = new r.Chain([poison("E", ctx)], ctx, m)
  const c = new r.Chain(r.run(b, [], "concat", [T.promise, ...(rest.length ? [rest] : [])], ctx, {}), ctx, m)
  r.run(c, [], "fill", [V.promise, -2], ctx, M)
  const early = which === "early" ? r.hasError(c, [], ctx) : undefined
  await drain(2)
  if (tOut === "F") T.reject(poison("F", ctx)); else T.resolve(tOut)
  await drain(6)
  const q = early ?? r.hasError(c, [], ctx)
  await drain(6)
  cases.push([`${mode} T=${JSON.stringify(tOut)} rest=${JSON.stringify(rest)}`, which, canon(await peek(q))])
}
const by = new Map(); for (const [k, w, v] of cases) (by.get(k) ?? by.set(k, {}).get(k))[w] = v
for (const [k, v] of by) console.log(k.padEnd(48), "early", v.early.padEnd(6), "fresh", v.fresh, v.early === "HELD" && v.fresh !== "HELD" ? " <== STALL" : "")
