// F6: one held splice count in front of N ready (push!, copyWithin!(0,1)) steps settles super-quadratically.
// This is the copyWithin route of test/fixtures/array-history-depth.mjs, which exhausts a 4 GB heap at N=5000.
// a = Chain(["A","B","C"]); splice!(1, P); repeat N: push!(i); copyWithin!(0, 1); P <- 1; export(a)
// Opposites: fill!(i, -1) instead of copyWithin; a ready count splice!(1, 1).
import { r, ctxOf, turns, M, cpu, quadratic } from "./w.mjs"
const sizes = (process.argv[3] ?? "250,500,1000").split(",").map(Number)
async function settle(N, { route = "copyWithin", heldCount = true } = {}) {
    const ctx = ctxOf("f6"), P = Promise.withResolvers(), expected = ["A", "B", "C"]
    const a = new r.Chain(expected.slice(), ctx, r.CHAIN_MODE.Unordered)
    r.run(a, [], "splice", [1, heldCount ? P.promise : 1], ctx, M)
    expected.splice(1, 1)
    for (let i = 0; i < N; i++) {
        r.run(a, [], "push", [i], ctx, M); expected.push(i)
        if (route === "copyWithin") { r.run(a, [], "copyWithin", [0, 1], ctx, M); expected.copyWithin(0, 1) }
        else { r.run(a, [], "fill", [i, -1], ctx, M); expected.fill(i, -1) }
    }
    const t = cpu()
    P.resolve(1)
    await turns(5)
    const out = await r.export(a, [], ctx)
    return { ms: cpu() - t, ok: JSON.stringify(out) === JSON.stringify(expected) }
}
const row = async (label, f) => {
    const m = []
    for (const N of sizes) m.push([N, await f(N)])
    const ratio = (m.at(-1)[1].ms / Math.max(m[0][1].ms, 1)).toFixed(1)
    console.log(`${label.padEnd(40)} ${m.map(([n, x]) => `N=${n}: ${x.ms.toFixed(0)} ms${x.ok ? "" : " WRONG"}`).join("  ")}  x${ratio} over ${sizes.at(-1) / sizes[0]}x N`)
}
console.log(`${"positive control (quadratic loop)".padEnd(40)} ${sizes.map(n => `N=${n}: ${quadratic(n).toFixed(0)} ms`).join("  ")}`)
await row("copyWithin route, held count: settle", N => settle(N))
await row("opposite: fill route, held count", N => settle(N, { route: "fill" }))
await row("opposite: copyWithin route, ready count", N => settle(N, { heldCount: false }))
