// Does today's runtime answer hasError at once for [E,A,F].copyWithin(K,1,3) while K is held?
// Every valid K leaves an Error, but no Error and no position is guaranteed (Codex).
// Controls: [A,E,F,Z].copyWithin(1,0,K) at(2) and whole (index 2 holds E or F), [A,E,Z] whole.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const mut = { mutationScopeDepth: 0 }
const rej = m => { const p = Promise.reject(new Error(m)); p.catch(() => {}); return p }
async function show(p) {
  let out = "WAITS"
  Promise.resolve(p).then(v => { out = "now " + JSON.stringify(v) }, e => { out = "now rejects(" + (e && e.message) + ")" })
  await tick()
  return out
}
const cases = [
  ["[E,A,F].copyWithin(K,1,3) copy, hasError", () => [rej("E"), "A", rej("F")], [1, 3], false, null],
  ["[E,A,F].copyWithin!(K,1,3), hasError(a)", () => [rej("E"), "A", rej("F")], [1, 3], true, null],
  ["[A,E,F,Z].copyWithin(1,0,K) copy, hasError", () => ["A", rej("E"), rej("F"), "Z"], null, false, null],
  ["[A,E,F,Z].copyWithin(1,0,K) copy, hasError at(2)", () => ["A", rej("E"), rej("F"), "Z"], null, false, 2],
  ["[A,E,Z].copyWithin(1,0,K) copy, hasError", () => ["A", rej("E"), "Z"], null, false, null],
]
for (const mode of ["Unordered", "Sequential", "Complete"]) {
  for (const [label, init, tail, mutate, index] of cases) {
    const ctx = { execution: new r.Execution(), errorContext: "p45" }
    const a = new r.Chain(init(), ctx, r.CHAIN_MODE[mode])
    await tick()
    const K = Promise.withResolvers()
    const args = tail ? [K.promise, ...tail] : [1, 0, K.promise]
    let target
    if (mutate) { r.run(a, [], "copyWithin", args, ctx, mut); target = a }
    else target = new r.Chain(r.run(a, [], "copyWithin", args, ctx, {}), ctx, r.CHAIN_MODE[mode])
    const held = await show(r.hasError(target, index === null ? [] : [index], ctx))
    K.resolve(tail ? 0 : 1); await tick()
    const after = await show(r.hasError(target, index === null ? [] : [index], ctx))
    console.log(`${mode.padEnd(10)} ${label.padEnd(48)} held: ${held.padEnd(12)} after K: ${after}`)
  }
}
