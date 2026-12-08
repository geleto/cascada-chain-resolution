// Issuance CPU of N commands behind an open concat (Unordered), no observers. N = 150, 300.
import { r, context } from "./lib.mjs"
function cpu() { const u = process.cpuUsage(); return (u.user + u.system) / 1000 }
const cmds = (process.env.CMDS ?? "reverse").split(",")
const out = []
for (const cmd of cmds) {
    const row = []
    for (const N of [150, 300]) {
        const ctx = context("f5h"), mode = r.CHAIN_MODE.Unordered, d = Promise.withResolvers()
        const a = new r.Chain(r.run(new r.Chain(["A", "B"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode)
        const t0 = cpu()
        for (let i = 0; i < N; i++) {
            if (cmd === "reverse") r.run(a, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
            if (cmd === "push") r.run(a, [], "push", ["P"], ctx, { mutationScopeDepth: 0 })
            if (cmd === "shift") r.run(a, [], "shift", [], ctx, { mutationScopeDepth: 0 })
            if (cmd === "unshift") r.run(a, [], "unshift", ["U"], ctx, { mutationScopeDepth: 0 })
            if (cmd === "fill") r.run(a, [], "fill", ["F", 1, 2], ctx, { mutationScopeDepth: 0 })
            if (cmd === "assign0") r.assignPath(a, [0], "W", ctx)
            if (cmd === "toReversed") r.run(a, [], "toReversed", [], ctx, {})
        }
        row.push(cpu() - t0)
        d.resolve([])
    }
    out.push(`${cmd}: N=150 ${row[0].toFixed(0)}ms N=300 ${row[1].toFixed(0)}ms ratio ${(row[1] / Math.max(row[0], 16)).toFixed(1)}`)
}
console.log(out.join(" | "))
