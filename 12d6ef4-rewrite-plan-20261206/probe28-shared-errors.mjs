// Do the cells one failure makes uncertain share one Error object today, and how many leaves does getErrors report?
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const mut = { mutationScopeDepth: 0 }
const errAt = async (a, path, ctx) => { try { const v = await r.lookupPath(a, path, ctx); return v instanceof Error ? v : null } catch (e) { return e } }
const leaves = e => e === null ? 0 : e.errors ? e.errors.length : 1
async function report(label, a, ctx, n, direct) {
  const cells = []; for (let i = 0; i < n; i++) cells.push(await errAt(a, [i], ctx))
  const errs = cells.filter(Boolean), distinct = new Set(errs).size
  const causes = new Set(errs.map(e => e.cause)).size
  const all = await Promise.resolve(r.getErrors(a, [], ctx)).catch(e => e)
  const d = direct === undefined ? "" : `; direct result is ${direct === null ? "healthy" : errs.includes(direct) ? "the same object" : (errs[0] && direct.cause === errs[0].cause ? "a different object, same cause" : "a different Error")}`
  console.log(`${label}: ${errs.length} Error cells, ${distinct} distinct objects (${causes} distinct causes); getErrors(a) has ${leaves(all)} leaf/leaves${d}`)
}
for (const mode of ["Complete", "Sequential", "Unordered"]) {
  {
    const ctx = { execution: new r.Execution(), errorContext: "p28" }
    const a = new r.Chain([1, 2, 3, 4, 5, 6], ctx, r.CHAIN_MODE[mode])
    const d = Promise.withResolvers()
    const res = r.run(a, [], "fill", ["V", d.promise], ctx, mut)
    d.reject(new Error("bad start")); await tick()
    const direct = await Promise.resolve(res).then(v => v instanceof Error ? v : null, e => e)
    if (mode !== "Complete") await report(`${mode.padEnd(10)} [1..6].fill!(V, rejected)`, a, ctx, 6, direct)
  }
  {
    const ctx = { execution: new r.Execution(), errorContext: "p28" }
    const a = new r.Chain(["A", "B", "C", "D", "E", "F"], ctx, r.CHAIN_MODE[mode])
    const d = Promise.withResolvers()
    const res = r.run(a, [], "splice", [1, d.promise], ctx, mut)
    d.reject(new Error("bad count")); await tick()
    const direct = await Promise.resolve(res).then(v => v instanceof Error ? v : null, e => e)
    if (mode !== "Complete") await report(`${mode.padEnd(10)} [A..F].splice!(1, rejected)`, a, ctx, 6, direct)
  }
  {
    const ctx = { execution: new r.Execution(), errorContext: "p28" }
    const src = new r.Chain([1, 2], ctx, r.CHAIN_MODE[mode])
    const d = Promise.withResolvers()
    const x = new r.Chain(r.run(src, [], "concat", [d.promise, [5, 6, 7]], ctx, {}), ctx, r.CHAIN_MODE[mode])
    d.reject(new Error("bad part")); await tick()
    if (mode !== "Complete") await report(`${mode.padEnd(10)} [1,2].concat(rejected, [5,6,7])`, x, ctx, 6)
  }
}
