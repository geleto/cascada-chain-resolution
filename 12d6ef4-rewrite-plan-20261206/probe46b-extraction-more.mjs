// probe46b (10 December 2026), on the current kernel: a properly flagged slot (failed path
// write through an absent index), pop!, a loop item, and the receiver reverse! returns,
// each against the path lookup of the same value.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const mut = { mutationScopeDepth: 0 }
const rej = m => { const p = Promise.reject(new Error(m)); p.catch(() => {}); return p }
const show = v => v instanceof Error ? `Err(${v.kind ?? ""}:${(v.cause && v.cause.message) || v.message})`
  : Array.isArray(v) ? `[${Array.from(v, show).join(",")}]`
  : v && typeof v === "object" ? `{${Object.entries(v).map(([k, x]) => k + ":" + show(x)).join(",")}}` : String(v)
async function settle(p) {
  let done = false, val, how = ""
  Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e; how = "rejects " })
  await tick()
  return done ? how + show(val) : "WAITS"
}
const kinds = {
  record: () => [99, { k: 1 }],
  array: () => [99, [1, 2]],
  payloadError: () => [99, rej("E")],
  flagged: "flag",
}
async function observe(m, ctx, outer, x) {
  const b = new r.Chain(r.lookupPath(outer, [1], ctx), ctx, m)
  const pair = new r.Chain([r.lookupPath(b, [], ctx)], ctx, m)
  return `value ${(await settle(r.export(x, [], ctx))).padEnd(28)} hasError ${(await settle(r.hasError(x, [], ctx))).padEnd(6)} getErrors ${(await settle(r.getErrors(x, [], ctx))).padEnd(28)} same ${await settle(r.run(pair, [], "includes", [r.lookupPath(x, [], ctx)], ctx, {}))}`
}
const spellings = {
  "outer[1]": async (o, ctx, m) => new r.Chain(r.lookupPath(o, [1], ctx), ctx, m),
  "outer.at(1)": async (o, ctx, m) => new r.Chain(r.run(o, [], "at", [1], ctx, {}), ctx, m),
  "outer.pop!()": async (o, ctx, m) => new r.Chain(r.run(o, [], "pop", [], ctx, mut), ctx, m),
  "loop item 1": async (o, ctx, m) => { const c = r.iterate(o, [], ctx); const s0 = await c.next(); const s1 = await c.next(); return s1.done ? new r.Chain("DONE", ctx, m) : s1.value instanceof Error ? new r.Chain(s1.value, ctx, m) : s1.value },
}
for (const mode of ["Sequential", "Unordered", "Complete"]) {
  const m = r.CHAIN_MODE[mode]
  for (const [kind, init] of Object.entries(kinds)) {
    for (const [spell, f] of Object.entries(spellings)) {
      const ctx = { execution: new r.Execution(), errorContext: "p46b" }
      let outer
      if (init === "flag") { const a = new Array(2); a[0] = 99; outer = new r.Chain(a, ctx, m); r.assignPath(outer, [1, "x"], 1, ctx) }
      else outer = new r.Chain(init(), ctx, m)
      await tick()
      const bOuter = outer
      // capture b before a possible pop!
      const b = new r.Chain(r.lookupPath(bOuter, [1], ctx), ctx, m)
      let x
      try { x = await f(outer, ctx, m) } catch (e) { x = new r.Chain(e, ctx, m) }
      await tick()
      const pair = new r.Chain([r.lookupPath(b, [], ctx)], ctx, m)
      const line = `value ${(await settle(r.export(x, [], ctx))).padEnd(30)} hasError ${(await settle(r.hasError(x, [], ctx))).padEnd(6)} getErrors ${(await settle(r.getErrors(x, [], ctx))).padEnd(30)} same ${await settle(r.run(pair, [], "includes", [r.lookupPath(x, [], ctx)], ctx, {}))}`
      console.log(`${mode.padEnd(10)} ${kind.padEnd(12)} ${spell.padEnd(13)} ${line}`)
    }
  }
  // the receiver a mutating call returns, against the lookup after the call
  for (const spell of ["y = a.reverse!()", "a.reverse!(); y = a"]) {
    const ctx = { execution: new r.Execution(), errorContext: "p46b" }
    const a = new r.Chain([1, { k: 1 }, 3], ctx, m)
    await tick()
    const before = new r.Chain(r.lookupPath(a, [], ctx), ctx, m)
    let y
    if (spell.startsWith("y = a")) y = new r.Chain(r.run(a, [], "reverse", [], ctx, mut), ctx, m)
    else { r.run(a, [], "reverse", [], ctx, mut); y = new r.Chain(r.lookupPath(a, [], ctx), ctx, m) }
    await tick()
    const pairA = new r.Chain([r.lookupPath(a, [], ctx)], ctx, m)
    const pairB = new r.Chain([r.lookupPath(before, [], ctx)], ctx, m)
    const sameA = await settle(r.run(pairA, [], "includes", [r.lookupPath(y, [], ctx)], ctx, {}))
    const sameB = await settle(r.run(pairB, [], "includes", [r.lookupPath(y, [], ctx)], ctx, {}))
    r.run(a, [], "push", [9], ctx, mut); r.assignPath(a, [1, "k"], 2, ctx); await tick()
    console.log(`${mode.padEnd(10)} ${spell.padEnd(26)} y ${await settle(r.export(y, [], ctx))}  [a].includes(y) ${sameA}  [before].includes(y) ${sameB}  a after push/write ${await settle(r.export(a, [], ctx))}`)
  }
}
