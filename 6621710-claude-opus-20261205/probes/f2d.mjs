// F2: host-call argument export and nested export observe the phantom hole?
import { r, MODES, MODE_NAME, context, track, show, turns, fmt } from "./lib.mjs"
async function run(mode, held) {
    const ctx = context("f2d"), seen = []
    const host = new r.ContextChain({ log: r.externalState({ note(v) { seen.push(fmt(v)) } }) }, ctx, { log: {} })
    const d0 = Promise.withResolvers(), d1 = Promise.withResolvers()
    const a = new r.Chain(["a", "b", "d", "e"], ctx, mode)
    r.run(a, [], "fill", ["x", 1, held ? d0.promise : 5], ctx, { mutationScopeDepth: 0 })
    r.run(a, [], "copyWithin", [1, 2, held ? d1.promise : 4], ctx, { mutationScopeDepth: 0 })
    r.assignPath(a, [2], "x", ctx)
    const call = track(r.run(host, ["log"], "note", [r.lookupPath(a, [], ctx)], ctx, { mutationScopeDepth: 1 }))
    const rec = new r.Chain({ inner: r.lookupPath(a, [], ctx) }, ctx, mode)
    const nested = track(r.export(rec, [], ctx))
    const two = track(r.export(new r.Chain([r.lookupPath(a, [], ctx), r.lookupPath(a, [], ctx)], ctx, mode), [], ctx))
    await turns(2); d0.resolve(5); await turns(3); d1.resolve(4); await turns(4)
    return `host=${JSON.stringify(seen)} call=${show(call)} nested=${show(nested)} two=${show(two)}`
}
for (const mode of MODES) console.log(`${MODE_NAME[mode]}\n   ref: ${await run(mode, false)}\n   got: ${await run(mode, true)}`)
