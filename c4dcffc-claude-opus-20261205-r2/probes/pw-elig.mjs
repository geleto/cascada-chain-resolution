import { r, MODES, MODE_NAME, context, track, show, turns } from "./lib.mjs"
for (const mode of MODES) for (const P of [0, 1]) {
    const ctx = context(), h = Promise.withResolvers()
    const a = new r.Chain(["A"], ctx, mode)
    r.run(a, [], "splice", [h.promise, 0, "X"], ctx, { mutationScopeDepth: 0 })
    const inc = track(r.run(a, [], "includes", ["X", 1], ctx, {}))
    const idx = track(r.run(a, [], "indexOf", ["X", 1], ctx, {}))
    await turns(2)
    const early = `${show(inc)}/${show(idx)}`
    h.resolve(P); await turns(3)
    console.log(`${MODE_NAME[mode]} P=${P}: early includes/indexOf(X,1)=${early} final=${show(inc)}/${show(idx)}`)
}
