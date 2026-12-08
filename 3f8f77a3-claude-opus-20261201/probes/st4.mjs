// Bounded consumer that credits skips, issues one pull and closes immediately (issued pull must finish).
import { r, canon, peek, drain, ctxOf, poison, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const SHAPES = {
  "slice(0,E)": (X, E) => [X, "slice", [0, E], false],
  "fill(X,0,E)": (X, E) => [X, "fill", ["X", 0, E], false],
  "copyWithin(0,1,E)": (X, E) => [X, "copyWithin", [0, 1, E], false],
  "splice!(0,E)": (X, E) => [X, "splice", [0, E], true],
  "concat(F)": (X, E) => [X, "concat", [E, ["Z"]], false],
}
const rows = new Map()
for (const [name, mk] of Object.entries(SHAPES)) for (const src of ["fixed", "concatHeldTail"])
for (const eTiming of ["ready", "deferred"]) for (const B of [1, 2]) {
  const ctx = ctxOf("st4"), m = r.CHAIN_MODE.Unordered
  const t = Promise.withResolvers(), e = Promise.withResolvers()
  const E = eTiming === "ready" ? poison("bound", ctx) : e.promise
  const base = new r.Chain(["A", "B", "C"], ctx, m)
  const X = src === "fixed" ? base : new r.Chain(r.run(base, [], "concat", [t.promise], ctx, {}), ctx, m)
  const [holder, method, args, mut] = mk(X, E)
  const res = r.run(holder, [], method, args, ctx, mut ? M : {})
  const Y = mut ? holder : new r.Chain(res, ctx, m)
  let rEnd = B; const skips = []
  const cursor = r.iterate(Y, [], ctx, { windowEnd: B, onSkip: (f, end, cause, count) => { skips.push(count); rEnd += count; cursor.setWindow(0, rEnd) } })
  const first = cursor.next().then(s => s.done ? "done" : Promise.all([s.index, r.export(s.value, [], ctx)]).then(([i, v]) => i + ":" + canon(v)), err => "REJ:" + canon(err))
  const closed = cursor.return()
  await drain(2)
  if (eTiming === "deferred") e.reject(poison("bound", ctx))
  await drain(2)
  t.resolve(["D"])
  await drain(10)
  const out = canon(await peek(first)) + " skips " + JSON.stringify(skips)
  const k = `${name} ${src} B=${B}`
  ;(rows.get(k) ?? rows.set(k, []).get(k)).push([`E=${eTiming}`, out])
}
for (const [k, list] of rows) {
  const outs = new Set(list.map(x => x[1].split(" skips")[0]))
  console.log(outs.size > 1 || [...outs][0].startsWith("HELD") ? "DIVERGE" : "same   ", k.padEnd(34), list.map(([a, b]) => a + " " + b).join("  |  "))
}
