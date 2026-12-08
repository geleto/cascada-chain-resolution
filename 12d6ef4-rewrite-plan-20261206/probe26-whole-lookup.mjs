// Whole-Array lookup per mode today: does handing out the Array wait for a pending control or a pending payload?
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const mut = { mutationScopeDepth: 0 }
async function state(p) {
  let done = false, err = false
  Promise.resolve(p).then(() => { done = true }, () => { done = true; err = true })
  await tick()
  return done ? (err ? "rejects" : "delivered") : "WAITS"
}
for (const mode of ["Complete", "Sequential", "Unordered"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p26" }
  const d = Promise.withResolvers()
  const a = new r.Chain(["A", "B", "C"], ctx, r.CHAIN_MODE[mode])
  r.run(a, [], "splice", [1, d.promise], ctx, mut)
  const whole = await state(r.lookupPath(a, [], ctx))
  const b = new r.Chain(r.lookupPath(a, [], ctx), ctx, r.CHAIN_MODE.Unordered)
  const b0 = await state(r.lookupPath(b, [0], ctx))
  const ctx2 = { execution: new r.Execution(), errorContext: "p26" }
  const p = Promise.withResolvers()
  const c = new r.Chain([p.promise, "B"], ctx2, r.CHAIN_MODE[mode])
  const wholePayload = await state(r.lookupPath(c, [], ctx2))
  console.log(`${mode.padEnd(10)} after splice!(1, P): whole lookup ${whole.padEnd(9)}; Unordered b = a, b[0] ${b0.padEnd(9)} | [P, B]: whole lookup ${wholePayload}`)
  d.resolve(0); p.resolve("A"); await tick()
}
