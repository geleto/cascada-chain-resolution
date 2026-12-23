// Separate from value recording. Retaining the input or its return directly would
// invalidate the probe. Keep both sides of the control alive through each collection.
import assert from "node:assert/strict"
import { setImmediate as tick } from "node:timers/promises"
import * as r from "../../src/index.js"
import { modes } from "./program.mjs"

function issue(mode, correction, keep, source) {
    const ctx = { execution: new r.Execution(), errorContext: "splice" }
    const wrap = v => new r.Chain(v, ctx, r.CHAIN_MODE[mode])
    const big = { id: 83 }
    const ref = new WeakRef(big)
    const a = wrap(source === "argument" ? [1, 2, 3] : [big, 2, 3])
    const k = Promise.withResolvers()
    const removed = source === "argument" ?
        r.run(a, [], "splice", [0, k.promise, big], ctx, { mutationScopeDepth: 0 }) :
        r.run(a, [], "splice", [1, k.promise], ctx, { mutationScopeDepth: 0 })
    const result = wrap(removed)
    const before = keep ? r.capturePath(a, [], ctx, r.CHAIN_MODE[mode]) : undefined
    const ack = r.assignPath(a, correction === "replace" ? [] : [0], 0, ctx)
    const seen = r.lookupPath(a, correction === "replace" ? [] : [0], ctx)
    return { ref, k, result, before, a, seen, ack, ctx }
}

async function collect() {
    for (let i = 0; i < 6; i++) { await tick(); global.gc() }
}
const represent = v => r.isPoisonError(v) ? { kind: v.kind, source: v.errorContext } : v

export async function releaseRuns() {
    assert(global.gc, "Release evidence needs node --expose-gc")
    const entries = []
    for (const mode of modes) for (const correction of ["replace", "overwrite"])
        for (const keep of [false, true]) for (const failure of [false, true])
            for (const source of ["argument", "backing"]) {
                const id = ["release", source, mode, correction, keep ? "saved" : "unused", failure ? "reject" : "ok"].join("-")
                let visible = false
                const active = issue(mode, correction, keep, source)
                const { seen } = active
                if (seen instanceof Promise) seen.then(value => { visible = value === 0 })
                else visible = seen === 0
                entries.push({ id, mode, correction, keep, failure, source, active, ready: seen === 0, visible: () => visible })
            }
    await collect()
    const rows = []
    for (const { id, correction, keep, failure, active, ready, visible } of entries) {
        const { ref, k, ctx, a, before, result } = active
        const live = ref.deref() !== undefined
        const committed = visible()
        if (keep) assert(live, id + " needed the input")
        if (failure) k.reject(new Error("K"))
        else k.resolve(1)
        const direct = represent(await r.export(result, [], ctx))
        const current = represent(await r.lookupPath(a, correction === "replace" ? [] : [0], ctx))
        const saved = before && represent(await r.export(before, [], ctx))
        rows.push({ id, ready, committed, live, direct, current, saved })
        active.before = undefined
        assert.equal(ctx.execution.fatalError, null)
    }
    await collect()
    for (const [i, { active }] of entries.entries()) rows[i].after = active.ref.deref() !== undefined
    return rows
}
