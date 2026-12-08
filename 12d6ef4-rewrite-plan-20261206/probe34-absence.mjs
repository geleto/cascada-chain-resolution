// probe34 (8 December 2026), on the 12d6ef4 snapshot clone. Absence and presence answers whose proof uses
// the success-outcome width bounds, while a control that the window rules would turn into a window is pending.
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
const mut = { mutationScopeDepth: 0 }
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); await tick(); return done ? show(val) : "WAITS" }
const C = (v, ctx, mode) => new r.Chain(v, ctx, mode)
const cases = {
  "[A,B,C,D].splice!(1,P); a[5]":        { v: 2, f: (ctx, m, P) => { const a = C(["A","B","C","D"], ctx, m); r.run(a, [], "splice", [1, P], ctx, mut); return r.lookupPath(a, [5], ctx) } },
  "[A,B,C,D].splice!(1,P); at(-6)":      { v: 2, f: (ctx, m, P) => { const a = C(["A","B","C","D"], ctx, m); r.run(a, [], "splice", [1, P], ctx, mut); return r.run(a, [], "at", [-6], ctx, {}) } },
  "[A,B,C,D].splice!(1,P); slice(5)":    { v: 2, f: (ctx, m, P) => { const a = C(["A","B","C","D"], ctx, m); r.run(a, [], "splice", [1, P], ctx, mut); return r.run(a, [], "slice", [5], ctx, {}) } },
  "[A,B,C,D].splice!(1,P); includes(Z,4)": { v: 2, f: (ctx, m, P) => { const a = C(["A","B","C","D"], ctx, m); r.run(a, [], "splice", [1, P], ctx, mut); return r.run(a, [], "includes", ["Z", 4], ctx, {}) } },
  "[A,B,C,D].splice!(1,P); indexOf(Z,4)": { v: 2, f: (ctx, m, P) => { const a = C(["A","B","C","D"], ctx, m); r.run(a, [], "splice", [1, P], ctx, mut); return r.run(a, [], "indexOf", ["Z", 4], ctx, {}) } },
  "[A,B,C].slice(0,P)[5]":               { v: 2, f: (ctx, m, P) => { const a = C(["A","B","C"], ctx, m); const b = C(r.run(a, [], "slice", [0, P], ctx, {}), ctx, m); return r.lookupPath(b, [5], ctx) } },
  "[[A,B],C].flat(P).with(1,z)[1]":      { v: 1, f: (ctx, m, P) => { const a = C([["A","B"],"C"], ctx, m); const b = C(r.run(a, [], "flat", [P], ctx, {}), ctx, m); const c = C(r.run(b, [], "with", [1, "z"], ctx, {}), ctx, m); return r.lookupPath(c, [1], ctx) } },
  "[[A,B],C].flat(P)[3]":                { v: 1, f: (ctx, m, P) => { const a = C([["A","B"],"C"], ctx, m); const b = C(r.run(a, [], "flat", [P], ctx, {}), ctx, m); return r.lookupPath(b, [3], ctx) } },
}
for (const mode of ["Sequential", "Complete", "Unordered"]) for (const [name, { v, f }] of Object.entries(cases)) {
  const run = async how => { const ctx = { execution: new r.Execution(), errorContext: "p34" }; const d = Promise.withResolvers(); const res = f(ctx, r.CHAIN_MODE[mode], d.promise); if (how === 1) d.resolve(v); if (how === 2) d.reject(new Error("rej")); return settle(res) }
  console.log(`${mode.padEnd(10)} ${name.padEnd(40)} pending: ${(await run(0)).padEnd(10)} P=${v}: ${(await run(1)).padEnd(10)} rejected: ${await run(2)}`)
}
