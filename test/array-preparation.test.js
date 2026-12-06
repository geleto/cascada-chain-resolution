import assert from "node:assert/strict"
import * as runtime from "cascada-chain-resolution"
import { ready } from "./ordered-thenable.js"
import { verifyRefCounts } from "./verify-refcounts.js"
import { hasReadLease } from "../src/meta.js"

const deliveries = {
    ready: value => value,
    synchronous: ready,
    pending: value => Promise.resolve(value),
}
const context = () =>
    Object.freeze({
        execution: new runtime.Execution(),
        errorContext: Object.freeze({ operation: "Array preparation" }),
    })
const leaves = error => error.errors ?? [error]

function unreadableArray(cause, ctx) {
    let fail = false
    const value = new Proxy([1], {
        ownKeys(target) {
            if (fail) throw cause
            return Reflect.ownKeys(target)
        },
    })
    new runtime.Chain(value, ctx)
    fail = true
    return value
}

describe("Array copy placement capture", () => {
    it("with uses a guaranteed replacement or two surviving positions while its index is held", async () => {
        for (const mode of Object.values(runtime.CHAIN_MODE)) for (const open of [false, true])
            for (const proof of ["pair", "replacement", "removable"]) {
                const ctx = context(), index = Promise.withResolvers(), tail = Promise.withResolvers()
                const wrap = (value, receiving = mode) => new runtime.Chain(value, ctx, receiving)
                const error = runtime.validationError("member", ctx, runtime.ERROR_KIND.OperationInputFailed)
                const member = { first: error, second: error }
                const source = wrap([member, proof === "pair" ? member : "safe"], runtime.CHAIN_MODE.Sequential)
                const input = open ? wrap(runtime.run(source, [], "concat", [tail.promise], ctx, {})) : source
                const replacement = proof === "replacement" ? member : "clean"
                const result = wrap(runtime.run(input, [], "with", [index.promise, replacement], ctx, {}))
                let deep, shallow
                const reads = [Promise.resolve(runtime.hasError(result, [], ctx)).then(v => { deep = v }),
                    Promise.resolve(runtime.isPoisoned(result, [], ctx)).then(v => { shallow = v })]
                await new Promise(setImmediate)
                assert.equal(deep, proof === "removable" ? undefined : true)
                assert.equal(shallow, undefined)
                index.resolve(0)
                tail.resolve([])
                await Promise.all(reads)
                assert.equal(shallow, false)
                assert.equal(deep, proof !== "removable")
                assert.equal(await runtime.getErrors(result, [], ctx), proof === "removable" ? null : error)
            }
    })

    it("releases an overwritten prospective Error while its old payload is still pending", async () => {
        for (const mode of Object.values(runtime.CHAIN_MODE)) for (const at of [0, 1]) {
            const ctx = context(), index = Promise.withResolvers(), held = Promise.withResolvers()
            const wrap = value => new runtime.Chain(value, ctx, mode)
            const copy = wrap(runtime.run(wrap([{ a: held.promise }, "safe"]), [], "with", [index.promise, "clear"], ctx, {}))
            let early
            const read = Promise.resolve(runtime.hasError(copy, [], ctx)).then(value => { early = value })
            index.resolve(at)
            await new Promise(setImmediate)
            assert.equal(early, at ? undefined : false)
            held.resolve(runtime.validationError("old payload", ctx, runtime.ERROR_KIND.OperationInputFailed))
            await read
            assert.equal(early, Boolean(at))
        }
    })

    it("keeps the exact replacement producer's evidence through argument preparation", async () => {
        const ctx = context(), pending = Promise.withResolvers(), index = Promise.withResolvers()
        const wrap = value => new runtime.Chain(value, ctx)
        const failed = runtime.run(wrap([Symbol("key"), 1, pending.promise]), [], "toSorted", [], ctx, {})
        const indexResult = replacement => wrap(runtime.run(wrap([1, 2]), [], "with", [index.promise, replacement], ctx, {}))
        const outputs = [indexResult(failed), indexResult(failed.then(() => "clean"))]
        const seen = [], reads = outputs.map((output, i) => Promise.resolve(runtime.hasError(output, [], ctx))
            .then(value => { seen[i] = value }))
        await new Promise(setImmediate)
        assert.deepEqual(seen, [true])
        index.resolve(0)
        pending.resolve(2)
        await Promise.all(reads)
        assert.deepEqual(seen, [true, false])
    })

    it("forwards a with result's guaranteed Error through permutations and concat", async () => {
        for (const mode of Object.values(runtime.CHAIN_MODE)) {
            const ctx = context(), index = Promise.withResolvers(), wrap = v => new runtime.Chain(v, ctx, mode)
            const e = runtime.validationError("replacement", ctx, runtime.ERROR_KIND.OperationInputFailed)
            const copy = wrap(runtime.run(wrap([1, 2]), [], "with", [index.promise, { e }], ctx, {}))
            const seen = [], reads = ["toSorted", "toReversed", "concat", "fill"].map((method, i) => {
                const output = wrap(runtime.run(copy, [], method, method === "fill" ? ["clean"] : [], ctx, {}))
                return Promise.resolve(runtime.hasError(output, [], ctx)).then(v => { seen[i] = v })
            })
            await new Promise(setImmediate)
            assert.deepEqual(seen, [true, true, true])
            index.resolve(1)
            await Promise.all(reads)
            assert.deepEqual(seen, [true, true, true, false])
        }
    })

    it("updates a waiting with reader when a narrower width excludes its Error", async () => {
        for (const flag of [0, 1]) {
            const ctx = context(), wrap = value => new runtime.Chain(value, ctx, runtime.CHAIN_MODE.Sequential)
            const prefix = wrap([{ n: 0 }, { n: 1 }])
            const error = runtime.validationError("old position", ctx, runtime.ERROR_KIND.OperationInputFailed)
            runtime.poisonPath(prefix, [flag, "n"], error, ctx)
            const gates = [Promise.withResolvers(), Promise.withResolvers()]
            const suffixes = gates.map(g => {
                const source = wrap([])
                const entry = runtime.enter(source, [], ctx, { maximumCount: 1, mayPoisonScope: false }, ref => {
                    g.ref = ref
                    return g.promise
                })
                return { captured: runtime.lookupPath(source, [], ctx), entry }
            })
            const joined = wrap(runtime.run(prefix, [], "concat", suffixes.map(x => x.captured), ctx, {}))
            const output = wrap(runtime.run(joined, [], "with", [-3, "new"], ctx, {}))
            let seen
            const read = Promise.resolve(runtime.hasError(output, [], ctx)).then(v => { seen = v })
            await new Promise(setImmediate)
            assert.equal(seen, undefined)
            gates[0].resolve()
            await suffixes[0].entry
            await new Promise(setImmediate)
            assert.equal(seen, flag === 1 ? true : undefined)
            runtime.run(gates[1].ref, [], "push", ["tail"], ctx, { mutationScopeDepth: 0 })
            gates[1].resolve()
            await Promise.all([suffixes[1].entry, read])
            assert.equal(seen, flag === 1)
            assert.equal(await runtime.getErrors(output, [], ctx), flag === 1 ? error : null)
        }
    })

    it("with rejects an impossible index before length settles but preserves exact output shape", async () => {
        const ctx = context(), hold = Promise.withResolvers()
        const chain = new runtime.Chain([1, 2], ctx)
        const entry = runtime.enter(chain, [4], ctx, true, () => hold.promise)
        const invalid = runtime.run(chain, [], "with", [5, 7], ctx, {})
        assert.equal(invalid.kind, runtime.ERROR_KIND.InvalidArrayOperation)
        const result = runtime.run(chain, [], "with", [0, 7], ctx, {})
        assert(!(result instanceof Promise), "The valid position and bounded result establish a healthy Array")
        const copy = new runtime.Chain(result, ctx)
        assert.equal(runtime.lookupPath(copy, [0], ctx), 7)
        assert(runtime.lookupPath(copy, ["length"], ctx) instanceof Promise)
        hold.resolve()
        await entry
        assert.deepEqual(await runtime.export(copy, [], ctx), [7, 2])
    })

    for (const pending of [false, true]) it(`reads a nonnegative at placement without consuming length, pending=${pending}`, async () => {
        const ctx = context(), hold = Promise.withResolvers()
        let failLength = false
        const source = new Proxy([pending ? hold.promise : 1, 2], {
            get(target, key, receiver) {
                if (failLength && key === "length") throw new Error("length is unavailable")
                return Reflect.get(target, key, receiver)
            },
        })
        const chain = new runtime.Chain(source, ctx)
        failLength = true
        const first = runtime.run(chain, [], "at", [0], ctx, {})
        if (!pending) assert.equal(first, 1)
        assert.equal(runtime.run(chain, [], "at", [7], ctx, {}), undefined)
        assert.equal(runtime.run(chain, [], "at", [Infinity], ctx, {}), undefined)
        hold.resolve(1)
        assert.equal(await first, 1)
    })

    const methods = [
        ["toReversed", []],
        ["with", [2, 7]],
        ["toSpliced", [2, 1, 7]],
    ]

    for (const [method, args] of methods) for (const publication of ["absent", "pending"]) {
        it(`${method} preserves imported-result publication before ${publication} data`, async () => {
            const ctx = context(), hold = Promise.withResolvers(), data = Promise.withResolvers()
            const source = new runtime.Chain([1, 2, 3], ctx)
            const entry = runtime.enter(source, [0], ctx, true, inner => hold.promise.then(() => {
                if (publication === "absent") runtime.deletePath(inner, [], ctx)
                else runtime.assignPath(inner, [], data.promise, ctx)
            }))
            const captured = runtime.lookupPath(source, [], ctx)
            const host = new runtime.Chain(runtime.externalState({ result() { return captured } }), ctx)
            const imported = runtime.run(host, [], "result", [], ctx, {})
            assert(!(imported instanceof Promise), "Nested pending work does not delay result import")
            const copy = new runtime.Chain(imported, ctx)
            const result = runtime.run(copy, [], method, args, ctx, {})
            assert(!(result instanceof Promise), "The pending slot leaves the independent copy accessible")
            const output = new runtime.Chain(result, ctx)
            assert.equal(runtime.lookupPath(output, [1], ctx), 2)
            hold.resolve()
            await entry
            await new Promise(setImmediate)
            assert.equal(runtime.lookupPath(output, ["length"], ctx), 3)
            data.resolve(8)
            const expected = [8, 2, 3]
            if (publication === "absent") delete expected[0]
            assert.deepStrictEqual(await runtime.export(output, [], ctx), expected[method](...args))
            verifyRefCounts(ctx, source._state, copy._state, output._state)
        })
    }

    for (const [method, args] of methods) for (const change of ["replace", "delete", "descendant"]) {
        it(`${method} preserves earlier values while awaiting presence, later ${change}`, async () => {
            const ctx = context(), source = [1, { n: 2 }, 3]
            const chain = new runtime.Chain(source, ctx), hold = Promise.withResolvers()
            const entry = runtime.enter(chain, [0], ctx, true, () => hold.promise)
            const result = runtime.run(chain, [], method, args, ctx, {})
            if (change === "replace") runtime.assignPath(chain, [1], { n: 9 }, ctx)
            else if (change === "delete") runtime.deletePath(chain, [1], ctx)
            else runtime.assignPath(chain, [1, "n"], 9, ctx)
            hold.resolve()
            await entry
            const output = new runtime.Chain(await result, ctx)
            assert.deepStrictEqual(runtime.export(output, [], ctx), [1, { n: 2 }, 3][method](...args))
            assert.equal(hasReadLease(source, ctx), false)
            verifyRefCounts(ctx, chain._state.value, output._state.value)
        })
    }

    for (const [method, args] of [...methods, ["flat", [0]]]) for (const copied of [false, true]) for (const nested of [false, true]) {
        it(`${method} finishes presence before pending element data, copied=${copied}, nested=${nested}`, async () => {
            const ctx = context(), data = Promise.withResolvers(), hold = Promise.withResolvers()
            const chain = new runtime.Chain([1, 2, 3], ctx)
            const change = inside => hold.promise.then(() => {
                runtime.assignPath(inside, [], data.promise, ctx)
            })
            let nestedEntry
            const entry = runtime.enter(chain, [0], ctx, true, inside => {
                if (!nested) return change(inside)
                nestedEntry = runtime.enter(inside, [], ctx, true, change)
            })
            const observed = copied ? new runtime.Chain(runtime.run(chain, [], "slice", [], ctx, {}), ctx) : chain
            const result = runtime.run(observed, [], method, args, ctx, {})
            let output
            const completed = Promise.resolve(result).then(value => { output = new runtime.Chain(value, ctx) })
            hold.resolve()
            await Promise.all([entry, nestedEntry])
            await new Promise(setImmediate)
            try {
                assert(output, "Known presence must expose the copied Array without waiting for element data")
                assert.equal(runtime.lookupPath(output, ["length"], ctx), 3)
                assert.equal(runtime.lookupPath(output, [1], ctx), 2)
                assert.equal(hasReadLease(observed._state.value, ctx), false)
            } finally { data.resolve(8) }
            await completed
            assert.deepStrictEqual(await runtime.export(output, [], ctx), [8, 2, 3][method](...args))
            verifyRefCounts(ctx, chain._state.value, observed._state.value, output._state.value)
        })
    }

    for (const method of ["with", "toSpliced"]) for (const [delivery, deliver] of Object.entries(deliveries)) {
        it(`${method} protects its ${delivery} payload while awaiting source presence`, async () => {
            const ctx = context(), payload = { n: 2 }, hold = Promise.withResolvers()
            const argument = new runtime.Chain(payload, ctx), chain = new runtime.Chain([1, 2], ctx)
            const entry = runtime.enter(chain, [0], ctx, true, () => hold.promise)
            const args = method === "with" ? [1, deliver(payload)] : [1, 1, deliver(payload)]
            const output = new runtime.Chain(runtime.run(chain, [], method, args, ctx, {}), ctx)
            await new Promise(setImmediate)
            runtime.assignPath(argument, ["n"], 9, ctx)
            hold.resolve()
            await entry
            assert.deepStrictEqual(await runtime.export(output, [], ctx), [1, { n: 2 }])
            assert.deepStrictEqual(runtime.export(argument, [], ctx), { n: 9 })
            assert.equal(hasReadLease(payload, ctx), false)
            verifyRefCounts(ctx, chain._state.value, argument._state.value, output._state.value)
        })
    }

    for (const [method, args, expected] of [
        ["with", [0, 7], [7, 2]],
        ["with", [-2, 7], [7, 2]],
        ["toSpliced", [0, 1], [2]],
        ["toSpliced", [0, 2], []],
        ["toSpliced", [0, 1, 7], [7, 2]],
    ]) {
        it(`${method} skips discarded pending presence: ${args}`, async () => {
            const ctx = context(), chain = new runtime.Chain([1, 2], ctx), hold = Promise.withResolvers()
            const entry = runtime.enter(chain, [0], ctx, true, () => hold.promise)
            try {
                const result = runtime.run(chain, [], method, args, ctx, {})
                assert(!(result instanceof Promise), "Discarded placements cannot delay the result")
                assert.deepStrictEqual(runtime.export(new runtime.Chain(result, ctx), [], ctx), expected)
                assert.equal(hasReadLease(chain._state.value, ctx), false)
            } finally { hold.resolve(); await entry }
        })
    }
})

describe("Array preparation boundaries", () => {
    it("lets a failed join prefix release its concat suffix while preserving capacity precedence", async () => {
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered])
        for (const method of ["join", "toString"]) for (const nested of [false, true]) for (const overflow of [false, true]) {
            const ctx = context(), wrap = value => new runtime.Chain(value, ctx, mode)
            const tail = Promise.withResolvers(), first = runtime.createPoisonError("first", ctx)
            const last = runtime.createPoisonError("last", ctx)
            const source = wrap(runtime.run(wrap([nested ? [first] : first]), [], "concat", [tail.promise], ctx, {}))
            const result = wrap(runtime.run(source, [], method, [], ctx, {}))
            const exact = runtime.getErrors(result, [], ctx)
            const release = Promise.resolve(runtime.hasError(result, [], ctx)).then(failed => {
                assert.equal(failed, true)
                tail.resolve(overflow ? Array(0xffffffff) : [last])
            })
            const pending = Symbol("pending")
            assert.notEqual(await Promise.race([release, new Promise(resolve => setImmediate(resolve, pending))]), pending)
            const failure = await exact
            if (overflow) assert.equal(failure.kind, runtime.ERROR_KIND.InvalidArrayLength)
            else assert.deepEqual(new Set(leaves(failure)), new Set([first, last]))
        }
    })

    it("cuts nested text cycles while observing an unfinished join and follows their siblings", async () => {
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered])
        for (const bad of [false, true]) for (const separatorHeld of [false, true]) {
            const ctx = context(), tail = Promise.withResolvers(), separator = Promise.withResolvers()
            const wrap = value => new runtime.Chain(value, ctx, mode)
            const leaf = Promise.withResolvers(), nested = []
            nested.push(nested, leaf.promise)
            const source = wrap(runtime.run(wrap([nested, nested]), [], "concat", [tail.promise], ctx, {}))
            const result = wrap(runtime.run(source, [], "join", separatorHeld ? [separator.promise] : [], ctx, {}))
            const status = runtime.hasError(result, [], ctx), exact = runtime.getErrors(result, [], ctx)
            const pending = Symbol("pending"), checkpoint = () => Promise.race([status, new Promise(r => setImmediate(r, pending))])
            assert.equal(await checkpoint(), pending)
            const error = runtime.createPoisonError("nested", ctx)
            leaf.resolve(bad ? error : 7)
            assert.equal(await checkpoint(), bad ? true : pending)
            tail.resolve([])
            separator.resolve(",")
            assert.equal(await status, bad)
            assert.equal(await exact, bad ? error : null)
            if (!bad) assert.equal(await runtime.export(result, [], ctx), ",7,,7")
        }
    })

    it("keeps an Error inside a record out of the record's text conversion", async () => {
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered]) {
            const ctx = context(), wrap = value => new runtime.Chain(value, ctx, mode), tail = Promise.withResolvers()
            const record = { hidden: runtime.createPoisonError("record field", ctx) }
            const source = wrap(runtime.run(wrap([record]), [], "concat", [tail.promise], ctx, {}))
            const result = wrap(runtime.run(source, [], "join", [], ctx, {}))
            const status = runtime.hasError(result, [], ctx)
            const pending = Symbol("pending")
            assert.equal(await Promise.race([status, new Promise(resolve => setImmediate(resolve, pending))]), pending)
            tail.resolve([7])
            assert.equal(await status, false)
            assert.equal(await runtime.export(result, [], ctx), "[object Object],7")
        }
    })

    it("recognizes a compact Symbol run while a required separator is pending", async () => {
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered]) {
            const ctx = context(), wrap = value => new runtime.Chain(value, ctx, mode)
            const end = Promise.withResolvers(), separator = Promise.withResolvers(), symbol = Symbol("item")
            const source = wrap(runtime.run(wrap(Array(8)), [], "fill", [symbol, 0, end.promise], ctx, {}))
            end.resolve(8)
            assert.equal(await runtime.hasError(source, [], ctx), false)
            assert.deepEqual(await runtime.export(source, [], ctx), Array(8).fill(symbol))
            const result = wrap(runtime.run(source, [], "join", [separator.promise], ctx, {}))
            const status = runtime.hasError(result, [], ctx), exact = runtime.getErrors(result, [], ctx)
            const pending = Symbol("pending")
            assert.equal(await Promise.race([status, new Promise(resolve => setImmediate(resolve, pending))]), true)
            const failure = runtime.createPoisonError("separator", ctx)
            separator.resolve(failure)
            assert.equal(await exact, failure)
        }
    })

    it("publishes a certain join failure before its separator or remaining element settles", async () => {
        for (const mode of Object.values(runtime.CHAIN_MODE)) for (const waitingOnSeparator of [false, true]) {
            const ctx = context(), wrap = value => new runtime.Chain(value, ctx, mode)
            const first = runtime.createPoisonError("first", ctx), last = runtime.createPoisonError("last", ctx)
            const held = Promise.withResolvers()
            const source = wrap(waitingOnSeparator ? [first, 1] : [first, held.promise])
            const joined = wrap(runtime.run(source, [], "join", waitingOnSeparator ? [held.promise] : [], ctx, {}))
            const status = [runtime.isPoisoned(joined, [], ctx), runtime.hasError(joined, [], ctx),
                runtime.hasError(joined, ["field"], ctx)]
            const exact = runtime.getErrors(joined, [], ctx)
            assert.deepEqual(await Promise.all(status), [true, true, true])
            assert(exact instanceof Promise)
            held.resolve(last)
            const failure = await exact
            if (waitingOnSeparator) assert.equal(failure, last)
            else assert.deepEqual(new Set(failure.errors), new Set([first, last]))
        }
    })

    for (const [delivery, deliver] of Object.entries(deliveries)) {
        for (const method of ["flat", "concat"]) {
            it(`${method} attributes nested reflection failure with ${delivery} input`, async () => {
                const ctx = context()
                const cause = new Error("Array reflection")
                const input = deliver(unreadableArray(cause, ctx))
                const chain = new runtime.Chain(
                    method === "flat" ? [input] : [],
                    ctx, runtime.CHAIN_MODE.Complete,
                )
                const result = runtime.run(
                    chain,
                    [],
                    method,
                    method === "flat" ? [1] : [input],
                    ctx,
                    {},
                )
                if (delivery !== "pending")
                    assert(runtime.isPoisonError(result))
                const failure = await result
                assert.equal(failure.cause, cause)
                assert.equal(failure.errorContext, ctx.errorContext)
                assert.equal(
                    failure.kind,
                    runtime.ERROR_KIND.InvocationFailed,
                )
                assert.equal(ctx.execution.fatalError, null)
            })
        }

        it(`flat shares its cycle diagnostic across both branches with ${delivery} input`, async () => {
            const ctx = context()
            const cycles = [[], []]
            for (const cycle of cycles) cycle.push(cycle)
            const chain = new runtime.Chain(cycles.map(deliver), ctx, runtime.CHAIN_MODE.Complete)
            const result = runtime.run(chain, [], "flat", [Infinity], ctx, {})
            if (delivery !== "pending") assert(runtime.isPoisonError(result))
            const failure = await result
            assert.equal(leaves(failure).length, 1)
            for (const error of leaves(failure)) {
                assert.equal(
                    error.kind,
                    runtime.ERROR_KIND.InvalidArrayOperation,
                )
                assert.equal(error.errorContext, ctx.errorContext)
            }
            assert.equal(ctx.execution.fatalError, null)
            verifyRefCounts(ctx, chain._state.value)
        })

        it(`join collects nested conversion failures with ${delivery} input`, async () => {
            const ctx = context()
            const causes = [
                new Error("first element"),
                new Error("second element"),
            ]
            const inputs = causes.map(cause => {
                let fail = false
                const value = new Proxy([1], {
                        getOwnPropertyDescriptor(target, key) {
                            if (fail && key === "0") throw cause
                            return Reflect.getOwnPropertyDescriptor(target, key)
                        },
                    })
                new runtime.Chain(value, ctx)
                fail = true
                return deliver(value)
            })
            const chain = new runtime.Chain(inputs, ctx)
            const failure = await runtime.run(chain, [], "join", [], ctx, {})
            assert.deepEqual(
                new Set(leaves(failure).map(error => error.cause)),
                new Set(causes),
            )
            for (const error of leaves(failure)) {
                assert.equal(
                    error.kind,
                    runtime.ERROR_KIND.ScalarConversionFailed,
                )
                assert.equal(error.errorContext, ctx.errorContext)
            }
            assert.equal(ctx.execution.fatalError, null)
        })
    }

    for (const method of ["flat", "concat"]) {
        it(`${method} keeps collecting after a ready branch fails`, async () => {
            const ctx = context()
            const later = Promise.withResolvers()
            const causes = [
                new Error("ready branch"),
                new Error("later branch"),
            ]
            const inputs = [unreadableArray(causes[0], ctx), later.promise]
            const chain = new runtime.Chain(
                method === "flat" ? inputs : [],
                ctx, runtime.CHAIN_MODE.Complete,
            )
            let completed = false
            const result = runtime.run(
                chain,
                [],
                method,
                method === "flat" ? [1] : inputs,
                ctx,
                {},
            )
            assert(result instanceof Promise)
            const outcome = result.then(value => {
                completed = true
                return value
            })
            await Promise.resolve()
            assert.equal(completed, false)
            later.resolve(unreadableArray(causes[1], ctx))
            const failure = await outcome
            assert.deepEqual(
                new Set(leaves(failure).map(error => error.cause)),
                new Set(causes),
            )
            assert.equal(ctx.execution.fatalError, null)
        })
    }

    for (const pending of [false, true]) {
        it(`indexOf recovers reflection failure in its next step, pending=${pending}`, async () => {
            const ctx = context()
            const cause = new Error("next element")
            let fail = false
            const receiver = new Proxy([pending ? Promise.resolve(1) : 1, 2], {
                getOwnPropertyDescriptor(target, key) {
                    if (fail && key === "1") throw cause
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            })
            const chain = new runtime.Chain(receiver, ctx)
            fail = true
            const failure = await runtime.run(
                chain,
                [],
                "indexOf",
                [3],
                ctx,
                {},
            )
            assert.equal(failure.cause, cause)
            assert.equal(failure.kind, runtime.ERROR_KIND.InvocationFailed)
            assert.equal(failure.errorContext, ctx.errorContext)
            assert.equal(ctx.execution.fatalError, null)
            fail = false
            verifyRefCounts(ctx, chain._state.value)
        })
    }

    it("keeps an adjacent internal failure fatal in nested preparation", () => {
        const ctx = context()
        const child = runtime.import([1], ctx)
        const chain = new runtime.Chain([child], ctx)
        const cause = new Error("corrupt admission facts")
        Object.defineProperty(ctx.execution._metadata.get(child), "type", {
            get() {
                throw cause
            },
        })
        assert.throws(
            () => runtime.run(chain, [], "flat", [1], ctx, {}),
            failure => {
                assert(runtime.isFatalError(failure))
                assert.equal(failure.cause, cause)
                assert.equal(ctx.execution.fatalError, failure)
                return true
            },
        )
    })
})
