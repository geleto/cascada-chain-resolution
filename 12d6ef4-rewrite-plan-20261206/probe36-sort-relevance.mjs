// probe36 (8 December 2026), review-only, on the 12d6ef4 snapshot clone: is a failed comparator relevant
// to sort! when fewer than two values are defined but the Array has two or more elements?
import * as r from "file:///C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/12d6ef4-rewrite-plan-20261206/src-clone/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${Array.from(v, (x, i) => i in v ? show(x) : "hole").join(", ")}]` : String(v)
const mut = { mutationScopeDepth: 0 }
async function settle(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); await tick(); return done ? show(val) : "WAITS" }
const inputs = { "[hole, 1]": () => { const x = []; x[1] = 1; return x }, "[undefined, 1]": () => [undefined, 1], "[1]": () => [1], "[2, 1]": () => [2, 1] }
for (const mode of ["Sequential", "Complete", "Unordered"]) for (const [name, make] of Object.entries(inputs)) {
  const ctx = { execution: new r.Execution(), errorContext: "p36" }
  const a = new r.Chain(make(), ctx, r.CHAIN_MODE[mode])
  const cmp = Promise.reject(new Error("rej")); cmp.catch(() => {})
  const direct = r.run(a, [], "sort", [cmp], ctx, mut)
  await tick(); await tick()
  const exported = await settle(r.lookupPath(a, [], ctx))
  const status = await settle(r.hasError(a, [], ctx))
  console.log(`${mode.padEnd(10)} ${name.padEnd(16)} direct: ${(await settle(direct)).padEnd(14)} array: ${exported.padEnd(22)} hasError: ${status}`)
}
