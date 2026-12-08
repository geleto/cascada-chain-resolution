// One-line F4 witness: ["A"].concat(C) ; reverse! ; reverse! ; early includes("A") ; settle C=[K] ; wait.
import { r, context, control, turns, show, track } from "./lib.mjs"
const out = []
for (const modeName of ["Sequential", "Unordered", "Complete"]) for (const reverses of [2, 1]) {
    const mode = r.CHAIN_MODE[modeName], ctx = context("f4h")
    const C = control("native", { value: ["K"] })
    const a = new r.Chain(r.run(new r.Chain(["A"], ctx, mode), [], "concat", [C.input], ctx, {}), ctx, mode)
    for (let i = 0; i < reverses; i++) r.run(a, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
    const inc = track(r.run(a, [], "includes", ["A"], ctx, {}))
    await turns(2); C.settle(); await turns(30); await new Promise(res => setTimeout(res, 50)); await turns(10)
    out.push(`${modeName}/rev${reverses}=${show(inc)}`)
}
console.log(out.join(" "))
