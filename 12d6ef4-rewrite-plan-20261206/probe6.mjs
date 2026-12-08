// Codex: concat/slice route equivalence fails on cyclic Arrays.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const shape = v => Array.isArray(v) ? `len=${v.length} v0self=${v[0] === v} v00self=${Array.isArray(v[0]) && v[0][0] === v[0]}` : String(v)
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const ctx = { execution: new r.Execution(), errorContext: "p6" }
  const b0 = []; b0[0] = b0
  const A = new r.Chain([], ctx, mode), B = new r.Chain(b0, ctx, mode)
  const wrap = v => new r.Chain(v, ctx, mode)
  const call = (c, m, args) => wrap(r.run(c, [], m, args, ctx, {}))
  const self = c => r.run(c, [], "includes", [r.lookupPath(c, [], ctx)], ctx, {})
  const C = call(call(A, "concat", [r.lookupPath(B, [], ctx)]), "slice", [0])
  const S = call(B, "slice", [0])
  console.log(name, "b.includes(b)", await self(B), "| c.includes(c)", await self(C), "| b.slice(0).includes(itself)", await self(S),
    "| export b:", shape(await r.export(B, [], ctx)), "| c:", shape(await r.export(C, [], ctx)), "| b.slice(0):", shape(await r.export(S, [], ctx)))
}
