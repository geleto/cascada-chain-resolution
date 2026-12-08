// Minimal: Complete a!.splice(S, count, Y) with Y delivered before S. Compare to all-ready native.
import { r, canon, peek, drain, ctxOf, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
let bad = 0, total = 0
for (const base of [[, "A"], ["Z", "A"], ["Z"], []]) for (const startV of [0, 1, 2, 3, -1]) for (const count of [0, 1, 2, undefined]) for (const order of ["pay,start", "start,pay"]) for (const reader of ["early", "late"]) {
  const ctx = ctxOf("st11"), S = Promise.withResolvers(), Y = Promise.withResolvers()
  const a = new r.Chain(base.slice(), ctx, r.CHAIN_MODE.Complete)
  const args = count === undefined ? [S.promise] : [S.promise, count, Y.promise]
  const removed = new r.Chain(r.run(a, [], "splice", args, ctx, M), ctx)
  const early = reader === "early" ? r.export(a, [], ctx) : undefined
  for (const s of order.split(",")) { await drain(2); if (s === "pay") Y.resolve("Y"); else S.resolve(startV) }
  await drain(8)
  const got = canon(await peek(early ?? r.export(a, [], ctx)))
  const gotRemoved = canon(await peek(r.export(removed, [], ctx)))
  const n = base.slice(); const nr = count === undefined ? n.splice(startV) : n.splice(startV, count, "Y")
  total++
  if (got !== canon(n) || gotRemoved !== canon(nr)) { bad++; console.log(`base=${canon(base)} splice!(${startV},${count},Y) order=${order} reader=${reader}`.padEnd(64), "got", got, gotRemoved, "want", canon(n), canon(nr)) }
}
console.log("bad", bad, "of", total)
