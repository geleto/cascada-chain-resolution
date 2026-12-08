// gx3 seed 165: Complete splice!(pending start, 1, pending Y) then sort!() loses the inserted payload.
import { r, canon, peek, drain, ctxOf, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
async function run({ mode = "Complete", anc = true, root = true, base = [, "A"], startV = 2, payReady = false, startReady = false, order = "pay,start", then = "sort", startPending = true }) {
  const ctx = ctxOf("st10"), m = r.CHAIN_MODE[mode]
  const S = Promise.withResolvers(), Y = Promise.withResolvers()
  const holder = new r.Chain(anc ? { a: base.slice(), t: 0 } : base.slice(), ctx, m)
  const P = anc ? ["a"] : []
  r.run(holder, P, "splice", [startReady ? startV : S.promise, 1, payReady ? "Y" : Y.promise], ctx, root ? M : { mutationScopeDepth: P.length })
  if (then === "sort") r.run(holder, P, "sort", [], ctx, { mutationScopeDepth: P.length })
  else if (then === "reverse") r.run(holder, P, "reverse", [], ctx, { mutationScopeDepth: P.length })
  else if (then === "toSorted") { const res = new r.Chain(r.run(holder, P, "toSorted", [], ctx, {}), ctx, m); return finish(res, []) }
  return finish(holder, P)
  async function finish(h, path) {
    const out = r.export(h, path, ctx)
    for (const s of order.split(",")) { await drain(2); if (s === "pay") Y.resolve("Y"); else S.resolve(startV) }
    await drain(8)
    return canon(await peek(out))
  }
}
const variants = [
  ["seed 165", {}],
  ["order start,pay", { order: "start,pay" }],
  ["payload ready", { payReady: true }],
  ["start ready", { startReady: true }],
  ["no ancestor (array scope)", { anc: false, root: false }],
  ["ancestor, array scope", { root: false }],
  ["dense base [Z,A]", { base: ["Z", "A"] }],
  ["base [B,A] start 1", { base: ["B", "A"], startV: 1 }],
  ["then reverse", { then: "reverse" }],
  ["then toSorted", { then: "toSorted" }],
  ["then nothing", { then: "none" }],
  ["Sequential", { mode: "Sequential" }],
  ["Unordered", { mode: "Unordered" }],
]
for (const [name, v] of variants) console.log(name.padEnd(30), await run(v))
