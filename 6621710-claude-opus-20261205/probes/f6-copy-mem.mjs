// Depth-fixture copyWithin route as a public program: splice!(1, pending 1), then N x (push!(i); copyWithin!(0,1)).
// Measures heap growth and CPU of issuance at several sizes, plus an opposite control (fill!(i,-1) instead of copyWithin).
import { r, context, turns } from "./lib.mjs"
function cpu() { const u = process.cpuUsage(); return (u.user + u.system) / 1000 }
const M = (a, m, args, ctx) => r.run(a, [], m, args, ctx, { mutationScopeDepth: 0 })
const route = process.env.ROUTE ?? "copyWithin", held = process.env.HELD !== "0"
const sizes = (process.env.SIZES ?? "250,500,1000").split(",").map(Number)
const mode = r.CHAIN_MODE[process.env.MODE ?? "Unordered"]
const rows = []
for (const N of sizes) {
    globalThis.gc(); const h0 = process.memoryUsage().heapUsed
    const ctx = context("f6m"), d = Promise.withResolvers(), expected = ["A", "B", "C"]
    const a = new r.Chain(expected.slice(), ctx, mode)
    if (held) M(a, "splice", [1, d.promise], ctx); else M(a, "splice", [1, 1], ctx)
    expected.splice(1, 1)
    const t0 = cpu()
    for (let i = 0; i < N; i++) {
        M(a, "push", [i], ctx); expected.push(i)
        if (route === "copyWithin") { M(a, "copyWithin", [0, 1], ctx); expected.copyWithin(0, 1) }
        else if (route === "fill") { M(a, "fill", [i, -1], ctx); expected.fill(i, -1) }
    }
    const issue = cpu() - t0
    globalThis.gc(); const h1 = process.memoryUsage().heapUsed
    const t1 = cpu(); d.resolve(1); await turns(5)
    const out = await r.export(a, [], ctx); const settle = cpu() - t1
    const ok = JSON.stringify(out) === JSON.stringify(expected)
    rows.push(`N=${N} issue=${issue.toFixed(0)}ms heap=${((h1 - h0) / 1048576).toFixed(1)}MB settle=${settle.toFixed(0)}ms ${ok ? "ok" : "MISMATCH"}`)
}
console.log(`${route} held=${held} ${process.env.MODE ?? "Unordered"}: ${rows.join(" ; ")}`)
