// F2: a windowed reader of a pending copyWithin over a pending fill loses copied data permanently.
// a = [a,b,d,e]; fill!("x", 1, E0); copyWithin!(1, 2, E1); a.length = 2; E0 <- 5; E1 <- 4; export(a)
// All-ready result [a,x]. Opposites: length 3, Complete mode, ready E1.
import { r, ctxOf, turns, M, held, box, show, check, finish } from "./w.mjs"

async function program(mode, kind, { length = 2, e1Ready = false, order = [0, 1] } = {}) {
    const ctx = ctxOf("f2")
    const a = new r.Chain(["a", "b", "d", "e"], ctx, mode)
    const E0 = held(kind), E1 = held(kind)
    r.run(a, [], "fill", ["x", 1, E0.input], ctx, M)
    r.run(a, [], "copyWithin", [1, 2, e1Ready ? 4 : E1.input], ctx, M)
    r.assignPath(a, ["length"], length, ctx)
    const settle = [() => E0.resolve(5), () => E1.resolve(4)]
    for (const i of order) { settle[i](); await turns(5) }
    const out = box(r.export(a, [], ctx))
    await turns(5)
    return show(out)
}
const { Sequential, Unordered, Complete } = r.CHAIN_MODE
for (const [name, mode] of [["Sequential", Sequential], ["Unordered", Unordered]])
    for (const kind of ["native", "ordered"]) for (const order of [[0, 1], [1, 0]])
        check(`${name} ${kind} settle ${order.map(i => "E" + i).join(",")} length=2`, await program(mode, kind, { order }), "[a,x]")
check("opposite: Unordered native length=3", await program(Unordered, "native", { length: 3 }), "[a,x,x]")
check("opposite: Complete native length=2", await program(Complete, "native"), "[a,x]")
check("opposite: Unordered native, ready E1", await program(Unordered, "native", { e1Ready: true }), "[a,x]")
finish()
