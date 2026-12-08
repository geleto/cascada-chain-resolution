// Codex: bounded cursor admission uses rank bounds. ["A","B"].splice!(held, 0, "X"), then a cursor with windowEnd 1 or 2.
// Does the first pull settle before the start does?
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
for (const [modeName, mode] of Object.entries(r.CHAIN_MODE)) for (const windowEnd of [1, 2]) for (const start of [0, 1]) {
  const ctx = { execution: new r.Execution(), errorContext: "p19" }
  const a = new r.Chain(["A", "B"], ctx, mode)
  const held = Promise.withResolvers()
  r.run(a, [], "splice", [held.promise, 0, "X"], ctx, { mutationScopeDepth: 0 })
  const cursor = r.iterate(a, [], ctx, { windowEnd })
  let early
  const first = Promise.resolve(cursor.next()).then(v => { early ??= v; return v })
  await tick(); await tick()
  const before = early ? `delivered ${early.done ? "done" : r.lookupPath(early.value, [], ctx)} before the start` : "waits for the start"
  held.resolve(start); await tick()
  const v = await first
  const index = v.done ? "" : await Promise.resolve(v.index).catch(e => "Err")
  console.log(`${modeName} windowEnd ${windowEnd}, start ${start}: ${before}; item ${v.done ? "done" : r.lookupPath(v.value, [], ctx)}, index ${index}`)
}
