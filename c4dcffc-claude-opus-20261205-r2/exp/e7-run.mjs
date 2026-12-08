const { r, context, track, show } = await import("../probes/lib.mjs")
const mode = r.CHAIN_MODE.Sequential
const ctx = context("fG"), d = Promise.withResolvers()
const b = new r.Chain(r.run(new r.Chain(["a", "b", "c", "d"], ctx, mode), [], "toSpliced", [-1, d.promise, "b"], ctx, {}), ctx, mode)
console.log("after toSpliced", (globalThis.__lazy ?? []).length)
r.run(b, [], "copyWithin", [-1, 2], ctx, { mutationScopeDepth: 0 })
console.log("after copyWithin", (globalThis.__lazy ?? []).length)
const c = new r.Chain(r.run(b, [], "toReversed", [], ctx, {}), ctx, mode)
console.log("after toReversed", (globalThis.__lazy ?? []).length)
const obs = track(r.run(c, [], "indexOf", ["x"], ctx, {}))
console.log("after indexOf", (globalThis.__lazy ?? []).length)
const out = track(r.export(c, [], ctx))
console.log("after export", (globalThis.__lazy ?? []).length)
d.resolve(1)
process.on("beforeExit", () => {
    console.log(`indexOf=${show(obs)} export=${show(out)}`)
    for (const [i, x] of (globalThis.__lazy ?? []).entries()) {
        const { width, at, root0, ...rest } = x
        console.log(i, JSON.stringify({ ...rest, nowMin: width.minimum, nowMax: width.maximum, rootNowMin: root0.minimum, rootNowMax: root0.maximum, rootNowLen: typeof root0.length, rootExact: root0.exact && JSON.stringify(root0.exact.value), rootWaiting: root0.exact?.waiting?.size }), "\n    created at:", at)
    }
    process.removeAllListeners("beforeExit")
})
