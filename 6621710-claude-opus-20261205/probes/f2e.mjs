// F2: does an extra holder (forcing COW) or export-before-write change the outcome?
import { r, MODES, MODE_NAME, context, track, show, turns } from "./lib.mjs"
async function run(mode, held, variant) {
    const ctx = context("f2e"), d0 = Promise.withResolvers(), d1 = Promise.withResolvers()
    const a = new r.Chain(["a", "b", "d", "e"], ctx, mode)
    r.run(a, [], "fill", ["x", 1, held ? d0.promise : 5], ctx, { mutationScopeDepth: 0 })
    r.run(a, [], "copyWithin", [1, 2, held ? d1.promise : 4], ctx, { mutationScopeDepth: 0 })
    let extra, before
    if (variant === "holder-before-write") extra = r.capturePath(a, [], ctx)
    if (variant === "export-before-write") before = track(r.export(a, [], ctx))
    if (variant === "delete-2") r.deletePath(a, [2], ctx); else r.assignPath(a, [2], "x", ctx)
    const ex = track(r.export(a, [], ctx))
    const exHolder = extra && track(r.export(extra, [], ctx))
    await turns(2); d0.resolve(5); await turns(3); d1.resolve(4); await turns(4)
    return `export=${show(ex)}` + (before ? ` before=${show(before)}` : "") + (exHolder ? ` holder=${show(exHolder)}` : "")
}
for (const variant of ["base", "holder-before-write", "export-before-write", "delete-2"])
    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        console.log(`${variant}/${MODE_NAME[mode]}: ref ${await run(mode, false, variant)} | held ${await run(mode, true, variant)}`)
