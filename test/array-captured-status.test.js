import assert from "node:assert/strict"
import * as r from "../src/index.js"
import { OrderedThenable, ready } from "./ordered-thenable.js"

const mutation = { mutationScopeDepth: 0 }
const tick = () => new Promise(setImmediate)
const deferred = kind => {
    if (kind === "native") return Promise.withResolvers()
    const source = new OrderedThenable()
    return { promise: source, resolve: value => source.resolve(value) }
}

describe("Array copies retain captured writer status", () => {
    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
    for (const method of ["includes", "indexOf", "lastIndexOf"]) for (const changes of [false, true]) {
        it(`resolves an obstructed point's actual placement: ${mode}/${method}/writes=${changes}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "selected obstruction" }
            const failure = label => r.validationError(label, ctx, r.ERROR_KIND.OperationInputFailed)
            const old = failure("old"), marker = failure("last marker"), targetError = failure("target")
            const input = new r.Chain(new Array(6), ctx, mode)
            const a = new r.Chain(r.run(input, [], "toSpliced", [old, 5], ctx, {}), ctx, mode)
            r.run(a, [], "push", [old], ctx, mutation)
            r.appendMissingOutput(a, marker, ctx)
            const target = Promise.withResolvers(), start = Promise.withResolvers()
            r.run(a, [], "copyWithin", [target.promise, start.promise, 3], ctx, mutation)
            const result = r.run(a, [], method, [failure("comparison"), -1], ctx, {})
            start.resolve(changes ? 0 : -2)
            await tick()
            target.resolve(targetError)
            assert.equal(await result, changes ? targetError : marker)
        })
    }

    for (const mode of Object.values(r.CHAIN_MODE)) for (const delivery of ["native", "ordered"])
    for (const method of ["copyWithin", "fill", "splice"])
    for (const schedule of ["payload first", "controls first", "ready", "synchronous"]) {
        it(`${method}: ${mode}/${delivery}/${schedule}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "captured writer" }
            const payload = deferred(delivery), controls = []
            const wrap = value => schedule === "ready" ? value : schedule === "synchronous" ? ready(value) : value
            const a = new r.Chain(["X", schedule === "ready" || schedule === "synchronous" ? wrap("A") : payload.promise], ctx, mode)
            r.assignPath(a, [1, "v"], "write", ctx)
            const args = method === "copyWithin" ? [0, 2] : method === "fill" ? ["Y", 1, 1] : [0, 0]
            const selected = args.map(value => {
                if (typeof value !== "number" || schedule === "ready" || schedule === "synchronous") return wrap(value)
                const d = deferred(delivery)
                controls.push(() => d.resolve(value))
                return d.promise
            })
            const result = new r.Chain(r.run(a, [], method, selected, ctx, mutation), ctx, mode)
            const early = r.export(a, [], ctx)
            const finishControls = () => controls.forEach(resolve => resolve())
            if (schedule === "controls first") { finishControls(); await tick(); payload.resolve("A") }
            else { payload.resolve("A"); await tick(); finishControls() }
            const error = await early
            assert.equal(error.kind, r.ERROR_KIND.ScalarLookup)
            assert.equal(await r.export(a, [], ctx), error)
            assert.equal(await r.getErrors(a, [], ctx), error)
            assert.equal(await r.isPoisoned(a, [1], ctx), true)
            if (method !== "splice") assert.equal(await r.export(result, [], ctx), error)
            else assert.deepEqual(await r.export(result, [], ctx), [])
            await r.repairPath(a, [1], ctx)
            assert.deepEqual(await r.export(a, [], ctx), ["X", "A"])
            assert.equal(ctx.execution.fatalError, null)
        })
    }

    for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ["copyWithin", "fill", "splice"]) {
        it(`a later overwrite clears the failed write: ${mode}/${method}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "overwrite after failure" }
            const payload = Promise.withResolvers(), start = Promise.withResolvers()
            const a = new r.Chain(["X", payload.promise], ctx, mode)
            r.assignPath(a, [1, "v"], "write", ctx)
            const args = method === "copyWithin" ? [start.promise, 0, 1] :
                method === "fill" ? ["X", start.promise] : [start.promise, 1, "X"]
            r.run(a, [], method, args, ctx, mutation)
            const early = r.export(a, [], ctx)
            payload.resolve("A")
            await tick()
            start.resolve(1)
            assert.deepEqual(await early, ["X", "X"])
            assert.deepEqual(await r.export(a, [], ctx), ["X", "X"])
            assert.equal(await r.getErrors(a, [], ctx), null)
            assert.equal(await r.isPoisoned(a, [1], ctx), false)
        })
    }
})
