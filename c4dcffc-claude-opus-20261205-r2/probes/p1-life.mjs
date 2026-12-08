// P1 lifetime: is the old child A retained exactly while some holder/operation can still return it?
// node --expose-gc p1-life.mjs
import { r, MODES, MODE_NAME, context, turns } from "./lib.mjs"

async function gcSettle() { for (let i = 0; i < 4; i++) { globalThis.gc(); await turns(2) } }

function setup(mode, edit, variant) {
    const ctx = context("life")
    const hold = Promise.withResolvers(), unrelated = Promise.withResolvers()
    const effects = []
    const host = new r.ContextChain({ log: r.externalState({ note(v) { effects.push(v) } }) }, ctx, { log: {} })
    const side = new r.Chain([unrelated.promise], ctx, mode)  // unrelated open dependency
    let A = { n: "A" }
    const ref = new WeakRef(A)
    const src = new r.Chain([A, "B", "C"], ctx, mode)
    A = undefined
    const args = edit === "E1" ? [hold.promise, 1, "X"] : [1, hold.promise]
    const removed = new r.Chain(r.run(src, [], "splice", args, ctx, { mutationScopeDepth: 0 }), ctx, mode)
    const h = r.capturePath(src, [], ctx)
    const rec = new r.Chain({}, ctx, mode)
    r.assignPath(rec, ["a"], r.lookupPath(src, [], ctx), ctx)
    r.assignPath(rec, ["b"], r.lookupPath(src, [], ctx), ctx)
    r.assignPath(rec, ["a", 0], "W", ctx)
    if (variant !== "V4") r.run(host, ["log"], "note", [r.lookupPath(rec, ["b"], ctx)], ctx, { mutationScopeDepth: 1 })
    if (variant !== "V1") {
        r.deletePath(h, [], ctx)
        r.deletePath(rec, ["b"], ctx)
        r.deletePath(src, [], ctx)
    }
    if (variant === "V3" || variant === "V4") r.deletePath(removed, [], ctx)
    return { ref, hold, rec, ctx, effects, side, keep: variant === "V1" ? [src, h, removed] : [removed] }
}

const results = []
for (const mode of MODES) for (const edit of ["E1", "E2"]) for (const variant of ["V1", "V2", "V3", "V4"]) {
    const s = setup(mode, edit, variant)
    await gcSettle()
    const aliveHeld = s.ref.deref() !== undefined
    s.hold.resolve(edit === "E1" ? 0 : 1)
    await gcSettle()
    const removedView = await r.export(s.keep.at(-1), [], s.ctx)
    const recA = await r.export(s.rec, ["a"], s.ctx)
    await gcSettle()
    const aliveAfter = s.ref.deref() !== undefined
    results.push(`${MODE_NAME[mode]}/${edit}/${variant}: A alive while held=${aliveHeld} after settle=${aliveAfter} effects=${JSON.stringify(s.effects)} removed=${JSON.stringify(removedView)} rec.a=${JSON.stringify(recA)}`)
}
console.log(results.join("\n"))
