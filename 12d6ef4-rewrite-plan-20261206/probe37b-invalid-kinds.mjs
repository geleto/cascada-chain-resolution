// probe37b (8 December 2026), on the 12d6ef4 snapshot clone. Which ready control values make a call invalid: Array method controls are
// converted natively, while an invalid length value or key fails the receiver and an out-of-range with index fails its copy.
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); await tick(); await tick(); return done ? show(val) : "WAITS" }
for (const mode of ["Sequential", "Unordered"]) {
  const t = async (name, f) => { const ctx = { execution: new r.Execution(), errorContext: "p37b" }; const a = new r.Chain(["A","B","C"], ctx, r.CHAIN_MODE[mode]); let res; try { res = f(a, ctx) } catch (e) { res = "THROW " + e.message }; const out = await settle(res); const ex = await settle(r.export(a, [], ctx)); console.log(mode.padEnd(10), name.padEnd(28), "result:", out.padEnd(30), "receiver:", ex) }
  await t('with("x",z)', (a, ctx) => r.run(a, [], "with", ["x", "z"], ctx, {}))
  await t('with(1.5,z)', (a, ctx) => r.run(a, [], "with", [1.5, "z"], ctx, {}))
  await t('splice!("x",1)', (a, ctx) => r.run(a, [], "splice", ["x", 1], ctx, { mutationScopeDepth: 0 }))
  await t('splice!(null,1)', (a, ctx) => r.run(a, [], "splice", [null, 1], ctx, { mutationScopeDepth: 0 }))
  await t('length="x"', (a, ctx) => r.assignPath(a, ["length"], "x", ctx, 0))
  await t('length=1.5', (a, ctx) => r.assignPath(a, ["length"], 1.5, ctx, 0))
  await t('length=-1', (a, ctx) => r.assignPath(a, ["length"], -1, ctx, 0))
  await t('a[{}]=z', (a, ctx) => r.assignPath(a, [{}], "z", ctx, 0))
  await t('a[-1]=z', (a, ctx) => r.assignPath(a, [-1], "z", ctx, 0))
  await t('fill!(z,"x")', (a, ctx) => r.run(a, [], "fill", ["z", "x"], ctx, { mutationScopeDepth: 0 }))
}
