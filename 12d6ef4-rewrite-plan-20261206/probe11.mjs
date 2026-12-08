// Codex: equal values do not merge predecessor positions; pop! of a pending value publishes length 0.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const st = v => (v && typeof v.then === "function") ? "pending" : (v instanceof Error ? "Err:" + (v.kind ?? "") : JSON.stringify(v))
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const row = []
  for (const outcome of ["reject", "resolve2"]) {
    const ctx = { execution: new r.Execution(), errorContext: "p11" }
    const a = new r.Chain([1, 2], ctx, mode)
    r.run(a, [], "fill", ["b"], ctx, { mutationScopeDepth: 0 })
    const p = Promise.withResolvers()
    r.run(a, [], "copyWithin", [1, 0, p.promise], ctx, { mutationScopeDepth: 0 })
    const s0 = r.lookupPath(a, [0], ctx), s1 = r.lookupPath(a, [1], ctx)
    const early = `a[0] ${st(s0)} a[1] ${st(s1)}`
    if (outcome === "reject") p.reject(new Error("end failed")); else p.resolve(2)
    const f1 = await Promise.resolve(s1).catch(e => e)
    row.push(`${outcome}: ${early} => a[1] ${st(f1)} hasError(a) ${await r.hasError(a, [], ctx)}`)
  }
  const ctx = { execution: new r.Execution(), errorContext: "p11b" }
  const q = Promise.withResolvers()
  const b = new r.Chain([q.promise], ctx, mode)
  const popped = r.run(b, [], "pop", [], ctx, { mutationScopeDepth: 0 })
  const len = r.lookupPath(b, ["length"], ctx)
  row.push(`[p].pop!(): length ${st(len)}, result ${st(popped)}`)
  q.resolve(7)
  console.log(name, "|", row.join(" | "))
}
