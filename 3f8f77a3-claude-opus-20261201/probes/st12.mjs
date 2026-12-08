// Lost inserted payload: all modes, splice! / splice copy / toSpliced, payload settles before start.
import { r, canon, peek, drain, ctxOf, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const tally = {}
for (const mode of ["Complete", "Sequential", "Unordered"]) for (const method of ["splice!", "splice", "toSpliced"]) for (const base of [[, "A"], ["Z", "A"], ["Z"]]) for (const startV of [0, 1, 2, 3, -1]) for (const count of [0, 1]) for (const order of ["pay,start", "start,pay"]) {
  const ctx = ctxOf("st12"), S = Promise.withResolvers(), Y = Promise.withResolvers()
  const a = new r.Chain(base.slice(), ctx, r.CHAIN_MODE[mode])
  const mut = method === "splice!"
  const res = new r.Chain(r.run(a, [], method.replace("!", ""), [S.promise, count, Y.promise], ctx, mut ? M : {}), ctx, r.CHAIN_MODE[mode])
  const target = mut ? a : res
  for (const s of order.split(",")) { await drain(2); if (s === "pay") Y.resolve("Y"); else S.resolve(startV) }
  await drain(8)
  const got = canon(await peek(r.export(target, [], ctx)))
  const n = base.slice(); n.splice(startV, count, "Y")
  const want = method === "toSpliced" ? canon(Array.from(n)) : canon(n)
  const k = `${mode} ${method}`
  tally[k] ??= [0, 0]; tally[k][1]++
  if (got !== want) { tally[k][0]++; if (tally[k][0] <= 2) console.log(`${k} base=${canon(base)} (${startV},${count},Y) ${order}`.padEnd(60), "got", got, "want", want) }
}
for (const [k, [b, t]] of Object.entries(tally)) console.log(k.padEnd(28), "bad", b, "of", t)
