// P1 lifetime isolation: E2/V4 only. Who retains overwritten A?
// dims: source literal|import ; P ready|held ; alias write vs direct overwrite on src (no alias) ; mode
import { r, MODES, MODE_NAME, context, turns } from "./lib.mjs"

async function gcSettle() { for (let i = 0; i < 4; i++) { globalThis.gc(); await turns(2) } }

function setup(mode, origin, timing, shape) {
    const ctx = context("life2")
    const hold = Promise.withResolvers()
    let A = { n: "A" }
    const ref = new WeakRef(A)
    const initial = origin === "import" ? r.import([A, "B", "C"], ctx) : [A, "B", "C"]
    const src = new r.Chain(initial, ctx, mode)
    A = undefined
    const P = timing === "ready" ? 1 : hold.promise
    let keep
    if (shape === "splice-alias") {
        r.run(src, [], "splice", [1, P], ctx, { mutationScopeDepth: 0 })
        const rec = new r.Chain({}, ctx, mode)
        r.assignPath(rec, ["a"], r.lookupPath(src, [], ctx), ctx)
        r.assignPath(rec, ["a", 0], "W", ctx)
        r.deletePath(src, [], ctx)
        keep = { chain: rec, path: ["a"] }
    } else if (shape === "splice-direct") {
        r.run(src, [], "splice", [1, P], ctx, { mutationScopeDepth: 0 })
        r.assignPath(src, [0], "W", ctx)
        keep = { chain: src, path: [] }
    } else if (shape === "no-splice-alias") {
        // control: no pending edit at all; alias write overwrites A
        const rec = new r.Chain({}, ctx, mode)
        r.assignPath(rec, ["a"], r.lookupPath(src, [], ctx), ctx)
        r.assignPath(rec, ["a", 0], "W", ctx)
        r.deletePath(src, [], ctx)
        keep = { chain: rec, path: ["a"] }
    } else if (shape === "slice-copy") {
        // copy via slice(1, P) excludes A entirely
        const copy = new r.Chain(r.run(src, [], "slice", [1, P], ctx, {}), ctx, mode)
        r.deletePath(src, [], ctx)
        keep = { chain: copy, path: [] }
    }
    return { ref, hold, ctx, keep }
}

const out = []
for (const shape of ["no-splice-alias", "splice-direct", "splice-alias", "slice-copy"])
    for (const mode of MODES) for (const origin of ["literal", "import"]) for (const timing of ["ready", "held"]) {
        if (shape === "no-splice-alias" && timing === "held") continue
        const s = setup(mode, origin, timing, shape)
        await gcSettle()
        const held = s.ref.deref() !== undefined
        s.hold.resolve(1)
        await gcSettle()
        const view = await r.export(s.keep.chain, s.keep.path, s.ctx)
        await gcSettle()
        out.push(`${shape}/${MODE_NAME[mode]}/${origin}/${timing}: alive-before-settle=${held} alive-after=${s.ref.deref() !== undefined} view=${JSON.stringify(view)}`)
    }
console.log(out.join("\n"))
