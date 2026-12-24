// Witness C2: includes() on a reversed capture of a pending concat contribution
// with a later point edit never settles after every input settles. Public API only.
//
//   S = Chain(["a","a","b"].concat(part, ["d"]), mode)   // part held
//   S!.reverse(); S[0] = "z"                              // captured value becomes [z,b,a,a] once part = []
//   q = S.includes("zz")  (issued while part is held)
//   part.resolve([])
// Expected (data-limitations Search completion; spec 9): q settles to false once every
// candidate is excluded; indexOf/lastIndexOf on the same capture do settle.
// node probes/witness-c2-includes-stall.mjs
import * as h from "./lib.mjs"
const { r } = h

async function race(p, ms = 1500) { let t; const v = await Promise.race([Promise.resolve(p), new Promise(res => { t = setTimeout(() => res("<STALL>"), ms) })]); clearTimeout(t); return v === "<STALL>" ? "STALL (watchdog 1.5s; all inputs settled)" : h.describe(v) }

const variants = {
    witness: {},
    "control:part-ready": { partReady: true },
    "control:issued-after-settle": { issueAfter: true },
    "control:no-reverse": { noReverse: true },
    "control:no-edit": { noEdit: true },
    "control:edit-is-push": { push: true },
    "variant:needle-d": { needle: "d" },
    "variant:needle-a(hit)": { needle: "a" },
    "variant:part-nonempty": { partValue: ["p", "q"] },
}
for (const timing of ["native", "ordered"]) for (const mode of ["Complete", "Sequential", "Unordered"]) for (const [name, v] of Object.entries(variants)) {
    const ctx = h.context("C2"), M = h.MODES[mode]
    const lit = new r.Chain(["a", "a", "b"], ctx, M)
    const part = v.partReady ? undefined : h.control(timing, ctx)
    const partValue = v.partValue ?? []
    const S = new r.Chain(r.run(lit, [], "concat", [part ? part.value : partValue, ["d"]], ctx, {}), ctx, M)
    if (!v.noReverse) r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
    if (v.push) r.run(S, [], "push", ["z"], ctx, { mutationScopeDepth: 0 })
    else if (!v.noEdit) r.assignPath(S, [0], "z", ctx, 0)
    const needle = v.needle ?? "zz"
    let q, idx, lidx
    const issue = () => { q = r.run(S, [], "includes", [needle], ctx, {}); idx = r.run(S, [], "indexOf", [needle], ctx, {}); lidx = r.run(S, [], "lastIndexOf", [needle], ctx, {}) }
    if (!v.issueAfter) issue()
    part?.resolve(partValue)
    await h.turns(3)
    if (v.issueAfter) issue()
    const exp = await race(r.export(S, [], ctx))
    const later = await race(r.run(S, [], "includes", [needle], ctx, {}))
    console.log(JSON.stringify({ variant: name, timing, mode, needle, includes: await race(q), indexOf: await race(idx), lastIndexOf: await race(lidx), exportAfterSettle: exp, includesIssuedAfterSettle: later, fatal: String(ctx.execution.fatalError) }))
}
