// Historical kernel API. Pass a checkout of 4699554 and run Node with --expose-gc.
import assert from "node:assert/strict"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

const [checkout, flag] = process.argv.slice(2)
assert(checkout && global.gc, "Run node --expose-gc fill-release.mjs CHECKOUT [--incumbent]")
assert(flag === undefined || flag === "--incumbent")
const from = file => import(pathToFileURL(resolve(checkout, file)))
const r = await from("src/index.js")
const { ready, OrderedThenable } = await from("test/ordered-thenable.js")

async function issue(delivery, kind) {
    const label = delivery + "/" + kind
    const ctx = { execution: new r.Execution(), errorContext: label }
    const a = new r.Chain([2, 1], ctx, r.CHAIN_MODE.Complete)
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
        return { label, ref, ctx, owner: a }
    }
    assert(r.isPoisonError(result), label)
    if (kind === "prebuilt") assert.equal(result, input, label)
    else assert.equal(result.kind, r.ERROR_KIND.ScalarConversionFailed, label)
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
for (const delivery of ["ready", "sync", "native", "ordered"]) {
    for (const kind of ["conversion", "prebuilt", "live"]) cases.push(await issue(delivery, kind))
}
await collect()
const retained = []
for (const item of cases) {
    assert.equal(item.ctx.execution.fatalError, null, item.label)
    if (item.owner) {
        assert(item.ref.deref(), item.label)
        r.assignPath(item.owner, [], null, item.ctx)
    } else if (item.ref.deref()) retained.push(item.label)
    // Keep every diagnostic unformatted until the first collection has been measured.
    item.diagnostic = undefined
}
await collect()
for (const item of cases) assert.equal(item.ref.deref(), undefined, item.label)
console.log(JSON.stringify({ cases: cases.length, retained }))
assert.deepEqual(retained, flag === "--incumbent" ? ["ready/conversion", "sync/conversion"] : [])
