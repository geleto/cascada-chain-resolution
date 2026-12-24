// E1b: is e2's skip caused by items (kernel Array repair) or by the external
// log scope poisoned by e1's failed argument? One-change controls.
import * as h from "./lib.mjs"
const { r } = h

for (const modeName of ["Complete", "Sequential", "Unordered"]) for (const repairLog of [false, true]) {
    const M = h.MODES[modeName], ctx = h.context("E1b"), E = h.poison("start failed", ctx), names = { E }
    const effects = []
    const host = new r.ContextChain({ log: r.externalState({ note(v) { effects.push(h.describe(v)) } }) }, ctx, { log: {} })
    const source = new r.Chain({ items: ["A", "B", "C"] }, ctx, M)
    const ctl = h.control("ordered", ctx)
    const spliced = r.run(source, ["items"], "splice", [ctl.value, 0, "X"], ctx, { mutationScopeDepth: 1 })
    const e1 = r.run(host, ["log"], "note", [r.lookupPath(source, ["items"], ctx)], ctx, { mutationScopeDepth: 1 })
    const rep = r.repairPath(source, ["items"], ctx)
    const logPoisonBefore = r.isPoisoned(host, ["log"], ctx)
    const repLog = repairLog ? r.repairPath(host, ["log"], ctx) : undefined
    const lk = r.lookupPath(source, ["items"], ctx)
    const lkExport = r.export(source, ["items"], ctx)
    const e2 = r.run(host, ["log"], "note", [r.lookupPath(source, ["items"], ctx)], ctx, { mutationScopeDepth: 1 })
    ctl.reject(E)
    await h.turns(4)
    const lkv = await lk
    console.log(JSON.stringify({
        case: `${modeName}/repairLog=${repairLog}`,
        spliced: await h.settle(spliced, ctx, names), e1: await h.settle(e1, ctx, names), rep: await h.settle(rep, ctx, names),
        logPoisonedEarly: await h.settle(logPoisonBefore, ctx, names),
        repLog: repLog === undefined ? "-" : await h.settle(repLog, ctx, names),
        lookupAfterRepairIsPoison: r.isPoisonError(lkv) ? h.describe(lkv, names) : "array",
        exportAfterRepair: await h.settle(lkExport, ctx, names),
        e2: await h.settle(e2, ctx, names),
        logPoisonedNow: await h.settle(r.isPoisoned(host, ["log"], ctx), ctx, names),
        logErrors: await h.settle(r.getErrors(host, ["log"], ctx), ctx, names),
        effects,
    }))
}
