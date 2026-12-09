// Principle 11 on today's runtime: after a rejected control, is the failure visible to hasError
// on the mutated Array, or, for a copy, in the copy? Also an unsupported mutating method.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const mut = { mutationScopeDepth: 0 }
const show = v => v instanceof Error ? `Error(${v.message.slice(0, 40)})` : JSON.stringify(v, (k, x) => x instanceof Error ? "E" : x)
async function settle(p) { try { return await p } catch (e) { return e } }
const rejected = () => { const p = Promise.reject(new Error("K rejected")); p.catch(() => {}); return p }
const cases = [
  ["splice!(K, 0, 9) on [7,8]", [7, 8], a => r.run(a, [], "splice", [rejected(), 0, 9], a.ctx, mut), "mutation"],
  ["splice!(K, 1) on [7,8,9]", [7, 8, 9], a => r.run(a, [], "splice", [rejected(), 1], a.ctx, mut), "mutation"],
  ["splice!(1, K) on [7,8,9]", [7, 8, 9], a => r.run(a, [], "splice", [1, rejected()], a.ctx, mut), "mutation"],
  ["copyWithin!(K, 0) on [7,8,9]", [7, 8, 9], a => r.run(a, [], "copyWithin", [rejected(), 0], a.ctx, mut), "mutation"],
  ["fill!(V, K) on [7,8,9]", [7, 8, 9], a => r.run(a, [], "fill", ["V", rejected()], a.ctx, mut), "mutation"],
  ["length = K on [7,8]", [7, 8], a => r.assignPath(a, ["length"], rejected(), a.ctx, 1), "mutation"],
  ["a[K] = v on [7,8]", [7, 8], a => r.assignPath(a, [rejected()], "v", a.ctx, 1, 0), "mutation"],
  ["delete a[K] on [7,8]", [7, 8], a => r.deletePath(a, [rejected()], a.ctx, 1, 0), "mutation"],
  ["foo!() (unsupported) on [7,8]", [7, 8], a => r.run(a, [], "foo", [], a.ctx, mut), "mutation"],
  ["toSpliced(K, 0, 9) on [7,8]", [7, 8], a => r.run(a, [], "toSpliced", [rejected(), 0, 9], a.ctx, {}), "copy"],
  ["slice(0, K) on [7,8]", [7, 8], a => r.run(a, [], "slice", [0, rejected()], a.ctx, {}), "copy"],
  ["with(K, v) on [7,8]", [7, 8], a => r.run(a, [], "with", [rejected(), "v"], a.ctx, {}), "copy"],
  ["concat(K) on [7,8]", [7, 8], a => r.run(a, [], "concat", [rejected()], a.ctx, {}), "copy"],
  ["[[1,2],[3]].flat(K)", [[1, 2], [3]], a => r.run(a, [], "flat", [rejected()], a.ctx, {}), "copy"],
]
for (const mode of ["Unordered", "Sequential", "Complete"]) {
  console.log(`--- ${mode}`)
  for (const [label, init, op, kind] of cases) {
    const ctx = { execution: new r.Execution(), errorContext: "p43" }
    const a = new r.Chain(init, ctx, r.CHAIN_MODE[mode]); a.ctx = ctx
    const result = op(a)
    const direct = await settle(result)
    await tick()
    let line
    if (kind === "copy") {
      const c = new r.Chain(result, ctx, r.CHAIN_MODE[mode])
      const he = await settle(r.hasError(c, [], ctx)), len = await settle(r.lookupPath(c, ["length"], ctx))
      const errs = await settle(r.getErrors(c, [], ctx))
      line = `copy hasError ${show(he)}, length ${show(len)}, getErrors ${errs ? "yes" : "none"}, cells ${show(await settle(r.export(c, [], ctx)))}`
    } else {
      const he = await settle(r.hasError(a, [], ctx)), len = await settle(r.lookupPath(a, ["length"], ctx))
      const v0 = await settle(r.lookupPath(a, [0], ctx))
      line = `direct ${show(direct)}; receiver hasError ${show(he)}, length ${show(len)}, a[0] ${show(v0)}`
    }
    console.log(label.padEnd(32), line)
  }
}
