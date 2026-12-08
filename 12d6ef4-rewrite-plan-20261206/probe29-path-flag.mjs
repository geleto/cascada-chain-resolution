// Does a kernel path failure still create an own flag on an Array element (a flagged hole), independently of positional flags?
// a = [1]; a[3].x = 1 (traverses a missing index); then read length, a[3], hasError, repair a[3], read again.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${Array.from({length: v.length}, (_, i) => i in v ? show(v[i]) : "hole").join(", ")}]` : String(v)
async function val(p) { try { return show(await p) } catch (e) { return show(e) } }
for (const mode of ["Complete", "Sequential", "Unordered"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p29" }
  const a = new r.Chain([1], ctx, r.CHAIN_MODE[mode])
  const w = await val(r.assignPath(a, [3, "x"], 1, ctx))
  const len = await val(r.lookupPath(a, ["length"], ctx))
  const at3 = await val(r.lookupPath(a, [3], ctx))
  const has = await val(r.hasError(a, [], ctx))
  const rev = new r.Chain(r.run(a, [], "toReversed", [], ctx, {}), ctx, r.CHAIN_MODE[mode])
  const rev0 = await val(r.lookupPath(rev, [0], ctx))
  await val(r.repairPath(a, [3], ctx)); await tick()
  const after = await val(r.export(a, [], ctx))
  console.log(`${mode.padEnd(10)} write: ${w}; length ${len}; a[3] ${at3}; hasError ${has}; toReversed()[0] ${rev0} | after repair a[3]: ${after}`)
}
