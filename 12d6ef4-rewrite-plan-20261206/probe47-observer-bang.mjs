// probe47 (10 December 2026), on the current kernel: an observer called with `!` (includes!)
// and a mutator called without it (push), each on a healthy managed Array, in each mode.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? ""}:${v.message})`
  : Array.isArray(v) ? `[${Array.from(v, show).join(",")}]` : String(v)
async function settle(p) {
  let done = false, val, how = ""
  Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e; how = "rejects " })
  await tick()
  return done ? how + show(val) : "WAITS"
}
for (const mode of ["Sequential", "Unordered", "Complete"]) {
  const m = r.CHAIN_MODE[mode]
  const ctx = { execution: new r.Execution(), errorContext: "p47" }
  const a = new r.Chain([1, 2], ctx, m)
  const res = r.run(a, [], "includes", [1], ctx, { mutationScopeDepth: 0 })
  console.log(`${mode.padEnd(10)} includes!: ${await settle(res)}  a ${await settle(r.export(a, [], ctx))}  hasError(a) ${await settle(r.hasError(a, [], ctx))}`)
  const b = new r.Chain([1, 2], ctx, m)
  const res2 = r.run(b, [], "push", [3], ctx, {})
  console.log(`${mode.padEnd(10)} push:      ${await settle(res2)}  b ${await settle(r.export(b, [], ctx))}  hasError(b) ${await settle(r.hasError(b, [], ctx))}`)
}
