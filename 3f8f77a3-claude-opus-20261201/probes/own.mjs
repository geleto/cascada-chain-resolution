// Ownership/retention: an excluded child must be collectable while a pending control keeps the
// result open; an otherwise identical program that includes the child must retain it (control).
// node --expose-gc own.mjs
import { r, ctxOf, drain, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const CASES = {
    // name: [excluded program, included control]; each gets (src chain, pending P, ctx) and returns the result holder
    "slice(1,P)": [(a, P, ctx) => r.run(a, [], "slice", [1, P], ctx, {}), (a, P, ctx) => r.run(a, [], "slice", [0, P], ctx, {})],
    "slice(P,-1) child last": [(a, P, ctx) => r.run(a, [], "slice", [P, -1], ctx, {}), (a, P, ctx) => r.run(a, [], "slice", [P], ctx, {}), "last"],
    "concat(T).fill(X,0,1)": [(a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); return r.run(o, [], "fill", ["X", 0, 1], ctx, {}) },
        (a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); return r.run(o, [], "fill", ["X", 1, 2], ctx, {}) }],
    "toSpliced(0,1,P)": [(a, P, ctx) => r.run(a, [], "toSpliced", [0, 1, P], ctx, {}), (a, P, ctx) => r.run(a, [], "toSpliced", [1, 1, P], ctx, {})],
    "with(0,P)": [(a, P, ctx) => r.run(a, [], "with", [0, P], ctx, {}), (a, P, ctx) => r.run(a, [], "with", [1, P], ctx, {})],
    "concat(T).shift copy": [(a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); return r.run(o, [], "shift", [], ctx, {}) },
        (a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); return r.run(o, [], "pop", [], ctx, {}) }],
    "splice!(0,1) then concat(T)": [(a, P, ctx) => { r.run(a, [], "splice", [0, 1], ctx, M); return r.run(a, [], "concat", [P], ctx, {}) },
        (a, P, ctx) => { r.run(a, [], "splice", [1, 1], ctx, M); return r.run(a, [], "concat", [P], ctx, {}) }],
    "fill!(X,0,1) after concat": [(a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); r.run(o, [], "fill", ["X", 0, 1], ctx, M); return r.lookupPath(o, [], ctx) },
        (a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); r.run(o, [], "fill", ["X", 1, 2], ctx, M); return r.lookupPath(o, [], ctx) }],
    "copyWithin(0,1,2) open": [(a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); return r.run(o, [], "copyWithin", [0, 1, 2], ctx, {}) },
        (a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); return r.run(o, [], "copyWithin", [1, 0, 1], ctx, {}) }],
    "reverse!+slice(0,-1) open": [(a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); r.run(o, [], "reverse", [], ctx, M); return r.run(o, [], "slice", [0, -1], ctx, {}) },
        (a, P, ctx) => { const o = new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx); globalThis.__temps.push(o); r.run(o, [], "reverse", [], ctx, M); return r.run(o, [], "slice", [-1], ctx, {}) }],
    "toSorted on [child]? at(1)": [(a, P, ctx) => r.run(tmp(new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx)), [], "at", [1], ctx, {}),
        (a, P, ctx) => r.run(tmp(new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx)), [], "at", [0], ctx, {})],
    "includes(B) done": [(a, P, ctx) => r.run(tmp(new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx)), [], "includes", ["B"], ctx, {}),
        (a, P, ctx) => r.run(tmp(new r.Chain(r.run(a, [], "concat", [P], ctx, {}), ctx)), [], "includes", ["Q"], ctx, {})],
}
const tmp = c => (globalThis.__temps.push(c), c)
async function trial(make, mode, last) {
    globalThis.__temps = []
    let ref
    const keep = []
    await (async () => {
        const ctx = ctxOf("own"), P = Promise.withResolvers()
        const child = { tag: "child" }
        ref = new WeakRef(child)
        const data = last ? ["B", "C", child] : [child, "B", "C"]
        const a = new r.Chain(data, ctx, r.CHAIN_MODE[mode])
        const out = make(a, P.promise, ctx)
        const holder = new r.Chain(out, ctx, r.CHAIN_MODE[mode])
        r.deletePath(a, [], ctx)
        for (const t of globalThis.__temps) r.deletePath(t, [], ctx)
        globalThis.__temps = []
        keep.push(holder, P, ctx) // result holder and the pending input stay live
    })()
    await drain(4)
    for (let i = 0; i < 4; i++) { globalThis.gc(); await drain(1) }
    return ref.deref() === undefined ? "collected" : "retained"
}
for (const mode of ["Unordered", "Sequential", "Complete"]) for (const [name, [excl, incl, last]] of Object.entries(CASES)) {
    const e = await trial(excl, mode, last), c = await trial(incl, mode, last)
    const flag = c !== "retained" ? "  (control not retained: harness/semantics?)" : e !== "collected" ? "  <== EXCLUDED CHILD RETAINED" : ""
    console.log(`${mode} ${name}`.padEnd(44), "excluded:", e.padEnd(10), "control:", c, flag)
}
