// C1 scope: which edits trigger the Unordered cursor stall, and do searches on
// the same captured version also stall? Public API only.
import * as h from "./lib.mjs"
const { r } = h

const edits = {
    "assign[5] (growth beyond pending length)": (S, ctx) => r.assignPath(S, [5], "b", ctx, 0),
    "assign[0] (always in range)": (S, ctx) => r.assignPath(S, [0], "z", ctx, 0),
    "assign[2]": (S, ctx) => r.assignPath(S, [2], "z", ctx, 0),
    "push(b)": (S, ctx) => r.run(S, [], "push", ["b"], ctx, { mutationScopeDepth: 0 }),
    "unshift(b)": (S, ctx) => r.run(S, [], "unshift", ["b"], ctx, { mutationScopeDepth: 0 }),
    "delete[1]": (S, ctx) => r.deletePath(S, [1], ctx, 0),
    "fill(z,1,2)": (S, ctx) => r.run(S, [], "fill", ["z", 1, 2], ctx, { mutationScopeDepth: 0 }),
    "splice(1,1)": (S, ctx) => r.run(S, [], "splice", [1, 1], ctx, { mutationScopeDepth: 0 }),
    "length=6": (S, ctx) => r.assignPath(S, ["length"], 6, ctx, 0),
}
const precursors = {
    reverse: (S, ctx) => r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 }),
    none: () => {},
    "copy via toReversed": (S, ctx) => r.assignPath(S, [], r.run(S, [], "toReversed", [], ctx, {}), ctx, 0),
    "copy via slice": (S, ctx) => r.assignPath(S, [], r.run(S, [], "slice", [], ctx, {}), ctx, 0),
    sortDesc: (S, ctx) => r.run(S, [], "sort", [(x, y) => x < y ? 1 : x > y ? -1 : 0], ctx, { mutationScopeDepth: 0 }),
}

async function race(p, ms = 1200) { let t; const v = await Promise.race([Promise.resolve(p), new Promise(res => { t = setTimeout(() => res("<STALL>"), ms) })]); clearTimeout(t); return v }
async function drain(cursor, ctx) {
    const items = []
    for (let i = 0; i < 12; i++) {
        const s = await race(cursor.next()).catch(e => ({ rejected: e }))
        if (s === "<STALL>") return items.join(" ") + " STALL"
        if (s.rejected) return items.join(" ") + " rejected"
        if (s.done) return items.join(" ") + " done"
        items.push(`${await race(s.metadata.index0)}=${h.describe(await race(r.export(s.value, [], ctx)))}`)
    }
    return items.join(" ") + " ...(limit)"
}

for (const [pname, pre] of Object.entries(precursors)) for (const [ename, edit] of Object.entries(edits)) {
    const ctx = h.context("C1 scope"), M = r.CHAIN_MODE.Unordered
    const lit = new r.Chain(["a", "a", "b"], ctx, M)
    const part = h.control("ordered", ctx)
    const S = new r.Chain(r.run(lit, [], "concat", [part.value, ["d"]], ctx, {}), ctx, M)
    pre(S, ctx)
    edit(S, ctx)
    const cursor = r.iterate(S, [], ctx, { metadata: ["index0"] })
    const searches = {
        "includes(d)": r.run(S, [], "includes", ["d"], ctx, {}),
        "includes(zz)": r.run(S, [], "includes", ["zz"], ctx, {}),
        "indexOf(a)": r.run(S, [], "indexOf", ["a"], ctx, {}),
        "lastIndexOf(a)": r.run(S, [], "lastIndexOf", ["a"], ctx, {}),
        hasError: r.hasError(S, [], ctx),
        export: r.export(S, [], ctx),
    }
    part.resolve([])
    await h.turns(3)
    const out = {}
    for (const [k, v] of Object.entries(searches)) { const x = await race(v); out[k] = x === "<STALL>" ? "STALL" : h.describe(x) }
    const fresh = await drain(r.iterate(S, [], ctx, { metadata: ["index0"] }), ctx)
    const got = await drain(cursor, ctx)
    const stalled = got.endsWith("STALL")
    console.log(JSON.stringify({ precursor: pname, edit: ename, cursor: got, freshCursor: fresh, searches: out, verdict: stalled ? "STALL" : got === fresh ? "ok" : "DIFFERS" }))
}
