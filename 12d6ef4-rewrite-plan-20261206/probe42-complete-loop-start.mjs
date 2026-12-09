// Today's Complete Chain: does a loop's first item, or a whole lookup, wait for a pending control
// whose failure cannot leave a window (only Error cells or nothing), and for ones that can?
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const mut = { mutationScopeDepth: 0 }
async function state(p) {
  let done = false, err = false
  Promise.resolve(p).then(() => { done = true }, () => { done = true; err = true })
  await tick()
  return done ? (err ? "rejects" : "now") : "WAITS"
}
const scenarios = [
  // [label, can a failure leave a window or a whole-Array failure in the plan's rules?, setup(ctx, K) -> chain]
  ["copyWithin!(1, 0, K) on [1,2,3]", "no", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "copyWithin", [1, 0, K], ctx, mut); return a }],
  ["copyWithin!(K, 0) on [1,2,3]", "no", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "copyWithin", [K, 0], ctx, mut); return a }],
  ["fill!(V, 1, K) on [1,2,3]", "no", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "fill", ["V", 1, K], ctx, mut); return a }],
  ["fill!(V, K) on [1,2,3]", "no", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "fill", ["V", K], ctx, mut); return a }],
  ["delete a[K] on [1,2,3]", "no", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.deletePath(a, [K], ctx, 1, 0); return a }],
  ["splice!(K, 0) on [1,2,3]", "no", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "splice", [K, 0], ctx, mut); return a }],
  ["splice!(K, 0, x) on [1,2,3]", "no", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "splice", [K, 0, "x"], ctx, mut); return a }],
  ["splice!(3, K) on [1,2,3]", "no (D17)", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "splice", [3, K], ctx, mut); return a }],
  ["[1,2,3].with(K, z), loop over the copy", "no", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); return new r.Chain(r.run(a, [], "with", [K, "z"], ctx, {}), ctx, mode) }],
  ["[[1,2],[]].flat(K), loop over the copy", "no (two-level)", (ctx, K, mode) => { const a = new r.Chain([[1, 2], []], ctx, mode); return new r.Chain(r.run(a, [], "flat", [K], ctx, {}), ctx, mode) }],
  ["[P].sort!() with P pending", "no (one value)", (ctx, K, mode) => { const a = new r.Chain([K], ctx, mode); r.run(a, [], "sort", [], ctx, mut); return a }],
  ["push!(P) on [1,2,3]", "no (payload)", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "push", [K], ctx, mut); return a }],
  ["splice!(1, K); length = 0", "no (removed)", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "splice", [1, K], ctx, mut); r.assignPath(a, ["length"], 0, ctx, 1); return a }],
  ["splice!(1, K); loop over slice(0, 1)", "no (excluded)", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "splice", [1, K], ctx, mut); return new r.Chain(r.run(a, [], "slice", [0, 1], ctx, {}), ctx, mode) }],
  ["[1,2].concat(K, [8,9]).slice(-2)", "no (suffix)", (ctx, K, mode) => { const a = new r.Chain([1, 2], ctx, mode); const c = new r.Chain(r.run(a, [], "concat", [K, [8, 9]], ctx, {}), ctx, mode); return new r.Chain(r.run(c, [], "slice", [-2], ctx, {}), ctx, mode) }],
  ["splice!(1, K) on [1,2,3]", "YES", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.run(a, [], "splice", [1, K], ctx, mut); return a }],
  ["a[K] = v on [1,2,3]", "YES", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.assignPath(a, [K], "v", ctx, 1, 0); return a }],
  ["length = K on [1,2,3]", "YES", (ctx, K, mode) => { const a = new r.Chain([1, 2, 3], ctx, mode); r.assignPath(a, ["length"], K, ctx, 1); return a }],
  ["[1,2].concat(K)", "YES", (ctx, K, mode) => { const a = new r.Chain([1, 2], ctx, mode); return new r.Chain(r.run(a, [], "concat", [K], ctx, {}), ctx, mode) }],
]
const resolveWith = { "[P].sort!() with P pending": 5, "push!(P) on [1,2,3]": 4, "[1,2].concat(K)": [3], "[1,2].concat(K, [8,9]).slice(-2)": [3] }
console.log("Complete Chain today; 'now' = settled within one timer tick while K is held")
console.log("scenario".padEnd(44), "window/whole possible".padEnd(22), "loop first item".padEnd(16), "whole lookup")
for (const [label, possible, setup] of scenarios) {
  const ctx = { execution: new r.Execution(), errorContext: "p42" }
  const K = Promise.withResolvers()
  const chain = setup(ctx, K.promise, r.CHAIN_MODE.Complete)
  const cursor = r.iterate(chain, [], ctx)
  const first = await state(cursor.next())
  const whole = await state(r.lookupPath(chain, [], ctx))
  console.log(label.padEnd(44), possible.padEnd(22), first.padEnd(16), whole)
  K.resolve(label in resolveWith ? resolveWith[label] : 1); await tick(); cursor.return?.()
}
