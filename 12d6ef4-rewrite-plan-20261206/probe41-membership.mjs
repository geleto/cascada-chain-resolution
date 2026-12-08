// probe41 (8 December 2026), on the 12d6ef4 snapshot clone. Guaranteed membership after
// failures that lose positions but keep the value: Codex's case of two failed deletions
// with "X" concatenated between them, a failed comparator, and a failed start with items.
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
const mut = { mutationScopeDepth: 0 }
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); await tick(); return done ? show(val) : "WAITS" }
const C = (v, ctx, mode) => new r.Chain(v, ctx, mode)
const cases = {
  "[A,B].splice!(0,P) ++ [X] ++ [C,D].splice!(0,P); includes(X)": { v: 1, f: (ctx, m, P) => {
    const a = C(["A", "B"], ctx, m); r.run(a, [], "splice", [0, P], ctx, mut)
    const b = C(["C", "D"], ctx, m); r.run(b, [], "splice", [0, P], ctx, mut)
    const x = C(r.run(a, [], "concat", [["X"], r.lookupPath(b, [], ctx)], ctx, {}), ctx, m)
    return r.run(x, [], "includes", ["X"], ctx, {}) } },
  "same; includes(Z)": { v: 1, f: (ctx, m, P) => {
    const a = C(["A", "B"], ctx, m); r.run(a, [], "splice", [0, P], ctx, mut)
    const b = C(["C", "D"], ctx, m); r.run(b, [], "splice", [0, P], ctx, mut)
    const x = C(r.run(a, [], "concat", [["X"], r.lookupPath(b, [], ctx)], ctx, {}), ctx, m)
    return r.run(x, [], "includes", ["Z"], ctx, {}) } },
  "[A].concat(P, [X], P); includes(X)": { v: [], f: (ctx, m, P) => {
    const a = C(["A"], ctx, m)
    const x = C(r.run(a, [], "concat", [P, ["X"], P], ctx, {}), ctx, m)
    return r.run(x, [], "includes", ["X"], ctx, {}) } },
  "[A,X,B].splice!(P,0,Y); includes(X)": { v: 1, f: (ctx, m, P) => {
    const a = C(["A", "X", "B"], ctx, m); r.run(a, [], "splice", [P, 0, "Y"], ctx, mut)
    return r.run(a, [], "includes", ["X"], ctx, {}) } },
  "[A,X,B].splice!(P,0,Y); includes(Y)": { v: 1, f: (ctx, m, P) => {
    const a = C(["A", "X", "B"], ctx, m); r.run(a, [], "splice", [P, 0, "Y"], ctx, mut)
    return r.run(a, [], "includes", ["Y"], ctx, {}) } },
}
for (const mode of ["Sequential", "Complete", "Unordered"]) for (const [name, { v, f }] of Object.entries(cases)) {
  const run = async how => { const ctx = { execution: new r.Execution(), errorContext: "p41" }; const d = Promise.withResolvers(); const res = f(ctx, r.CHAIN_MODE[mode], d.promise); if (how === 1) d.resolve(v); if (how === 2) d.reject(new Error("rej")); return settle(res) }
  console.log(`${mode.padEnd(10)} ${name.padEnd(62)} pending: ${(await run(0)).padEnd(10)} ready: ${(await run(1)).padEnd(10)} rejected: ${await run(2)}`)
}
