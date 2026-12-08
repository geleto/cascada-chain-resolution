// probe40 (8 December 2026), on the 12d6ef4 snapshot clone. Does today's upper bound use a ready removal
// behind a pending cut? An additive upper bound that ignores removals would make these reads wait.
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
const mut = { mutationScopeDepth: 0 }
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); await tick(); return done ? show(val) : "WAITS" }
const C = (v, ctx, mode) => new r.Chain(v, ctx, mode)
const cases = {
  "[A,B,C,D].splice!(1,P); shift!(); a[3]":  (ctx, m, P) => { const a = C(["A","B","C","D"], ctx, m); r.run(a, [], "splice", [1, P], ctx, mut); r.run(a, [], "shift", [], ctx, mut); return r.lookupPath(a, [3], ctx) },
  "[A,B,C,D].splice!(1,P); pop!(); a[3]":    (ctx, m, P) => { const a = C(["A","B","C","D"], ctx, m); r.run(a, [], "splice", [1, P], ctx, mut); r.run(a, [], "pop", [], ctx, mut); return r.lookupPath(a, [3], ctx) },
  "[A,B,C,D].splice!(1,P); a[4]":            (ctx, m, P) => { const a = C(["A","B","C","D"], ctx, m); r.run(a, [], "splice", [1, P], ctx, mut); return r.lookupPath(a, [4], ctx) },
}
for (const mode of ["Unordered", "Sequential", "Complete"]) for (const [name, f] of Object.entries(cases)) {
  const ctx = { execution: new r.Execution(), errorContext: "p40" }
  const held = Promise.withResolvers()
  console.log(`${mode.padEnd(10)} ${name.padEnd(40)} P held: ${await settle(f(ctx, r.CHAIN_MODE[mode], held.promise))}`)
}
