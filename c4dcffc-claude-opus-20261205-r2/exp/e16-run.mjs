const { r, context, turns, track } = await import("../probes/lib.mjs")
const M = { mutationScopeDepth: 0 }
for (const modeName of ["Unordered", "Sequential", "Complete"]) for (const read of [-1, 0, null]) {
    const row = []
    for (const N of [100, 200, 400]) {
        globalThis.__omitSteps = globalThis.__omitCalls = 0
        const ctx = context("e16"), mode = r.CHAIN_MODE[modeName], d = Promise.withResolvers()
        const a = new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode)
        const reads = []
        for (let i = 0; i < N; i++) { r.run(a, [], "push", ["p" + i], ctx, M); if (read !== null) reads.push(track(r.run(a, [], "at", [read], ctx, {}))) }
        const issueSteps = globalThis.__omitSteps, issueCalls = globalThis.__omitCalls
        d.resolve(["k"]); await turns(20)
        const bad = reads.filter((x, i) => !x.done || x.value !== (read === -1 ? "p" + i : "a")).length
        row.push(`N=${N}: issue calls=${issueCalls} layer steps=${issueSteps} (total ${globalThis.__omitSteps}) bad=${bad}`)
    }
    console.log(`${modeName.padEnd(10)} ${read === null ? "no reader" : `at(${read})`.padEnd(9)} ${row.join(" ; ")}`)
}
