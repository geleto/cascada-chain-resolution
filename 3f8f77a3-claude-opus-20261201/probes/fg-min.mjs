// F-G minimal witness. SRC=<checkout> node fg-min.mjs
import { r, canon, peek, drain, ctxOf, M } from "./h.mjs"
for (const order of ["payload then start (failing)", "start then payload (opposite)"]) {
  const ctx = ctxOf("fg"), S = Promise.withResolvers(), Y = Promise.withResolvers()
  const a = new r.Chain(["Z", "A"], ctx, r.CHAIN_MODE.Complete)
  const removed = new r.Chain(r.run(a, [], "splice", [S.promise, 0, Y.promise], ctx, M), ctx)
  const read2 = r.lookupPath(a, [2], ctx), len = r.lookupPath(a, ["length"], ctx), has = r.hasError(a, [], ctx)
  if (order.startsWith("payload")) { Y.resolve("Y"); await drain(2); S.resolve(2) } else { S.resolve(2); await drain(2); Y.resolve("Y") }
  await drain(8)
  console.log(order.padEnd(32), "a[2]:", canon(await peek(read2)), " length:", canon(await peek(len)), " hasError:", canon(await peek(has)),
    " export:", canon(await peek(r.export(a, [], ctx))), " removed:", canon(await peek(r.export(removed, [], ctx))), " (native: Z,A,Y)")
}
