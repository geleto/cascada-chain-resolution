// F3: an earlier point reader keeps a later hasError pending after an Error is guaranteed.
// a = Chain(Chain(["A","B"]).slice(0, C0)); push!(C1); export(a,[0]) (issued first); hasError(a); C1 rejects E1.
// Every completion of C0 contains E1, so hasError must answer true before C0 settles.
// Opposites: issue hasError before the reader; read a[3] instead (outside the possible Error positions 0..2).
import { r, ctxOf, turns, M, held, box, show, check, finish } from "./w.mjs"

async function program(mode, k0, k1, { reader = 0, readerFirst = true } = {}) {
    const ctx = ctxOf("f3")
    const E1 = r.validationError("E1", ctx, r.ERROR_KIND.OperationInputFailed)
    const C0 = held(k0), C1 = held(k1)
    const a = new r.Chain(r.run(new r.Chain(["A", "B"], ctx, mode), [], "slice", [0, C0.input], ctx, {}), ctx, mode)
    r.run(a, [], "push", [C1.input], ctx, M)
    let h, p
    if (readerFirst) { p = box(r.export(a, [reader], ctx)); h = box(r.hasError(a, [], ctx)) }
    else { h = box(r.hasError(a, [], ctx)); p = box(r.export(a, [reader], ctx)) }
    await turns(3)
    C1.reject(E1)
    await turns(40)
    const checkpoint = show(h)
    C0.resolve(1)
    await turns(10)
    return `${checkpoint} (after C0: ${show(h)})`
}
const { Sequential, Unordered } = r.CHAIN_MODE
for (const [name, mode] of [["Sequential", Sequential], ["Unordered", Unordered]])
    for (const [k0, k1] of [["native", "native"], ["ordered", "ordered"], ["native", "ordered"]]) {
        check(`${name} ${k0}/${k1} reader a[0] first: hasError after C1 rejects`, await program(mode, k0, k1), "true (after C0: true)")
        check(`${name} ${k0}/${k1} opposite: hasError first`, await program(mode, k0, k1, { readerFirst: false }), "true (after C0: true)")
        check(`${name} ${k0}/${k1} opposite: reader a[3] first`, await program(mode, k0, k1, { reader: 3 }), "true (after C0: true)")
    }
finish()
