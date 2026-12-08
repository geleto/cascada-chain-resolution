// Causal stall proof for finding G: after P settles, the event loop drains with export/hasError still pending.
// No timers or other pending work remain; beforeExit fires only when nothing else can run.
// usage: SRC=<checkout> node fG-beforeExit.mjs [Sequential|Unordered|Complete]
import { r, context, track, show } from "../probes/lib.mjs"

const mode = r.CHAIN_MODE[process.argv[2] ?? "Sequential"]
const ctx = context("fG"), d = Promise.withResolvers()
const b = new r.Chain(r.run(new r.Chain(["a", "b", "c", "d"], ctx, mode), [], "toSpliced", [-1, d.promise, "b"], ctx, {}), ctx, mode)
r.run(b, [], "copyWithin", [-1, 2], ctx, { mutationScopeDepth: 0 })
const c = new r.Chain(r.run(b, [], "toReversed", [], ctx, {}), ctx, mode)
const obs = track(r.run(c, [], "indexOf", ["x"], ctx, {}))
const out = track(r.export(c, [], ctx)), has = track(r.hasError(c, [], ctx)), errs = track(r.getErrors(c, [], ctx))
d.resolve(1)
process.on("beforeExit", () => {
    console.log(`event loop drained: indexOf=${show(obs)} export=${show(out)} hasError=${show(has)} getErrors=${show(errs)} fatal=${ctx.execution.fatalError ?? "none"}`)
    process.exitCode = [out, has, errs].some(x => !x.done) ? 3 : 0
    process.removeAllListeners("beforeExit")
})
