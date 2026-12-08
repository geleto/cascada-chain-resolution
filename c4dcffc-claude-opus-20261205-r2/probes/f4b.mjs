// F4 minimization: base B; a = B.concat(C0); edits; early observer O; settle C0; wait long; check O.
import { r, MODES, MODE_NAME, context, control, turns, show, track } from "./lib.mjs"
const OBS = {
    "includes(A)": (a, ctx) => r.run(a, [], "includes", ["A"], ctx, {}),
    "includes(X)": (a, ctx) => r.run(a, [], "includes", ["X"], ctx, {}),
    "indexOf(A)": (a, ctx) => r.run(a, [], "indexOf", ["A"], ctx, {}),
    "lastIndexOf(A)": (a, ctx) => r.run(a, [], "lastIndexOf", ["A"], ctx, {}),
    "join": (a, ctx) => r.run(a, [], "join", [","], ctx, {}),
    "hasError": (a, ctx) => r.hasError(a, [], ctx),
    "export": (a, ctx) => r.export(a, [], ctx),
    "length": (a, ctx) => r.lookupPath(a, ["length"], ctx),
    "a[0]": (a, ctx) => r.export(a, [0], ctx),
}
const EDITS = {
    "reverse,reverse": a => ["reverse", "reverse"],
    "reverse": a => ["reverse"],
    "reverse,with": a => ["reverse", "with"],
    "with,reverse": a => ["with", "reverse"],
    "reverse,push": a => ["reverse", "push"],
    "push,reverse": a => ["push", "reverse"],
    "reverse,fill": a => ["reverse", "fill"],
    "toReversed,toReversed": a => ["toReversed", "toReversed"],
    "reverse,toReversed": a => ["reverse", "toReversed"],
}
async function program(mode, base, editsName, obs, kind, wait) {
    const ctx = context("f4b")
    const C0 = control(kind, { value: ["K"] })
    let a = new r.Chain(r.run(new r.Chain(base.slice(), ctx, mode), [], "concat", [C0.input], ctx, {}), ctx, mode)
    for (const e of EDITS[editsName]()) {
        if (e === "reverse") r.run(a, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
        if (e === "push") r.run(a, [], "push", ["P"], ctx, { mutationScopeDepth: 0 })
        if (e === "fill") r.run(a, [], "fill", ["F", 5], ctx, { mutationScopeDepth: 0 })
        if (e === "with") a = new r.Chain(r.run(a, [], "with", [0, "A"], ctx, {}), ctx, mode)
        if (e === "toReversed") a = new r.Chain(r.run(a, [], "toReversed", [], ctx, {}), ctx, mode)
    }
    const o = track(OBS[obs](a, ctx))
    await turns(2)
    C0.settle()
    await turns(wait)
    await new Promise(res => setTimeout(res, 50))
    await turns(wait)
    return show(o)
}
const mode = r.CHAIN_MODE[process.env.MODE ?? "Sequential"], wait = 30
for (const [bname, base] of Object.entries({ "[A]": ["A"], "[A,B]": ["A", "B"], "[A,,]": ["A", , ] })) {
    console.log(`${MODE_NAME[mode]} base ${bname}`)
    for (const edits of Object.keys(EDITS)) {
        const row = []
        for (const obs of Object.keys(OBS)) {
            const n = await program(mode, base, edits, obs, "native", wait)
            row.push(`${obs}=${n}`)
        }
        console.log(`  ${edits.padEnd(22)} ${row.join(" ")}`)
    }
}
