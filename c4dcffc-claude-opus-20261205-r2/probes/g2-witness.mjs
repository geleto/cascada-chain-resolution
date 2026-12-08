// G2: standalone witness for the gx 10510 stall.
//   a = Chain([undefined,"b",<hole>,"c"], mode)
//   b = Chain(a.toSpliced(-1, C0, "b"))       C0 held
//   b.copyWithin!(-1, C1, 5)                  C1 held
//   c = Chain(b.toReversed())
//   c.indexOf(needle)                         observer issued before settlement
//   export(c), hasError(c)
// settle C1 then C0 (or C0 then C1). Every result must settle.
// usage: node g2-witness.mjs [filter]
import { r, context, turns, track, show, OrderedThenable } from "./lib.mjs"

const M = { mutationScopeDepth: 0 }
function held(kind) {
    if (kind === "native") { const d = Promise.withResolvers(); d.promise.catch(() => {}); return { input: d.promise, settle: v => d.resolve(v) } }
    const t = new OrderedThenable(); return { input: t, settle: v => t.resolve(v) }
}
const hole = () => { const x = [undefined, "b"]; x[3] = "c"; return x }
const cases = {
    "witness": {},
    "no observer (opposite)": { noObs: true },
    "observer indexOf('b')": { needle: "b" },
    "observer includes(undefined)": { method: "includes" },
    "observer lastIndexOf(undefined)": { method: "lastIndexOf" },
    "no hole: [undefined,b,h,c] (opposite)": { init: () => [undefined, "b", "h", "c"] },
    "no undefined: [a,b,_,c]": { init: () => { const x = ["a", "b"]; x[3] = "c"; return x } },
    "no reversal (opposite)": { noRev: true },
    "no copyWithin (opposite)": { noCw: true },
    "ready C0": { readyC0: true },
    "ready C1": { readyC1: true },
}
const filter = process.argv[2]
let stalls = 0, total = 0
for (const [name, k] of Object.entries(cases)) {
    if (filter && !name.includes(filter)) continue
    const rows = []
    for (const modeName of ["Sequential", "Unordered", "Complete"]) for (const c0v of [1, 3]) for (const c1v of [2, -2]) for (const kinds of [["native", "native"], ["ordered", "ordered"], ["native", "ordered"], ["ordered", "native"]]) for (const order of [[1, 0], [0, 1]]) {
        total++
        const ctx = context("g2"), mode = r.CHAIN_MODE[modeName]
        const C0 = held(kinds[0]), C1 = held(kinds[1])
        const a = new r.Chain((k.init ?? hole)(), ctx, mode)
        const b = new r.Chain(r.run(a, [], "toSpliced", [-1, k.readyC0 ? c0v : C0.input, "b"], ctx, {}), ctx, mode)
        if (!k.noCw) r.run(b, [], "copyWithin", [-1, k.readyC1 ? c1v : C1.input, 5], ctx, M)
        const c = k.noRev ? b : new r.Chain(r.run(b, [], "toReversed", [], ctx, {}), ctx, mode)
        const obs = k.noObs ? null : track(r.run(c, [], k.method ?? "indexOf", [k.needle], ctx, {}))
        const out = track(r.export(c, [], ctx)), has = track(r.hasError(c, [], ctx))
        await turns(2)
        for (const i of order) { [C0, C1][i].settle([c0v, c1v][i]); await turns(3) }
        await turns(6)
        const pend = [obs && !obs.done && "observer", !out.done && "export", !has.done && "hasError"].filter(Boolean)
        if (pend.length) { stalls++; rows.push(`${modeName} C0=${c0v} C1=${c1v} kinds=${kinds} order=${order.map(i => "C" + i).join(">")} pending=${pend}`) }
    }
    console.log(`${name}: ${rows.length} stalled of 64` + (rows.length ? "\n   " + rows.slice(0, 6).join("\n   ") + (rows.length > 6 ? `\n   ... ${rows.length - 6} more` : "") : ""))
}
console.log(`done ${total} runs, ${stalls} stalls`)
