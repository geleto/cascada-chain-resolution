// F2 candidate: pending fill end + pending copyWithin end -> a hole appears at a copied destination.
// node f2-hole.mjs
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, turns } from "./lib.mjs"

async function program({ mode, kE0, kE1, E0 = 5, E1 = 4, assign = true, init = ["a", undefined, "d", ["n", "m"]], order = [0, 1], fillStart = -3 }) {
    const ctx = context("f2")
    const c0 = control(kE0, { value: E0 }), c1 = control(kE1, { value: E1 })
    const a = new r.Chain(init, ctx, mode)
    r.run(a, [], "fill", ["x", fillStart, c0.input], ctx, { mutationScopeDepth: 0 })
    r.run(a, [], "copyWithin", [1, 2, c1.input], ctx, { mutationScopeDepth: 0 })
    if (assign) r.assignPath(a, [2], "x", ctx)
    const out = track(r.export(a, [], ctx))
    await turns(2)
    for (const i of order) { [c0, c1][i].settle(); await turns(3) }
    await turns(3)
    return show(out)
}
const rows = []
for (const mode of MODES) {
    const ref = await program({ mode, kE0: "ready", kE1: "ready" })
    const res = {}
    for (const kE0 of KINDS) for (const kE1 of KINDS) for (const order of [[0, 1], [1, 0]])
        res[`${kE0}/${kE1}/${order}`] = await program({ mode, kE0, kE1, order })
    const bad = Object.entries(res).filter(([, v]) => v !== ref)
    rows.push(`${MODE_NAME[mode]} ref=${ref} wrong=${bad.length}/${Object.keys(res).length} ${bad.map(([k, v]) => k + "=" + v).join(" ")}`)
}
console.log(rows.join("\n"))
// variants (Unordered, both ordered thenables)
const U = r.CHAIN_MODE.Unordered
const variants = {
    "no assign": { assign: false },
    "all strings": { init: ["a", "b", "d", "e"] },
    "fill start 1": { fillStart: 1 },
    "E1 held only": { kE0: "ready" },
    "E0 held only": { kE1: "ready" },
}
for (const [name, v] of Object.entries(variants)) {
    const base = { mode: U, kE0: "ordered", kE1: "ordered", ...v }
    const ref = await program({ ...base, kE0: "ready", kE1: "ready" })
    const got = await program(base)
    const gotNative = await program({ ...base, kE0: base.kE0 === "ready" ? "ready" : "native", kE1: base.kE1 === "ready" ? "ready" : "native" })
    console.log(`variant ${name}: ref=${ref} ordered=${got} native=${gotNative}`)
}
