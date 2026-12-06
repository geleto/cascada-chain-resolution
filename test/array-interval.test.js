import assert from "node:assert/strict"
import * as r from "../src/index.js"
import { ready } from "./ordered-thenable.js"

describe("captured Array interval selection", () => {
    it("keeps a reversed copy readable after an early point selects one of its children", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ["at", "indexOf"])
        for (const heldStart of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "reversed copy" }
            const wrap = value => new r.Chain(value, ctx, mode)
            const count = Promise.withResolvers(), start = Promise.withResolvers()
            const source = wrap(["a", "b", "c", "d"])
            const copy = wrap(r.run(source, [], "toSpliced", [-1, count.promise, "b"], ctx, {}))
            r.run(copy, [], "copyWithin", [-1, heldStart ? start.promise : 2], ctx, { mutationScopeDepth: 0 })
            const reversed = wrap(r.run(copy, [], "toReversed", [], ctx, {}))
            const first = r.run(reversed, [], method, [method === "at" ? 0 : "missing"], ctx, {})
            const readers = [first, r.export(reversed, [], ctx), r.hasError(reversed, [], ctx), r.getErrors(reversed, [], ctx)]
            if (heldStart) { start.resolve(2); await new Promise(setImmediate) }
            count.resolve(1)
            assert.deepEqual(await Promise.all(readers), [method === "at" ? "c" : -1, ["c", "c", "b", "a"], false, null])
        }
    })

    it("applies an overlapping copy once to both early and late exports", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const marked of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "captured copyWithin" }
            const source = new r.Chain(["a", "b", "c", "d"], ctx, mode)
            const count = Promise.withResolvers(), end = Promise.withResolvers(), mutation = { mutationScopeDepth: 0 }
            r.run(source, [], "splice", [2, count.promise], ctx, mutation)
            const result = r.run(source, [], "copyWithin", [1, 0, end.promise], ctx, marked ? mutation : {})
            const out = marked ? source : new r.Chain(result, ctx, mode)
            const early = r.export(out, [], ctx)
            count.resolve(0)
            await Promise.resolve()
            end.resolve(undefined)
            const expected = ["a", "a", "b", "c"]
            assert.deepEqual(await early, expected)
            assert.deepEqual(await r.export(out, [], ctx), expected)
            assert.equal(await r.lookupPath(out, [2], ctx), "b")
        }
    })

    it("ignores a failed copy control when every reachable source and destination is a clean hole", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const failedStart of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "copy holes" }
            const cause = r.validationError("control", ctx, r.ERROR_KIND.OperationInputFailed)
            const raw = failedStart ? [, , "X"] : new Array(4)
            if (!failedStart) raw[1] = "B"
            const a = new r.Chain(raw, ctx, mode), before = r.capturePath(a, [], ctx)
            const args = failedStart ? [0, cause, 2] : [3, 0, cause]
            assert.equal(r.isPoisonError(await r.run(a, [], "copyWithin", args, ctx, { mutationScopeDepth: 0 })), false)
            assert.equal(await r.isPoisoned(a, [], ctx), false)
            assert.equal(await r.lookupPath(a, [], ctx), r.lookupPath(before, [], ctx))
        }
    })

    it("uses only untouched positions to prove Boolean failure across a Complete append gate", async () => {
        const ctx = { execution: new r.Execution(), errorContext: "append evidence" }
        const e = r.validationError("stored", ctx, r.ERROR_KIND.OperationInputFailed), hold = Promise.withResolvers()
        const a = new r.Chain([0, 1, e], ctx, r.CHAIN_MODE.Complete)
        const entry = r.enter(a, [], ctx, { mayPoisonScope: false }, () => hold.promise)
        const fill = end => new r.Chain(r.run(a, [], "fill", [9, 0, end], ctx, {}), ctx)
        const kept = fill(2), erased = fill(3)
        const cat = new r.Chain(r.run(new r.Chain([e], ctx, r.CHAIN_MODE.Complete), [], "concat",
            [r.lookupPath(a, [], ctx)], ctx, {}), ctx)
        const tail = Promise.withResolvers(), middle = Promise.withResolvers()
        const suffix = new r.Chain(r.run(new r.Chain([], ctx, r.CHAIN_MODE.Complete), [], "concat",
            [middle.promise, tail.promise], ctx, {}), ctx)
        const fromSuffix = r.hasError(suffix, [], ctx)
        tail.resolve([e])
        assert.equal(await r.hasError(kept, [], ctx), true)
        assert.equal(await r.hasError(cat, [], ctx), true)
        assert.equal(await fromSuffix, true)
        assert.equal(await r.hasError(suffix, [], ctx), true)
        const collected = r.getErrors(suffix, [], ctx)
        assert(collected instanceof Promise)
        middle.resolve([])
        assert.equal(await collected, e)
        const healthy = r.hasError(erased, [], ctx), root = r.isPoisoned(kept, [], ctx)
        assert(healthy instanceof Promise && root instanceof Promise)
        hold.resolve()
        await entry
        assert.equal(await healthy, false)
        assert.equal(await root, false)
    })
    it("validates Complete interval failures against all still-possible lengths", async () => {
        for (const method of ["fill", "copyWithin"]) for (const mutate of [false, true])
        for (const initial of [2, 4]) {
            const ctx = { execution: new r.Execution(), errorContext: "open interval" }, p = Promise.withResolvers()
            const q = Promise.withResolvers(), stream = new r.Chain([1, 2, 3, 4], ctx, r.CHAIN_MODE.Unordered)
            const value = r.run(stream, [], "concat", [p.promise, q.promise], ctx, {})
            const a = new r.Chain(value, ctx, r.CHAIN_MODE.Complete)
            const cause = r.validationError("end", ctx, r.ERROR_KIND.OperationInputFailed)
            const args = method === "fill" ? ["X", initial, cause] : [0, initial, cause]
            const result = r.run(a, [], method, args, ctx, mutate ? { mutationScopeDepth: 0 } : {})
            if (initial === 4) assert(result instanceof Promise)
            else assert.equal(result, cause)
            p.resolve([5])
            await new Promise(setImmediate)
            assert.equal(await Promise.race([result, Promise.resolve("held")]), cause)
            if (mutate) assert.equal(await r.hasError(a, [], ctx), true)
            q.resolve([])
            if (mutate) await r.repairPath(a, [], ctx)
            assert.deepEqual(await r.export(a, [], ctx), [1, 2, 3, 4, 5])
        }
    })

    it("checks Complete copy capacity after a failed interval bound proves irrelevant", async () => {
        const limit = 0xffffffff
        for (const method of ["fill", "copyWithin"]) for (const extra of [[], ["overflow"]]) {
            const ctx = { execution: new r.Execution(), errorContext: "capacity" }, tail = Promise.withResolvers()
            const source = new r.Chain(new Array(limit), ctx, r.CHAIN_MODE.Unordered)
            const a = new r.Chain(r.run(source, [], "concat", [tail.promise], ctx, {}), ctx, r.CHAIN_MODE.Complete)
            const cause = r.validationError("end", ctx, r.ERROR_KIND.OperationInputFailed)
            const args = method === "fill" ? ["X", limit + 5, cause] : [limit + 5, 0, cause]
            const copy = r.run(a, [], method, args, ctx, {})
            const noop = r.run(a, [], method, args, ctx, { mutationScopeDepth: 0 })
            tail.resolve(extra)
            const result = await copy
            if (extra.length) assert.equal(result.kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(await r.lookupPath(new r.Chain(result, ctx), ["length"], ctx), limit)
            assert.equal(r.isPoisonError(await noop), false)
        }
    })
    it("keeps a single possible copy destination pending until its selector or repair", async () => {
        const held = Symbol("held")
        for (const mode of Object.values(r.CHAIN_MODE)) for (const reject of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "one destination" }
            const reason = r.validationError("start", ctx, r.ERROR_KIND.OperationInputFailed)
            const old = r.validationError("old child", ctx, r.ERROR_KIND.OperationInputFailed)
            const target = Promise.withResolvers(), start = Promise.withResolvers()
            const source = new r.Chain(["A", { nested: old }], ctx, mode), before = r.capturePath(source, [], ctx)
            const direct = r.run(source, [], "copyWithin", [target.promise, start.promise, 1], ctx, { mutationScopeDepth: 0 })
            const query = r.hasError(source, [], ctx)
            target.resolve(1)
            await new Promise(setImmediate)
            assert.equal(await Promise.race([query, Promise.resolve(held)]), held, "a one-slot copy may remove the sole Error")
            if (mode !== r.CHAIN_MODE.Complete) assert.equal(r.lookupPath(source, [0], ctx), "A")
            if (reject) start.reject(reason)
            else start.resolve(0)
            assert.equal(await query, reject)
            if (reject) {
                assert.equal(await direct, reason)
                const complete = mode === r.CHAIN_MODE.Complete
                assert.equal(await r.lookupPath(source, [1], ctx), reason)
                await r.repairPath(source, complete ? [] : [1], ctx)
                assert.equal(await r.lookupPath(source, complete ? [1, "nested"] : [1], ctx), complete ? old : reason)
            } else assert.deepEqual(await r.export(source, [], ctx), ["A", "A"])
            assert.equal(r.lookupPath(before, [1, "nested"], ctx), old)
        }
    })
    it("matches native copyWithin on both sides of mixed-sign coordinate crossings", async () => {
        const facts = { mutationScopeDepth: 0 }
        for (const mode of Object.values(r.CHAIN_MODE)) for (const count of [0, 1, 2])
        for (const args of [[1, -3, 3], [-3, 1, 3], [4, -3, 4], [-3, 2, -1]]) {
            const ctx = { execution: new r.Execution(), errorContext: "mixed signs" }, hold = Promise.withResolvers()
            const input = [0, 1, 2, 3, 4, 5], chain = new r.Chain(input, ctx, mode)
            r.run(chain, [], "splice", [4, hold.promise], ctx, facts)
            const result = new r.Chain(r.run(chain, [], "copyWithin", args, ctx, facts), ctx, mode)
            const observed = r.export(chain, [], ctx)
            const expected = input.toSpliced(4, count).copyWithin(...args)
            hold.resolve(count)
            assert.deepEqual(await observed, expected)
            assert.deepEqual(await r.export(result, [], ctx), expected)
        }
    })
    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        it(`keeps distinct equal-valued slots separate after a failed copyWithin in mode ${mode}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "copyWithin selector" }
            const cause = r.validationError("end", ctx, r.ERROR_KIND.OperationInputFailed)
            for (const input of [v => v, ready, v => Promise.resolve(v)]) {
                const chain = new r.Chain([input("b"), input("b")], ctx, mode)
                assert.equal(await r.run(chain, [], "copyWithin", [1, 0, input(cause)], ctx, { mutationScopeDepth: 0 }), cause)
                assert.equal(await r.lookupPath(chain, [0], ctx), "b")
                assert.equal(await r.lookupPath(chain, [1], ctx), cause)
            }
        })

    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        it(`uses predecessor positions through fills and copies in mode ${mode}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "copyWithin positions" }
            const wrap = value => new r.Chain(value, ctx, mode), mutate = { mutationScopeDepth: 0 }
            const cause = r.validationError("end", ctx, r.ERROR_KIND.OperationInputFailed)
            for (const width of [3, 96]) for (const input of [v => v, ready, v => Promise.resolve(v)]) {
                const source = wrap(new Array(width))
                await r.run(source, [], "fill", ["b", 0, input(width)], ctx, mutate)
                for (const [method, args] of [["slice", []], ["with", [2, "x"]], ["toReversed", []], ["toSpliced", [2, 0]]]) {
                    const copied = wrap(r.run(source, [], method, args, ctx, {})), end = Promise.withResolvers()
                    const direct = r.run(copied, [], "copyWithin", [1, 0, end.promise], ctx, mutate)
                    const slot = r.lookupPath(copied, [1], ctx)
                    assert.equal(r.isPending(slot, ctx), true)
                    assert.equal(r.lookupPath(copied, [0], ctx), "b")
                    end.resolve(cause)
                    assert.equal(await slot, cause)
                    assert.equal(await direct, cause)
                }
            }
            const sparse = wrap(new Array(4)), end = Promise.withResolvers()
            const copy = wrap(r.run(sparse, [], "copyWithin", [1, 0, end.promise], ctx, {}))
            assert.equal(r.lookupPath(copy, [1], ctx), undefined)
            end.resolve(cause)
            assert.deepEqual(await r.export(copy, [], ctx), new Array(4))

            for (const failed of [false, true]) {
                const firstEnd = Promise.withResolvers(), secondEnd = Promise.withResolvers()
                const first = wrap(r.run(wrap([, , "x"]), [], "copyWithin", [0, 2, firstEnd.promise], ctx, {}))
                const second = wrap(r.run(first, [], "copyWithin", [1, 0, failed ? cause : secondEnd.promise], ctx, {}))
                const slot = r.lookupPath(second, [1], ctx)
                firstEnd.resolve(2)
                assert.equal(await slot, undefined)
                secondEnd.resolve(0)
            }
        })

    for (const mode of Object.values(r.CHAIN_MODE)) it(`returns the captured receiver for a deferred no-write sort in mode ${mode}`, async () => {
        const ctx = { execution: new r.Execution(), errorContext: "empty sort" }, cut = Promise.withResolvers()
        const wrap = v => new r.Chain(v, ctx, mode)
        const source = wrap(r.run(wrap(["b", "c"]), [], "toSpliced", [cut.promise], ctx, {}))
        const result = wrap(r.run(source, [], "sort", [], ctx, { mutationScopeDepth: 0 }))
        const later = r.run(source, [], "push", [7], ctx, { mutationScopeDepth: 0 })
        cut.resolve(0)
        assert.deepEqual(await r.export(result, [], ctx), [])
        assert.equal(await later, 1)
        assert.deepEqual(await r.export(source, [], ctx), [7])
    })

    for (const mode of Object.values(r.CHAIN_MODE)) it(`preserves a pending copyWithin result across a later write in mode ${mode}`, async () => {
        const ctx = { execution: new r.Execution(), errorContext: "copyWithin result" }
        const chain = new r.Chain([1, 2], ctx, mode), target = Promise.withResolvers()
        const result = r.run(chain, [], "copyWithin", [target.promise, 0, 1], ctx, { mutationScopeDepth: 0 })
        const holder = new r.Chain(result, ctx, mode)
        const write = r.assignPath(chain, [0], 9, ctx)
        target.resolve(1)
        await write
        assert.deepEqual(await r.export(holder, [], ctx), [1, 1])
        assert.deepEqual(await r.export(chain, [], ctx), [9, 1])
    })

    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        it(`selects a known suffix independently of optional earlier appends in mode ${mode}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "relative endpoints" }
            const chain = new r.Chain(["A", "B"], ctx, mode), hold = Promise.withResolvers()
            let inside
            const entry = r.enter(chain, [], ctx, { maximumCount: 2, mayPoisonScope: false },
                ref => { inside = ref; return hold.promise })
            const push = (source, value) => r.run(source, [], "push", [value], ctx, { mutationScopeDepth: 0 })
            const later = push(chain, "Z")
            const copy = (method, args) => new r.Chain(r.run(chain, [], method, args, ctx, {}), ctx, mode)
            const last = source => r.run(source, [], "at", [-1], ctx, {})
            const sliced = copy("slice", [-1]), copied = copy("copyWithin", [-2, -1])
            assert.deepEqual(r.export(sliced, [], ctx), ["Z"])
            assert.equal(r.run(copied, [], "at", [-2], ctx, {}), "Z")
            const filled = r.run(chain, [], "fill", ["Y", -1], ctx, { mutationScopeDepth: 0 })
            assert(!r.isPending(filled, ctx))
            assert.equal(last(chain), "Y")
            assert.equal(r.lookupPath(chain, [0], ctx), "A")
            assert.equal(push(inside, "M"), 3)
            hold.resolve()
            await entry
            assert.equal(await later, 4)
            assert.deepEqual(await r.export(chain, [], ctx), ["A", "B", "M", "Y"])
            assert.deepEqual(await r.export(copied, [], ctx), ["A", "B", "Z", "Z"])
        })
    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
    for (const timing of ["ready", "sync", "deferred"])
    for (const method of ["fill", "copyWithin", "slice"]) {
        it(`${method} limits a failed endpoint to its selected region in mode ${mode}, ${timing}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: method }
            const source = new r.Chain(["A", "B", "C", "D"], ctx, mode), bound = Promise.withResolvers()
            const cause = r.validationError("bound", ctx, r.ERROR_KIND.OperationInputFailed)
            const input = timing === "ready" ? cause : timing === "sync" ? ready(cause) : bound.promise
            const args = method === "slice" ? [1, input] : method === "copyWithin" ? [1, 2, input] : ["X", 1, input]
            const mutation = method !== "slice"
            const result = r.run(source, [], method, args, ctx, mutation ? { mutationScopeDepth: 0 } : {})
            const output = mutation ? source : new r.Chain(result, ctx, mode)
            assert.equal(r.isPoisoned(output, [], ctx), false)
            if (mutation) assert.equal(r.lookupPath(output, [0], ctx), "A")
            if (method === "copyWithin") assert.equal(r.lookupPath(output, [3], ctx), "D")
            const earlier = r.lookupPath(output, [1], ctx)
            r.assignPath(output, [1], "later", ctx)
            if (timing === "deferred") bound.resolve(cause)
            if (mutation) assert.equal(await result, cause)
            assert.equal(await earlier, cause)
            assert.equal(await r.lookupPath(output, [1], ctx), "later")
            assert.equal(await r.lookupPath(output, ["length"], ctx), method === "slice" ? 3 : 4)
            assert.equal(await r.lookupPath(output, [2], ctx), cause)
            r.repairPath(output, [2], ctx)
            assert.equal(r.lookupPath(output, [2], ctx), cause)
        })
    }
    for (const method of ["fill", "copyWithin"]) it(`${method} publishes an unaffected suffix before a pending start`, async () => {
        const ctx = { execution: new r.Execution(), errorContext: method }
        const source = new r.Chain(["a", "b", "c", "d"], ctx, r.CHAIN_MODE.Unordered), start = Promise.withResolvers()
        const copy = new r.Chain(r.run(source, [], method, method === "fill" ? ["x", start.promise, 2] : [0, start.promise, 2],
            ctx, {}), ctx, r.CHAIN_MODE.Unordered)
        assert.equal(r.lookupPath(copy, [3], ctx), "d")
        start.resolve(1)
        assert.deepEqual(await r.export(copy, [], ctx), method === "fill" ? ["a", "x", "c", "d"] : ["b", "b", "c", "d"])
    })
})
