// Unordered bounded pull over slice(0, failedEnd) behind an open concat.
import { r, canon, peek, drain, ctxOf, poison } from "./h.mjs"
process.on("unhandledRejection", () => {})
const variants = process.argv.slice(2)
for (const tail of [[], [4], [4, 5]]) for (const held of [false, true]) for (const close of [true, false]) for (const windowEnd of [1, 2, undefined]) {
  const ctx = ctxOf("st1"), E = poison("bound", ctx)
  const t = Promise.withResolvers()
  const a = new r.Chain(["A", 1, 2, 3], ctx, r.CHAIN_MODE.Unordered)
  const open = new r.Chain(r.run(a, [], "concat", [held ? t.promise : tail], ctx, {}), ctx, r.CHAIN_MODE.Unordered)
  const b = new r.Chain(r.run(open, [], "slice", [0, E], ctx, {}), ctx, r.CHAIN_MODE.Unordered)
  const cursor = r.iterate(b, [], ctx, windowEnd ? { windowEnd } : {})
  const first = cursor.next().then(s => s.done ? "done" : "item", e => "REJ:" + canon(e))
  if (close) cursor.return()
  await drain(3)
  const before = canon(await peek(first))
  t.resolve(tail)
  await drain(10)
  const after = canon(await peek(first))
  const len = canon(await peek(r.lookupPath(b, ["length"], ctx)))
  console.log(`tail=${JSON.stringify(tail)} held=${held} close=${close} windowEnd=${windowEnd}`.padEnd(56), "before", before.padEnd(16), "after", after.padEnd(16), "len", len)
}
