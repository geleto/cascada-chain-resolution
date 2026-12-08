// probe39 (8 December 2026), on the 12d6ef4 snapshot clone. Does a read of a failed cell wait today for a
// pending value in a sibling cell? Under D2 and D10 a read of an Error cell or of the window returns one
// shared Error, which must wait for every pending value that may hold an Error.
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.errors ? v.errors.map(e => e.cause?.message ?? e.message).join("+") : (v.cause?.message ?? v.message)})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
const mut = { mutationScopeDepth: 0 }
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); await tick(); await tick(); return done ? show(val) : "WAITS" }
const C = (v, ctx, mode) => new r.Chain(v, ctx, mode)
const rejected = () => { const p = Promise.reject(new Error("cause")); p.catch(() => {}); return p }
const cases = {
  "[1,P,3].fill!(V,R); a[0]":            (ctx, m, P) => { const a = C([1, P, 3], ctx, m); r.run(a, [], "fill", ["V", rejected()], ctx, mut); return r.lookupPath(a, [0], ctx) },
  "[1,P,3].fill!(V,R); getErrors(a[0])":  (ctx, m, P) => { const a = C([1, P, 3], ctx, m); r.run(a, [], "fill", ["V", rejected()], ctx, mut); return r.getErrors(a, [0], ctx) },
  "[1,P,3,4].splice!(R,1); a[0]":         (ctx, m, P) => { const a = C([1, P, 3, 4], ctx, m); r.run(a, [], "splice", [rejected(), 1], ctx, mut); return r.lookupPath(a, [0], ctx) },
  "[1,P,3,4].splice!(R,1); a[2]":         (ctx, m, P) => { const a = C([1, P, 3, 4], ctx, m); r.run(a, [], "splice", [rejected(), 1], ctx, mut); return r.lookupPath(a, [2], ctx) },
  "[1,P,3,4].splice!(R,1); getErrors(a[2])": (ctx, m, P) => { const a = C([1, P, 3, 4], ctx, m); r.run(a, [], "splice", [rejected(), 1], ctx, mut); return r.getErrors(a, [2], ctx) },
}
for (const mode of ["Sequential", "Complete", "Unordered"]) for (const [name, f] of Object.entries(cases)) {
  const ctx = { execution: new r.Execution(), errorContext: "p39" }
  const held = Promise.withResolvers()
  const res = f(ctx, r.CHAIN_MODE[mode], held.promise)
  await tick()
  console.log(`${mode.padEnd(10)} ${name.padEnd(40)} P held: ${await settle(res)}`)
}
