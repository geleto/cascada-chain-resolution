// Bounded unordered pull over an all-structural (or mostly structural) Array: which shapes hang?
import { r, canon, peek, drain, ctxOf, poison, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const SHAPES = {
  "slice(0,E)": (X, E) => [X, "slice", [0, E], false],
  "fill(X,0,E)": (X, E) => [X, "fill", ["X", 0, E], false],
  "toSpliced(0,E)": (X, E) => [X, "toSpliced", [0, E], false],
  "splice!(0,E)": (X, E) => [X, "splice", [0, E], true],
  "copyWithin(0,1,E)": (X, E) => [X, "copyWithin", [0, 1, E], false],
}
for (const [name, mk] of Object.entries(SHAPES)) for (const src of ["fixed", "concatHeldTail", "concatReadyTail"])
for (const eTiming of ["ready", "deferred"]) for (const windowEnd of [1, 3]) for (const skip of [false, true]) {
  const ctx = ctxOf("st2"), m = r.CHAIN_MODE.Unordered
  const t = Promise.withResolvers(), e = Promise.withResolvers()
  const E = eTiming === "ready" ? poison("bound", ctx) : e.promise
  const base = new r.Chain(["A", "B", "C"], ctx, m)
  const X = src === "fixed" ? base : new r.Chain(r.run(base, [], "concat", [src === "concatHeldTail" ? t.promise : ["D"]], ctx, {}), ctx, m)
  const [holder, method, args, mut] = mk(X, E)
  const res = r.run(holder, [], method, args, ctx, mut ? M : {})
  const Y = mut ? holder : new r.Chain(res, ctx, m)
  const skips = []
  const cursor = r.iterate(Y, [], ctx, { windowEnd, onSkip: skip ? (f, end, cause, count) => { skips.push([f, end, count]) } : undefined })
  const items = []
  const pull = () => cursor.next().then(s => { if (s.done) return "done"; items.push(s); return pull() }, err => "REJ:" + canon(err))
  const p = pull()
  await drain(2)
  if (eTiming === "deferred") e.reject(poison("bound", ctx))
  await drain(2)
  t.resolve(["D"])
  await drain(10)
  console.log(`${name} ${src} E=${eTiming} windowEnd=${windowEnd} onSkip=${skip}`.padEnd(70), canon(await peek(p)).padEnd(16), "items", items.length, "skips", JSON.stringify(skips))
}
