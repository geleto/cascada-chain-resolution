// G1: reduction of gx seed 10510 (stall of a reversed toSpliced result after two copyWithin! calls).
// usage: node g1-min.mjs  -> prints, for every variant/order/kind combination, whether the final export stalls.
import { r, context, turns, track, show, OrderedThenable } from "./lib.mjs"

const M = { mutationScopeDepth: 0 }
function held(kind) {
    if (kind === "native") { const d = Promise.withResolvers(); d.promise.catch(() => {}); return { input: d.promise, settle: v => d.resolve(v) } }
    const t = new OrderedThenable(); return { input: t, settle: v => t.resolve(v) }
}
const variants = {
    full: { steps: ["toSpliced", "cw1", "rev", "cw3"] },
    noCw3: { steps: ["toSpliced", "cw1", "rev"] },
    noRev: { steps: ["toSpliced", "cw1", "cw3"] },
    noCw1: { steps: ["toSpliced", "rev", "cw3"] },
}
async function run(variant, mode, c0v, c1v, kinds, order, init) {
    const ctx = context("g1")
    const C0 = held(kinds[0]), C1 = held(kinds[1])
    const a = new r.Chain(init(), ctx, mode)
    let c1 = new r.Chain(r.run(a, [], "toSpliced", [-1, C0.input, "b"], ctx, {}), ctx, mode)
    let target = c1
    const steps = variants[variant].steps
    if (steps.includes("cw1")) r.run(c1, [], "copyWithin", [-1, C1.input, 5], ctx, M)
    if (steps.includes("rev")) target = new r.Chain(r.run(c1, [], "toReversed", [], ctx, {}), ctx, mode)
    if (steps.includes("cw3")) r.run(target, [], "copyWithin", [0, -1, -2], ctx, M)
    const out = track(r.export(target, [], ctx)), has = track(r.hasError(target, [], ctx))
    await turns(2)
    for (const i of order) { [C0, C1][i].settle([c0v, c1v][i]); await turns(3) }
    await turns(4)
    return { out: show(out), has: show(has) }
}
const inits = {
    "[undefined,b,_,c]": () => { const x = [undefined, "b"]; x[3] = "c"; return x },
    "[u,b,h,c] no hole": () => [undefined, "b", "h", "c"],
    "[a,b,c,d]": () => ["a", "b", "c", "d"],
}
let stalls = 0, total = 0
for (const [initName, init] of Object.entries(inits)) for (const variant of Object.keys(variants)) for (const modeName of ["Sequential", "Unordered", "Complete"]) for (const c0v of [1, 3]) for (const c1v of [2, -2])
    for (const kinds of [["native", "ordered"], ["ordered", "native"], ["native", "native"], ["ordered", "ordered"]]) for (const order of [[0, 1], [1, 0]]) {
        total++
        const res = await run(variant, r.CHAIN_MODE[modeName], c0v, c1v, kinds, order, init)
        if (res.out === "<pending>" || res.has === "<pending>") { stalls++; console.log(`STALL init=${initName} ${variant} ${modeName} C0=${c0v} C1=${c1v} kinds=${kinds} order=${order} out=${res.out} has=${res.has}`) }
    }
console.log(`done ${total} runs, ${stalls} stalls`)
