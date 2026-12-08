import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const desc = v => v instanceof Error ? (v.kind ?? v.errorKind ?? "") + ":" + v.message.slice(0, 60) : Array.isArray(v) ? "Array(" + v.length + ")" : (v && typeof v === "object") ? "object keys=" + Object.keys(v).slice(0,3) : String(v)
const ctx = { execution: new r.Execution(), errorContext: "p5" }
const big = []; big.length = 0xffffffff
const s = new r.Chain(big, ctx, r.CHAIN_MODE.Unordered)
const grown = new r.Chain(r.run(s, [], "concat", [[1]], ctx, {}), ctx, r.CHAIN_MODE.Unordered)
const complete = () => new r.Chain(r.lookupPath(grown, [], ctx), ctx, r.CHAIN_MODE.Complete)
const show = async (label, v) => { try { const x = await v; console.log(label, desc(x)) } catch (e) { console.log(label, "THROW", desc(e)) } }
const c0 = complete(); await show("untouched Complete receiver hasError:", r.hasError(c0, [], ctx))
await show("streaming source hasError:", r.hasError(grown, [], ctx))
const c2 = complete(); const res = r.run(c2, [], "copyWithin", [0, 0], ctx, { mutationScopeDepth: 0 })
await show("copyWithin!(0,0) direct result:", res)
await show("  receiver hasError:", r.hasError(c2, [], ctx))
await show("  receiver getErrors:", r.getErrors(c2, [], ctx))
await show("  receiver length:", r.lookupPath(c2, ["length"], ctx))
const c4 = complete(); await show("fill!(0,0,0) direct result:", r.run(c4, [], "fill", [0, 0, 0], ctx, { mutationScopeDepth: 0 }))
await show("  receiver hasError:", r.hasError(c4, [], ctx))
await show("  receiver getErrors:", r.getErrors(c4, [], ctx))
