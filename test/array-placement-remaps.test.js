import assert from "node:assert/strict"
import * as r from "../src/index.js"
import { ready } from "./ordered-thenable.js"
import { flushMicrotasks } from "./support.js"

const context = () => ({ execution: new r.Execution(), errorContext: "Array placement remaps" })
const mutation = { mutationScopeDepth: 0 }
const failure = ctx => r.validationError("flag cause", ctx, r.ERROR_KIND.OperationInputFailed)
const streamAndScatter = [r.CHAIN_MODE.Stream, r.CHAIN_MODE.Scatter]

// This supported source delivers its FIFO continuations in the settlement
// transition, including continuations on the returned custom thenable.
function deferred(delivery) {
    if (delivery === "native") return Promise.withResolvers()
    let done = false, value, draining = false
    const callbacks = []
    return {
        promise: { then(consume) {
            if (done && !draining) return consume(value)
            const next = deferred("ordered")
            callbacks.push(value => next.resolve(consume(value)))
            return next.promise
        } },
        resolve(next) {
            if (next && typeof next.then === "function") { next.then(value => this.resolve(value)); return }
            if (done) return
            done = true
            value = next
            draining = true
            while (callbacks.length) callbacks.shift()(value)
            draining = false
        },
    }
}
function observe(value) {
    const result = { done: false }
    result.promise = Promise.resolve(value).then(value => { result.done = true; result.value = value })
    return result
}

describe("Array remaps preserve placement flags", () => {
    for (const mode of Object.values(r.CHAIN_MODE)) for (const delivery of ["ready", "sync", "native", "ordered"])
    for (const [method, mutate] of [["sort", true], ["sort", false], ["toSorted", false]]) {
        it(`${method}${mutate ? "!" : ""} transfers a singleton without its flag cause: ${mode}/${delivery}`, async () => {
            const ctx = context(), cause = deferred("native"), value = deferred(delivery)
            const input = delivery === "ready" ? undefined : delivery === "sync" ? ready(undefined) : value.promise
            const source = new r.Chain([input, "A"], ctx, mode), error = failure(ctx)
            r.poisonPath(source, [1], cause.promise, ctx)
            const sorted = r.run(source, [], method, [], ctx, mutate ? mutation : {})
            const output = mutate ? source : new r.Chain(sorted, ctx, mode)
            const result = observe(sorted), repair = observe(r.repairPath(output, [0], ctx))
            const point = observe(r.lookupPath(output, [0], ctx))
            value.resolve(undefined)
            await flushMicrotasks()
            const beforeCause = [result.done, repair.done, point.done, point.value]
            cause.resolve(error)
            await Promise.all([result.promise, repair.promise, point.promise])
            assert.deepEqual(beforeCause, [true, true, true, "A"])
            assert.equal(await r.lookupPath(output, [0], ctx), "A")
            assert.equal(await r.lookupPath(output, [1], ctx), undefined)
            if (!mutate) assert.equal(await r.lookupPath(source, [1], ctx), error)
        })
    }

    for (const mode of Object.values(r.CHAIN_MODE)) for (const delivery of ["native", "ordered"])
    for (const supplied of [false, true]) {
        it(`consumes a flag cause when two values require comparison: ${mode}/${delivery}/callback=${supplied}`, async () => {
            const ctx = context(), cause = deferred(delivery), value = deferred(delivery), error = failure(ctx)
            const source = new r.Chain([value.promise, "A"], ctx, mode)
            r.poisonPath(source, [1], cause.promise, ctx)
            let comparisons = 0
            const comparator = () => { comparisons++; return 0 }
            const result = observe(r.run(source, [], "toSorted", supplied ? [comparator] : [], ctx, {}))
            value.resolve("B")
            await flushMicrotasks()
            const beforeCause = result.done
            cause.resolve(error)
            await result.promise
            assert.equal(beforeCause, false)
            assert.equal(result.value, error)
            assert.equal(comparisons, 0)
        })
    }

    for (const mode of streamAndScatter) for (const delivery of ["native", "ordered"]) {
        it(`validates a needed comparator before an unrelated flag cause: ${mode}/${delivery}`, async () => {
            const ctx = context(), cause = deferred(delivery), start = deferred(delivery)
            const source = new r.Chain(["A", undefined, "B"], ctx, mode)
            r.poisonPath(source, [0], cause.promise, ctx)
            const copying = r.run(source, [], "copyWithin", [0, start.promise, 2], ctx, mutation)
            const selected = new r.Chain(r.run(source, [], "slice", [0, 3], ctx, {}), ctx, mode)
            const removing = r.run(selected, [], "splice", [1, 1], ctx, mutation)
            const result = observe(r.run(selected, [], "toSorted", [42], ctx, {}))
            start.resolve(0)
            await flushMicrotasks()
            const beforeCause = [result.done, result.value?.kind]
            cause.resolve(failure(ctx))
            await Promise.all([copying, removing, result.promise])
            assert.deepEqual(beforeCause, [true, r.ERROR_KIND.NotAFunction])
        })
    }

    for (const mode of streamAndScatter) for (const pending of [false, true]) for (const cyclic of [false, true]) {
        it(`flat retains repair data at a depth boundary: ${mode}/pending=${pending}/cycle=${cyclic}`, async () => {
            const ctx = context(), cause = deferred("native"), handoff = deferred("native"), error = failure(ctx)
            const child = new r.Chain(["A"], ctx, mode)
            r.poisonPath(child, [0], pending ? cause.promise : error, ctx)
            const input = ["X", handoff.promise, [handoff.promise]]
            if (cyclic) input[0] = input
            const source = new r.Chain(input, ctx, mode)
            handoff.resolve(r.lookupPath(child, [], ctx))
            await flushMicrotasks()
            const output = new r.Chain(r.run(source, [], "flat", [cyclic ? 3 : 2], ctx, {}), ctx, mode)
            cause.resolve(error)
            const length = await r.lookupPath(output, ["length"], ctx)
            assert.equal(length, cyclic ? 9 : 3)
            const retained = cyclic ? [3, 6] : [2]
            for (const index of retained) {
                assert.equal(await r.lookupPath(output, [index], ctx), error)
                await r.repairPath(output, [index], ctx)
                assert.equal(await r.lookupPath(output, [index], ctx), "A")
            }
            const expanded = cyclic ? 5 : 1
            await r.repairPath(output, [expanded], ctx)
            assert.equal(await r.lookupPath(output, [expanded], ctx), error, "discovery failure is an Error payload")
        })
    }
})

describe("dense Array point bounds", () => {
    for (const mode of Object.values(r.CHAIN_MODE)) for (const delivery of ["ready", "sync", "native", "ordered"])
    for (const reverse of [false, true]) {
        it(`does not grow a shrinking copy when repairing outside its final length: ${mode}/${delivery}/reverse=${reverse}`, async () => {
            const ctx = context(), start = deferred(delivery), count = deferred(delivery)
            const source = new r.Chain(["C", undefined, "A"], ctx, mode)
            const input = (value, pending) => delivery === "ready" ? value : delivery === "sync" ? ready(value) : pending.promise
            let output = new r.Chain(r.run(source, [], "toSpliced", [input(1, start), input(2, count), null, { k: 1 }], ctx, {}), ctx, mode)
            if (reverse) output = new r.Chain(r.run(output, [], "toReversed", [], ctx, {}), ctx, mode)
            const repair = r.repairPath(output, [4], ctx)
            const length = r.lookupPath(output, ["length"], ctx)
            const pop = r.run(output, [], "pop", [], ctx, mutation)
            start.resolve(1)
            await Promise.resolve()
            count.resolve(2)
            await repair
            assert.equal(await length, 3)
            assert.deepEqual(await pop, reverse ? "C" : { k: 1 })
            assert.deepEqual(await r.export(output, [], ctx), reverse ? [{ k: 1 }, null] : ["C", null])
        })

        it(`still densifies an in-range hole: ${mode}/${delivery}/reverse=${reverse}`, async () => {
            const ctx = context(), start = deferred(delivery), count = deferred(delivery)
            const source = new r.Chain(["A", , "C"], ctx, mode)
            const input = (value, pending) => delivery === "ready" ? value : delivery === "sync" ? ready(value) : pending.promise
            let output = new r.Chain(r.run(source, [], "toSpliced", [input(2, start), input(1, count), "X"], ctx, {}), ctx, mode)
            if (reverse) output = new r.Chain(r.run(output, [], "toReversed", [], ctx, {}), ctx, mode)
            const repair = r.repairPath(output, [1], ctx)
            const found = r.run(output, [], "indexOf", [undefined], ctx, {})
            start.resolve(2)
            count.resolve(1)
            await repair
            assert.equal(await found, 1)
            const exported = await r.export(output, [], ctx)
            assert.equal(Object.hasOwn(exported, 1), true)
            assert.deepEqual(exported, reverse ? ["X", undefined, "A"] : ["A", undefined, "X"])
        })
    }
})

describe("flat contribution failure propagation", () => {
    for (const mode of Object.values(r.CHAIN_MODE)) for (const reverse of [false, true]) {
        it(`preserves a later width failure after an empty predecessor: ${mode}/reverse=${reverse}`, async () => {
            const ctx = context(), inputs = [deferred("native"), deferred("native"), deferred("native")], error = failure(ctx)
            const source = new r.Chain(inputs.map(p => p.promise), ctx, mode)
            const output = new r.Chain(r.run(source, [], "flat", [1], ctx, {}), ctx, mode)
            const exported = r.export(output, [], ctx), errors = r.getErrors(output, [], ctx)
            const values = [[], error, ["C"]]
            for (const index of reverse ? [2, 1, 0] : [0, 1, 2]) {
                inputs[index].resolve(values[index])
                await flushMicrotasks()
            }
            assert.equal(await exported, error)
            assert.equal(await errors, error)
            if (mode !== r.CHAIN_MODE.Complete) {
                assert.equal(await r.lookupPath(output, [1], ctx), mode === r.CHAIN_MODE.Stream ? error : "C")
                await r.repairPath(output, [1], ctx)
                assert.equal(await r.lookupPath(output, [1], ctx), "C")
            }
        })
    }
})
