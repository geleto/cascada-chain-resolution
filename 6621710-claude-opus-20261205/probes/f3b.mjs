// hasError issued early with N other early readers of one kind. a=[A,B]; slice(0,C0); shift!; push!(C1 rejects)
import { r, MODES, MODE_NAME, context, control, turns, show, track } from "./lib.mjs"
const OB = {
    length: (a, ctx) => r.lookupPath(a, ["length"], ctx),
    p0: (a, ctx) => r.export(a, [0], ctx),
    export: (a, ctx) => r.export(a, [], ctx),
    hasError: (a, ctx) => r.hasError(a, [], ctx),
    join: (a, ctx) => r.run(a, [], "join", [","], ctx, {}),
}
async function program(mode, kind, n, k0 = "native", k1 = "native", before = false, shift = true) {
    const ctx = context("f3b")
    const E = r.validationError("E1", ctx, r.ERROR_KIND.OperationInputFailed)
    const C0 = control(k0, { value: 1 }), C1 = control(k1, { error: E })
    let a = new r.Chain(["A", "B"], ctx, mode)
    a = new r.Chain(r.run(a, [], "slice", [0, C0.input], ctx, {}), ctx, mode)
    if (shift) r.run(a, [], "shift", [], ctx, { mutationScopeDepth: 0 })
    r.run(a, [], "push", [C1.input], ctx, { mutationScopeDepth: 0 })
    const others = []
    if (before) for (let i = 0; i < n; i++) others.push(track(OB[kind](a, ctx)))
    const e = track(r.hasError(a, [], ctx))
    if (!before) for (let i = 0; i < n; i++) others.push(track(OB[kind](a, ctx)))
    await turns(3)
    C1.settle(); await turns(30)
    const cp = show(e)
    C0.settle(); await turns(10)
    return `${cp}->${show(e)}`
}
const mode = r.CHAIN_MODE[process.env.MODE ?? "Unordered"]
for (const kind of Object.keys(OB)) {
    const row = []
    for (const n of [0, 1, 2, 3, 5, 8, 13, 14, 15, 20, 40]) row.push(`${n}:${await program(mode, kind, n)}`)
    console.log(kind.padEnd(9), row.join(" "))
}
