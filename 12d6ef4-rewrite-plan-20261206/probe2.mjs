import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const desc = v => v instanceof Error ? (v.kind ?? v.errorKind ?? "") + ":" + v.message.slice(0, 60) : Array.isArray(v) ? "Array(" + v.length + ")" : String(v)
const ctx = { execution: new r.Execution(), errorContext: "p2" }
const big = []; big.length = 0xffffffff
const s = new r.Chain(big, ctx, r.CHAIN_MODE.Unordered)
const grown = new r.Chain(r.run(s, [], "concat", [[1]], ctx, {}), ctx, r.CHAIN_MODE.Unordered)
console.log("streaming length:", await r.lookupPath(grown, ["length"], ctx))
const complete = () => new r.Chain(r.lookupPath(grown, [], ctx), ctx, r.CHAIN_MODE.Complete)
const show = async (label, v) => { try { const x = await v; console.log(label, desc(x)) } catch (e) { console.log(label, "THROW", desc(e)) } }
const c1 = complete(); await show("copyWithin(0,0) result:", r.run(c1, [], "copyWithin", [0, 0], ctx, {}))
const c2 = complete(); await show("copyWithin!(0,0) result:", r.run(c2, [], "copyWithin", [0, 0], ctx, { mutationScopeDepth: 0 }))
await show("  receiver hasError after copyWithin!:", r.hasError(c2, [], ctx)); await show("  receiver length:", r.lookupPath(c2, ["length"], ctx))
const c3 = complete(); const sl = new r.Chain(r.run(c3, [], "slice", [0, 1], ctx, {}), ctx, r.CHAIN_MODE.Complete)
await show("slice(0,1) hasError:", r.hasError(sl, [], ctx)); await show("slice(0,1) length:", r.lookupPath(sl, ["length"], ctx))
const c4 = complete(); await show("fill!(0, 0, 0) result (no-op):", r.run(c4, [], "fill", [0, 0, 0], ctx, { mutationScopeDepth: 0 }))
