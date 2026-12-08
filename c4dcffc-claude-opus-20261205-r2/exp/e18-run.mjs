const { r, context } = await import("../probes/lib.mjs")
const ctx = context("e18"), mode = r.CHAIN_MODE.Unordered, d = Promise.withResolvers()
const a = new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode)
for (let i = 0; i < 4; i++) r.run(a, [], "push", ["p" + i], ctx, { mutationScopeDepth: 0 })
globalThis.__shape = true
r.run(a, [], "at", [-1], ctx, {})
