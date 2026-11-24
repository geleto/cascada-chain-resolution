import assert from "node:assert/strict"
import * as r from "../src/index.js"
import { ready, rejected } from "./ordered-thenable.js"
import { verifyRefCounts } from "./verify-refcounts.js"

const mutate = { mutationScopeDepth: 0 }

function measured(size, mode, data = Array.from({ length: size }, (_, i) => i)) {
    const ctx = { execution: new r.Execution(), errorContext: "Array work" }
    const count = { slots: 0, lists: 0 }
    const source = new r.Chain(new Proxy(data, {
        ownKeys(target) { count.lists++; return Reflect.ownKeys(target) },
        getOwnPropertyDescriptor(target, key) {
            if (key !== "length") count.slots++
            return Reflect.getOwnPropertyDescriptor(target, key)
        },
    }), ctx, mode)
    count.slots = count.lists = 0
    return { source, ctx, count }
}

describe("Array structural work", () => {
    for (const mode of Object.values(r.CHAIN_MODE))
        it(`clips a captured range to the delivered length in mode ${mode}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "trim" }
            const wrap = value => new r.Chain(value, ctx, mode)
            const cause = r.validationError("excluded", ctx, r.ERROR_KIND.OperationInputFailed)
            for (const value of [7, cause]) for (const timing of ["ready", "sync", "deferred"]) {
                const hold = Promise.withResolvers(), tail = [value]
                const input = timing === "ready" ? tail : timing === "sync" ? ready(tail) : hold.promise
                const source = wrap(r.run(wrap([]), [], "concat", [input], ctx, {}))
                const cut = wrap(r.run(source, [], "slice", [3], ctx, {}))
                const early = r.export(cut, [], ctx), errors = r.hasError(cut, [], ctx)
                let calls = 0
                const sorted = wrap(r.run(cut, [], "toSorted", [() => { calls++; return 0 }], ctx, {}))
                r.run(source, [], "splice", [0, 3], ctx, mutate)
                const remaining = r.export(source, [], ctx)
                hold.resolve(tail)
                assert.deepEqual(await early, [])
                assert.equal(await errors, false)
                assert.deepEqual(await r.export(sorted, [], ctx), [])
                assert.equal(calls, 0)
                assert.deepEqual(await remaining, [])
                assert.deepEqual(await r.export(cut, [], ctx), [])
            }
        })

    it("reads each consumed slot at most once for at and join", () => {
        for (const mode of Object.values(r.CHAIN_MODE)) {
            const { source, ctx, count } = measured(4, mode)
            assert.equal(r.run(source, [], "at", [2], ctx, {}), 2)
            assert(count.slots <= 1)
            count.slots = 0
            assert.equal(r.run(source, [], "join", [], ctx, {}), "0,1,2,3")
            assert(count.slots <= 4)
        }
    })

    it("opens a push-only entry without recapturing its dense prefix", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) {
            const { source, ctx, count } = measured(4096, mode), close = Promise.withResolvers()
            const entry = r.enter(source, [], ctx, { mayPoisonScope: false, maximumCount: 1 }, () => close.promise)
            assert(count.slots < 10)
            assert.equal(r.lookupPath(source, [4000], ctx), 4000)
            close.resolve()
            await entry
            assert.equal(r.lookupPath(source, ["length"], ctx), 4096)
        }
    })

    it("searches the stored keys of a sparse prefix and resumes at its open suffix", async () => {
        const size = 4096
        for (const mode of Object.values(r.CHAIN_MODE)) for (const entry of [true, false]) {
            if (!entry && mode === r.CHAIN_MODE.Complete) continue
            const data = new Array(size), tail = Promise.withResolvers()
            data[1] = "first"
            data[size - 2] = "last"
            const { source, ctx, count } = measured(size, mode, data)
            let inside, opened, output = source
            if (entry) opened = r.enter(source, [], ctx, { mayPoisonScope: false, maximumCount: 1 }, ref => {
                inside = ref
                return tail.promise
            })
            else output = new r.Chain(r.run(source, [], "concat", [tail.promise], ctx, {}), ctx, mode)
            count.slots = 0
            const search = (method, ...args) => r.run(output, [], method, args, ctx, {})
            assert.equal(search("indexOf", "last"), size - 2)
            assert.equal(search("lastIndexOf", "first", size - 1), 1)
            assert.equal(search("includes", "last"), true)
            assert.equal(search("includes", undefined), true)
            const found = search("indexOf", "tail")
            assert(r.isPending(found, ctx))
            assert(count.slots < 30, `read ${count.slots} slots for two stored keys`)
            if (entry) r.run(inside, [], "push", ["tail"], ctx, mutate)
            tail.resolve(entry ? undefined : ["tail"])
            await opened
            assert.equal(await found, size)
        }
    })

    it("limits concat position failures to the call that lost an argument", async () => {
        for (const inputMode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
            for (const timing of ["ready", "synchronous", "deferred"]) {
                const ctx = { execution: new r.Execution(), errorContext: "concat handoff" }, tail = Promise.withResolvers()
                const chain = (value, mode = r.CHAIN_MODE.Sequential) => new r.Chain(value, ctx, mode)
                const concat = (source, ...args) => r.run(source, [], "concat", args, ctx, {})
                const failure = message => r.validationError(message, ctx, r.ERROR_KIND.OperationInputFailed)
                const innerFailure = failure("inner"), outerFailure = failure("outer")
                const input = timing === "ready" ? innerFailure : timing === "synchronous" ? rejected(innerFailure) : tail.promise
                const inner = concat(chain(["A"], inputMode), input, ["B"])
                const complete = concat(chain([], r.CHAIN_MODE.Complete), inner)
                const outputs = [concat(chain(inner), ["C"]), concat(chain([]), inner, ["C"]), concat(chain(complete), ["C"])]
                const later = chain(concat(chain([]), inner, outerFailure, ["D"]))
                const reads = outputs.map(value => {
                    const output = chain(value)
                    return Promise.all([1, 2, 3].map(index => r.lookupPath(output, [index], ctx)))
                })
                if (timing === "deferred") tail.reject(innerFailure)
                for (const [marker, previous, appended] of await Promise.all(reads)) {
                    assert.equal(marker, innerFailure)
                    assert.equal(previous, inputMode === r.CHAIN_MODE.Sequential ? innerFailure : "B")
                    assert.equal(appended, "C")
                }
                assert.equal(await r.lookupPath(later, [4], ctx), outerFailure)
                r.repairPath(later, [4], ctx)
                assert.equal(await r.lookupPath(later, [4], ctx), "D")
            }
    })

    for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
        it(`uses logical presence when reversing a dense backing with masked slots in ${name}`, () => {
            const ctx = { execution: new r.Execution(), errorContext: name }
            const wrap = value => new r.Chain(value, ctx, mode)
            const input = [0, 1, 2, 3]
            input.length = 7
            const source = wrap(input.slice())
            for (const count of [2, 3]) {
                const masked = r.run(source, [], "copyWithin", [0, 4, 4 + count], ctx, {})
                const receiver = wrap(masked), prior = wrap([masked])
                const expected = input.slice().copyWithin(0, 4, 4 + count)
                const reversed = r.run(receiver, [], "reverse", [], ctx, mutate)
                // With three holes copied, only the unpaired center remains.
                assert.equal(r.run(prior, [], "includes", [reversed], ctx, {}), count === 3)
                assert.deepEqual(r.export(prior, [0], ctx), expected)
                assert.deepEqual(r.export(receiver, [], ctx), expected.reverse())
            }
            assert.deepEqual(r.export(source, [], ctx), input)
        })

        it(`copies dense physical ranges with holes, pending values and shared children in ${name}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: name }, pending = Promise.withResolvers()
            const wrap = value => new r.Chain(value, ctx, mode)
            const child = { n: 1 }, values = Array.from({ length: 32 }, (_, i) => i)
            delete values[4]
            values[1] = pending.promise
            values[5] = values[6] = child
            const model = values.slice()
            model[1] = "delivered"
            const source = wrap(r.import(values, ctx)), earlier = wrap(r.lookupPath(source, [], ctx))
            const replaced = wrap(r.run(source, [], "with", [-1, 9], ctx, {}))
            const reversed = wrap(r.run(source, [], "toReversed", [], ctx, {}))
            const removed = wrap(r.run(source, [], "splice", [1, 5, 8], ctx, mutate))
            const expected = model.slice(), cut = expected.splice(1, 5, 8)
            const captured = r.export(source, [], ctx)
            r.assignPath(source, [2, "n"], 7, ctx)
            pending.resolve("delivered")
            assert.deepEqual(await captured, expected)
            assert.deepEqual(await r.export(earlier, [], ctx), model)
            assert.deepEqual(await r.export(removed, [], ctx), cut)
            assert.deepEqual(await r.export(replaced, [], ctx), model.with(-1, 9))
            const result = await r.export(reversed, [], ctx)
            assert.deepEqual(result, model.toReversed())
            assert.equal(result[25], result[26])
            assert.equal(r.lookupPath(source, [2, "n"], ctx), 7)
            verifyRefCounts(ctx, ...[source, earlier, removed, replaced, reversed].map(c => c._state))
        })

        it(`captures a failed dense splice in source order before publication in ${name}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: name }
            for (const failListing of [false, true]) {
                const first = new Error("first"), second = new Error("cut")
                let armed = false
                const raw = Array.from({ length: 24 }, (_, i) => i)
                const source = new r.Chain(r.import(new Proxy(raw, {
                    ownKeys(target) {
                        if (armed && failListing) throw first
                        return Reflect.ownKeys(target)
                    },
                    getOwnPropertyDescriptor(target, key) {
                        if (armed && key === "2") throw first
                        if (armed && key === "9") throw second
                        return Reflect.getOwnPropertyDescriptor(target, key)
                    },
                }), ctx), ctx, mode)
                armed = true
                const failure = await r.run(source, [], "splice", [8, 8], ctx, mutate)
                armed = false
                assert.equal(failure.cause, first)
                assert.equal(r.lookupPath(source, [], ctx), failure)
                r.repairPath(source, [], ctx)
                assert.deepEqual(r.export(source, [], ctx), raw)
            }
        })

        it(`preserves the first required backing inspection failure on a dense slice in ${name}`, () => {
            const ctx = { execution: new r.Execution(), errorContext: name }, cause = new Error("backing length")
            let armed = false, reads = 0
            const source = new r.Chain(new Proxy(Array.from({ length: 24 }, (_, i) => i), {
                get(target, key, receiver) {
                    if (armed && key === "length" && ++reads === 1) throw cause
                    return Reflect.get(target, key, receiver)
                },
            }), ctx, mode)
            const slice = new r.Chain(r.run(source, [], "slice", [2, 18], ctx, {}), ctx, mode)
            armed = true
            const failure = r.run(slice, [], "toReversed", [], ctx, {})
            assert.equal(failure.cause, cause)
            assert.equal(reads, 1)
            assert.equal(r.lookupPath(slice, [0], ctx), 2)
        })

        it(`skips discarded concat slots and recovers required read failures in ${name}`, async () => {
            for (const timing of ["ready", "synchronous", "deferred"]) for (const [method, args, slot, expected] of [
                ["with", [0, 9], 0, [9, 20, 30, 40]],
                ["slice", [1], 0, [20, 30, 40]],
                ["fill", [9, 0, 1], 0, [9, 20, 30, 40]],
                ["splice", [1, 1], 1, [10, 30, 40]],
                ["toSpliced", [0, 1, 9], 0, [9, 20, 30, 40]],
                ["with", [0, 9], 2],
                ["toReversed", [], 2],
            ]) {
                const ctx = { execution: new r.Execution(), errorContext: method }, tail = Promise.withResolvers()
                const cause = new Error(`slot ${slot}`)
                let armed = false, failures = 0
                const source = new r.Chain(new Proxy([10, 20, 30], {
                    getOwnPropertyDescriptor(target, key) {
                        if (armed && key === String(slot)) { failures++; throw cause }
                        return Reflect.getOwnPropertyDescriptor(target, key)
                    },
                }), ctx, r.CHAIN_MODE.Unordered)
                const part = timing === "deferred" ? tail.promise : timing === "synchronous" ? ready([40]) : [40]
                const joined = new r.Chain(r.run(source, [], "concat", [part], ctx, {}), ctx, mode)
                armed = true
                const result = r.run(joined, [], method, args, ctx, {})
                if (method === "with" && mode !== r.CHAIN_MODE.Complete) {
                    assert.equal(r.isPending(result, ctx), false)
                    if (expected) assert.equal(r.lookupPath(new r.Chain(result, ctx, mode), [0], ctx), 9)
                }
                tail.resolve([40])
                const value = await result
                if (expected) {
                    assert.deepEqual(await r.export(new r.Chain(value, ctx, mode), [], ctx), expected)
                    assert.equal(failures, 0)
                } else {
                    assert.equal(value.kind, r.ERROR_KIND.InvocationFailed)
                    assert.equal(value.cause, cause)
                    assert.equal(failures, 1)
                }
                armed = false
                assert.deepEqual(await r.export(joined, [], ctx), [10, 20, 30, 40])
            }
        })

        for (const delivery of ["ready", "synchronous", "deferred"])
            it(`keeps concat prefix work bounded in ${name} with a ${delivery} suffix`, async () => {
                for (const size of [1024, 8192]) {
                    const { source, ctx, count } = measured(size, mode), signal = Promise.withResolvers()
                    const suffix = delivery === "deferred" ? signal.promise :
                        delivery === "synchronous" ? ready([42]) : [42]
                    const result = r.run(source, [], "concat", [suffix], ctx, {})
                    let copy
                    if (!r.isPending(result, ctx)) {
                        copy = new r.Chain(result, ctx, mode)
                        assert.equal(r.lookupPath(copy, [0], ctx), 0)
                        assert.equal(r.run(copy, [], "includes", [0], ctx, {}), true)
                        const cursor = r.iterate(copy, [], ctx, { windowEnd: 1 })
                        assert.equal(r.lookupPath((await cursor.next()).value, [], ctx), 0)
                        await cursor.return()
                    } else assert.equal(mode, r.CHAIN_MODE.Complete)
                    signal.resolve([42])
                    copy ??= new r.Chain(await result, ctx, mode)
                    assert.equal(await r.lookupPath(copy, [size], ctx), 42)
                    assert.equal(await r.lookupPath(copy, ["length"], ctx), size + 1)
                    assert.equal(r.lookupPath(source, ["length"], ctx), size)
                    assert.equal(count.lists, 0)
                    assert(count.slots < 20, `read ${count.slots} slots of a ${size}-element prefix`)
                }
            })

        it(`bounds endpoint splices and selected writes in ${name}`, () => {
            for (const size of [1024, 4096]) for (const [method, args, width, at, value] of [
                ["unshift", [], 0, 0, 0], ["splice", [], 0, 0, 0],
                ["splice", [0, 1], 1, 0, 1], ["splice", [size - 1, 1], 1, size - 1, undefined],
                ["splice", [size, 0, -1], 1, size, -1], ["splice", [10, 1, -1], 1, 10, -1],
                ["fill", [-1, 0, 65], 65, 64, -1], ["copyWithin", [13, 0, 65], 65, 77, 64],
                ["copyWithin", [size - 1, 0, size], 1, size - 1, 0],
            ]) {
                const { source, ctx, count } = measured(size, mode)
                const result = r.run(source, [], method, args, ctx, mutate)
                assert(!r.isPoisonError(result) && !r.isPending(result, ctx))
                assert.equal(r.lookupPath(source, [at], ctx), value)
                assert.equal(count.lists, 0, method)
                assert(count.slots <= 8 * width + 12, `${method} read ${count.slots} slots for a width of ${width}`)
            }
        })

        it(`preserves prefix sharing across chained concat calls handed to ${name}`, async () => {
            for (const settled of [false, true]) {
                const { source, ctx, count } = measured(8192, r.CHAIN_MODE.Unordered)
                const signal = Promise.withResolvers()
                const first = new r.Chain(r.run(source, [], "concat", [signal.promise], ctx, {}), ctx, mode)
                if (settled) { signal.resolve([9]); await signal.promise }
                const second = new r.Chain(r.run(first, [], "concat", [[11]], ctx, {}), ctx, mode)
                const third = new r.Chain(r.run(second, [], "concat", [[12]], ctx, {}), ctx, mode)
                const head = r.lookupPath(third, [1], ctx), tail = r.run(third, [], "at", [-1], ctx, {})
                r.assignPath(first, [1], -1, ctx)
                signal.resolve([9])
                assert.equal(await head, 1)
                assert.equal(await tail, 12)
                assert.equal(await r.lookupPath(third, [8192], ctx), 9)
                assert.equal(await r.lookupPath(third, [8193], ctx), 11)
                assert.equal(count.lists, 0)
                assert(count.slots < 20, `chained concat read ${count.slots} prefix slots`)
            }
        })

        it(`keeps small edits and slices on a concat result bounded in ${name}`, async () => {
            const size = 1024
            for (const open of [false, true]) for (const [method, args, at, expected] of [
                ["slice", [0, size - 2], 1, 1], ["fill", [42, 1, 2], 1, 42],
                ["copyWithin", [1, 2, 3], 1, 2], ["splice", [5, 1, 8], 5, 8], ["push", [4], size, 4],
                ["shift", [], 0, 1], ["pop", [], size - 2, size - 2],
            ]) {
                const { source, ctx, count } = measured(size, r.CHAIN_MODE.Unordered), suffix = Promise.withResolvers()
                const prefix = new r.Chain(r.run(source, [], "slice", [0, -1], ctx, {}), ctx)
                const copy = new r.Chain(r.run(prefix, [], "concat", [open ? suffix.promise : [10]], ctx, {}), ctx, mode)
                const answer = r.run(copy, [], method, args, ctx, method === "slice" ? {} : mutate)
                suffix.resolve([10])
                const result = await answer
                if (method === "splice") assert.deepEqual(await r.export(new r.Chain(result, ctx), [], ctx), [5])
                const output = method === "slice" ? new r.Chain(result, ctx) : copy
                assert.equal(await r.lookupPath(output, [at], ctx), expected)
                assert.equal(await r.lookupPath(source, [1], ctx), 1)
                assert.equal(count.lists, 0)
                assert(count.slots < 20, `${method} read ${count.slots} prefix slots, open=${open}`)
            }
        })
    }

    it("shares a ready prefix when the physical tail belongs to a different view", () => {
        for (const mode of Object.values(r.CHAIN_MODE)) {
            const { source, ctx, count } = measured(8192, mode)
            const middle = new r.Chain(r.run(source, [], "slice", [2, 8002], ctx, {}), ctx, mode)
            const copy = new r.Chain(r.run(middle, [], "concat", [[42]], ctx, {}), ctx, mode)
            assert.equal(r.lookupPath(copy, [7999], ctx), 8001)
            assert.equal(r.lookupPath(copy, [8000], ctx), 42)
            assert.equal(r.lookupPath(source, [8002], ctx), 8002)
            assert.equal(count.lists, 0)
            assert(count.slots < 12)
        }
    })

    it("observes a replacement without inspecting the overwritten physical slot", async () => {
        for (const method of ["fill", "splice"]) for (const pending of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: method }
            let armed = false
            const source = new r.Chain(new Proxy([0, 1, 2], {
                getOwnPropertyDescriptor(target, key) {
                    if (armed && key === "1") throw new Error("read overwritten slot")
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            }), ctx)
            armed = true
            const value = pending ? Promise.resolve(7) : 7
            const args = method === "splice" ? [1, 1, value] : [value, 1, 2]
            const copy = new r.Chain(r.run(source, [], method, args, ctx, {}), ctx)
            assert.deepEqual(await r.export(copy, [], ctx), [0, 7, 2])
        }
    })

    it("keeps borrowed subrange children, holes and producer versions isolated across settlement", async () => {
        const ctx = { execution: new r.Execution(), errorContext: "borrowed prefix" }
        const child = { n: 1 }, payload = Promise.withResolvers(), suffix = Promise.withResolvers()
        const source = new r.Chain(["outside", child, , payload.promise, child, "outside"], ctx)
        const window = new r.Chain(r.run(source, [], "slice", [1, 5], ctx, {}), ctx)
        const joined = new r.Chain(r.run(window, [], "concat", [suffix.promise], ctx, {}), ctx)
        const read = r.lookupPath(joined, [2], ctx)
        const exported = r.export(joined, [], ctx)
        r.assignPath(source, [1, "n"], 9, ctx)
        r.assignPath(window, [1], "new", ctx)
        r.assignPath(joined, [3, "n"], 3, ctx)
        payload.resolve({ n: 2 })
        suffix.resolve(["after"])
        assert.deepEqual(await read, { n: 2 })
        const before = await exported
        assert.deepEqual(before, [{ n: 1 }, , { n: 2 }, { n: 1 }, "after"])
        assert.equal(before[0], before[3])
        assert.deepEqual(await r.export(joined, [], ctx), [{ n: 1 }, , { n: 2 }, { n: 3 }, "after"])
        assert.deepEqual(await r.export(window, [], ctx), [{ n: 1 }, "new", { n: 2 }, { n: 1 }])
        verifyRefCounts(ctx, source._state, window._state, joined._state)
    })

    it("captures the actual prefix when a later method consumes a chain of open concats", async () => {
        const ctx = { execution: new r.Execution(), errorContext: "consume chained prefix" }
        const signal = Promise.withResolvers(), source = new r.Chain(["a", , "b"], ctx)
        const first = new r.Chain(r.run(source, [], "concat", [signal.promise], ctx, {}), ctx)
        const second = new r.Chain(r.run(first, [], "concat", [["last"]], ctx, {}), ctx)
        const reversed = new r.Chain(r.run(second, [], "toReversed", [], ctx, {}), ctx)
        const output = r.export(reversed, [], ctx)
        r.assignPath(first, [0], "later", ctx)
        signal.resolve(["middle"])
        assert.deepEqual(await output, ["last", "middle", "b", undefined, "a"])
    })

    it("keeps the removed child and the surviving edge stable while a concat suffix is open", async () => {
        for (const method of ["shift", "pop"]) for (const extra of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "open endpoint" }, suffix = Promise.withResolvers()
            const source = new r.Chain([{ n: 0 }, { n: 1 }, { n: 2 }], ctx)
            const copy = new r.Chain(r.run(source, [], "concat", [suffix.promise], ctx, {}), ctx)
            const removed = new r.Chain(r.run(copy, [], method, [], ctx, mutate), ctx)
            const output = r.export(copy, [], ctx)
            for (const index of [0, 2]) r.assignPath(source, [index, "n"], 12, ctx)
            const expected = [{ n: 0 }, { n: 1 }, { n: 2 }]
            if (extra) expected.push({ n: 3 })
            suffix.resolve(extra ? [{ n: 3 }] : [])
            assert.deepEqual(await r.export(removed, [], ctx), expected[method]())
            assert.deepEqual(await output, expected)
        }
    })
})
