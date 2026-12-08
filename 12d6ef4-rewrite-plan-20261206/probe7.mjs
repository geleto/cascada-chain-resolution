// Codex: a mutator's direct result owes failures of its required controls only.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const st = v => (v && typeof v.then === "function") ? "pending" : (v instanceof Error ? "Err:" + (v.kind ?? "") : Array.isArray(v) ? JSON.stringify(v) : String(v))
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const row = []
  for (const [label, args] of [["splice!(held,0)", "held0"], ["splice!(failed,0)", "fail0"], ["splice!(held,0,9)", "held09"], ["splice!(failed,0,9)", "fail09"]]) {
    const ctx = { execution: new r.Execution(), errorContext: "p7" }
    const a = new r.Chain([1], ctx, mode)
    const p = Promise.withResolvers()
    const start = args.startsWith("held") ? p.promise : r.createPoisonError("badStart", ctx)
    const list = args.endsWith("09") ? [start, 0, 9] : [start, 0]
    const res = r.run(a, [], "splice", list, ctx, { mutationScopeDepth: 0 })
    let out = label + " -> " + st(res)
    if (st(res) === "pending") { p.reject(r.createPoisonError("late", ctx)); try { out += " then " + st(await res) } catch (e) { out += " then THROW " + e.message } }
    row.push(out)
  }
  console.log(name, "|", row.join(" | "))
}
