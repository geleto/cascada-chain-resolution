// G3: family scan around finding G. producer(P) -> mutation! -> derived view -> early observer -> export/hasError
// of the view, then settle P. Reports combinations whose export/hasError/observer stay pending after settlement,
// and final values differing from the all-ready reference (P ready).
// usage: node g3-family.mjs [modes=Sequential,Unordered,Complete]
import { r, context, turns, track, show } from "./lib.mjs"

const M = { mutationScopeDepth: 0 }
const base = () => ["a", "b", "c", "d"]
const producers = {
    "toSpliced(-1,P,'b')": { p: 1, make: (ctx, mode, P) => new r.Chain(r.run(new r.Chain(base(), ctx, mode), [], "toSpliced", [-1, P, "b"], ctx, {}), ctx, mode) },
    "toSpliced(P,1)": { p: 1, make: (ctx, mode, P) => new r.Chain(r.run(new r.Chain(base(), ctx, mode), [], "toSpliced", [P, 1], ctx, {}), ctx, mode) },
    "splice!(P,1)": { p: 2, make: (ctx, mode, P) => { const a = new r.Chain(base(), ctx, mode); r.run(a, [], "splice", [P, 1], ctx, M); return a } },
    "splice!(0,P)": { p: 1, make: (ctx, mode, P) => { const a = new r.Chain(base(), ctx, mode); r.run(a, [], "splice", [0, P], ctx, M); return a } },
    "slice(P)": { p: 1, make: (ctx, mode, P) => new r.Chain(r.run(new r.Chain(base(), ctx, mode), [], "slice", [P], ctx, {}), ctx, mode) },
    "concat(P)": { p: ["x", "y"], make: (ctx, mode, P) => new r.Chain(r.run(new r.Chain(base(), ctx, mode), [], "concat", [P], ctx, {}), ctx, mode) },
    "push!(P)": { p: "x", make: (ctx, mode, P) => { const a = new r.Chain(base(), ctx, mode); r.run(a, [], "push", [P], ctx, M); return a } },
    "held receiver": { p: ["a", "b", "c", "d", "e"], make: (ctx, mode, P) => new r.Chain(P, ctx, mode) },
}
const mutations = {
    "none": () => {},
    "copyWithin!(-1,2)": (a, ctx) => r.run(a, [], "copyWithin", [-1, 2], ctx, M),
    "copyWithin!(0,-2)": (a, ctx) => r.run(a, [], "copyWithin", [0, -2], ctx, M),
    "fill!(z,-2)": (a, ctx) => r.run(a, [], "fill", ["z", -2], ctx, M),
    "splice!(-1,1)": (a, ctx) => r.run(a, [], "splice", [-1, 1], ctx, M),
    "unshift!(u)": (a, ctx) => r.run(a, [], "unshift", ["u"], ctx, M),
    "pop!": (a, ctx) => r.run(a, [], "pop", [], ctx, M),
}
const views = {
    "self": (a) => a,
    "toReversed": (a, ctx, mode) => new r.Chain(r.run(a, [], "toReversed", [], ctx, {}), ctx, mode),
    "reverse!": (a, ctx) => { r.run(a, [], "reverse", [], ctx, M); return a },
    "slice(1)": (a, ctx, mode) => new r.Chain(r.run(a, [], "slice", [1], ctx, {}), ctx, mode),
    "slice(-2)": (a, ctx, mode) => new r.Chain(r.run(a, [], "slice", [-2], ctx, {}), ctx, mode),
    "concat([q])": (a, ctx, mode) => new r.Chain(r.run(a, [], "concat", [["q"]], ctx, {}), ctx, mode),
    "toReversed.slice(1)": (a, ctx, mode) => new r.Chain(r.run(new r.Chain(r.run(a, [], "toReversed", [], ctx, {}), ctx, mode), [], "slice", [1], ctx, {}), ctx, mode),
}
const observers = {
    "none": null,
    "indexOf(x)": (v, ctx) => r.run(v, [], "indexOf", ["x"], ctx, {}),
    "indexOf(c)": (v, ctx) => r.run(v, [], "indexOf", ["c"], ctx, {}),
    "lastIndexOf(x)": (v, ctx) => r.run(v, [], "lastIndexOf", ["x"], ctx, {}),
    "includes(x)": (v, ctx) => r.run(v, [], "includes", ["x"], ctx, {}),
    "at(0)": (v, ctx) => r.export(new r.Chain(r.run(v, [], "at", [0], ctx, {}), ctx), [], ctx),
    "at(-1)": (v, ctx) => r.export(new r.Chain(r.run(v, [], "at", [-1], ctx, {}), ctx), [], ctx),
    "join": (v, ctx) => r.run(v, [], "join", ["-"], ctx, {}),
    "length": (v, ctx) => r.lookupPath(v, ["length"], ctx),
    "export[1]": (v, ctx) => r.export(v, [1], ctx),
}
async function runOne(pk, mk, vk, ok, mode, kind) {
    const ctx = context("g3"), prod = producers[pk]
    let input, settle = () => {}
    if (kind === "ready") input = structuredClone(prod.p)
    else { const d = Promise.withResolvers(); d.promise.catch(() => {}); input = d.promise; settle = () => d.resolve(structuredClone(prod.p)) }
    const a = prod.make(ctx, mode, input)
    mutations[mk](a, ctx)
    const v = views[vk](a, ctx, mode)
    const obs = observers[ok] && track(observers[ok](v, ctx))
    const out = track(r.export(v, [], ctx)), has = track(r.hasError(v, [], ctx))
    await turns(2)
    settle()
    await turns(8)
    return { obs: obs ? show(obs) : "-", out: show(out), has: show(has) }
}
const modes = (process.argv[2] ?? "Sequential,Unordered,Complete").split(",")
let total = 0
const stalls = [], wrong = []
for (const modeName of modes) for (const pk of Object.keys(producers)) for (const mk of Object.keys(mutations)) for (const vk of Object.keys(views)) for (const ok of Object.keys(observers)) {
    const mode = r.CHAIN_MODE[modeName]
    total++
    let ref, got
    try { ref = await runOne(pk, mk, vk, ok, mode, "ready"); got = await runOne(pk, mk, vk, ok, mode, "native") }
    catch (e) { stalls.push(`CRASH ${modeName} ${pk} ${mk} ${vk} ${ok}: ${String(e?.message ?? e).slice(0, 160)}`); continue }
    const key = `${modeName} | ${pk} | ${mk} | ${vk} | obs=${ok}`
    const pend = Object.entries(got).filter(([, x]) => x === "<pending>").map(([k]) => k)
    if (pend.length) stalls.push(`${key}: pending ${pend}`)
    else if (JSON.stringify(got) !== JSON.stringify(ref)) wrong.push(`${key}: ${JSON.stringify(got)} vs ready ${JSON.stringify(ref)}`)
}
console.log(stalls.join("\n"))
console.log(wrong.join("\n"))
console.log(`done ${total} combinations: ${stalls.length} stalls, ${wrong.length} value differences`)
