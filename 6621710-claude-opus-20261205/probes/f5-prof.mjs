import { r, context } from "./lib.mjs"
const N = Number(process.env.N ?? 400), ctx = context("f5p"), mode = r.CHAIN_MODE.Unordered, d = Promise.withResolvers()
const a = new r.Chain(r.run(new r.Chain(["A", "B"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode)
for (let i = 0; i < N; i++) r.run(a, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
d.resolve(["K"])
