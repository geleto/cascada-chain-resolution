// Finding G witness: a search over a reversed copy of a receiver whose copyWithin! waits on the receiver's
// open length strands the later export and hasError of that reversed copy.
//
//   b = Chain(Chain(["a","b","c","d"]).toSpliced(-1, P, "b"))   P held (any count)
//   b.copyWithin!(-1, 2)                                          ready arguments
//   c = Chain(b.toReversed())
//   c.indexOf("x")                                                observer, issued before settlement
//   export(c), hasError(c)
//   P <- 1                    expect export ["c","c","b","a"], hasError false
//
// Prediction recorded before the run: export and hasError stay pending in every mode; the opposites settle.
// usage: SRC=<checkout> node fG-reverse-indexof-stall.mjs
import { r, context, turns, track, show } from "../probes/lib.mjs"

const M = { mutationScopeDepth: 0 }
const held = () => { const d = Promise.withResolvers(); d.promise.catch(() => {}); return d }
const variants = {
    "witness: toSpliced(-1,P) + copyWithin!(-1,2) + toReversed + indexOf": {},
    "opposite: no observer": { obs: null },
    "opposite: includes observer": { obs: "includes" },
    "opposite: lastIndexOf observer": { obs: "lastIndexOf" },
    "opposite: no copyWithin!": { cw: false },
    "opposite: no toReversed": { rev: false },
    "opposite: ready count": { readyCount: true },
    "variant: held receiver instead of toSpliced": { recv: "held" },
    "variant: open concat receiver": { recv: "concat" },
    "variant: fill!(z,-1) instead of copyWithin!": { cw: "fill" },
    "variant: reverse! instead of toReversed": { rev: "bang" },
    "variant: slice() instead of toReversed": { rev: "slice" },
}
const modes = ["Sequential", "Unordered", "Complete"]
for (const [name, v] of Object.entries(variants)) {
    const cells = []
    for (const modeName of modes) {
        const ctx = context("fG"), mode = r.CHAIN_MODE[modeName], d = held()
        let b
        if (v.recv === "held") b = new r.Chain(d.promise, ctx, mode)
        else if (v.recv === "concat") b = new r.Chain(r.run(new r.Chain(["a", "b"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode)
        else b = new r.Chain(r.run(new r.Chain(["a", "b", "c", "d"], ctx, mode), [], "toSpliced", [-1, v.readyCount ? 1 : d.promise, "b"], ctx, {}), ctx, mode)
        if (v.cw === "fill") r.run(b, [], "fill", ["z", -1], ctx, M)
        else if (v.cw !== false) r.run(b, [], "copyWithin", [-1, 2], ctx, M)
        let c = b
        if (v.rev === "bang") r.run(b, [], "reverse", [], ctx, M)
        else if (v.rev === "slice") c = new r.Chain(r.run(b, [], "slice", [], ctx, {}), ctx, mode)
        else if (v.rev !== false) c = new r.Chain(r.run(b, [], "toReversed", [], ctx, {}), ctx, mode)
        const obsMethod = "obs" in v ? v.obs : "indexOf"
        const obs = obsMethod && track(r.run(c, [], obsMethod, ["x"], ctx, {}))
        const out = track(r.export(c, [], ctx)), has = track(r.hasError(c, [], ctx))
        await turns(2)
        d.resolve(v.recv === "held" ? ["a", "b", "c", "b"] : v.recv === "concat" ? ["c", "b"] : 1)
        await turns(8)
        const late = track(r.export(c, [], ctx))
        await turns(4)
        cells.push(`${modeName}: export=${show(out)} hasError=${show(has)} obs=${obs ? show(obs) : "-"} lateExport=${show(late)}`)
    }
    console.log(name + "\n   " + cells.join("\n   "))
}
