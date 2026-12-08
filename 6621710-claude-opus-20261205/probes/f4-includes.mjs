// F4 candidate: includes never settles after every control settled. Sparse base + pending concat + reverse.
import { r, MODES, MODE_NAME, context, control, turns, show, track } from "./lib.mjs"

async function program({ mode, kind = "native", base = ["A", "B", , ], operand = ["K", "L"], reverses = 2, needle = "X", early = true, with1 = false, sparse = true }) {
    const ctx = context("f4")
    const C0 = control(kind, { value: operand })
    let a = new r.Chain(sparse ? base.slice() : base.map(x => x ?? "H"), ctx, mode)
    a = new r.Chain(r.run(a, [], "concat", [C0.input], ctx, {}), ctx, mode)
    for (let i = 0; i < reverses; i++) r.run(a, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
    if (with1) a = new r.Chain(r.run(a, [], "with", [1, "Wv"], ctx, {}), ctx, mode)
    const e = early ? track(r.run(a, [], "includes", [needle], ctx, {})) : undefined
    await turns(3)
    C0.settle(); await turns(60)
    const f = track(r.run(a, [], "includes", [needle], ctx, {}))
    const ex = track(r.export(a, [], ctx))
    await turns(20)
    return `early=${e ? show(e) : "-"} fresh=${show(f)} export=${show(ex)}`
}
const variants = {
    "base": {}, "one reverse": { reverses: 1 }, "no reverse": { reverses: 0 },
    "dense base": { sparse: false }, "needle A (present)": { needle: "A" }, "needle undefined": { needle: undefined },
    "fresh only": { early: false }, "operand []": { operand: [] }, "base [A,,C]": { base: ["A", , "C"] },
    "with(1) after 1 reverse, base [A,,C], operand [K]": { base: ["A", , "C"], operand: ["K"], reverses: 1, with1: true },
}
for (const mode of MODES) {
    console.log(MODE_NAME[mode])
    for (const [name, v] of Object.entries(variants)) {
        const rows = {}
        for (const kind of ["ready", "sync", "native", "ordered"]) (rows[await program({ mode, kind, ...v })] ??= []).push(kind)
        console.log(`  ${name}: ` + Object.entries(rows).map(([o, k]) => `[${k.join(",")}] ${o}`).join("  |  "))
    }
}
