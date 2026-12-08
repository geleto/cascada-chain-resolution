// F5 candidate: issuance work of N reversals over an open concat, separated by phase and observer.
import { r, context, turns, track, show } from "./lib.mjs"
function cpu() { const u = process.cpuUsage(); return (u.user + u.system) / 1000 }
const OBS = {
    none: null,
    export: (a, ctx) => r.export(a, [], ctx),
    hasError: (a, ctx) => r.hasError(a, [], ctx),
    includes: (a, ctx) => r.run(a, [], "includes", ["A"], ctx, {}),
    "a[0]": (a, ctx) => r.export(a, [0], ctx),
    length: (a, ctx) => r.lookupPath(a, ["length"], ctx),
}
async function run(modeName, N, obs, openConcat = true, observeEach = false) {
    const mode = r.CHAIN_MODE[modeName], ctx = context("f5")
    const d = Promise.withResolvers()
    const base = new r.Chain(["A", "B"], ctx, mode)
    const a = openConcat ? new r.Chain(r.run(base, [], "concat", [d.promise], ctx, {}), ctx, mode) : base
    let t0 = cpu()
    for (let i = 0; i < N; i++) {
        r.run(a, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
        if (observeEach && OBS[obs]) OBS[obs](a, ctx)
    }
    const rev = cpu() - t0
    t0 = cpu()
    const o = OBS[obs] && !observeEach ? track(OBS[obs](a, ctx)) : undefined
    const ob = cpu() - t0
    await turns(2)
    t0 = cpu(); d.resolve(["K"]); await turns(10); const st = cpu() - t0
    return { rev, ob, st, out: o ? show(o) : "-" }
}
const sizes = (process.env.SIZES ?? "200,400,800").split(",").map(Number)
for (const modeName of ["Unordered", "Sequential"]) for (const obs of Object.keys(OBS)) {
    const rows = []
    for (const N of sizes) rows.push([N, await run(modeName, N, obs)])
    console.log(`${modeName} obs=${obs}: ` + rows.map(([n, m]) => `N=${n} reverses=${m.rev.toFixed(0)} observe=${m.ob.toFixed(0)} settle=${m.st.toFixed(0)} -> ${m.out}`).join(" ; "))
}
// control: dense base without open concat
for (const N of sizes) { const m = await run("Unordered", N, "includes", false); console.log(`control no-concat Unordered N=${N}: reverses=${m.rev.toFixed(0)} observe=${m.ob.toFixed(0)} -> ${m.out}`) }
