// S1: sort / toSorted differential. Each case is a receiver literal + comparator choice, with one held control X
// placed either in a member, the comparator argument, or nowhere. Reference = same program with X ready.
// Checks per mode x delivery: final result, receiver after sort!, hasError, getErrors kinds, comparator call
// count, repair outcome; and that nothing stays pending after settlement. Healthy cases also compare with native.
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, fmt, turns, poisonE } from "./lib.mjs"

const only = process.argv[2]
const M = { mutationScopeDepth: 0 }
const cmps = {
    asc: (a, b) => a < b ? -1 : a > b ? 1 : 0,
    desc: (a, b) => a < b ? 1 : a > b ? -1 : 0,
    nan: () => NaN,
    str: () => "1",
    throws: (a, b) => { if (a === "b" || b === "b") throw new Error("cmp-throw"); return a < b ? -1 : a > b ? 1 : 0 },
    thenable: () => Promise.resolve(0),
    big: (a, b) => a < b ? -1n : 1n,
    errorObj: () => new Error("returned"),
}
// Members: "X" marks the held slot. "E" = ready poison member. "H" = hole. "U" = undefined. "R" = record {k}.
const cases = [
    { arr: ["c", "X", "a"], cmp: "asc", X: ["b", "E", undefined] },
    { arr: ["c", "X", "a"], cmp: undefined, X: ["b", "E", undefined, 3, null, true] },
    { arr: ["c", "X"], cmp: 42, X: ["b", "E", undefined] },
    { arr: ["X"], cmp: 42, X: ["b", "E"] },
    { arr: ["c", "H", "U", "X", "a"], cmp: "asc", X: ["b", undefined, "E"] },
    { arr: ["c", "b", "a"], cmp: "X", X: ["asc", "desc", "nan", "str", "throws", "thenable", "big", "errorObj", 42, "E", undefined] },
    { arr: ["c", "E", "a"], cmp: "X", X: ["asc", 42, "E", undefined] },
    { arr: ["U", "H", "X"], cmp: "X", X: ["b"] },
    { arr: [1, 10, 2, "X"], cmp: undefined, X: [3, "E", "b", 21n] },
    { arr: ["R", "X", "R"], cmp: undefined, X: ["b", "E"] },
    { arr: ["X", "X", "a"], cmp: "throws", X: ["b", "z", "E"] },
    { arr: ["a", "Symbol"], cmp: undefined, X: [] },
    { arr: ["a", "X"], cmp: undefined, X: [Symbol.for("s"), {}, [1, 2], 5n] },
]

function build(c, xInput, ctx) {
    const arr = []
    for (let i = 0; i < c.arr.length; i++) {
        const m = c.arr[i]
        if (m === "H") continue
        arr[i] = m === "X" ? xInput : m === "E" ? poisonE(ctx, "E" + i) : m === "U" ? undefined :
            m === "R" ? { k: "r" + i } : m === "Symbol" ? Symbol.for("q") : m
    }
    arr.length = c.arr.length
    return arr
}
const cmpValue = (name, calls) => typeof name === "string" && cmps[name] ? (...a) => { calls.n++; return cmps[name](...a) } : name

async function runOne(c, mode, kind, xv, method) {
    const ctx = context("S1")
    const calls = { n: 0 }
    const isErr = xv === "E"
    const outcome = isErr ? { error: poisonE(ctx, "EX") } : { value: c.cmp === "X" ? cmpValue(xv, calls) : xv }
    const X = control(kind, outcome)
    const hasX = c.arr.includes("X") || c.cmp === "X"
    const arr = build(c, hasX && c.arr.includes("X") ? X.input : undefined, ctx)
    // For the double-X case both slots share the same input
    const cmpArg = c.cmp === "X" ? X.input : cmpValue(c.cmp, calls)
    const a = new r.Chain(arr, ctx, mode)
    const args = cmpArg === undefined && c.cmp === undefined ? [] : [cmpArg]
    const raw = r.run(a, [], method === "toSorted" ? "toSorted" : "sort", args, ctx, method === "sort!" ? M : {})
    const resChain = new r.Chain(raw, ctx, mode)
    const res = track(raw, () => "settled")
    const early = { res: show(res), calls: calls.n }
    X.settle()
    await turns(6)
    const out = {
        res: show(track(r.export(resChain, [], ctx))),
        recv: show(track(r.export(a, [], ctx))),
        has: show(track(r.hasError(a, [], ctx))),
    }
    await turns(3)
    out.recv = out.recv === "<pending>" ? "<pending>" : out.recv
    const rep = track(r.repairPath(a, [], ctx))
    await turns(2)
    const after = { rep: show(rep), recv: show(track(r.export(a, [], ctx))) }
    await turns(2)
    after.recv = show(track(r.export(a, [], ctx)))
    await turns(2)
    return { early, out, after, calls: calls.n }
}

// native reference for healthy cases
function native(c, xv, method) {
    const calls = { n: 0 }
    const arr = []
    for (let i = 0; i < c.arr.length; i++) {
        const m = c.arr[i]
        if (m === "H") continue
        arr[i] = m === "X" ? xv : m === "U" ? undefined : m === "R" ? { k: "r" + i } : m === "Symbol" ? Symbol.for("q") : m
    }
    arr.length = c.arr.length
    const cmp = c.cmp === "X" ? cmpValue(xv, calls) : cmpValue(c.cmp, calls)
    try {
        const res = method === "toSorted" ? arr.toSorted(cmp) : arr.sort(cmp)
        return { res: fmt(res), recv: fmt(arr), calls: calls.n }
    } catch (e) { return { threw: e.constructor.name + ":" + e.message } }
}

let problems = 0, total = 0
const lines = []
for (const c of cases) for (const xv of (c.X.length ? c.X : [null])) for (const method of ["sort!", "sort", "toSorted"]) {
    const label = `${JSON.stringify(c.arr)} cmp=${String(c.cmp)} X=${typeof xv === "symbol" ? "sym" : typeof xv === "bigint" ? xv + "n" : JSON.stringify(xv)} ${method}`
    if (only && !label.includes(only)) continue
    const nat = xv !== "E" && !c.arr.includes("E") ? native(c, xv, method) : undefined
    for (const mode of MODES) {
        const results = {}
        for (const kind of KINDS) {
            total++
            try { results[kind] = await runOne(c, mode, kind, xv, method) }
            catch (e) { results[kind] = { crash: String(e?.stack ?? e).split("\n").slice(0, 3).join(" / ") } }
        }
        const ref = JSON.stringify({ out: results.ready.out, after: results.ready.after, calls: results.ready.calls })
        const diffs = []
        for (const kind of KINDS.slice(1)) {
            const got = JSON.stringify({ out: results[kind].out, after: results[kind].after, calls: results[kind].calls })
            if (got !== ref) diffs.push(`${kind}: ${got}`)
            if (kind !== "sync" && results[kind].early?.calls) diffs.push(`${kind}: speculative comparator calls before settle: ${results[kind].early.calls}`)
        }
        const pend = Object.entries(results).filter(([, v]) => JSON.stringify(v.out ?? {}).includes("<pending>") || JSON.stringify(v.after ?? {}).includes("<pending>"))
        if (pend.length) diffs.push("pending after settle: " + pend.map(([k]) => k).join(","))
        if (results.ready.crash) diffs.push("crash " + results.ready.crash)
        lines.push(`${label} ${MODE_NAME[mode]}: ${JSON.stringify(results.ready)}${nat ? "  native=" + JSON.stringify(nat) : ""}`)
        if (diffs.length) { problems++; lines.push("   DIFF " + diffs.join("\n   DIFF ")) }
    }
}
console.log(lines.join("\n"))
console.log(`done ${total} runs, ${problems} problem groups`)
