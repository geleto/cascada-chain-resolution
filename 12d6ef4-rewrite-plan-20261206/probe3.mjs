import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
class Api { constructor() { this.v = 1 } }
const kind = async v => { try { const x = await v; return x instanceof Error ? (x.kind ?? x.errorKind ?? Object.keys(x)) + "" : typeof x } catch (e) { return "THROW " + (e.kind ?? e.message) } }
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const ctx = { execution: new r.Execution(), errorContext: "p3" }
  const ext = new Api()
  const root = new r.ContextChain({ arr: [ext] }, ctx, { arr: { "0": {} } }, mode)
  const a = new r.Chain(r.lookupPath(root, ["arr"], ctx), ctx, mode)
  const len = await r.lookupPath(a, ["length"], ctx)
  const at = new r.Chain(r.run(a, [], "at", [-1], ctx, {}), ctx, mode)
  const idx = new r.Chain(r.lookupPath(a, [len - 1], ctx), ctx, mode)
  const e1 = await r.getErrors(at, [], ctx), e2 = await r.getErrors(idx, [], ctx)
  console.log(name, "len", len, "| at(-1):", e1?.kind, "| a[len-1]:", e2?.kind)
}
