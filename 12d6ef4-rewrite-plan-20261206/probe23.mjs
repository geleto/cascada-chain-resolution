// Item 5 analysis: today's Sequential behavior for a pending/failed fill start, shift after a flagged head, and stored payload Errors.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
const sample = async v => { let done = false, out; Promise.resolve(v).then(x => { done = true; out = x }, e => { done = true; out = e }); await Promise.resolve(); await Promise.resolve(); return done ? show(out) : "pending" }
const mut = { mutationScopeDepth: 0 }
{
  const ctx = { execution: new r.Execution(), errorContext: "p23" }
  const a = new r.Chain([0,1,2,3,4,5,6,7,8,9], ctx, r.CHAIN_MODE.Sequential)
  const start = Promise.withResolvers()
  r.run(a, [], "fill", ["v", start.promise, 3], ctx, mut)
  console.log(`Sequential [0..9].fill!("v", pendingStart, 3): a[5] while pending = ${await sample(r.lookupPath(a, [5], ctx))}`)
  start.reject(new Error("bad start")); await tick()
  const rd = async i => show(await Promise.resolve(r.lookupPath(a, [i], ctx)).catch(e => e))
  console.log(`  after rejection: a[0] ${await rd(0)}, a[2] ${await rd(2)}, a[3] ${await rd(3)}, a[5] ${await rd(5)}`)
  r.run(a, [], "splice", [0, 3], ctx, mut); await tick()
  console.log(`  after splice!(0, 3): a[0] ${await rd(0)}, hasError ${await r.hasError(a, [], ctx)}`)
}
{
  const ctx = { execution: new r.Execution(), errorContext: "p23" }
  const a = new r.Chain([7, 8], ctx, r.CHAIN_MODE.Sequential)
  const start = Promise.withResolvers()
  r.run(a, [], "splice", [start.promise, 0, 9], ctx, mut)
  start.reject(new Error("bad start")); await tick()
  r.run(a, [], "shift", [], ctx, mut); await tick()
  const rd = async i => show(await Promise.resolve(r.lookupPath(a, [i], ctx)).catch(e => e))
  console.log(`Sequential [7,8].splice!(rejected, 0, 9) then shift!(): a[0] ${await rd(0)}, a[1] ${await rd(1)}, length ${await rd("length")}`)
}
{
  const ctx = { execution: new r.Execution(), errorContext: "p23" }
  const E = r.createPoisonError("stored", ctx)
  const a = new r.Chain([1, E, 3], ctx, r.CHAIN_MODE.Sequential)
  const rd = async i => show(await Promise.resolve(r.lookupPath(a, [i], ctx)).catch(e => e))
  console.log(`Sequential [1, E, 3]: a[2] ${await rd(2)}, hasError ${await r.hasError(a, [], ctx)}`)
}
