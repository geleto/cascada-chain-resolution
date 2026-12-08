// F4: includes issued over a double reversal of an open concat never settles after the operand arrives.
// a = Chain(Chain(["A"]).concat(C)); reverse!; reverse!; includes("A") (early); C <- ["K"]
// Expected true. Opposites: one reversal; includes issued after C settles; Complete mode.
import { r, ctxOf, turns, M, held, box, show, check, finish } from "./w.mjs"

async function program(mode, kind, { reversals = 2, late = false } = {}) {
    const ctx = ctxOf("f4")
    const C = held(kind)
    const a = new r.Chain(r.run(new r.Chain(["A"], ctx, mode), [], "concat", [C.input], ctx, {}), ctx, mode)
    for (let i = 0; i < reversals; i++) r.run(a, [], "reverse", [], ctx, M)
    let b = late ? undefined : box(r.run(a, [], "includes", ["A"], ctx, {}))
    await turns(2)
    C.resolve(["K"])
    await turns(30)
    await new Promise(res => setTimeout(res, 50))
    await turns(30)
    if (late) { b = box(r.run(a, [], "includes", ["A"], ctx, {})); await turns(10) }
    return show(b)
}
const { Sequential, Unordered, Complete } = r.CHAIN_MODE
for (const [name, mode] of [["Sequential", Sequential], ["Unordered", Unordered]])
    for (const kind of ["native", "ordered"]) {
        check(`${name} ${kind} two reversals, early includes`, await program(mode, kind), "true")
        check(`${name} ${kind} opposite: one reversal`, await program(mode, kind, { reversals: 1 }), "true")
        check(`${name} ${kind} opposite: includes after settlement`, await program(mode, kind, { late: true }), "true")
    }
check("opposite: Complete native two reversals", await program(Complete, "native"), "true")
finish()
