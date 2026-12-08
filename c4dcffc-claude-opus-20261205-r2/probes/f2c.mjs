// F2: which early consumers observe the phantom hole?  [a,b,d,e]; fill!(x,1,E0); copyWithin!(1,2,E1); a[2]="x"
import { r, MODES, MODE_NAME, context, track, show, turns } from "./lib.mjs"
async function run(mode, held, kinds = "native") {
    const ctx = context("f2c")
    const mk = () => { const d = Promise.withResolvers(); return d }
    const d0 = mk(), d1 = mk()
    const a = new r.Chain(["a", "b", "d", "e"], ctx, mode)
    r.run(a, [], "fill", ["x", 1, held ? d0.promise : 5], ctx, { mutationScopeDepth: 0 })
    r.run(a, [], "copyWithin", [1, 2, held ? d1.promise : 4], ctx, { mutationScopeDepth: 0 })
    r.assignPath(a, [2], "x", ctx)
    const copy = (m, args) => { const c = new r.Chain(r.run(a, [], m, args, ctx, {}), ctx, mode); return track(r.export(c, [], ctx)) }
    const items = []
    const cursor = r.iterate(a, [], ctx)
    const pullAll = (async () => { for (;;) { const s = await cursor.next(); if (s.done) return items.join(","); items.push(String(await r.lookupPath(s.value, [], ctx))) } })()
    const probes = {
        export: track(r.export(a, [], ctx)),
        join: track(r.run(a, [], "join", ["|"], ctx, {})),
        toString: track(r.run(a, [], "toString", [], ctx, {})),
        "includes(undef)": track(r.run(a, [], "includes", [undefined], ctx, {})),
        "indexOf(x)": track(r.run(a, [], "indexOf", ["x"], ctx, {})),
        "lastIndexOf(b)": track(r.run(a, [], "lastIndexOf", ["b"], ctx, {})),
        hasError: track(r.hasError(a, [], ctx)),
        getErrors: track(r.getErrors(a, [], ctx)),
        "flat()": copy("flat", []),
        "slice()": copy("slice", []),
        "toReversed()": copy("toReversed", []),
        "toSorted()": copy("toSorted", []),
        "concat([z])": copy("concat", [["z"]]),
        "with(3,w)": copy("with", [3, "w"]),
        "isPoisoned[1]": track(r.isPoisoned(a, [1], ctx)),
        "at(1)": (() => { const h = new r.Chain(r.run(a, [], "at", [1], ctx, {}), ctx); return track(r.export(h, [], ctx)) })(),
        iterate: track(pullAll),
    }
    await turns(2)
    d0.resolve(5); await turns(3); d1.resolve(4); await turns(4)
    return Object.fromEntries(Object.entries(probes).map(([k, b]) => [k, show(b)]))
}
for (const mode of MODES) {
    const ref = await run(mode, false), got = await run(mode, true)
    const diffs = Object.keys(ref).filter(k => ref[k] !== got[k]).map(k => `${k}: ${got[k]} (expected ${ref[k]})`)
    console.log(`${MODE_NAME[mode]}: ${diffs.length ? "\n   " + diffs.join("\n   ") : "no differences"}`)
}
