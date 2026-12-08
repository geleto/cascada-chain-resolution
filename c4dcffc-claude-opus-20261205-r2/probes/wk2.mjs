// wk2: broad work-scaling scan. Each pattern builds N steps behind one or more held controls, issues an early
// observer set, settles, then performs a late export. Wall time (performance.now) for issue/settle/late at
// three sizes; x4 ratio ~4 linear, ~16 quadratic. Positive control: a deliberately quadratic loop.
// usage: node wk2.mjs [patternFilter] [modes=Unordered,Sequential,Complete] [sizes=200,400,800]
import { r, context, turns, track, show } from "./lib.mjs"

const M = { mutationScopeDepth: 0 }
const held = () => { const d = Promise.withResolvers(); d.promise.catch(() => {}); return d }
const wrap = (v, ctx, mode) => new r.Chain(v, ctx, mode)
const patterns = {
    "with chain over held receiver": (N, ctx, mode) => {
        const d = held(); let x = wrap(d.promise, ctx, mode)
        for (let i = 0; i < N; i++) x = wrap(r.run(x, [], "with", [i % 4, "w" + i], ctx, {}), ctx, mode)
        return { a: x, settle: () => d.resolve(["a", "b", "c", "d"]) }
    },
    "slice(1) chain over held receiver": (N, ctx, mode) => {
        const d = held(); let x = wrap(d.promise, ctx, mode)
        for (let i = 0; i < N; i++) x = wrap(r.run(x, [], "slice", [1], ctx, {}), ctx, mode)
        return { a: x, settle: () => d.resolve(Array.from({ length: N + 4 }, (_, i) => i)) }
    },
    "toSpliced(0,1,x) chain": (N, ctx, mode) => {
        const d = held(); let x = wrap(d.promise, ctx, mode)
        for (let i = 0; i < N; i++) x = wrap(r.run(x, [], "toSpliced", [0, 1, "s" + i], ctx, {}), ctx, mode)
        return { a: x, settle: () => d.resolve(["a", "b", "c", "d"]) }
    },
    "concat([i]) chain": (N, ctx, mode) => {
        const d = held(); let x = wrap(d.promise, ctx, mode)
        for (let i = 0; i < N; i++) x = wrap(r.run(x, [], "concat", [[i]], ctx, {}), ctx, mode)
        return { a: x, settle: () => d.resolve(["a"]) }
    },
    "toReversed chain": (N, ctx, mode) => {
        const d = held(); let x = wrap(d.promise, ctx, mode)
        for (let i = 0; i < N; i++) x = wrap(r.run(x, [], "toReversed", [], ctx, {}), ctx, mode)
        return { a: x, settle: () => d.resolve(["a", "b", "c", "d"]) }
    },
    "point writes behind held splice start": (N, ctx, mode) => {
        const d = held(), a = wrap(["a", "b", "c", "d"], ctx, mode)
        r.run(a, [], "splice", [d.promise, 1], ctx, M)
        for (let i = 0; i < N; i++) r.assignPath(a, [i % 3], "w" + i, ctx)
        return { a, settle: () => d.resolve(1) }
    },
    "unshift! behind held push": (N, ctx, mode) => {
        const d = held(), a = wrap(["a"], ctx, mode)
        r.run(a, [], "push", [d.promise], ctx, M)
        for (let i = 0; i < N; i++) r.run(a, [], "unshift", ["u" + i], ctx, M)
        return { a, settle: () => d.resolve("P") }
    },
    "fill!(i,0,end_i) pending ends settled forward": (N, ctx, mode) => {
        const a = wrap(["a", "b", "c", "d"], ctx, mode), ds = []
        for (let i = 0; i < N; i++) { const d = held(); ds.push(d); r.run(a, [], "fill", ["f" + i, 0, d.promise], ctx, M) }
        return { a, settle: () => ds.forEach((d, i) => d.resolve(i % 4)) }
    },
    "sort! over held member": (N, ctx, mode) => {
        const d = held(), a = wrap([d.promise, "c", "b", "a"], ctx, mode)
        for (let i = 0; i < N; i++) r.run(a, [], "sort", [i % 2 ? (x, y) => x < y ? 1 : x > y ? -1 : 0 : undefined], ctx, M)
        return { a, settle: () => d.resolve("z") }
    },
    "includes readers on held receiver": (N, ctx, mode) => {
        const d = held(), a = wrap(d.promise, ctx, mode), obs = []
        for (let i = 0; i < N; i++) obs.push(track(r.run(a, [], "includes", ["k" + (i % 5)], ctx, {})))
        return { a, settle: () => d.resolve(["k1", "k2", "x"]), obs }
    },
    "hasError readers on held member": (N, ctx, mode) => {
        const d = held(), a = wrap(["a", d.promise, "c"], ctx, mode), obs = []
        for (let i = 0; i < N; i++) obs.push(track(r.hasError(a, [], ctx)))
        return { a, settle: () => d.resolve("b"), obs }
    },
    "cursors each pulling one item": (N, ctx, mode) => {
        const d = held(), a = wrap(d.promise, ctx, mode), obs = []
        for (let i = 0; i < N; i++) { const c = r.iterate(a, [], ctx); obs.push(track(Promise.resolve(c.next()).then(s => s.done))) }
        return { a, settle: () => d.resolve(["a", "b"]), obs }
    },
    "at(-1) interleaved with push! behind open concat": (N, ctx, mode) => {
        const d = held(), a = wrap(r.run(wrap(["a"], ctx, mode), [], "concat", [d.promise], ctx, {}), ctx, mode), obs = []
        for (let i = 0; i < N; i++) { r.run(a, [], "push", ["p" + i], ctx, M); obs.push(track(r.run(a, [], "at", [-1], ctx, {}))) }
        return { a, settle: () => d.resolve(["k"]), obs }
    },
    "indexOf interleaved with push! behind held receiver": (N, ctx, mode) => {
        const d = held(), a = wrap(d.promise, ctx, mode), obs = []
        for (let i = 0; i < N; i++) { r.run(a, [], "push", ["p" + i], ctx, M); obs.push(track(r.run(a, [], "indexOf", ["p" + i], ctx, {}))) }
        return { a, settle: () => d.resolve(["x"]), obs }
    },
    "pop! behind held receiver": (N, ctx, mode) => {
        const d = held(), a = wrap(d.promise, ctx, mode), obs = []
        for (let i = 0; i < N; i++) obs.push(track(r.run(a, [], "pop", [], ctx, M)))
        return { a, settle: () => d.resolve(Array.from({ length: N + 2 }, (_, i) => i)), obs }
    },
    "shift!/push! queue behind held count": (N, ctx, mode) => {
        const d = held(), a = wrap(["a", "b", "c"], ctx, mode)
        r.run(a, [], "splice", [0, d.promise], ctx, M)
        for (let i = 0; i < N; i++) { r.run(a, [], "push", ["q" + i], ctx, M); r.run(a, [], "shift", [], ctx, M) }
        return { a, settle: () => d.resolve(0) }
    },
    "splice!(start_i,1) pending starts settled newest-first": (N, ctx, mode) => {
        const a = wrap(Array.from({ length: N + 3 }, (_, i) => i), ctx, mode), ds = []
        for (let i = 0; i < N; i++) { const d = held(); ds.push(d); r.run(a, [], "splice", [d.promise, 1], ctx, M) }
        return { a, settle: () => { for (let i = N - 1; i >= 0; i--) ds[i].resolve(0) } }
    },
    "flat(1) chain over nested held": (N, ctx, mode) => {
        const d = held(); let x = wrap(d.promise, ctx, mode)
        for (let i = 0; i < N; i++) x = wrap(r.run(x, [], "flat", [1], ctx, {}), ctx, mode)
        return { a: x, settle: () => d.resolve(["a", ["b"], "c"]) }
    },
    "repair/poison cycles on one slot behind held push": (N, ctx, mode) => {
        const d = held(), a = wrap(["a", "b"], ctx, mode)
        r.run(a, [], "push", [d.promise], ctx, M)
        for (let i = 0; i < N; i++) { r.poisonPath(a, [0], r.validationError("E" + i, ctx, r.ERROR_KIND.OperationInputFailed), ctx); r.repairPath(a, [0], ctx) }
        return { a, settle: () => d.resolve("P") }
    },
    "enter push-only N times behind held receiver": (N, ctx, mode) => {
        const d = held(), a = wrap(d.promise, ctx, mode)
        for (let i = 0; i < N; i++) r.enter(a, [], ctx, { pushOnly: true, mayPoisonScope: false, maximumCount: 1 }, inner => { r.run(inner, [], "push", ["e" + i], ctx, M) })
        return { a, settle: () => d.resolve(["x"]) }
    },
    "capturePath snapshots between push!": (N, ctx, mode) => {
        const d = held(), a = wrap(d.promise, ctx, mode), snaps = []
        for (let i = 0; i < N; i++) { r.run(a, [], "push", ["p" + i], ctx, M); snaps.push(r.capturePath(a, [], ctx)) }
        return { a, settle: () => d.resolve(["x"]), obs: [track(r.export(snaps[0], [], ctx))] }
    },
    "copyWithin!(0,1) chain on fixed-size with held member": (N, ctx, mode) => {
        const d = held(), a = wrap(["a", d.promise, "c", "d"], ctx, mode)
        for (let i = 0; i < N; i++) r.run(a, [], "copyWithin", [0, 1], ctx, M)
        return { a, settle: () => d.resolve("b") }
    },
    "reverse! chain with held member": (N, ctx, mode) => {
        const d = held(), a = wrap(["a", d.promise, "c", "d"], ctx, mode)
        for (let i = 0; i < N; i++) r.run(a, [], "reverse", [], ctx, M)
        return { a, settle: () => d.resolve("b") }
    },
}
const now = () => performance.now()
async function measure(name, N, mode) {
    const ctx = context("wk2")
    let t0 = now()
    const p = patterns[name](N, ctx, mode)
    const obs = [track(r.export(p.a, [], ctx)), track(r.hasError(p.a, [], ctx))]
    const issue = now() - t0
    await turns(2)
    t0 = now(); p.settle(); await turns(30); const settleMs = now() - t0
    t0 = now(); const late = track(r.export(p.a, [], ctx)); await turns(5); const lateMs = now() - t0
    const stall = [...obs, ...(p.obs ?? [])].some(o => !o.done) || !late.done
    return { issue, settleMs, lateMs, stall, out: show(late).slice(0, 40) }
}
function quadratic(N) { const t0 = now(); let x = 0; for (let i = 0; i < N * 30; i++) for (let j = 0; j < N * 30; j++) x += i ^ j; return now() - t0 }
const [filter, modesArg = "Unordered,Sequential,Complete", sizesArg = "200,400,800"] = process.argv.slice(2)
const sizes = sizesArg.split(",").map(Number)
console.log("positive control (quadratic):", sizes.map(n => `${n}:${quadratic(n).toFixed(1)}ms`).join(" "))
for (const modeName of modesArg.split(",")) for (const name of Object.keys(patterns)) {
    if (filter && filter !== "all" && !name.includes(filter)) continue
    const mode = r.CHAIN_MODE[modeName], rows = []
    try {
        await measure(name, 32, mode)
        for (const N of sizes) rows.push([N, await measure(name, N, mode)])
    } catch (e) { console.log(`${modeName} ${name}: CRASH ${String(e?.message ?? e).slice(0, 200)}`); continue }
    const total = m => m.issue + m.settleMs + m.lateMs
    const ratio = k => (rows.at(-1)[1][k] / Math.max(rows[0][1][k], 1)).toFixed(1)
    const tr = (total(rows.at(-1)[1]) / Math.max(total(rows[0][1]), 1)).toFixed(1)
    const flag = Number(tr) > 9 && total(rows.at(-1)[1]) > 50 ? "  <<< SUPERLINEAR" : ""
    console.log(`${modeName} ${name}: ` + rows.map(([n, m]) => `N=${n} i=${m.issue.toFixed(0)} s=${m.settleMs.toFixed(0)} l=${m.lateMs.toFixed(0)}${m.stall ? " STALL" : ""}`).join(" ; ") +
        ` | x${sizes.at(-1) / sizes[0]}: issue ${ratio("issue")} settle ${ratio("settleMs")} late ${ratio("lateMs")} total ${tr}${flag} | ${rows.at(-1)[1].out}`)
}
