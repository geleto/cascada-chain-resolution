// F2 reach: does the windowed copyWithin double-application reach stored state without an owner write?
// init [a,b,d,e]; fill!(x,1,E0=5); copyWithin!(1,2,E1=4); then a tail consumer. Reference: all ready.
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, turns } from "./lib.mjs"
const tails = {
    "slice(0,2)": (a, ctx, out) => { out.res = track(r.export(new r.Chain(r.run(a, [], "slice", [0, 2], ctx, {}), ctx, a._mode), [], ctx)) },
    "slice(1,2)": (a, ctx, out) => { out.res = track(r.export(new r.Chain(r.run(a, [], "slice", [1, 2], ctx, {}), ctx, a._mode), [], ctx)) },
    "length=2": (a, ctx, out) => { r.assignPath(a, ["length"], 2, ctx) },
    "length=3": (a, ctx, out) => { r.assignPath(a, ["length"], 3, ctx) },
    "copyWithin(0,1,2)": (a, ctx, out) => { r.run(a, [], "copyWithin", [0, 1, 2], ctx, { mutationScopeDepth: 0 }) },
    "delete[2]": (a, ctx, out) => { r.deletePath(a, [2], ctx) },
    "none": () => {},
}
async function program(mode, kE0, kE1, order, tail) {
    const ctx = context("f2f")
    const c0 = control(kE0, { value: 5 }), c1 = control(kE1, { value: 4 })
    const a = new r.Chain(["a", "b", "d", "e"], ctx, mode)
    r.run(a, [], "fill", ["x", 1, c0.input], ctx, { mutationScopeDepth: 0 })
    r.run(a, [], "copyWithin", [1, 2, c1.input], ctx, { mutationScopeDepth: 0 })
    const out = {}
    tails[tail](a, ctx, out)
    out.early = track(r.export(a, [], ctx))
    await turns(2)
    for (const i of order) { [c0, c1][i].settle(); await turns(3) }
    await turns(3)
    out.late = track(r.export(a, [], ctx))
    out.join = track(r.run(a, [], "join", ["|"], ctx, {}))
    await turns(3)
    return Object.entries(out).map(([k, b]) => `${k}=${show(b)}`).join(" ")
}
for (const tail of Object.keys(tails)) for (const mode of MODES) {
    const ref = await program(mode, "ready", "ready", [0, 1], tail)
    const bad = []
    for (const k0 of KINDS) for (const k1 of KINDS) for (const order of [[0, 1], [1, 0]]) {
        const got = await program(mode, k0, k1, order, tail)
        if (got !== ref) bad.push(`${k0}/${k1}/${order}: ${got}`)
    }
    console.log(`${tail} ${MODE_NAME[mode]} ref{${ref}} wrong=${bad.length}/32${bad.length ? "\n   " + bad.slice(0, 2).join("\n   ") : ""}`)
}
