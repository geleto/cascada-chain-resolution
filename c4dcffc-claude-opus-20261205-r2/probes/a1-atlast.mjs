// A1: N alternating push!(p_i) and a reader issued after each push, over a receiver whose length is open.
// Splits issuance time between pushes and readers, then settles and checks every reader value.
// usage: node a1-atlast.mjs [sizes=200,400,800] [modes=Unordered,Sequential,Complete] [variantFilter]
import { r, context, turns, track, show } from "./lib.mjs"

const M = { mutationScopeDepth: 0 }
const now = () => performance.now()
const variants = {
    "open concat + at(-1)": { recv: (ctx, mode, d) => new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode), read: (a, ctx, i) => r.run(a, [], "at", [-1], ctx, {}), want: i => "p" + i, part: ["k"] },
    "open concat, no reader": { recv: (ctx, mode, d) => new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode), part: ["k"] },
    "open concat + at(0)": { recv: (ctx, mode, d) => new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode), read: (a, ctx) => r.run(a, [], "at", [0], ctx, {}), want: () => "a", part: ["k"] },
    "open concat + at(-2)": { recv: (ctx, mode, d) => new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode), read: (a, ctx) => r.run(a, [], "at", [-2], ctx, {}), want: i => i ? "p" + (i - 1) : "k", part: ["k"] },
    "open concat + length": { recv: (ctx, mode, d) => new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode), read: (a, ctx) => r.lookupPath(a, ["length"], ctx), want: i => String(i + 3), part: ["k"] },
    "open concat + capturePath": { recv: (ctx, mode, d) => new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode), read: (a, ctx) => r.export(r.capturePath(a, [], ctx), [], ctx), want: undefined, part: ["k"] },
    "open concat + lastIndexOf(p_i)": { recv: (ctx, mode, d) => new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode), read: (a, ctx, i) => r.run(a, [], "lastIndexOf", ["p" + i], ctx, {}), want: i => String(i + 2), part: ["k"] },
    "held receiver + at(-1)": { recv: (ctx, mode, d) => new r.Chain(d.promise, ctx, mode), read: (a, ctx) => r.run(a, [], "at", [-1], ctx, {}), want: i => "p" + i, part: ["a", "k"] },
    "closed concat + at(-1) (opposite)": { recv: (ctx, mode) => new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [["k"]], ctx, {}), ctx, mode), read: (a, ctx) => r.run(a, [], "at", [-1], ctx, {}), want: i => "p" + i, part: ["k"] },
    "held splice count + at(-1)": { recv: (ctx, mode, d) => { const a = new r.Chain(["a", "k", "z"], ctx, mode); r.run(a, [], "splice", [2, d.promise], ctx, M); return a }, read: (a, ctx) => r.run(a, [], "at", [-1], ctx, {}), want: i => "p" + i, part: 1 },
}
async function measure(name, N, mode) {
    const v = variants[name], ctx = context("a1"), d = Promise.withResolvers()
    const a = v.recv(ctx, mode, d)
    let tPush = 0, tRead = 0
    const reads = []
    for (let i = 0; i < N; i++) {
        let t = now(); r.run(a, [], "push", ["p" + i], ctx, M); tPush += now() - t
        if (v.read) { t = now(); reads.push(track(v.read(a, ctx, i))); tRead += now() - t }
    }
    await turns(2)
    const early = reads.filter(x => x.done).length
    let t = now(); d.resolve(v.part); await turns(20); const tSettle = now() - t
    let wrong = 0, pending = 0
    reads.forEach((x, i) => { if (!x.done) pending++; else if (v.want && x.value !== v.want(i)) wrong++ })
    return { tPush, tRead, tSettle, early, wrong, pending, sample: reads.at(-1) && show(reads.at(-1)) }
}
const [sizesArg = "200,400,800", modesArg = "Unordered,Sequential,Complete", filter] = process.argv.slice(2)
const sizes = sizesArg.split(",").map(Number)
function quadratic(N) { const t0 = now(); let x = 0; for (let i = 0; i < N * 30; i++) for (let j = 0; j < N * 30; j++) x += i ^ j; return now() - t0 }
console.log("positive control (quadratic):", sizes.map(n => `${n}:${quadratic(n).toFixed(1)}ms`).join(" "))
for (const modeName of modesArg.split(",")) for (const name of Object.keys(variants)) {
    if (filter && !name.includes(filter)) continue
    const rows = []
    await measure(name, 16, r.CHAIN_MODE[modeName])
    for (const N of sizes) rows.push([N, await measure(name, N, r.CHAIN_MODE[modeName])])
    const tot = m => m.tPush + m.tRead + m.tSettle
    console.log(`${modeName.padEnd(10)} ${name.padEnd(34)} ` + rows.map(([n, m]) => `N=${n} push=${m.tPush.toFixed(0)} read=${m.tRead.toFixed(0)} settle=${m.tSettle.toFixed(0)} early=${m.early} wrong=${m.wrong} pend=${m.pending}`).join(" ; ") +
        ` | x${sizes.at(-1) / sizes[0]} total ${(tot(rows.at(-1)[1]) / Math.max(tot(rows[0][1]), 1)).toFixed(1)}`)
}
