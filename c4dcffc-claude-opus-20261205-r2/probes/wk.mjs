// Work scaling at three sizes with a positive control. Logical output held small; one quantity varies (N).
// Measures CPU time (process.cpuUsage) for issuance, settlement and observation separately.
import { r, context, turns, track, show } from "./lib.mjs"

const patterns = {
    // N pending windowed copies over a fixed 4-slot Array, an early export, then settle all newest-first.
    "copyWithin history": async (N, ctx, mode) => {
        const a = new r.Chain(["a", "b", "c", "d"], ctx, mode), ds = []
        for (let i = 0; i < N; i++) { const d = Promise.withResolvers(); ds.push(d); r.run(a, [], "copyWithin", [0, 1, d.promise], ctx, { mutationScopeDepth: 0 }) }
        return { a, settle: () => { for (let i = N - 1; i >= 0; i--) ds[i].resolve(i % 2 ? 2 : 4) } }
    },
    // Double reversal pairs over an open concat, N pairs (F4 neighbourhood), early includes + hasError.
    "reverse pairs over open concat": async (N, ctx, mode) => {
        const d = Promise.withResolvers()
        const a = new r.Chain(r.run(new r.Chain(["A", "B"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode)
        for (let i = 0; i < N; i++) r.run(a, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
        return { a, settle: () => d.resolve(["K"]) }
    },
    // N point writes behind a pending slice count, with early point readers at 0 and 1 (F3 neighbourhood).
    "point writes behind open slice": async (N, ctx, mode) => {
        const d = Promise.withResolvers()
        const a = new r.Chain(r.run(new r.Chain(["A", "B", "C"], ctx, mode), [], "slice", [0, d.promise], ctx, {}), ctx, mode)
        for (let i = 0; i < N; i++) r.assignPath(a, [i % 3], "W" + i, ctx)
        return { a, settle: () => d.resolve(3) }
    },
}
function cpu() { const u = process.cpuUsage(); return (u.user + u.system) / 1000 }
async function measure(name, N, mode) {
    const ctx = context("wk")
    let t0 = cpu()
    const { a, settle } = await patterns[name](N, ctx, mode)
    const obs = [track(r.export(a, [], ctx)), track(r.hasError(a, [], ctx)), track(r.run(a, [], "includes", ["A"], ctx, {}))]
    const issue = cpu() - t0
    await turns(2)
    t0 = cpu(); settle(); await turns(20); const settleMs = cpu() - t0
    t0 = cpu(); const late = track(r.export(a, [], ctx)); await turns(5); const lateMs = cpu() - t0
    return { issue, settleMs, lateMs, out: obs.map(show).join(" ").slice(0, 60) + " | " + show(late).slice(0, 30) }
}
// Positive control: a deliberately quadratic harness loop (must show ~4x per doubling).
function quadratic(N) { const t0 = cpu(); let x = 0; for (let i = 0; i < N * 40; i++) for (let j = 0; j < N * 40; j++) x += i ^ j; return { ms: cpu() - t0, x } }
const sizes = [250, 500, 1000]
console.log("positive control (quadratic harness loop):", sizes.map(n => `${n}:${quadratic(n).ms.toFixed(1)}ms`).join(" "))
for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered, r.CHAIN_MODE.Complete]) for (const name of Object.keys(patterns)) {
    const rows = []
    for (const N of sizes) { await measure(name, Math.min(N, 64), mode); rows.push([N, await measure(name, N, mode)]) }
    const ratio = k => (rows[2][1][k] / Math.max(rows[0][1][k], 0.5)).toFixed(1)
    console.log(`${Object.keys(r.CHAIN_MODE).find(k => r.CHAIN_MODE[k] === mode)} ${name}: ` + rows.map(([n, m]) => `N=${n} issue=${m.issue.toFixed(1)} settle=${m.settleMs.toFixed(1)} late=${m.lateMs.toFixed(1)}`).join(" ; ") + ` | x4 ratios issue=${ratio("issue")} settle=${ratio("settleMs")} late=${ratio("lateMs")} | ${rows[2][1].out}`)
}
