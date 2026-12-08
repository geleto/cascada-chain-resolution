// probe37 (8 December 2026), on the 12d6ef4 snapshot clone. Invalid, not rejected,
// control values: does a pending control that settles to an invalid value fail the receiver or the copy as a whole?
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
const mut = { mutationScopeDepth: 0 }
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); await tick(); await tick(); return done ? show(val) : "WAITS" }
const C = (v, ctx, mode) => new r.Chain(v, ctx, mode)
const cases = {
  "a.length=P; hasError(a)":        { v: -1, f: (ctx, m, P) => { const a = C(["A","B"], ctx, m); r.assignPath(a, ["length"], P, ctx, 0); return r.hasError(a, [], ctx) } },
  "a.length=P; a[0]":               { v: -1, f: (ctx, m, P) => { const a = C(["A","B"], ctx, m); r.assignPath(a, ["length"], P, ctx, 0); return r.lookupPath(a, [0], ctx) } },
  "a.length=P; a.slice(0,0) err":   { v: -1, f: (ctx, m, P) => { const a = C(["A","B"], ctx, m); r.assignPath(a, ["length"], P, ctx, 0); const b = C(r.run(a, [], "slice", [0, 0], ctx, {}), ctx, m); return r.hasError(b, [], ctx) } },
  "b=a.with(P,z); hasError(b)":     { v: 5, f: (ctx, m, P) => { const a = C(["A","B"], ctx, m); const b = C(r.run(a, [], "with", [P, "z"], ctx, {}), ctx, m); return r.hasError(b, [], ctx) } },
  "b=a.with(P,z).slice(0,0) err":   { v: 5, f: (ctx, m, P) => { const a = C(["A","B"], ctx, m); const b = C(r.run(a, [], "with", [P, "z"], ctx, {}), ctx, m); const c = C(r.run(b, [], "slice", [0, 0], ctx, {}), ctx, m); return r.hasError(c, [], ctx) } },
  "b=a.with(P,z)[0]":               { v: 5, f: (ctx, m, P) => { const a = C(["A","B"], ctx, m); const b = C(r.run(a, [], "with", [P, "z"], ctx, {}), ctx, m); return r.lookupPath(b, [0], ctx) } },
  "a[P]=z; hasError(a)":            { v: {}, f: (ctx, m, P) => { const a = C(["A","B"], ctx, m); r.assignPath(a, [P], "z", ctx, 0); return r.hasError(a, [], ctx) } },
}
for (const mode of ["Sequential", "Complete", "Unordered"]) for (const [name, { v, f }] of Object.entries(cases)) {
  const run = async how => { const ctx = { execution: new r.Execution(), errorContext: "p37" }; const d = Promise.withResolvers(); let res; try { res = f(ctx, r.CHAIN_MODE[mode], how === 3 ? v : d.promise) } catch (e) { return "THROW " + e.message }; if (how === 1) d.resolve(v); if (how === 2) d.reject(new Error("rej")); return settle(res) }
  console.log(`${mode.padEnd(10)} ${name.padEnd(30)} ready-invalid: ${(await run(3)).padEnd(26)} pending: ${(await run(0)).padEnd(8)} P=invalid: ${(await run(1)).padEnd(26)} rejected: ${await run(2)}`)
}
