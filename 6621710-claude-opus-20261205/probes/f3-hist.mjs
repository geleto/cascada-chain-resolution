// One-line F3 witness for bisecting: Unordered and Sequential, native controls, reader a[0] before hasError.
import { r, context, control, turns, show, track } from "./lib.mjs"
const out = []
for (const modeName of ["Sequential", "Unordered"]) for (const readerFirst of [true, false]) {
    const mode = r.CHAIN_MODE[modeName], ctx = context("f3h")
    const E = r.validationError("E1", ctx, r.ERROR_KIND.OperationInputFailed)
    const C0 = control("native", { value: 1 }), C1 = control("native", { error: E })
    let a = new r.Chain(["A", "B"], ctx, mode)
    a = new r.Chain(r.run(a, [], "slice", [0, C0.input], ctx, {}), ctx, mode)
    r.run(a, [], "push", [C1.input], ctx, { mutationScopeDepth: 0 })
    let rd
    if (readerFirst) rd = track(r.export(a, [0], ctx))
    const h = track(r.hasError(a, [], ctx))
    await turns(3); C1.settle(); await turns(40)
    const cp = show(h)
    C0.settle(); await turns(10)
    out.push(`${modeName}/${readerFirst ? "reader-first" : "no-reader"}: checkpoint=${cp} final=${show(h)}`)
}
console.log(out.join(" ; "))
