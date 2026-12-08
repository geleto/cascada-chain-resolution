// F3 candidate: an early hasError misses a pushed payload's rejection behind a pending slice count.
// a=[A,B]; a=slice(0,C0); [shift!]; push!(C1); early hasError; reject C1; checkpoint; settle C0.
import { r, MODES, MODE_NAME, KINDS, context, control, turns, show, track } from "./lib.mjs"

async function program({ mode, k0 = "native", k1 = "native", shift = true, slice = true, fresh = false, early = true, c0 = 1, c1err = true, op = "push" }) {
    const ctx = context("f3")
    const E = r.validationError("E1", ctx, r.ERROR_KIND.OperationInputFailed)
    const C0 = control(k0, { value: c0 }), C1 = control(k1, c1err ? { error: E } : { value: "P" })
    let a = new r.Chain(["A", "B"], ctx, mode)
    if (slice) a = new r.Chain(r.run(a, [], "slice", [0, C0.input], ctx, {}), ctx, mode)
    if (shift) r.run(a, [], "shift", [], ctx, { mutationScopeDepth: 0 })
    if (op === "push") r.run(a, [], "push", [C1.input], ctx, { mutationScopeDepth: 0 })
    else if (op === "unshift") r.run(a, [], "unshift", [C1.input], ctx, { mutationScopeDepth: 0 })
    else if (op === "assign0") r.assignPath(a, [0], C1.input, ctx)
    const e = early ? track(r.hasError(a, [], ctx)) : undefined
    await turns(3)
    C1.settle(); await turns(4)
    const f = fresh ? track(r.hasError(a, [], ctx)) : undefined
    await turns(4)
    const checkpoint = `early=${e ? show(e) : "-"} fresh=${f ? show(f) : "-"}`
    C0.settle(); await turns(4)
    return `${checkpoint} | after C0: early=${e ? show(e) : "-"}`
}
for (const mode of MODES) {
    console.log(MODE_NAME[mode])
    for (const [name, opts] of Object.entries({
        "early only": {}, "fresh only": { early: false, fresh: true }, "both": { fresh: true },
        "no shift": { shift: false }, "no slice": { slice: false }, "C1 healthy": { c1err: false },
        "unshift instead": { op: "unshift" }, "assign [0] instead": { op: "assign0" },
        "C0=0": { c0: 0 }, "C0=2": { c0: 2 },
    })) {
        const rows = []
        for (const k0 of ["sync", "native", "ordered"]) for (const k1 of ["sync", "native", "ordered"])
            rows.push(`${k0}/${k1}: ${await program({ mode, k0, k1, ...opts })}`)
        const uniq = [...new Set(rows.map(x => x.split(": ")[1]))]
        console.log(`  ${name}: ${uniq.length === 1 ? "all deliveries " + uniq[0] : "\n    " + rows.join("\n    ")}`)
    }
}
