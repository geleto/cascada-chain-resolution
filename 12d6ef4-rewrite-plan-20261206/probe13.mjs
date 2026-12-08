// Codex: c = [c] flattened at 1e300 retains c in all three modes.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const ctx = { execution: new r.Execution(), errorContext: "p13" }
  const c0 = []; c0[0] = c0
  const c = new r.Chain(c0, ctx, mode)
  const f = new r.Chain(r.run(c, [], "flat", [1e300], ctx, {}), ctx, mode)
  const out = await Promise.resolve(r.export(f, [], ctx)).catch(e => e)
  console.log(name, "hasError", await r.hasError(f, [], ctx), "| length", Array.isArray(out) ? out.length : out?.kind,
    "| out[0] is a one-element cycle:", Array.isArray(out) && Array.isArray(out[0]) && out[0][0] === out[0])
}
