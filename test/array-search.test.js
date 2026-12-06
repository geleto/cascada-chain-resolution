import { lengthNotificationCount } from "./support.js"
import assert from "node:assert/strict"
import * as r from "../src/index.js"
import { hasReadLease, metaOf } from "../src/meta.js"
import { verifyRefCounts } from "./verify-refcounts.js"
import { ready } from "./ordered-thenable.js"

const context = () => ({ execution: new r.Execution(), errorContext: {} })
const tick = () => new Promise(resolve => setImmediate(resolve))

describe("Array searches with unfinished growth", () => {
    it("keeps a bounded search live when an earlier insertion candidate finishes", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const payloadFirst of [true, false]) {
            const ctx = context(), wrap = value => new r.Chain(value, ctx, mode)
            const start = Promise.withResolvers(), payload = Promise.withResolvers(), later = Promise.withResolvers()
            const cause = r.validationError("start", ctx, r.ERROR_KIND.OperationInputFailed)
            const source = wrap(["a", "b", "a", "b"])
            const copy = wrap(r.run(source, [], "toSpliced", [start.promise, 3, payload.promise, "x"], ctx, {}))
            const found = r.run(copy, [], "includes", ["k", 4], ctx, {})
            const independent = r.lookupPath(wrap([later.promise]), [0], ctx)
            if (payloadFirst) payload.resolve("q")
            else start.reject(cause)
            await tick()
            if (payloadFirst) start.reject(cause)
            else payload.resolve("q")
            assert.equal(await found, mode === r.CHAIN_MODE.Unordered ? false : cause)
            assert.equal(await r.run(copy, [], "includes", ["k"], ctx, {}), cause)
            later.resolve("live")
            assert.equal(await independent, "live")
        }
    })

    it("keeps a nested numeric-bound Error local to a search that needs it", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const deliver of [value => value, ready, value => Promise.resolve(value)]) {
            const ctx = context(), cause = r.validationError("bound", ctx, r.ERROR_KIND.OperationInputFailed)
            const array = new r.Chain(["left", "right"], ctx, mode)
            assert.equal(await r.run(array, [], "indexOf", ["left", [[deliver(cause)]]], ctx, {}), cause)
            assert.equal(await r.run(array, [], "indexOf", ["missing", [[deliver(cause)]]], ctx, {}), -1)
            assert.equal(await r.lookupPath(array, [1], ctx), "right")
        }
    })

    it("uses the selected sparse window's first required inspection across bound deliveries", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ["includes", "indexOf", "lastIndexOf"])
        for (const fault of ["wide", "excluded", "hole", "point"]) for (const delayed of [false, true]) {
            const ctx = context(), backwards = method === "lastIndexOf"
            const at = backwards ? 1 : 10, raw = Array(12)
            raw[0] = raw[11] = "other"
            if (fault === "point" || fault === "excluded") raw[at] = "needle"
            const slotError = new Error("descriptor"), listError = new Error("keys")
            let armed = false, lists = 0
            const source = new Proxy(raw, {
                ownKeys(target) {
                    if (armed && (fault === "wide" || fault === "excluded")) {
                        lists++
                        throw listError
                    }
                    return Reflect.ownKeys(target)
                },
                getOwnPropertyDescriptor(target, key) {
                    if (armed && (fault === "hole" || fault === "point") && key === String(at)) throw slotError
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            })
            const array = new r.Chain(r.import(source, ctx), ctx, mode), gate = Promise.withResolvers()
            const from = fault === "wide" ? (backwards ? 9 : 2) : at
            armed = true
            const answer = r.run(array, [], method, ["needle", delayed ? gate.promise : from], ctx, {})
            gate.resolve(from)
            const value = await answer
            if (fault === "wide") {
                assert.equal(value.cause, listError)
                assert.equal(lists, 1)
            } else if (fault === "point") assert.equal(value.cause, slotError)
            else if (fault === "excluded") assert.equal(value, method === "includes" ? true : at)
            else assert.equal(value, method === "includes" ? false : -1)
        }
    })

    it("stops dense directional searches at their matching endpoint without listing later slots", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ["indexOf", "lastIndexOf"]) {
            const ctx = context(), raw = Array(256).fill("other"), at = method === "indexOf" ? 0 : raw.length - 1
            raw[at] = "needle"
            let armed = false, reads = 0, lists = 0
            const proxy = new Proxy(raw, {
                ownKeys(target) { if (armed) lists++; return Reflect.ownKeys(target) },
                getOwnPropertyDescriptor(target, key) {
                    if (armed && /^\d+$/.test(String(key))) reads++
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            })
            const array = new r.Chain(r.import(proxy, ctx), ctx, mode)
            armed = true
            assert.equal(await r.run(array, [], method, ["needle"], ctx, {}), at)
            assert.equal(lists, 0)
            assert.equal(reads, 1)
        }
    })

    it("returns a failed needle on a present pending slot and ignores it on an empty directional search", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ["includes", "indexOf", "lastIndexOf"]) {
            const ctx = context(), pending = Promise.withResolvers()
            const cause = r.validationError("needle", ctx, r.ERROR_KIND.OperationInputFailed)
            for (const needle of [cause, ready(cause), Promise.resolve(cause)]) {
                assert.equal(await r.run(new r.Chain([pending.promise], ctx, mode), [], method, [needle], ctx, {}), cause)
                if (method !== "includes") assert.equal(await r.run(new r.Chain(Array(1), ctx, mode), [], method, [needle], ctx, {}), -1)
            }
        }
    })

    it("keeps earlier search failures when a later descriptor throws, and attributes a failed at length read", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) {
            const ctx = context(), descriptor = new Error("descriptor"), length = new Error("length")
            let armed, readLength
            const proxy = new Proxy([1, 2], {
                get(target, key, receiver) {
                    if (readLength && key === "length") throw length
                    return Reflect.get(target, key, receiver)
                },
                getOwnPropertyDescriptor(target, key) {
                    if (armed && key === "1") throw descriptor
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            })
            const a = new r.Chain(r.import(proxy, ctx), ctx, mode)
            const earlier = r.validationError("earlier", ctx, r.ERROR_KIND.OperationInputFailed)
            armed = true
            const result = await r.run(a, [], "includes", [earlier], ctx, {})
            assert.deepEqual(new Set(result.errors.map(e => e === earlier ? e : e.cause)), new Set([earlier, descriptor]))
            readLength = true
            for (const index of ["0", -1, Symbol("index")]) assert.equal((await r.run(a, [], "at", [index], ctx, {})).cause, length)
            assert.equal(ctx.execution.fatalError, null)
        }
    })
    it("compares the captured child identity after the source and its last ready sibling are exhausted", async () => {
        const ctx = context(), mode = r.CHAIN_MODE.Unordered, start = Promise.withResolvers()
        const owner = new r.Chain({ tag: "initial" }, ctx, mode)
        r.assignPath(owner, ["tag"], "old", ctx)
        const child = r.lookupPath(owner, [], ctx), a = new r.Chain([null, "B"], ctx, mode)
        r.assignPath(a, [0], child, ctx)
        const filled = new r.Chain(r.run(a, [], "fill", ["X", start.promise, 2], ctx, {}), ctx, mode)
        const target = new r.Chain(r.run(filled, [], "concat", [["C"]], ctx, {}), ctx, mode)
        const matches = r.run(target, [], "includes", [child], ctx, {})
        for (const holder of [a, filled, target]) r.assignPath(holder, [], null, ctx)
        await tick()
        r.assignPath(owner, ["tag"], "later", ctx)
        start.resolve(1)
        assert.equal(await matches, true)
    })

    it("observes the first eligible marker in search order even while its cause is pending", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        for (const delivery of ["ready", "sync", "deferred"]) {
            const ctx = context(), gate = Promise.withResolvers(), a = new r.Chain([], ctx, mode)
            const first = r.validationError("first", ctx, r.ERROR_KIND.OperationInputFailed)
            const second = r.validationError("second", ctx, r.ERROR_KIND.OperationInputFailed)
            r.appendMissingOutput(a, delivery === "ready" ? first : delivery === "sync" ? ready(first) : gate.promise, ctx)
            r.appendMissingOutput(a, second, ctx)
            r.run(a, [], "push", ["X"], ctx, { mutationScopeDepth: 0 })
            const hits = ["X", "Z"].map(value => r.run(a, [], "indexOf", [value], ctx, {}))
            const reverse = r.run(a, [], "lastIndexOf", ["Z", 0], ctx, {})
            assert.equal(r.run(a, [], "lastIndexOf", ["Z"], ctx, {}), second)
            assert.equal(r.run(a, [], "lastIndexOf", ["X"], ctx, {}), 2)
            assert.equal(r.run(a, [], "includes", ["X"], ctx, {}), true)
            if (delivery === "deferred") assert([...hits, reverse].every(result => result instanceof Promise))
            gate.resolve(first)
            for (const result of [...hits, reverse]) assert.equal(await result, first)
        }
    })

    it("releases a negative search bound as soon as the captured maximum crosses it", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const deferredBound of [false, true]) {
            const ctx = context(), p = Promise.withResolvers(), q = Promise.withResolvers(), args = { mutationScopeDepth: 0 }
            const a = new r.Chain(["x", "y", "z", "w", "v", "u"], ctx, mode)
            r.run(a, [], "splice", [3, p.promise], ctx, args)
            r.run(a, [], "splice", [1, q.promise], ctx, args)
            const from = n => deferredBound ? Promise.resolve(n) : n
            const results = [r.run(a, [], "indexOf", ["x", from(-3)], ctx, {}),
                r.run(a, [], "includes", ["x", from(-3)], ctx, {}), r.run(a, [], "lastIndexOf", ["z", from(-4)], ctx, {})]
            const boundary = r.run(a, [], "lastIndexOf", ["x", from(-3)], ctx, {})
            p.resolve(3)
            await tick()
            for (const [i, expected] of [0, true, -1].entries())
                assert.equal(await Promise.race([results[i], Promise.resolve("held")]), expected)
            assert.equal(await Promise.race([boundary, Promise.resolve("held")]), "held")
            q.resolve(0)
            assert.equal(await boundary, 0)
        }
    })
    it("excludes all correlated data and padding before a known search bound", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const bound of [-1, 3]) {
            const ctx = context(), count = Promise.withResolvers(), a = new r.Chain(["A", "B"], ctx, mode)
            r.run(a, [], "splice", [0, count.promise], ctx, { mutationScopeDepth: 0 })
            r.assignPath(a, [3], "PAD", ctx)
            const miss = r.run(a, [], "includes", [undefined, bound], ctx, {})
            await tick()
            assert.equal(await Promise.race([miss, Promise.resolve("held")]), false)
            count.resolve(2)
            assert.deepEqual(await r.export(a, [], ctx), [, , , "PAD"])
        }
    })

    it("finishes includes when a delivered lower bound excludes the last undecided occurrence", async () => {
        const held = Symbol("held")
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        for (const from of [0, 1]) for (const timing of ["ready", "sync", "deferred"]) {
            const ctx = context(), p = Promise.withResolvers(), q = Promise.withResolvers()
            const a = new r.Chain(["A"], ctx, mode), mutation = { mutationScopeDepth: 0 }
            r.run(a, [], "fill", ["X", p.promise, 1], ctx, mutation)
            r.run(a, [], "push", ["I"], ctx, mutation)
            const bound = timing === "ready" ? from : timing === "sync" ? ready(from) : q.promise
            const result = r.run(a, [], "includes", ["Z", bound], ctx, {})
            q.resolve(from)
            await tick()
            assert.equal(await Promise.race([result, Promise.resolve(held)]), from ? false : held)
            const cause = r.validationError("fill start", ctx, r.ERROR_KIND.OperationInputFailed)
            p.reject(cause)
            assert.equal(await result, from ? false : cause)
        }
    })

    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        it(`uses the eligible occurrence of a shared run after a deferred search bound in mode ${mode}`, async () => {
            const ctx = context(), gate = Promise.withResolvers(), start = Promise.withResolvers()
            const leaf = [1, NaN, 2], twice = [leaf, leaf], expected = [twice, [3], twice].flat(Infinity)
            const source = new r.Chain([twice, gate.promise, twice], ctx, mode)
            const result = new r.Chain(r.run(source, [], "flat", [Infinity], ctx, {}), ctx, mode)
            const checks = []
            for (const method of ["includes", "indexOf", "lastIndexOf"]) for (const threshold of [3, 7, 9, -4])
                for (const needle of [1, 2, 3, NaN, "absent"]) {
                    const bound = start.promise.then(() => threshold)
                    checks.push([r.run(result, [], method, [needle, bound], ctx, {}), expected[method](needle, threshold)])
                }
            start.resolve()
            await tick()
            gate.resolve([3])
            for (const [actual, wanted] of checks) assert.equal(await actual, wanted)
        })

    it("reads each immediate includes value once and accounts for holes from sparse keys", () => {
        const ctx = context(), reads = new Map()
        const source = new Proxy([0, , 2], {
            getOwnPropertyDescriptor(target, key) {
                reads.set(key, (reads.get(key) ?? 0) + 1)
                return Reflect.getOwnPropertyDescriptor(target, key)
            },
        })
        const chain = new r.Chain(source, ctx)
        reads.clear()
        assert.equal(r.run(chain, [], "includes", [9], ctx, {}), false)
        for (const key of ["0", "2"]) assert.equal(reads.get(key), 1)
        assert.equal(reads.has("1"), false)
        assert.equal(r.run(chain, [], "includes", [undefined], ctx, {}), true)
        verifyRefCounts(ctx, chain._state)
    })

    for (const method of ["indexOf", "lastIndexOf"]) {
        it(`${method} uses captured absence after an entry deletes its element`, async () => {
            const ctx = context(), hold = Promise.withResolvers()
            let refuses = false
            const chain = new r.Chain(new Proxy([0], {
                getOwnPropertyDescriptor(target, key) {
                    if (refuses && key === "0") throw new Error("Captured placement was read again")
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            }), ctx)
            const entry = r.enter(chain, [0], ctx, true, inside => hold.promise.then(() => {
                r.deletePath(inside, [], ctx)
                refuses = true
            }))
            const result = r.run(chain, [], method, [undefined], ctx, {})
            hold.resolve()
            assert.equal(await result, -1)
            await entry
            assert.equal(ctx.execution.fatalError, null)
            refuses = false
            verifyRefCounts(ctx, chain._state)
        })
    }

    const prefixCases = [
        ["includes", [0]], ["includes", [2, 1]], ["includes", [undefined]],
        ["includes", [NaN]], ["includes", [0, -Infinity]],
        ["indexOf", [0]], ["indexOf", [2, 1]],
        ["lastIndexOf", [0, 2]], ["lastIndexOf", [2, 2]],
        ["lastIndexOf", [undefined, 2]], ["lastIndexOf", [9, 2]],
    ]
    for (const [method, args] of prefixCases) for (const delivery of ["ready", "synchronous", "pending"]) {
        it(`${method}(${args}) completes from the prefix with ${delivery} arguments`, async () => {
            const ctx = context(), hold = Promise.withResolvers(), argument = Promise.withResolvers()
            const source = [0, , 2, NaN], chain = new r.Chain(source, ctx)
            const entry = r.enter(chain, [8], ctx, true, () => hold.promise)
            const expected = source[method](...args)
            const inputs = delivery === "ready" ? args : delivery === "synchronous" ? args.map(ready)
                : args.map(value => argument.promise.then(() => value))
            const result = r.run(chain, [], method, inputs, ctx, {})
            try {
                if (delivery === "pending") {
                    let outcome
                    result.then(value => { outcome = value })
                    argument.resolve()
                    await tick()
                    assert.equal(outcome, expected)
                } else assert.equal(result, expected)
            } finally { hold.resolve() }
            await entry
            assert.equal(ctx.execution.fatalError, null)
            verifyRefCounts(ctx, chain._state)
        })
    }

    for (const method of ["includes", "indexOf"]) for (const from of [0, 4]) {
        it(`${method} from ${from} reaches a new prefix without waiting for further growth`, async () => {
            const ctx = context(), first = Promise.withResolvers(), last = Promise.withResolvers()
            const chain = new r.Chain([0], ctx)
            const entries = [
                r.enter(chain, [5], ctx, true, inside => first.promise.then(() => r.assignPath(inside, [], 7, ctx))),
                r.enter(chain, [9], ctx, true, () => last.promise),
            ]
            const result = r.run(chain, [], method, [7, from], ctx, {})
            let outcome
            result.then(value => { outcome = value })
            // Later writes must neither supply a match nor change the captured range.
            r.assignPath(chain, [0], 7, ctx)
            r.assignPath(chain, [12], 7, ctx)
            try {
                await tick()
                assert.equal(outcome, undefined)
                first.resolve()
                await tick()
                assert.equal(outcome, method === "includes" ? true : 5)
            } finally { first.resolve(); last.resolve() }
            await Promise.all(entries)
            verifyRefCounts(ctx, chain._state)
        })
    }

    for (const method of ["includes", "indexOf", "lastIndexOf"]) {
        it(`${method} excludes later replacements and growth from an unsuccessful search`, async () => {
            const ctx = context(), hold = Promise.withResolvers(), chain = new r.Chain([0], ctx)
            const entry = r.enter(chain, [5], ctx, true, () => hold.promise)
            const result = r.run(chain, [], method, [7], ctx, {})
            r.assignPath(chain, [0], 7, ctx)
            r.assignPath(chain, [9], 7, ctx)
            let outcome
            result.then(value => { outcome = value })
            await tick()
            assert.equal(outcome, undefined)
            hold.resolve()
            await entry
            assert.equal(await result, method === "includes" ? false : -1)
            verifyRefCounts(ctx, chain._state)
        })
    }

    it("includes can match a pending prefix value before growth resolves and releases its length question", async () => {
        const ctx = context(), value = Promise.withResolvers(), hold = Promise.withResolvers()
        const chain = new r.Chain([value.promise], ctx)
        const entry = r.enter(chain, [5], ctx, true, () => hold.promise)
        const receiver = chain._state.value, length = metaOf(receiver, ctx).arrayRange.lengthState
        const source = length.head.source
        const result = r.run(chain, [], "includes", [7], ctx, {})
        let outcome
        result.then(value => { outcome = value })
        assert(lengthNotificationCount(source) > 0)
        try {
            value.resolve(7)
            await tick()
            assert.equal(outcome, true)
            assert.equal(lengthNotificationCount(source), 0)
            assert.equal(hasReadLease(receiver, ctx), false)
        } finally { hold.resolve() }
        await entry
        verifyRefCounts(ctx, chain._state)
    })

    it("releases includes' receiver after growth is decided even while captured comparisons are pending", async () => {
        const ctx = context(), value = Promise.withResolvers(), hold = Promise.withResolvers()
        const chain = new r.Chain([value.promise, 2], ctx)
        const entry = r.enter(chain, [5], ctx, true, () => hold.promise)
        const receiver = chain._state.value
        const result = r.run(chain, [], "includes", [7], ctx, {})
        hold.resolve()
        await entry
        await tick()
        assert.equal(hasReadLease(receiver, ctx), false)
        r.assignPath(chain, [1], 7, ctx)
        assert.equal(chain._state.value, receiver)
        value.resolve(0)
        assert.equal(await result, false)
        verifyRefCounts(ctx, chain._state)
    })

    it("distinguishes a newly in-range hole from a present undefined behind an open entry", async () => {
        const ctx = context(), create = Promise.withResolvers(), close = Promise.withResolvers()
        const chain = new r.Chain([0], ctx)
        const entry = r.enter(chain, [5], ctx, true, inside => create.promise.then(() => {
            r.assignPath(inside, [], undefined, ctx)
            return close.promise
        }))
        let included, index
        const includes = r.run(chain, [], "includes", [undefined], ctx, {})
        const indexOf = r.run(chain, [], "indexOf", [undefined], ctx, {})
        includes.then(value => { included = value })
        indexOf.then(value => { index = value })
        try {
            await tick()
            assert.equal(included, undefined)
            create.resolve()
            await tick()
            assert.equal(included, true)
            assert.equal(index, undefined)
        } finally { create.resolve(); close.resolve() }
        await entry
        assert.equal(await indexOf, 5)
        verifyRefCounts(ctx, chain._state)
    })

    for (const [method, args, expected] of [
        ["indexOf", [2], 1], ["lastIndexOf", [0], 5],
        ["includes", [0, -1], true], ["indexOf", [0, -1], 5],
    ]) {
        it(`${method}(${args}) still waits for values or relative bounds that can change its answer`, async () => {
            const ctx = context(), hold = Promise.withResolvers(), first = Promise.withResolvers()
            const chain = new r.Chain([first.promise, 2], ctx)
            const entry = r.enter(chain, [5], ctx, true, inside => hold.promise.then(() => r.assignPath(inside, [], 0, ctx)))
            const result = r.run(chain, [], method, args, ctx, {})
            let outcome
            result.then(value => { outcome = value })
            await tick()
            assert.equal(outcome, undefined)
            hold.resolve()
            first.resolve(0)
            await entry
            assert.equal(await result, expected)
            verifyRefCounts(ctx, chain._state)
        })
    }

    for (const method of ["includes", "indexOf", "lastIndexOf"])
        it(`${method} prunes a converted range before unused comparisons and qualifies speculative reflection`, async () => {
            const ctx = context(), cause = new Error("selected descriptor"), size = 256
            let armed = false, reads = 0, needles = 0
            const array = new r.Chain(new Proxy(Array(size).fill("A"), {
                getOwnPropertyDescriptor(target, key) {
                    if (armed && /^\d+$/.test(String(key))) { reads++; throw cause }
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            }), ctx)
            const needle = { then(resolve) { needles++; return resolve("A") } }
            const outside = method === "lastIndexOf" ? -size - 1 : size, miss = method === "includes" ? false : -1
            armed = true
            for (const input of [outside, String(outside), { then: resolve => resolve(outside) }])
                assert.equal(r.run(array, [], method, [needle, input], ctx, {}), miss)
            assert.equal(reads, 0)
            assert.equal(needles, 0)
            for (const bound of [outside, 0]) {
                const from = Promise.withResolvers(), answer = r.run(array, [], method, [needle, from.promise], ctx, {})
                from.resolve(bound)
                const value = await answer
                if (bound === outside) assert.equal(value, miss)
                else assert.equal(value.cause, cause)
            }
        })

    it("orders a failed includes inspection after a preceding possible match", async () => {
        for (const matches of [false, true]) {
            const ctx = context(), first = Promise.withResolvers(), cause = new Error("second slot")
            let armed = false
            const source = new r.Chain(new Proxy([first.promise, 0, 7], {
                getOwnPropertyDescriptor(target, key) {
                    if (armed && key === "1") throw cause
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            }), ctx)
            armed = true
            const result = r.run(source, [], "includes", [7], ctx, {})
            assert(r.isPending(result, ctx))
            first.resolve(matches ? 7 : 1)
            const value = await result
            if (matches) assert.equal(value, true)
            else assert.equal(value.cause, cause)
        }
    })

    for (const method of ["includes", "indexOf"]) {
        it(`${method} attributes reflection failure after growth resumes the scan`, async () => {
            const ctx = context(), hold = Promise.withResolvers(), cause = new Error("tail descriptor")
            let fail = false
            const receiver = new Proxy([0], {
                getOwnPropertyDescriptor(target, key) {
                    if (fail && key === "2") throw cause
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            })
            const chain = new r.Chain(receiver, ctx)
            const entry = r.enter(chain, [5], ctx, true, inside => hold.promise.then(() => r.assignPath(inside, [], 7, ctx)))
            const result = r.run(chain, [], method, [7], ctx, {})
            fail = true
            hold.resolve()
            await entry
            const failure = await result
            assert.equal(failure.cause, cause)
            assert.equal(failure.kind, r.ERROR_KIND.InvocationFailed)
            assert.equal(failure.errorContext, ctx.errorContext)
            assert.equal(ctx.execution.fatalError, null)
            fail = false
            verifyRefCounts(ctx, chain._state)
        })
    }

    for (const representation of ["imported", "view"]) for (const method of ["includes", "indexOf", "lastIndexOf"]) {
        it(`${method} uses a bounded ${representation} prefix and preserves the original`, async () => {
            const ctx = context(), hold = Promise.withResolvers(), source = [99, 0, , 2, 99]
            const imported = r.import(source, ctx)
            const initial = representation === "view"
                ? r.run(new r.Chain(imported, ctx), [], "slice", [1, 4], ctx, {}) : imported
            const chain = new r.Chain(initial, ctx), foundAt = representation === "view" ? 2 : 3
            const entry = r.enter(chain, [8], ctx, true, () => hold.promise)
            try {
                assert.equal(r.run(chain, [], method, [2, method === "lastIndexOf" ? foundAt : 0], ctx, {}),
                    method === "includes" ? true : foundAt)
            } finally { hold.resolve() }
            await entry
            assert.deepEqual(source, [99, 0, , 2, 99])
            verifyRefCounts(ctx, chain._state)
        })
    }
})
