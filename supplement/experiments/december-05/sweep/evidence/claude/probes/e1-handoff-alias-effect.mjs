// E1: Array result handed to another Chain; later alias write; ordered host
// effects; repair; vary who still needs the old value.
// node probes/e1-handoff-alias-effect.mjs [mode|all] [timing|all] [outcome|all] [variant|all] [MB]
import * as h from "./lib.mjs"
const { r } = h

const argv = process.argv.slice(2)
const pick = (value, all) => !value || value === "all" ? all : value.split(",")
const modes = pick(argv[0], ["Complete", "Sequential", "Unordered"])
const timings = pick(argv[1], ["ready", "sync", "native", "ordered"])
const outcomes = pick(argv[2], ["ok", "fail"])
const variants = pick(argv[3], ["live", "cleared", "queued"])
const handoffModes = pick(argv[4], ["same"])

for (const modeName of modes) for (const timing of timings) for (const outcome of outcomes)
for (const variant of variants) for (const mbName of handoffModes)
    await runCase(modeName, timing, outcome, variant, mbName)

async function runCase(modeName, timing, outcome, variant, mbName) {
    const M = h.MODES[modeName], MB = mbName === "same" ? M : h.MODES[mbName]
    const ctx = h.context(`E1 ${modeName}`)
    const E = h.poison("start failed", ctx)
    const names = { E }
    const effects = []
    const log = new h.Log()
    const tag = `${modeName}/${timing}/${outcome}/${variant}/MB=${h.MODE_NAME[MB]}`
    const host = new r.ContextChain({ log: r.externalState({ note(v) { effects.push(h.describe(v)) } }) }, ctx, { log: {} })
    const source = new r.Chain({ items: ["A", "B", "C"], other: null, tag: "T" }, ctx, M)
    // 3: alias
    r.assignPath(source, ["other"], r.lookupPath(source, ["items"], ctx), ctx)
    // 4: handoff before edit
    const B1 = new r.Chain(r.run(source, ["items"], "slice", [], ctx, {}), ctx, MB)
    let q, eMinus
    if (variant === "queued") {
        q = h.control("native", ctx)
        eMinus = r.run(host, ["log"], "note", [q.value], ctx, { mutationScopeDepth: 1 })
    }
    // 5: ordered host effect with the old value
    const e0 = r.run(host, ["log"], "note", [r.lookupPath(source, ["items"], ctx)], ctx, { mutationScopeDepth: 1 })
    const effectsAfterE0 = effects.slice()
    // 6: the edit
    const held = timing === "native" || timing === "ordered"
    const ctl = held ? h.control(timing, ctx) : undefined
    const start = held ? ctl.value : h.immediate(timing, outcome === "ok" ? { ok: 1 } : { err: E })
    const spliced = r.run(source, ["items"], "splice", [start, 0, "X"], ctx, { mutationScopeDepth: 1 })
    // 7: handoff after edit
    const B2 = new r.Chain(r.run(source, ["items"], "slice", [], ctx, {}), ctx, MB)
    // 8: alias write
    r.assignPath(source, ["other", 0], "Z", ctx)
    if (variant === "cleared" || variant === "queued") {
        r.assignPath(B1, [], null, ctx)
        r.assignPath(source, ["other"], null, ctx)
    }
    // early observations (before settlement for held timings)
    const early = {
        effectsAfterE0: JSON.stringify(effectsAfterE0),
        e0: h.now(e0, ctx, names),
        other: h.now(r.export(source, ["other"], ctx), ctx, names),
        B1: h.now(r.export(B1, [], ctx), ctx, names),
        tag: h.now(r.lookupPath(source, ["tag"], ctx), ctx, names),
        itemsLength: h.now(r.lookupPath(source, ["items", "length"], ctx), ctx, names),
        item0: h.now(r.lookupPath(source, ["items", 0], ctx), ctx, names),
        B2length: h.now(r.lookupPath(B2, ["length"], ctx), ctx, names),
        B2includesX: h.now(r.run(B2, [], "includes", ["X"], ctx, {}), ctx, names),
        itemsIncludesX: h.now(r.run(source, ["items"], "includes", ["X"], ctx, {}), ctx, names),
        hasErrorItems: h.now(r.hasError(source, ["items"], ctx), ctx, names),
        isPoisonedItems: h.now(r.isPoisoned(source, ["items"], ctx), ctx, names),
        spliced: h.now(spliced, ctx, names),
    }
    // keep the pending ones to settle later
    const lateItems0 = r.lookupPath(source, ["items", 0], ctx)
    const lateHasError = r.hasError(source, ["items"], ctx)
    // 9: host effect with the new value
    const e1 = r.run(host, ["log"], "note", [r.lookupPath(source, ["items"], ctx)], ctx, { mutationScopeDepth: 1 })
    // 10: repair
    const rep = r.repairPath(source, ["items"], ctx)
    // 11: host effect after repair
    const e2 = r.run(host, ["log"], "note", [r.lookupPath(source, ["items"], ctx)], ctx, { mutationScopeDepth: 1 })
    // 12: first reads after repair (issued before settlement)
    const afterRepair = {
        items: r.export(source, ["items"], ctx),
        hasError: r.hasError(source, ["items"], ctx),
        getErrors: r.getErrors(source, ["items"], ctx),
        B2: r.export(B2, [], ctx),
        item3: r.lookupPath(source, ["items", 3], ctx),
    }
    early.effectsBeforeSettle = JSON.stringify(effects)
    early.e1 = h.now(e1, ctx, names)
    early.rep = h.now(rep, ctx, names)
    early.e2 = h.now(e2, ctx, names)
    early.afterRepairItems = h.now(afterRepair.items, ctx, names)
    early.afterRepairHasError = h.now(afterRepair.hasError, ctx, names)
    await h.turns(2)
    early.effectsAfterTurns = JSON.stringify(effects)
    // settle
    if (held) { if (outcome === "ok") ctl.resolve(1); else ctl.reject(E) }
    await h.turns(3)
    const mid = { effectsAfterStart: JSON.stringify(effects) }
    if (q) { q.resolve("Q"); await h.turns(3) }
    const final = {
        spliced: await h.settle(spliced, ctx, names),
        lateItems0: await h.settle(lateItems0, ctx, names),
        lateHasError: await h.settle(lateHasError, ctx, names),
        eMinus: eMinus === undefined ? "-" : await h.settle(eMinus, ctx, names),
        e0: await h.settle(e0, ctx, names),
        e1: await h.settle(e1, ctx, names),
        rep: await h.settle(rep, ctx, names),
        e2: await h.settle(e2, ctx, names),
        afterRepairItems: await h.settle(afterRepair.items, ctx, names),
        afterRepairHasError: await h.settle(afterRepair.hasError, ctx, names),
        afterRepairGetErrors: await h.settle(afterRepair.getErrors, ctx, names),
        afterRepairB2: await h.settle(afterRepair.B2, ctx, names),
        afterRepairItem3: await h.settle(afterRepair.item3, ctx, names),
        effects: JSON.stringify(effects),
        nowItems: await h.settle(r.export(source, ["items"], ctx), ctx, names),
        nowItemSlots: JSON.stringify(await Promise.all([0, 1, 2, 3].map(i => h.settle(r.lookupPath(source, ["items", i], ctx), ctx, names)))),
        nowB2Slots: JSON.stringify(await Promise.all([0, 1, 2, 3].map(i => h.settle(r.lookupPath(B2, [i], ctx), ctx, names)))),
        nowB2: await h.settle(r.export(B2, [], ctx), ctx, names),
        nowOther: await h.settle(r.export(source, ["other"], ctx), ctx, names),
        nowB1: await h.settle(r.export(B1, [], ctx), ctx, names),
        nowTag: await h.settle(r.lookupPath(source, ["tag"], ctx), ctx, names),
        fatal: String(ctx.execution.fatalError),
    }
    console.log(JSON.stringify({ case: tag, early, mid, final }))
}
