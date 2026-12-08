// Three sizes, CPU per phase: N commands behind an open concat (Unordered/Sequential), no observers.
import { r, context } from "./lib.mjs"
function cpu() { const u = process.cpuUsage(); return (u.user + u.system) / 1000 }
const cmd = process.env.CMD ?? "reverse", sizes = (process.env.SIZES ?? "200,400,800").split(",").map(Number)
const out = []
for (const modeName of ["Unordered", "Sequential"]) {
    const row = []
    for (const N of sizes) {
        const ctx = context("f5t"), mode = r.CHAIN_MODE[modeName], d = Promise.withResolvers()
        const open = process.env.OPEN !== "0"
        const base = new r.Chain(["A", "B"], ctx, mode)
        const a = open ? new r.Chain(r.run(base, [], "concat", [d.promise], ctx, {}), ctx, mode) : base
        const t0 = cpu()
        for (let i = 0; i < N; i++) {
            if (cmd === "reverse") r.run(a, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
            else if (cmd === "unshift") r.run(a, [], "unshift", ["U"], ctx, { mutationScopeDepth: 0 })
            else if (cmd === "toReversed") r.run(a, [], "toReversed", [], ctx, {})
        }
        row.push(`${N}:${(cpu() - t0).toFixed(0)}ms`)
        d.resolve([])
    }
    out.push(`${modeName} ${cmd}${process.env.OPEN === "0" ? " (no open concat)" : ""} ${row.join(" ")}`)
}
console.log(out.join(" | "))
