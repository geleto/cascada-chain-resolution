import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const state = v => (v && typeof v.then === "function") ? "pending" : v
const desc = e => e == null ? e : Array.isArray(e.errors) ? e.errors.map(x => x.message).join("|") : e.message
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const ctx = { execution: new r.Execution(), errorContext: "p1" }
  const E = r.createPoisonError("E", ctx)
  const a = new r.Chain([E], ctx, mode)
  const p = Promise.withResolvers()
  const call = r.run(a, [], "splice", [p.promise, 0, 7], ctx, { mutationScopeDepth: 0 })
  const g = r.getErrors(a, [], ctx), h = r.hasError(a, [], ctx)
  const at0 = r.lookupPath(a, [0], ctx), at1 = r.lookupPath(a, [1], ctx)
  console.log(name, "call:", state(call), "getErrors:", state(g) === "pending" ? "pending" : desc(g), "hasError:", state(h), "a[0]:", state(at0) === "pending" ? "pending" : "ready", "a[1]:", state(at1) === "pending" ? "pending" : "ready")
  p.reject(new Error("bad start"))
  try { await call; console.log("  call fulfilled") } catch (e) { console.log("  call rejected:", e.message) }
  console.log("  after:", desc(await r.getErrors(a, [], ctx)))
}
