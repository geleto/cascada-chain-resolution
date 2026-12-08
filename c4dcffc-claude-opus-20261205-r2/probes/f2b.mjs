// F2 narrowing (Unordered, native Promises). init [a,b,d,e]; fill!(x,1,E0); copyWithin!(1,2,E1); a[J]=V
import { r, context, track, show, turns, fmt } from "./lib.mjs"
const mode = r.CHAIN_MODE[process.env.MODE ?? "Unordered"]
async function run({ E0 = 5, E1 = 4, J = 2, V = "x", fillV = "x", t = 1, s = 2, early = true, held = [true, true], init = ["a", "b", "d", "e"] }) {
    const ctx = context("f2b")
    const d0 = Promise.withResolvers(), d1 = Promise.withResolvers()
    const a = new r.Chain(init, ctx, mode)
    r.run(a, [], "fill", [fillV, 1, held[0] ? d0.promise : E0], ctx, { mutationScopeDepth: 0 })
    r.run(a, [], "copyWithin", [t, s, held[1] ? d1.promise : E1], ctx, { mutationScopeDepth: 0 })
    if (J !== null) r.assignPath(a, [J], V, ctx)
    const pre = early ? { ex: track(r.export(a, [], ctx)), p1: track(r.export(a, [1], ctx)), has1: track(r.isPoisoned(a, [1], ctx)), len: track(r.lookupPath(a, ["length"], ctx)), inc: track(r.run(a, [], "indexOf", [fillV], ctx, {})) } : {}
    await turns(2)
    d0.resolve(E0); await turns(3); d1.resolve(E1); await turns(3)
    const post = { ex: track(r.export(a, [], ctx)), p1: track(r.export(a, [1], ctx)), keys: track(r.run(a, [], "join", ["|"], ctx, {})) }
    await turns(3)
    const S = o => Object.entries(o).map(([k, b]) => `${k}=${show(b)}`).join(" ")
    return `early{${S(pre)}} late{${S(post)}}`
}
const cases = {
    base: {},
    "J=1": { J: 1 }, "J=3": { J: 3 }, "J=0": { J: 0 }, "J=null": { J: null },
    "V=Q": { V: "Q" }, "fillV=F": { fillV: "F" },
    "E0=4": { E0: 4 }, "E0=3": { E0: 3 }, "E1=3": { E1: 3 },
    "late only": { early: false },
    "t=0,s=1": { t: 0, s: 1 },
    "init holes": { init: ["a", , , "e"] },
}
for (const [name, c] of Object.entries(cases)) {
    const ref = await run({ ...c, held: [false, false] })
    const got = await run(c)
    const refLate = ref.split("late")[1], gotLate = got.split("late")[1]
    console.log(`${refLate === gotLate ? "same" : "DIFF"} ${name}\n   ref: ${ref}\n   got: ${got}`)
}
