// probe38 (8 December 2026), on the 12d6ef4 snapshot clone. A pending concat part of unknown length can push a known suffix
// past the native length limit, so suffix reads are not unanimous while the part is held.
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : v && v.errors ? `Errs(${v.errors.map(e => e.kind ?? e.message).join(",")})` : Array.isArray(v) ? `[${v.length > 6 ? "len " + v.length : v.map(show).join(", ")}]` : String(v)
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); for (let i = 0; i < 4; i++) await tick(); return done ? show(val) : "WAITS" }
const C = (v, ctx, mode) => new r.Chain(v, ctx, mode)
const huge = name => new Array(name.startsWith("getErrors") ? 0xffffffff : 0xffffffff - 4)
const cases = {
  "[1,2,3].concat(P,[5,6]).at(-1)": (ctx, m, P) => { const a = C(r.run(C([1,2,3], ctx, m), [], "concat", [P, [5,6]], ctx, {}), ctx, m); return r.run(a, [], "at", [-1], ctx, {}) },
  "hasError([1,2,3].concat(P,[5,6]).at(-1))": (ctx, m, P) => { const a = C(r.run(C([1,2,3], ctx, m), [], "concat", [P, [5,6]], ctx, {}), ctx, m); return r.hasError(C(r.run(a, [], "at", [-1], ctx, {}), ctx, m), [], ctx) },
  "getErrors([].concat(P,[E]).toReversed().at(0))": (ctx, m, P) => { const E = r.createPoisonError("E", ctx); const a = C(r.run(C([], ctx, m), [], "concat", [P, [E]], ctx, {}), ctx, m); const b = C(r.run(a, [], "toReversed", [], ctx, {}), ctx, m); return r.getErrors(C(r.run(b, [], "at", [0], ctx, {}), ctx, m), [], ctx) },
}
for (const mode of ["Sequential", "Complete", "Unordered"]) for (const [name, f] of Object.entries(cases)) {
  const run = async how => { const ctx = { execution: new r.Execution(), errorContext: "p38" }; const d = Promise.withResolvers(); const res = f(ctx, r.CHAIN_MODE[mode], d.promise); if (how === 1) d.resolve([]); if (how === 2) d.resolve(huge(name)); return settle(res) }
  console.log(`${mode.padEnd(10)} ${name.padEnd(46)} held: ${(await run(0)).padEnd(8)} P=[]: ${(await run(1)).padEnd(22)} P=huge: ${await run(2)}`)
}
