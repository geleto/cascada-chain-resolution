// Fixed-size histories behind an open concat: each step leaves the logical length unchanged.
// Issuance CPU at three sizes, plus a deliberately quadratic positive control in the same process.
import { r, context, turns, track, show } from "./lib.mjs"
function cpu() { const u = process.cpuUsage(); return (u.user + u.system) / 1000 }
const M = (a, m, args, ctx) => r.run(a, [], m, args, ctx, { mutationScopeDepth: 0 })
const STEPS = {
    "unshift+shift": (a, ctx) => { M(a, "unshift", ["U"], ctx); M(a, "shift", [], ctx) },
    "push+pop": (a, ctx) => { M(a, "push", ["P"], ctx); M(a, "pop", [], ctx) },
    "unshift+pop": (a, ctx) => { M(a, "unshift", ["U"], ctx); M(a, "pop", [], ctx) },
    "reverse": (a, ctx) => { M(a, "reverse", [], ctx) },
    "fill": (a, ctx) => { M(a, "fill", ["F", 0, 1], ctx) },
    "copyWithin": (a, ctx) => { M(a, "copyWithin", [0, 1, 2], ctx) },
    "with->chain": null,
    "set a[0]": (a, ctx) => { r.assignPath(a, [0], "W", ctx) },
}
const only = process.env.STEP ? process.env.STEP.split(",") : Object.keys(STEPS).filter(k => STEPS[k])
const sizes = (process.env.SIZES ?? "200,400,800").split(",").map(Number)
function quadratic(N) { const t0 = cpu(); let x = 0; for (let i = 0; i < N * 40; i++) for (let j = 0; j < N * 40; j++) x += i ^ j; return cpu() - t0 }
console.log("positive control:", sizes.map(n => `${n}:${quadratic(n).toFixed(0)}ms`).join(" "))
for (const modeName of (process.env.MODES ?? "Unordered,Sequential").split(",")) for (const step of only) for (const open of [true, false]) {
    const row = []
    for (const N of sizes) {
        const ctx = context("f6"), mode = r.CHAIN_MODE[modeName], d = Promise.withResolvers()
        const base = new r.Chain(["A", "B"], ctx, mode)
        const a = open ? new r.Chain(r.run(base, [], "concat", [d.promise], ctx, {}), ctx, mode) : base
        const t0 = cpu()
        for (let i = 0; i < N; i++) STEPS[step](a, ctx)
        const issue = cpu() - t0
        const out = track(r.export(a, [], ctx))
        d.resolve(["K"]); await turns(20)
        row.push(`${N}:${issue.toFixed(0)}ms`)
        if (N === sizes.at(-1)) row.push(`-> ${show(out).slice(0, 40)}`)
    }
    console.log(`${modeName} ${step}${open ? "" : " (no open concat)"} ${row.join(" ")}`)
}
