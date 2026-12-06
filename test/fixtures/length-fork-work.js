// Count only the original Array's width updates, excluding necessary copy work.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"

let measured, visits = 0
globalThis.__countLengthNode = state => { if (state === measured) visits++ }
const verifyInstrumentation = instrumentRuntime(new Map([["array-width.js", [[
    "narrow(low, high, active, loss = this.cuts?.leaf.loss) {", "$& globalThis.__countLengthNode(this);",
], [
    "    select(width, active, knownLoss) {\n        const pending = active ?? []\n        const low = width.minimum, high = width.maximum", "$&; globalThis.__countLengthNode(this);",
]]]]), process.env.CASCADA_WORK_NOOP_LOADER !== "1")
const r = await import("../../src/index.js")
verifyInstrumentation("Length work requires its runtime counter loader")
const { metaOf } = await import("../../src/meta.js")
const { fixedWidth, LinkedWidth } = await import("../../src/array-width.js")

// A loaded replacement alone cannot certify a zero-work measurement.
// First exercise a known active width update using the same filter and hook.
const probe = LinkedWidth.indexGrowth(fixedWidth(0), 6, { execution: new r.Execution(), errorContext: "probe" })
measured = probe.width
visits = 0
probe.complete(6)
assert(visits > 0, "Length work instrumentation must count an active refresh")
measured = undefined

for (const size of [2, 8, 32]) for (const imported of [false, true]) for (const view of [false, true])
for (const producer of ["cow", "method result"]) {
    const ctx = { execution: new r.Execution(), errorContext: "length fork work" }
    let source = new r.Chain(imported ? r.import([0], ctx) : [0], ctx)
    if (view) source = new r.Chain(r.run(source, [], "slice", [], ctx, {}), ctx)
    const signals = Array.from({ length: size }, () => Promise.withResolvers())
    const entries = signals.map((signal, index) => r.enter(source, [index + 1], ctx, true, () => signal.promise))
    measured = metaOf(r.lookupPath(source, [], ctx), ctx).arrayRange.lengthState
    const forks = []
    const questions = []
    for (let index = 0; index < 5; index++) {
        const value = r.lookupPath(source, [], ctx)
        const fork = new r.Chain(producer === "cow" ? value : r.importMethodResult(value, ctx), ctx)
        const pause = Promise.withResolvers()
        const entry = r.enter(fork, [size + 2], ctx, true, () => pause.promise)
        pause.resolve()
        await entry
        visits = 0
        assert.equal(r.lookupPath(source, [0], ctx), 0)
        assert.equal(visits, 0, "An unrelated fork must not make a conclusive point read update its width")
        visits = 0
        questions.push(r.lookupPath(source, ["length"], ctx))
        assert.equal(visits, 0, "An unrelated fork must not invalidate an unresolved length question")
        forks.push(fork)
    }
    for (const signal of signals) signal.resolve()
    await Promise.all(entries)
    assert.deepEqual(await Promise.all(questions), Array(5).fill(1))
    for (const chain of [source, ...forks]) assert.deepEqual(await r.export(chain, [], ctx), [0])
}

// Shared contributions still propagate; creation changes every captured shape.
for (const created of [false, true]) {
    const ctx = { execution: new r.Execution(), errorContext: "shared length outcome" }
    const source = new r.Chain([0], ctx), pause = Promise.withResolvers()
    const entry = r.enter(source, [3], ctx, true, child => pause.promise.then(() => {
        if (created) r.assignPath(child, [], 9, ctx)
    }))
    const fork = new r.Chain(r.lookupPath(source, [], ctx), ctx)
    const sourceLength = r.lookupPath(source, ["length"], ctx), forkLength = r.lookupPath(fork, ["length"], ctx)
    pause.resolve()
    await entry
    assert.equal(await sourceLength, created ? 4 : 1)
    assert.equal(await forkLength, created ? 4 : 1)
    assert.deepEqual(await r.export(source, [], ctx), await r.export(fork, [], ctx))
}
console.log("240 fork-only point/length reads visit no length nodes; shared completion controls pass")
