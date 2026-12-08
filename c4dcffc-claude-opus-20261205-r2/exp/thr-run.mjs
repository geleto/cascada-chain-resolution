const { r, context, turns, track, show } = await import("../probes/lib.mjs")
const M = { mutationScopeDepth: 0 }
for (const N of [50, 100, 200]) {
    globalThis.__thr = globalThis.__thrRecords = 0
    const ctx = context("thr"), mode = r.CHAIN_MODE.Unordered
    const a = new r.Chain(["a", "b", "c", "d"], ctx, mode), ds = []
    for (let i = 0; i < N; i++) { const d = Promise.withResolvers(); ds.push(d); r.run(a, [], "splice", [d.promise, 0, "v" + i], ctx, M) }
    const qs = [track(r.run(a, [], "includes", ["k", 2], ctx, {})), track(r.run(a, [], "indexOf", ["v0", 3], ctx, {})), track(r.run(a, [], "includes", ["v" + (N - 1), 1], ctx, {}))]
    await turns(2)
    for (let i = 0; i < N; i++) { ds[i].resolve(i % 3); if (i % 10 === 0) await turns(1) }
    await turns(10)
    console.log(`N=${N}: thresholds=${globalThis.__thr} recordsWalked=${globalThis.__thrRecords} results=${qs.map(show).join(",")} fatal=${ctx.execution.fatalError ? "yes" : "no"}`)
}
