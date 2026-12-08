// F3 witness: a point reader issued before hasError keeps hasError waiting after the fact is known.
// a=[A,B]; a=slice(0,C0); shift!; push!(C1); issue reader R; issue hasError; reject C1; checkpoint; settle C0.
import { r, MODES, MODE_NAME, context, control, turns, show, track } from "./lib.mjs"
const READERS = {
    none: null,
    "export a[0]": (a, ctx) => r.export(a, [0], ctx),
    "export a[1]": (a, ctx) => r.export(a, [1], ctx),
    "lookup a[0]": (a, ctx) => r.lookupPath(a, [0], ctx),
    "indexOf(K)": (a, ctx) => r.run(a, [], "indexOf", ["K"], ctx, {}),
    "export a[2]": (a, ctx) => r.export(a, [2], ctx),
    "length": (a, ctx) => r.lookupPath(a, ["length"], ctx),
}
async function program({ mode, reader, k0, k1, shift = true, slice = true, readerAfter = false, c0 = 1 }) {
    const ctx = context("f3c")
    const E = r.validationError("E1", ctx, r.ERROR_KIND.OperationInputFailed)
    const C0 = control(k0, { value: c0 }), C1 = control(k1, { error: E })
    let a = new r.Chain(["A", "B"], ctx, mode)
    if (slice) a = new r.Chain(r.run(a, [], "slice", [0, C0.input], ctx, {}), ctx, mode)
    if (shift) r.run(a, [], "shift", [], ctx, { mutationScopeDepth: 0 })
    r.run(a, [], "push", [C1.input], ctx, { mutationScopeDepth: 0 })
    let rd
    if (READERS[reader] && !readerAfter) rd = track(READERS[reader](a, ctx))
    const h = track(r.hasError(a, [], ctx))
    if (READERS[reader] && readerAfter) rd = track(READERS[reader](a, ctx))
    await turns(3)
    C1.settle(); await turns(40)
    const cp = `hasError=${show(h)} reader=${rd ? show(rd) : "-"}`
    C0.settle(); await turns(10)
    return `${cp} || after C0: hasError=${show(h)} reader=${rd ? show(rd) : "-"}`
}
const variants = process.argv[2] === "controls" ? {
    "reader after hasError": { reader: "export a[0]", readerAfter: true },
    "no shift": { reader: "export a[0]", shift: false },
    "no slice (C0 unused)": { reader: "export a[0]", slice: false },
    "C0=0": { reader: "export a[0]", c0: 0 },
} : Object.fromEntries(Object.keys(READERS).map(k => [k, { reader: k }]))
for (const mode of MODES) {
    console.log(MODE_NAME[mode])
    for (const [name, v] of Object.entries(variants)) {
        const rows = {}
        for (const k0 of ["sync", "native", "ordered"]) for (const k1 of ["sync", "native", "ordered"]) {
            const out = await program({ mode, k0, k1, ...v })
            ;(rows[out] ??= []).push(`${k0}/${k1}`)
        }
        console.log(`  ${name}:`)
        for (const [out, ks] of Object.entries(rows)) console.log(`     [${ks.join(" ")}] ${out}`)
    }
}
