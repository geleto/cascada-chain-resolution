// Witness C3: a flat() copy of a reoriented pending concat never settles in the
// streaming modes after every input settles. Public API only.
//   S = Chain(["d","d"].concat(part), mode)   // part held
//   S!.reverse(); S!.unshift("c"); F = S.flat()   (issued while part is held)
//   part.resolve(["b"]); export(F)
// Expected: [c,b,d,d] (same as all-ready). Observed (streaming): export(F) never settles.
import * as h from "./lib.mjs"
const { r } = h
async function race(p, ms = 1500) { let t; const v = await Promise.race([Promise.resolve(p), new Promise(res => { t = setTimeout(() => res("<STALL>"), ms) })]); clearTimeout(t); return v === "<STALL>" ? "STALL (watchdog 1.5s; all inputs settled)" : h.describe(v) }
const variants = {
    witness: {},
    "control:part-ready": { ready: true },
    "control:no-reverse": { noReverse: true },
    "control:no-unshift": { noUnshift: true },
    "control:flat-after-settle": { after: true },
    "variant:toReversed-instead": { toReversed: true },
    "variant:push-instead": { push: true },
    "variant:flat(0)": { depth: 0 },
    "variant:slice()": { method: "slice" },
    "variant:toSorted()": { method: "toSorted" },
    "variant:concat()": { method: "concat" },
    "variant:join()": { method: "join" },
    "variant:point[1]": { point: 1 },
}
for (const timing of ["native", "ordered"]) for (const mode of ["Complete", "Sequential", "Unordered"]) for (const [name, v] of Object.entries(variants)) {
    const ctx = h.context("C3"), M = h.MODES[mode]
    const lit = new r.Chain(["d", "d"], ctx, M)
    const part = v.ready ? undefined : h.control(timing, ctx)
    const S = new r.Chain(r.run(lit, [], "concat", [part ? part.value : ["b"]], ctx, {}), ctx, M)
    if (!v.noReverse) v.toReversed ? r.assignPath(S, [], r.run(S, [], "toReversed", [], ctx, {}), ctx, 0) : r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
    if (!v.noUnshift) r.run(S, [], v.push ? "push" : "unshift", ["c"], ctx, { mutationScopeDepth: 0 })
    const issue = () => v.point !== undefined ? new r.Chain(r.lookupPath(S, [v.point], ctx), ctx, M)
        : new r.Chain(r.run(S, [], v.method ?? "flat", v.depth !== undefined ? [v.depth] : [], ctx, {}), ctx, M)
    let F = v.after ? undefined : issue()
    part?.resolve(["b"])
    await h.turns(3)
    if (v.after) F = issue()
    console.log(JSON.stringify({ timing, mode, variant: name, result: await race(r.export(F, [], ctx)), source: await race(r.export(S, [], ctx)), resultIssuedAfterSettle: await race(r.export(issue(), [], ctx)) }))
}
