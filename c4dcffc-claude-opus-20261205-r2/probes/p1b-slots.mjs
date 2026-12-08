// P1b: per-slot reads after settlement, repair of the positional flag, pre-splice historical holder.
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, turns, poisonE } from "./lib.mjs"

const out = []
for (const mode of MODES) for (const kind of ["ready", "native", "ordered"]) for (const oc of ["1", "0", "E"]) {
    const ctx = context("P1b"), E = poisonE(ctx, "E")
    const ctl = control(kind, oc === "E" ? { error: E } : { value: Number(oc) })
    const src = new r.Chain([{ n: "A" }, "B", "C"], ctx, mode)
    const h0 = r.capturePath(src, [], ctx)                 // historical holder before the splice
    const rec = new r.Chain({}, ctx, mode)
    r.assignPath(rec, ["old"], r.lookupPath(src, [], ctx), ctx)   // alias captured before the splice
    const removed = new r.Chain(r.run(src, [], "splice", [ctl.input, 1, "X"], ctx, { mutationScopeDepth: 0 }), ctx, mode)
    const h = r.capturePath(src, [], ctx)
    r.assignPath(rec, ["old", 1], "Q", ctx)                // write through the pre-splice alias
    const slots = c => [0, 1, 2, 3].map(i => track(r.export(c, [i], ctx)))
    const poisoned = c => [0, 1, 2, 3].map(i => track(r.isPoisoned(c, [i], ctx)))
    const pre = { src: slots(src), srcP: poisoned(src), h0: track(r.export(h0, [], ctx)), old: track(r.export(rec, ["old"], ctx)) }
    ctl.settle()
    await turns(4)
    const rep = track(r.repairPath(src, [3], ctx))
    const post = { src: slots(src), h: slots(h), hP: poisoned(h), err: track(r.getErrors(src, [], ctx)), has: track(r.hasError(src, [], ctx)) }
    await turns(3)
    const s = a => a.map(show).join(",")
    out.push(`${MODE_NAME[mode]}/${kind}/S=${oc}: before-repair src=[${s(pre.src)}] isP=[${s(pre.srcP)}] h0=${show(pre.h0)} old=${show(pre.old)} | repair[3]=${show(rep)} src=[${s(post.src)}] h=[${s(post.h)}] h.isP=[${s(post.hP)}] getErrors=${show(post.err)} hasError=${show(post.has)} removed=${show(track(r.export(removed, [], ctx)))}`)
}
console.log(out.join("\n"))
