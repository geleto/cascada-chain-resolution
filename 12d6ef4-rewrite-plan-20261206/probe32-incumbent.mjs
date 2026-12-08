// probe32 (8 December 2026), on the 12d6ef4 snapshot clone. Does today's runtime answer at once where v30's failure rules would make the read wait?
// Each read's answer holds in every success outcome of the pending part P.
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
const mut = { mutationScopeDepth: 0 }
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); await tick(); return done ? show(val) : "WAITS" }
const cases = {
  "[1].concat(P,[9]); splice!(-3,1); at(-1)": async (ctx, mode, P) => { const a = new r.Chain(r.run(new r.Chain([1], ctx, mode), [], "concat", [P, [9]], ctx, {}), ctx, mode); r.run(a, [], "splice", [-3, 1], ctx, mut); return r.run(a, [], "at", [-1], ctx, {}) },
  "[].concat(P,[9]); splice!(1,0); at(-1)": async (ctx, mode, P) => { const a = new r.Chain(r.run(new r.Chain([], ctx, mode), [], "concat", [P, [9]], ctx, {}), ctx, mode); r.run(a, [], "splice", [1, 0], ctx, mut); return r.run(a, [], "at", [-1], ctx, {}) },
  "[].concat(P,[9]); copyWithin!(2,2,4); at(-1)": async (ctx, mode, P) => { const a = new r.Chain(r.run(new r.Chain([], ctx, mode), [], "concat", [P, [9]], ctx, {}), ctx, mode); r.run(a, [], "copyWithin", [2, 2, 4], ctx, mut); return r.run(a, [], "at", [-1], ctx, {}) },
  "[1,2,3].concat(P); fill!(0,0,-2); with(2,'z')[0]": async (ctx, mode, P) => { const a = new r.Chain(r.run(new r.Chain([1, 2, 3], ctx, mode), [], "concat", [P], ctx, {}), ctx, mode); r.run(a, [], "fill", [0, 0, -2], ctx, mut); const b = new r.Chain(r.run(a, [], "with", [2, "z"], ctx, {}), ctx, mode); return r.lookupPath(b, [0], ctx) },
  "[7].concat(P,[8,9]); copyWithin!(-1,-3,-2); at(-2)": async (ctx, mode, P) => { const a = new r.Chain(r.run(new r.Chain([7], ctx, mode), [], "concat", [P, [8, 9]], ctx, {}), ctx, mode); r.run(a, [], "copyWithin", [-1, -3, -2], ctx, mut); return r.run(a, [], "at", [-2], ctx, {}) },
}
for (const mode of ["Sequential", "Complete", "Unordered"]) for (const [name, f] of Object.entries(cases)) {
  const ctx = { execution: new r.Execution(), errorContext: "p32" }
  const d = Promise.withResolvers()
  const pending = await settle(f(ctx, r.CHAIN_MODE[mode], d.promise))
  const ctx2 = { execution: new r.Execution(), errorContext: "p32" }
  const d2 = Promise.withResolvers()
  const res = f(ctx2, r.CHAIN_MODE[mode], d2.promise); d2.resolve(["a", "b", "c", "d"]); const ok = await settle(res)
  console.log(`${mode.padEnd(10)} ${name.padEnd(48)} P pending: ${pending.padEnd(8)} P = [a,b,c,d]: ${ok}`)
}
