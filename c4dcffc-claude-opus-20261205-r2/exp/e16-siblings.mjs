const { r, context, turns, track, show } = await import("../probes/lib.mjs")
const M = { mutationScopeDepth: 0 }
const readers = {
    "at(-1)": (a, ctx) => r.run(a, [], "at", [-1], ctx, {}),
    "at(-2)": (a, ctx) => r.run(a, [], "at", [-2], ctx, {}),
    "with(-1,w)": (a, ctx) => r.export(new r.Chain(r.run(a, [], "with", [-1, "w"], ctx, {}), ctx), [], ctx),
    "slice(-1)": (a, ctx) => r.export(new r.Chain(r.run(a, [], "slice", [-1], ctx, {}), ctx), [], ctx),
    "toSpliced(-1,1)": (a, ctx) => r.export(new r.Chain(r.run(a, [], "toSpliced", [-1, 1], ctx, {}), ctx), [], ctx),
    "lastIndexOf(p_i)": (a, ctx, i) => r.run(a, [], "lastIndexOf", ["p" + i], ctx, {}),
    "export[length-1] via a[-1]? (length)": (a, ctx) => r.lookupPath(a, ["length"], ctx),
}
for (const modeName of ["Unordered", "Sequential"]) for (const [name, read] of Object.entries(readers)) {
    const row = []
    for (const N of [100, 200, 400]) {
        globalThis.__omitSteps = globalThis.__omitCalls = 0
        const ctx = context("sib"), mode = r.CHAIN_MODE[modeName], d = Promise.withResolvers()
        const a = new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode)
        const outs = []
        for (let i = 0; i < N; i++) { r.run(a, [], "push", ["p" + i], ctx, M); outs.push(track(read(a, ctx, i))) }
        const steps = globalThis.__omitSteps
        d.resolve(["k"]); await turns(20)
        row.push(`N=${N}: issue steps=${steps} total=${globalThis.__omitSteps} pend=${outs.filter(x => !x.done).length}`)
    }
    console.log(`${modeName.padEnd(10)} ${name.padEnd(20)} ${row.join(" ; ")}`)
}
