// probe38b (8 December 2026), on the 12d6ef4 snapshot clone. The same suffix reads behind a held part of bounded length:
// a slice of a known Array whose end k is held, so no outcome can push the suffix past the native limit.
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); for (let i = 0; i < 4; i++) await tick(); return done ? show(val) : "WAITS" }
const C = (v, ctx, mode) => new r.Chain(v, ctx, mode), mut = { mutationScopeDepth: 0 }
const part = (ctx, m, k, items) => r.run(C(items, ctx, m), [], "slice", [0, k], ctx, {})
const cases = {
  "[1,2,3].concat(S,[5,6]).at(-1)": (ctx, m, k) => r.run(C(r.run(C([1,2,3], ctx, m), [], "concat", [part(ctx, m, k, [4]), [5,6]], ctx, {}), ctx, m), [], "at", [-1], ctx, {}),
  "[1].concat(S,[9]); splice!(-3,1); at(-1)": (ctx, m, k) => { const a = C(r.run(C([1], ctx, m), [], "concat", [part(ctx, m, k, [7,8]), [9]], ctx, {}), ctx, m); r.run(a, [], "splice", [-3, 1], ctx, mut); return r.run(a, [], "at", [-1], ctx, {}) },
  "[].concat(S,[9]); splice!(1,0); at(-1)": (ctx, m, k) => { const a = C(r.run(C([], ctx, m), [], "concat", [part(ctx, m, k, [7,8]), [9]], ctx, {}), ctx, m); r.run(a, [], "splice", [1, 0], ctx, mut); return r.run(a, [], "at", [-1], ctx, {}) },
}
for (const mode of ["Sequential", "Complete", "Unordered"]) for (const [name, f] of Object.entries(cases)) {
  const run = async how => { const ctx = { execution: new r.Execution(), errorContext: "p38b" }; const d = Promise.withResolvers(); const res = f(ctx, r.CHAIN_MODE[mode], d.promise); if (how === 1) d.resolve(1); if (how === 2) d.reject(new Error("rej")); return settle(res) }
  console.log(`${mode.padEnd(10)} ${name.padEnd(42)} held: ${(await run(0)).padEnd(8)} k=1: ${(await run(1)).padEnd(8)} rejected: ${await run(2)}`)
}
