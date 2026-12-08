// Gemini: getErrors on a guaranteed obstructing container with a pending child.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const st = v => (v && typeof v.then === "function") ? "pending" : v == null ? String(v) : Array.isArray(v.errors) ? v.errors.map(e => e.message).sort().join("+") : (v instanceof Error ? v.message : String(v))
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) for (const outcome of ["reject", "resolve"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p10" }
  const p = Promise.withResolvers()
  const a = new r.Chain([{ x: r.createPoisonError("E1", ctx), y: p.promise }], ctx, mode)
  const h = r.hasError(a, [], ctx), g = r.getErrors(a, [], ctx)
  const line = `${name} ${outcome}: hasError ${st(h)}, getErrors ${st(g)}`
  if (outcome === "reject") p.reject(new Error("E2")); else p.resolve(5)
  console.log(line, "=> getErrors", st(await g))
}
