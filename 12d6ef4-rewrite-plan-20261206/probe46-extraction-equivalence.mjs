// probe46 (10 December 2026), on the current kernel. Does a method that hands out an existing
// element (at, pop!, shift!, find) behave like the path lookup outer[0] for every kind of slot?
// For each slot kind and spelling: the value received, hasError, identity against a capture of
// outer[0] taken first ([b].includes(x)), and isolation from a later write outer[0].k = 2.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const mut = { mutationScopeDepth: 0 }
const rej = m => { const p = Promise.reject(new Error(m)); p.catch(() => {}); return p }
const show = v => v instanceof Error ? `Err(${v.kind ?? ""}:${(v.cause && v.cause.message) || v.message})`
  : Array.isArray(v) ? `[${Array.from(v, show).join(",")}]`
  : v && typeof v === "object" ? `{${Object.entries(v).map(([k, x]) => k + ":" + show(x)).join(",")}}` : String(v)
async function settle(p) {
  let done = false, val
  Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e })
  await tick()
  return done ? show(val) : "WAITS"
}
const kinds = {
  primitive: () => [7, 99],
  record: () => [{ k: 1 }, 99],
  array: () => [[1, 2], 99],
  payloadError: () => [rej("E"), 99],
  hole: () => { const a = new Array(2); a[1] = 99; return a },
  flagged: "flag",
  pending: "pending",
}
const spellings = {
  "outer[0]": (o, ctx) => r.lookupPath(o, [0], ctx),
  "outer.at(0)": (o, ctx) => r.run(o, [], "at", [0], ctx, {}),
  "outer.find(f)": (o, ctx) => r.run(o, [], "find", [() => true], ctx, {}),
  "outer.shift!()": (o, ctx) => r.run(o, [], "shift", [], ctx, mut),
}
for (const mode of ["Sequential", "Unordered", "Complete"]) {
  for (const [kind, init] of Object.entries(kinds)) {
    for (const [spell, f] of Object.entries(spellings)) {
      const ctx = { execution: new r.Execution(), errorContext: "p46" }
      const m = r.CHAIN_MODE[mode]
      let held
      let outer
      if (init === "flag") { outer = new r.Chain([{ k: 1 }, 99], ctx, m); r.poisonPath(outer, [0], new Error("F"), ctx) }
      else if (init === "pending") { held = Promise.withResolvers(); outer = new r.Chain([held.promise, 99], ctx, m) }
      else outer = new r.Chain(init(), ctx, m)
      await tick()
      const b = new r.Chain(r.lookupPath(outer, [0], ctx), ctx, m)
      const x = new r.Chain(f(outer, ctx), ctx, m)
      const pair = new r.Chain([r.lookupPath(b, [], ctx)], ctx, m)
      const same = r.run(pair, [], "includes", [r.lookupPath(x, [], ctx)], ctx, {})
      const val0 = r.export(x, [], ctx)
      const err0 = r.hasError(x, [], ctx)
      const v0 = await settle(val0), e0 = await settle(err0), s0 = await settle(same)
      let line = `${mode.padEnd(10)} ${kind.padEnd(12)} ${spell.padEnd(15)} value ${v0.padEnd(16)} hasError ${e0.padEnd(6)} [b].includes(x) ${s0.padEnd(6)}`
      if (held) {
        held.resolve({ k: 1 }); await tick()
        line += ` | resolved: value ${await settle(r.export(x, [], ctx))} same ${await settle(r.run(pair, [], "includes", [r.lookupPath(x, [], ctx)], ctx, {}))}`
      }
      if (kind === "record" && spell !== "outer.shift!()") {
        r.assignPath(outer, [0, "k"], 2, ctx); await tick()
        line += ` | after outer[0].k=2: x ${await settle(r.export(x, [], ctx))}, outer[0] ${await settle(r.export(outer, [0], ctx))}`
      }
      console.log(line)
    }
  }
}
