// Item 5 window analysis: today's Sequential behavior for a failed concat part, then at(-1), push!, reverse!; and a failed deletion count.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
const mut = { mutationScopeDepth: 0 }
const rd = (a, ctx) => async p => show(await Promise.resolve(r.lookupPath(a, p, ctx)).catch(e => e))
const call = async (a, ctx, m, args, opts = mut) => show(await Promise.resolve(r.run(a, [], m, args, ctx, opts)).catch(e => e))
for (const mode of ["Sequential", "Unordered"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p24" }
  const src = new r.Chain([1, 2, 3], ctx, r.CHAIN_MODE[mode])
  const part = Promise.withResolvers()
  const a = new r.Chain(r.run(src, [], "concat", [part.promise, [5, 6]], ctx, {}), ctx, r.CHAIN_MODE[mode])
  part.reject(new Error("bad part")); await tick()
  const R = rd(a, ctx)
  const at = async i => show(await Promise.resolve(r.run(a, [], "at", [i], ctx, {})).catch(e => e))
  console.log(`${mode} [1,2,3].concat(rejected, [5,6]): ${[await R([0]), await R([3]), await R([4]), await R([5])].join(" ")} length ${await R(["length"])}; at(-1) ${await at(-1)}`)
  console.log(`  push!(7) -> ${await call(a, ctx, "push", [7])}; a[6] ${await R([6])}; at(-1) ${await at(-1)}`)
  await call(a, ctx, "reverse", [])
  console.log(`  reverse!(): a[0] ${await R([0])} a[1] ${await R([1])} a[2] ${await R([2])} a[3] ${await R([3])}; hasError ${await r.hasError(a, [], ctx)}`)
}
for (const mode of ["Sequential", "Unordered"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p24" }
  const a = new r.Chain(["A", "B", "C", "D"], ctx, r.CHAIN_MODE[mode])
  const d = Promise.withResolvers()
  r.run(a, [], "splice", [1, d.promise], ctx, mut)
  d.reject(new Error("bad count")); await tick()
  const R = rd(a, ctx)
  console.log(`${mode} ["A".."D"].splice!(1, rejected): ${[await R([0]), await R([1]), await R([2]), await R([3])].join(" ")} length ${await R(["length"])}`)
  console.log(`  push!("Y") -> ${await call(a, ctx, "push", ["Y"])}; a[4] ${await R([4])}; then reverse!: a[0] ${(await call(a, ctx, "reverse", []), await R([0]))}`)
}
