import assert from "node:assert/strict"
import * as r from "../src/index.js"

const streamAndScatter = [r.CHAIN_MODE.Stream, r.CHAIN_MODE.Scatter]
const mutation = { mutationScopeDepth: 0 }
const tick = () => new Promise(setImmediate)
const pending = Symbol("pending")
function observed(value) {
    let answer = pending
    Promise.resolve(value).then(v => { answer = v })
    return () => answer
}
function setup(mode) {
    const ctx = { execution: new r.Execution(), errorContext: "Array review regression" }
    const wrap = (value, policy = mode) => new r.Chain(value, ctx, policy)
    const call = (a, name, args = [], options = {}) => r.run(a, [], name, args, ctx, options)
    const error = name => r.validationError(name, ctx, r.ERROR_KIND.OperationInputFailed)
    return { ctx, wrap, call, error }
}

describe("Array review regressions", () => {
    it("publishes a Complete splice insertion that settled before its position", async () => {
        for (const mutating of [false, true]) for (const payloadFirst of [false, true]) {
            const { ctx, wrap, call } = setup(r.CHAIN_MODE.Complete)
            const start = Promise.withResolvers(), payload = Promise.withResolvers(), a = wrap(["Z", "A"])
            const result = wrap(call(a, "splice", [start.promise, 0, payload.promise], mutating ? mutation : {}))
            const output = mutating ? a : result
            const early = r.export(output, [], ctx)
            if (payloadFirst) payload.resolve("Y"); else start.resolve(2)
            await tick()
            if (payloadFirst) start.resolve(2); else payload.resolve("Y")
            assert.deepEqual(await early, ["Z", "A", "Y"])
            if (mutating) assert.deepEqual(await r.export(result, [], ctx), [])
            else assert.deepEqual(await r.export(a, [], ctx), ["Z", "A"])
        }
    })

    for (const mode of streamAndScatter) {
        it(`finishes an Error query when a masked trailing interval disappears in mode ${mode}`, async () => {
            for (const overwrite of [false, true]) {
                const { ctx, wrap, call } = setup(mode), tail = Promise.withResolvers(), count = Promise.withResolvers()
                const a = wrap(call(wrap(["A"]), "concat", [tail.promise]))
                call(a, "splice", [-1, count.promise, "Y"], mutation)
                if (overwrite) r.assignPath(a, [2], "X", ctx)
                const answer = r.hasError(a, [], ctx), read = observed(answer)
                tail.resolve(["X"])
                await tick()
                assert.equal(read(), overwrite ? false : pending)
                count.resolve(1)
                assert.equal(await answer, false)
                assert.deepEqual(await r.export(a, [], ctx), overwrite ? ["A", "Y", "X"] : ["A", "Y"])
            }
        })

        it(`discovers retained Error membership after an end-relative fill in mode ${mode}`, async () => {
            for (const tailValue of [[], ["Q"], null]) {
                const { ctx, wrap, call, error } = setup(mode)
                const tail = Promise.withResolvers(), value = Promise.withResolvers()
                const a = wrap(call(wrap([error("E")]), "concat", [tail.promise, ["Z"]]))
                call(a, "fill", [value.promise, -2], mutation)
                const answer = r.hasError(a, [], ctx), read = observed(answer)
                if (tailValue) tail.resolve(tailValue); else tail.reject(error("F"))
                await tick()
                assert.equal(read(), tailValue?.length === 0 ? pending : true)
                value.resolve("X")
                assert.equal(await answer, tailValue?.length !== 0)
            }
        })

        it(`searches a guaranteed prefix behind two open end removals in mode ${mode}`, async () => {
            const { ctx, wrap, call } = setup(mode)
            const first = Promise.withResolvers(), last = Promise.withResolvers(), payload = Promise.withResolvers()
            const a = wrap(call(wrap(["C", "A", payload.promise]), "concat", [first.promise]))
            const b = wrap(call(a, "concat", [last.promise, ["Z"]]))
            call(b, "splice", [-1, 1], mutation); call(b, "pop", [], mutation)
            const found = observed(call(b, "includes", ["A"])), absent = observed(call(b, "includes", ["Q"]))
            first.resolve([]); payload.resolve("P")
            await tick()
            assert.equal(found(), true)
            assert.equal(absent(), pending)
            last.resolve([])
            await tick()
            assert.equal(absent(), false)
            assert.deepEqual(await r.export(b, [], ctx), ["C", "A"])
        })

        it(`keeps Boolean Error proofs independent of complete Array consumption in mode ${mode}`, async () => {
            const { ctx, wrap, call, error } = setup(mode), tail = Promise.withResolvers(), count = Promise.withResolvers()
            const a = wrap(call(wrap([error("E"), "A"]), "concat", [tail.promise]))
            assert.equal(r.hasError(a, [], ctx), true)
            const collection = observed(r.getErrors(a, [], ctx))
            await tick()
            assert.equal(collection(), pending)
            if (mode === r.CHAIN_MODE.Stream) {
                call(a, "splice", [error("start"), count.promise, "X"], mutation)
                assert.equal(r.hasError(a, [], ctx), true)
            }
            count.resolve(0); tail.resolve([])
        })

        it(`does not extend copyWithin Error evidence past the captured prefix in mode ${mode}`, async () => {
            const { ctx, wrap, call, error } = setup(mode)
            const tail = Promise.withResolvers(), start = Promise.withResolvers()
            const a = wrap(call(wrap([error("old")]), "concat", [tail.promise]))
            const copy = wrap(call(a, "copyWithin", [0, start.promise, 2]))
            const answer = r.hasError(copy, [], ctx), read = observed(answer)
            await tick()
            assert.equal(read(), pending)
            tail.resolve(["B"]); start.resolve(1)
            assert.equal(await answer, false)
            assert.deepEqual(await r.export(copy, [], ctx), ["B", "B"])

            const end = Promise.withResolvers(), open = Promise.withResolvers()
            const source = wrap(call(wrap(["A", error("E"), error("F"), "Z"]), "concat", [open.promise]))
            const positive = observed(r.hasError(wrap(call(source, "copyWithin", [1, 0, end.promise])), [], ctx))
            await tick()
            assert.equal(positive(), true)
            end.resolve(2); open.resolve([])
        })

        it(`keeps pending endpoint values after their Array owners retire in mode ${mode}`, async () => {
            for (const [producer, method, args, targetTag] of [
                ["fill", "at", [-1], "b"], ["fill", "pop", [], "b"],
                ["copyWithin", "pop", [], "b"], ["slice", "shift", [], "a"], ["fill", "at", [0], "a"],
            ]) {
                const { ctx, wrap, call } = setup(mode), bound = Promise.withResolvers()
                const owner = wrap({ a: { tag: "a" }, b: { tag: "b" } })
                const source = wrap([r.lookupPath(owner, ["a"], ctx), r.lookupPath(owner, ["b"], ctx)])
                const controls = producer === "fill" ? ["X", 0, bound.promise] :
                    producer === "copyWithin" ? [bound.promise, 0, 1] : [0, bound.promise]
                const target = wrap(call(source, producer, controls))
                const output = wrap(call(target, method, args, method === "at" ? {} : mutation))
                for (const holder of [source, target]) r.assignPath(holder, [], null, ctx)
                for (const key of ["a", "b"]) r.assignPath(owner, [key, "tag"], "later", ctx)
                bound.resolve(producer === "slice" ? 2 : 0)
                assert.deepEqual(await r.export(output, [], ctx), { tag: targetTag })
            }
        })
    }

    it("waits before skipping copyWithin destinations outside the available prefix", async () => {
        for (const open of [false, true]) for (const indexed of [false, true]) {
            const { ctx, wrap, call, error } = setup(r.CHAIN_MODE.Scatter)
            const start = Promise.withResolvers(), tail = Promise.withResolvers(), cause = error("marker")
            const base = wrap([])
            r.appendMissingOutput(base, cause, ctx); r.appendMissingOutput(base, cause, ctx)
            const source = open ? wrap(call(base, "concat", [tail.promise])) : base
            const copy = wrap(call(source, "copyWithin", [0, start.promise, open ? 4 : 2]))
            const skips = [], cursor = r.iterate(copy, [], ctx, { metadata: indexed ? ["index0"] : [],
                onSkip(first, end) { skips.push([first, end]) } })
            const first = cursor.next()
            first.catch(() => {})
            await tick()
            assert.equal(skips.length > 0, !open)
            if (open) tail.resolve(["G1", "G2"])
            start.resolve(open ? 2 : 1)
            if (!open) await assert.rejects(first, e => e === cause)
            else {
                const items = []
                for (let step = await first; !step.done; step = await cursor.next())
                    items.push(Promise.all([step.metadata?.index0, r.lookupPath(step.value, [], ctx)]))
                const delivered = await Promise.all(items)
                assert.deepEqual(skips, [])
                if (indexed) assert.deepEqual(delivered.sort(([a], [b]) => a - b),
                    [[0, "G1"], [1, "G2"], [2, "G1"], [3, "G2"]])
                else assert.deepEqual(delivered.map(([, value]) => value).sort(), ["G1", "G1", "G2", "G2"])
            }
        }
    })

    it("retains numeric last metadata for a capacity-limited joined origin", async () => {
        for (const maximumCount of [1, 2]) {
            const { ctx, wrap, call } = setup(r.CHAIN_MODE.Scatter)
            const hold = Promise.withResolvers(), start = Promise.withResolvers(), open = wrap([])
            const entered = r.enter(open, [], ctx, { mayPoisonScope: false, maximumCount }, () => hold.promise)
            const spliced = wrap(call(open, "splice", [start.promise, 0, "X"]))
            const max = 0xffffffff
            const source = wrap(call(wrap(new Array(max - 2)), "concat", [r.lookupPath(spliced, [], ctx)]))
            const cursor = r.iterate(source, [], ctx, { metadata: ["last"] })
            cursor.setWindow(max - 2, max)
            start.resolve(0)
            const step = await cursor.next()
            cursor.return()
            hold.resolve()
            assert.equal(await step.metadata.last, true)
            await entered
        }
    })

    it("proves Complete interval Error across a ready conditional bound failure", async () => {
        for (const mutating of [false, true]) for (const poisoned of [false, true]) {
            const { ctx, wrap, call, error } = setup(r.CHAIN_MODE.Scatter), tail = Promise.withResolvers()
            const source = wrap(call(wrap([poisoned ? error("old") : "A"]), "concat", [tail.promise]))
            const complete = r.capturePath(source, [], ctx, r.CHAIN_MODE.Complete)
            const output = wrap(call(complete, "fill", ["X", 1, error("end")], mutating ? mutation : {}), r.CHAIN_MODE.Complete)
            const target = mutating ? complete : output
            const answer = r.hasError(target, [], ctx), read = observed(answer)
            await tick()
            assert.equal(read(), poisoned ? true : pending)
            tail.resolve([])
            assert.equal(await answer, poisoned)
        }
    })
})
