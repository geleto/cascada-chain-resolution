// Protocol-following bounded consumer: credit skips and completed bodies via setWindow (f stays 0).
import { r, canon, peek, drain, ctxOf, poison, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
export async function consume(Y, ctx, B, { holdBodies = false } = {}) {
  let rEnd = B, credits = 0
  const items = [], skips = []
  const cursor = r.iterate(Y, [], ctx, { windowEnd: B, onSkip: (f, end, cause, count) => { skips.push(count); rEnd += count; cursor.setWindow(0, rEnd) } })
  const pull = () => cursor.next().then(async s => {
    if (s.done) return "done"
    const it = { i: "?", v: "?" }; items.push(it)
    Promise.all([s.index, r.export(s.value, [], ctx)]).then(([i, v]) => { it.i = i; it.v = canon(v) })
    if (!holdBodies) { rEnd += 1; cursor.setWindow(0, rEnd) }
    return pull()
  }, err => "REJ:" + canon(err))
  return { done: pull(), items, skips }
}
const SHAPES = {
  "slice(0,E)": (X, E) => [X, "slice", [0, E], false],
  "fill(X,0,E)": (X, E) => [X, "fill", ["X", 0, E], false],
  "toSpliced(0,E)": (X, E) => [X, "toSpliced", [0, E], false],
  "splice!(0,E)": (X, E) => [X, "splice", [0, E], true],
  "copyWithin(0,1,E)": (X, E) => [X, "copyWithin", [0, 1, E], false],
  "splice!(1,E)": (X, E) => [X, "splice", [1, E], true],
  "fill(X,1,E)": (X, E) => [X, "fill", ["X", 1, E], false],
}
if (process.argv[1].endsWith("st3.mjs")) {
const rows = new Map()
for (const [name, mk] of Object.entries(SHAPES)) for (const src of ["fixed", "concatHeldTail", "concatReadyTail"])
for (const eTiming of ["ready", "deferred"]) for (const B of [1, 2, 3, undefined]) {
  const ctx = ctxOf("st3"), m = r.CHAIN_MODE.Unordered
  const t = Promise.withResolvers(), e = Promise.withResolvers()
  const E = eTiming === "ready" ? poison("bound", ctx) : e.promise
  const base = new r.Chain(["A", "B", "C"], ctx, m)
  const X = src === "fixed" ? base : new r.Chain(r.run(base, [], "concat", [src === "concatHeldTail" ? t.promise : ["D"]], ctx, {}), ctx, m)
  const [holder, method, args, mut] = mk(X, E)
  const res = r.run(holder, [], method, args, ctx, mut ? M : {})
  const Y = mut ? holder : new r.Chain(res, ctx, m)
  const c = await consume(Y, ctx, B ?? Number.MAX_SAFE_INTEGER)
  await drain(2)
  if (eTiming === "deferred") e.reject(poison("bound", ctx))
  await drain(2)
  t.resolve(["D"])
  await drain(10)
  const out = canon(await peek(c.done)) + " items " + c.items.map(x => x.i + ":" + x.v).sort().join(",")
  const k = `${name} ${src}`
  ;(rows.get(k) ?? rows.set(k, []).get(k)).push([`E=${eTiming} B=${B}`, out])
}
for (const [k, list] of rows) {
  const outs = new Set(list.map(x => x[1]))
  if (outs.size > 1 || [...outs][0].startsWith("HELD")) { console.log("DIVERGE", k); for (const [a, b] of list) console.log("   ", a.padEnd(22), b) }
  else console.log("same   ", k.padEnd(34), [...outs][0])
}
}
