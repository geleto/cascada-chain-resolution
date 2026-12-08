import { r, canon, peek, drain, ctxOf, poison, M } from "./h.mjs"
globalThis.__waits = new Map()
const ctx = ctxOf("st8w"), m = r.CHAIN_MODE.Unordered
const T = Promise.withResolvers(), V = Promise.withResolvers()
const c = new r.Chain(r.run(new r.Chain([poison("E", ctx)], ctx, m), [], "concat", [T.promise, ["Z"]], ctx, {}), ctx, m)
r.run(c, [], "fill", [V.promise, -2], ctx, M)
globalThis.__QTRACE = true
const early = r.hasError(c, [], ctx)
globalThis.__QTRACE = false
await drain(2); T.resolve(["Q"]); await drain(8)
console.log("early", canon(await peek(early)))
for (const [k, v] of globalThis.__waits) if (v) console.log("  open wait x" + v, k.slice(0, 700))
