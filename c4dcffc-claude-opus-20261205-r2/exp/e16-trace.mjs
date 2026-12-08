const { r, context } = await import("../probes/lib.mjs")
globalThis.__trace = true
const ctx = context("e16"), mode = r.CHAIN_MODE.Unordered, d = Promise.withResolvers()
const a = new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode)
for (let i = 0; i < 60; i++) { r.run(a, [], "push", ["p" + i], ctx, { mutationScopeDepth: 0 }); r.run(a, [], "at", [-1], ctx, {}) }
