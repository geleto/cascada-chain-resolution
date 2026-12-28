// Run with --expose-gc. Default is strict. The pinned checkout can also be
// measured independently of the test runner and of the working tree's API.
import assert from "node:assert/strict"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

const [suite = "all", checkout] = process.argv.slice(2)
assert(["controls", "direct", "all"].includes(suite), "Unknown fill! lifetime suite " + suite)
assert(global.gc && process.env.CASCADA_ARRAY_SHADOW !== "1")
const from = file => import(checkout ? pathToFileURL(resolve(checkout, file)) : new URL("../../" + file, import.meta.url))
const r = await from("src/index.js")
const { ready, OrderedThenable } = await from("test/ordered-thenable.js")

async function issue(mode, delivery, kind) {
    const label = [mode, delivery, kind].join("/")
    const ctx = { execution: new r.Execution(), errorContext: label }
    const a = new r.Chain([2, 1], ctx, r.CHAIN_MODE[mode])
    const input = kind === "conversion" ? Symbol("invalid start") : kind === "prebuilt"
        ? r.validationError("input", ctx, r.ERROR_KIND.OperationInputFailed) : 0
    const gate = delivery === "native" ? Promise.withResolvers()
        : delivery === "ordered" ? new OrderedThenable() : undefined
    const start = gate ? (gate.promise ?? gate) : delivery === "sync" ? ready(input) : input
    let payload = { label }
    const ref = new WeakRef(payload)
    let args = [payload, start]
    let result = r.run(a, [], "fill", args, ctx, { mutationScopeDepth: 0 })
    args = payload = undefined
    gate?.resolve(input)
    gate?.flush?.()
    if (r.isPending(result, ctx)) result = await result
    assert.equal(ctx.execution.fatalError, null, label)
    if (kind === "live") {
        assert(!r.isPoisonError(result), label)
        assert.equal(r.lookupPath(a, [0], ctx), ref.deref(), label)
        return { label, ref, ctx, owner: a }
    }
    assert(r.isPoisonError(result), label)
    if (kind === "prebuilt") assert.equal(result, input, label)
    else {
        assert.equal(result.kind, r.ERROR_KIND.ScalarConversionFailed, label)
        assert.equal(result.errorContext, label)
    }
    r.assignPath(a, [], null, ctx)
    return { label, ref, ctx, diagnostic: result }
}

async function collect() {
    for (let turn = 0; turn < 30; turn++) {
        await new Promise(setImmediate)
        global.gc()
    }
}

const cases = []
for (const mode of ["Complete", "Stream", "Scatter"]) {
    for (const delivery of ["ready", "sync", "native", "ordered"]) {
        for (const kind of ["conversion", "prebuilt", "live"]) {
            const affected = mode === "Complete" && kind === "conversion" &&
                (delivery === "ready" || delivery === "sync")
            // The direct subprocess also needs a live payload across the
            // first collection and a known release across the second.
            const sentinel = mode === "Complete" && delivery === "ready" && kind === "live"
            if (suite === "controls" && affected || suite === "direct" && !affected && !sentinel) continue
            cases.push(await issue(mode, delivery, kind))
        }
    }
}
await collect()
const retained = []
for (const item of cases) {
    assert.equal(item.ctx.execution.fatalError, null, item.label)
    if (item.owner) {
        assert(item.ref.deref(), item.label)
        r.assignPath(item.owner, [], null, item.ctx)
    } else if (item.ref.deref()) retained.push(item.label)
    // Keep diagnostics live and unformatted until the first measurement.
    item.diagnostic = undefined
}
await collect()
for (const item of cases) assert.equal(item.ref.deref(), undefined, item.label)
// A distinct exit status lets the suite flag only the measured incumbent
// regressions as pending. The standalone command always fails on retention.
if (suite === "direct" && retained.length) process.exitCode = 2
console.log(JSON.stringify({ cases: cases.length, retained }))
if (suite !== "direct") assert.deepEqual(retained, [], "Unused fill! payload retained by the unformatted conversion Error")
