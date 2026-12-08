// Codex: observer-specific answers: Symbol healthy for hasError but fails join; {x:E} has an Error but joins.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const st = v => v instanceof Error ? "Err:" + (v.kind ?? "") : typeof v === "string" ? JSON.stringify(v) : String(v)
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const row = []
  for (const [label, make] of [["[Symbol()]", ctx => [Symbol("s")]], ["[{x:E}]", ctx => [{ x: r.createPoisonError("E", ctx) }]]]) {
    const ctx = { execution: new r.Execution(), errorContext: "p12" }
    const a = new r.Chain(make(ctx), ctx, mode)
    const h = await r.hasError(a, [], ctx)
    const j = await Promise.resolve(r.run(a, [], "join", [], ctx, {})).catch(e => e)
    row.push(`${label}: hasError ${h}, join ${st(j)}`)
  }
  console.log(name, "|", row.join(" | "))
}
