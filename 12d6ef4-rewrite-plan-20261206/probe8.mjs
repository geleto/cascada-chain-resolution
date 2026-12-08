// Codex: a search miss needs more than zero possible matches.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const st = v => (v && typeof v.then === "function") ? "pending" : (v instanceof Error ? "Err:" + (v.kind ?? "") + ":" + v.message : String(v))
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) for (const outcome of ["reject", "resolve1"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p8" }
  const a = new r.Chain(["A", "B", "C", "D"], ctx, mode)
  const p = Promise.withResolvers()
  r.run(a, [], "splice", [2, p.promise, "X"], ctx, { mutationScopeDepth: 0 })
  const x = r.run(a, [], "includes", ["X"], ctx, {}), z = r.run(a, [], "includes", ["Z"], ctx, {})
  const line = `${name} ${outcome}: includes(X) ${st(x)}, includes(Z) ${st(z)}`
  if (outcome === "reject") p.reject(new Error("count failed")); else p.resolve(1)
  const fx = st(await Promise.resolve(x).catch(e => e)), fz = st(await Promise.resolve(z).catch(e => e))
  console.log(line, "=> final X", fx, "Z", fz)
}
