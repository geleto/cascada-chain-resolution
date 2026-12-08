// Can a kernel scope failure still fail a whole Array after D6–D8? a = [{v:1, m}, "B"]; a![0].m(P) with the scope at a.
// While P is held, does a[1] wait? After P rejects, is a[1] blocked, and does repair at a restore it?
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : typeof v === "object" && v ? `{v:${show(v.v)}}` : String(v)
async function state(p) { let done = false, val; Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e }); await tick(); return done ? show(val) : "WAITS" }
for (const mode of ["Complete", "Sequential", "Unordered"]) {
  for (const depth of [0, 1]) {
    const ctx = { execution: new r.Execution(), errorContext: "p30" }
    const a = new r.Chain([{ v: 1, m(x) { this.v = x } }, "B"], ctx, r.CHAIN_MODE[mode])
    const d = Promise.withResolvers()
    r.run(a, [0], "m", [d.promise], ctx, { mutationScopeDepth: depth })
    const held = await state(r.lookupPath(a, [1], ctx))
    d.reject(new Error("bad")); await tick()
    const after = await state(r.lookupPath(a, [1], ctx))
    await state(r.repairPath(a, depth === 0 ? [] : [0], ctx))
    const repaired = await state(r.export(a, [], ctx))
    console.log(`${mode.padEnd(10)} scope ${depth === 0 ? "a   " : "a[0]"}: held a[1] ${held.padEnd(5)} | rejected a[1] ${after.padEnd(28)} | repaired a: ${repaired}`)
  }
}
