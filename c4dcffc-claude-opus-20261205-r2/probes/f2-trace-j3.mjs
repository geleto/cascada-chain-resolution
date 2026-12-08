import { r, context, track, show, turns } from "./lib.mjs"
const held = process.argv[2] !== "ready"
const ctx = context("trace"), d0 = Promise.withResolvers(), d1 = Promise.withResolvers()
globalThis.__rid = 0
globalThis.__stk = () => new Error().stack.split(/\r?\n/).slice(3, 11).map(l => l.trim().replace(/\(.*src./, "(").replace(/^at /, "")).join(" | ")
globalThis.__trace = process.env.EARLY === "1"
const a = new r.Chain(["a", "b", "d", "e"], ctx, r.CHAIN_MODE.Unordered)
console.log("-- fill"); r.run(a, [], "fill", ["x", 1, held ? d0.promise : 5], ctx, { mutationScopeDepth: 0 })
console.log("-- copyWithin"); r.run(a, [], "copyWithin", [1, 2, held ? d1.promise : 4], ctx, { mutationScopeDepth: 0 })
globalThis.__trace = true
console.log("-- assign"); r.assignPath(a, [3], "x", ctx)
console.log("-- export"); const ex = track(r.export(a, [], ctx))
console.log("-- issued")
await turns(2); console.log("-- settle E0"); d0.resolve(5); await turns(3); console.log("-- settle E1"); d1.resolve(4); await turns(4)
console.log("export:", show(ex))
