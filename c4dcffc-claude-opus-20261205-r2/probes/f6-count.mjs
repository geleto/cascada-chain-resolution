// F6 counters: layout derivations and range walks during issuance and during settlement+export, three sizes.
import { r, context, turns } from "./lib.mjs"
const M = (a, m, args, ctx) => r.run(a, [], m, args, ctx, { mutationScopeDepth: 0 })
const route = process.env.ROUTE ?? "copyWithin"
const sizes = (process.env.SIZES ?? "125,250,500").split(",").map(Number), rows = []
for (const N of sizes) {
    globalThis.__f6 = { derive: 0, range: 0 }
    const ctx = context("f6c"), d = Promise.withResolvers(), a = new r.Chain(["A", "B", "C"], ctx, r.CHAIN_MODE.Unordered)
    M(a, "splice", [1, d.promise], ctx)
    for (let i = 0; i < N; i++) { M(a, "push", [i], ctx); M(a, route, route === "fill" ? [i, -1] : [0, 1], ctx) }
    const issue = { ...globalThis.__f6 }
    globalThis.__f6 = { derive: 0, range: 0 }
    d.resolve(1); await turns(5); await r.export(a, [], ctx)
    rows.push(`N=${N} issue derive=${issue.derive} range=${issue.range} | settle derive=${globalThis.__f6.derive} range=${globalThis.__f6.range}`)
}
console.log(`${route}: ` + rows.join(" ; "))
