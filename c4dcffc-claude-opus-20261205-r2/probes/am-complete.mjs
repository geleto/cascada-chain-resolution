// Bounded cursor (windowEnd + onSkip) over [S1,S2]+missing(M ready) per mode: first pull outcome.
import { r, MODES, MODE_NAME, context, turns, show, track, fmt } from "./lib.mjs"
for (const mode of MODES) for (const bounded of [false, true]) for (const withSkip of [false, true]) {
    const ctx = context("amc")
    const src = new r.Chain(["S1", "S2"], ctx, mode)
    r.appendMissingOutput(src, r.validationError("M", ctx, r.ERROR_KIND.OperationInputFailed), ctx)
    const skips = []
    let end = 1
    const opts = bounded ? { windowEnd: end } : {}
    if (withSkip) opts.onSkip = (f, e, c, n) => { skips.push(n); end += n; cur.setWindow(0, end) }
    const cur = r.iterate(src, [], ctx, opts)
    const first = track(Promise.resolve(cur.next()).then(s => s.done ? "done" : "item"))
    await turns(20)
    console.log(`${MODE_NAME[mode]} bounded=${bounded} onSkip=${withSkip}: first=${show(first)} skips=${skips.join(",")}`)
}
