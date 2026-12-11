import assert from "node:assert/strict"
import * as r from "../src/index.js"

const streamAndScatter = [r.CHAIN_MODE.Stream, r.CHAIN_MODE.Scatter]
const tick = () => new Promise(setImmediate)
const mutation = { mutationScopeDepth: 0 }
const pending = Symbol("pending")
function observe(result) {
    let value = pending
    Promise.resolve(result).then(answer => { value = answer })
    return () => value
}
function setup(mode) {
    const ctx = { execution: new r.Execution(), errorContext: "partial Array capture" }
    const wrap = (v, receiver = mode) => new r.Chain(v, ctx, receiver)
    const call = (a, method, args, options = {}) => r.run(a, [], method, args, ctx, options)
    return { ctx, wrap, call, exported: v => r.export(wrap(v), [], ctx) }
}

describe("Array captures before a later structural decision", () => {
    it("composes a front drop followed by a take without waiting for an excluded tail", async () => {
        for (const mode of streamAndScatter) {
            const { ctx, wrap, call } = setup(mode), tail = Promise.withResolvers()
            const list = wrap(call(wrap([0]), "concat", [[10, 20], tail.promise]))
            const crop = wrap(call(wrap(call(list, "slice", [2])), "slice", [0, 1]))
            assert.deepEqual(await r.export(crop, [], ctx), [20])
            tail.resolve([30])
        }
    })
    it("answers terminal length status while the numeric width is pending", async () => {
        for (const mode of streamAndScatter) {
            const { ctx, wrap, call } = setup(mode), tail = Promise.withResolvers()
            const array = wrap(call(wrap([1, 2]), "concat", [tail.promise]))
            const width = r.lookupPath(array, ["length"], ctx)
            assert(r.isPending(width, ctx))
            assert.equal(r.hasError(array, ["length"], ctx), false)
            assert.equal(r.isPoisoned(array, ["length"], ctx), false)
            assert.equal(r.getErrors(array, ["length"], ctx), null)
            const cause = r.validationError("root", ctx, r.ERROR_KIND.InvalidArrayOperation)
            r.poisonPath(array, [], cause, ctx)
            assert.equal(r.getErrors(array, ["length"], ctx), cause)
            tail.resolve([3])
            assert.equal(await width, 3)
        }
    })

    it("removes exactly one known obstruction when a pending marker is overwritten", async () => {
        for (const mode of streamAndScatter) for (const indexed of [false, true]) {
            const { ctx, wrap, call } = setup(mode), cause = Promise.withResolvers(), payload = Promise.withResolvers()
            const array = wrap([])
            r.appendMissingOutput(array, cause.promise, ctx)
            call(array, "push", [42], mutation)
            if (indexed) assert.equal(r.hasError(array, [], ctx), true)
            r.assignPath(array, [0], "healthy", ctx)
            assert.equal(r.hasError(array, [], ctx), false)
            r.assignPath(array, [1], payload.promise, ctx)
            const query = r.hasError(array, [], ctx)
            assert(r.isPending(query, ctx))
            payload.resolve(42)
            assert.equal(await query, false)
            cause.resolve(r.validationError("masked", ctx, r.ERROR_KIND.InvalidArrayOperation))
            assert.equal(await r.getErrors(array, [], ctx), null)
        }
    })
    it("keeps each append's original overflow cause in a balanced cursor", async () => {
        const { ctx, wrap, call } = setup(r.CHAIN_MODE.Scatter)
        const limit = 0xffffffff, p = Promise.withResolvers()
        let a = wrap(call(wrap(new Array(limit)), "concat", [p.promise, ["X"]]))
        const causes = [r.lookupPath(a, [limit], ctx)]
        for (const value of ["Y", "Z"]) {
            a = wrap(call(a, "concat", [[value]]))
            causes.push(r.lookupPath(a, [limit + causes.length], ctx))
        }
        const skipped = []
        const cursor = r.iterate(a, [], ctx, { onSkip(_start, _end, cause, count) {
            assert.equal(count, 1)
            skipped.push(cause)
        } })
        cursor.setWindow(limit, limit + 3)
        const terminal = assert.rejects(cursor.next(), r.CompoundPoisonError)
        p.resolve([])
        await terminal
        const expected = await Promise.all(causes)
        assert.equal(new Set(expected).size, 3)
        assert.equal(skipped.length, 3)
        for (const cause of expected) assert(skipped.includes(cause))
    })

    it("assembles an earlier crop after entries fix its coordinates on either side", async () => {
        for (const reverse of [false, true]) {
            const { ctx, wrap, call, exported } = setup(reverse ? r.CHAIN_MODE.Scatter : r.CHAIN_MODE.Stream)
            const k = Promise.withResolvers(), right = Promise.withResolvers(), middle = Promise.withResolvers(), left = Promise.withResolvers()
            const a = reverse ? wrap(["A", "B", "C", "D", "E"]) :
                wrap(call(wrap(["A"]), "concat", [["B", "C", "D", "E", "F", "G", "H"], ["R"]]))
            if (reverse) call(a, "splice", [1, k.promise], mutation)
            const entries = reverse ? [[4, left], [6, middle], [8, right]] : [[8, right], [3, middle], [1, left]]
            for (const [i, gate] of entries) r.enter(a, [i], ctx, true, ch => gate.promise.then(() => {
                if (reverse && i !== 6) return r.deletePath(ch, [], ctx)
                if (i !== 1) return r.assignPath(ch, [], i === 3 ? undefined : "written", ctx)
            }))
            call(a, "push", ["P"], mutation)
            const mapped = wrap(call(a, reverse ? "toReversed" : "flat", []))
            const next = wrap(call(mapped, reverse ? "slice" : "concat", reverse ? [3] : [["Z"]]))
            const value = observe(exported(call(next, "slice", [4, 5])))
            if (reverse) { left.resolve(); await tick(); right.resolve(); await tick(); middle.resolve() }
            else { middle.resolve(); await tick(); left.resolve() }
            await tick()
            assert.deepEqual(value(), [reverse ? "A" : "E"])
            right.resolve()
            k.resolve(0)
        }
    })

    for (const mode of streamAndScatter) {
        it(`updates a captured copyWithin rear slice when start arrives before length in mode ${mode}`, async () => {
            for (const rightward of [false, true]) {
                const { ctx, wrap, call } = setup(mode), width = Promise.withResolvers(), start = Promise.withResolvers()
                const end = Promise.withResolvers()
                const optional = call(wrap(["B", "C", "D", "E"]), "slice", [0, width.promise])
                const input = wrap(call(wrap(["A"]), "concat", [optional, ["Z"]]))
                const copy = wrap(call(input, "copyWithin", [rightward ? 1 : 0, start.promise, end.promise]))
                const crop = wrap(call(copy, "slice", [-1])), last = observe(r.export(crop, [], ctx))
                start.resolve(rightward ? 0 : 2)
                await tick()
                assert.deepEqual(last(), rightward ? pending : ["Z"])
                end.resolve(rightward ? Infinity : 5)
                await tick()
                assert.deepEqual(last(), rightward ? pending : ["Z"])
                width.resolve(2)
                assert.deepEqual(await r.export(crop, [], ctx), [rightward ? "C" : "Z"])
            }
        })

        it(`exposes rear points and membership when source growth puts the copy before the tail in mode ${mode}`, async () => {
            const { ctx, wrap, call } = setup(mode)
            const left = Promise.withResolvers(), right = Promise.withResolvers(), start = Promise.withResolvers()
            const optional = (data, end) => call(wrap(data), "slice", [0, end.promise])
            const input = wrap(call(wrap(["A"]), "concat", [
                optional(["B", "C", "D", "E"], left), optional(["T", "U"], right), ["L", "M", "Z"],
            ]))
            const edited = wrap(call(input, "copyWithin", [0, start.promise, 5]))
            const last = wrap(call(edited, "slice", [-1])), lastThree = wrap(call(edited, "slice", [-3]))
            const tail = observe(r.lookupPath(last, [0], ctx)), contains = observe(call(last, "includes", ["Z"]))
            const first = observe(r.lookupPath(lastThree, [0], ctx))
            left.resolve(4)
            await tick()
            assert.deepEqual([tail(), contains(), first()], ["Z", true, "L"])
            start.resolve(2)
            right.resolve(1)
            assert.deepEqual(await r.export(lastThree, [], ctx), ["L", "M", "Z"])
        })

        it(`releases a front crop when the width reaches its cut with a control still held in mode ${mode}`, async () => {
            for (const method of ["copyWithin", "fill"]) {
                const { ctx, wrap, call } = setup(mode)
                const left = Promise.withResolvers(), right = Promise.withResolvers(), start = Promise.withResolvers()
                const optional = (data, end) => call(wrap(data), "slice", [0, end.promise])
                const input = wrap(call(wrap(["A"]), "concat", [optional(["B", "C", "D", "E"], left), ["Z"], optional(["T"], right)]))
                const edited = wrap(call(input, method, [method === "fill" ? "X" : 0, start.promise, 3]))
                const crop = wrap(call(edited, "slice", [3, 4])), value = observe(r.export(crop, [], ctx))
                await tick()
                assert.equal(value(), pending)
                left.resolve(4)
                await tick()
                assert.deepEqual(value(), ["D"])
                start.resolve(2)
                right.resolve(1)
                assert.deepEqual(await r.export(crop, [], ctx), ["D"])
            }
        })

        it(`releases exactly the copied coordinates proved by an earlier splice in mode ${mode}`, async () => {
            const { ctx, wrap, call } = setup(mode)
            for (const args of [[0, 1, 2], [0, 1], [1, 0, 3]]) for (const cut of [0, 2]) {
                const start = Promise.withResolvers(), count = Promise.withResolvers()
                const input = ["A", , "C", "D"], a = wrap(input), old = wrap(r.lookupPath(a, [], ctx))
                call(a, "splice", [start.promise, count.promise], mutation)
                const copy = wrap(call(a, "copyWithin", args))
                const index = args[0], point = observe(r.lookupPath(copy, [index], ctx))
                const crop = observe(r.export(wrap(call(copy, "slice", [index, index + 1])), [], ctx))
                start.resolve(cut)
                await tick()
                const sparse = input.slice()
                sparse.splice(cut, 1)
                sparse.copyWithin(...args)
                if (cut) {
                    assert.equal(point(), sparse[index])
                    assert.deepEqual(crop(), sparse.slice(index, index + 1))
                } else {
                    assert.equal(point(), pending)
                    assert.equal(crop(), pending)
                }
                count.resolve(1)
                assert.deepEqual(await r.export(copy, [], ctx), sparse)
                assert.deepEqual(await r.export(old, [], ctx), input)
            }
            const width = Promise.withResolvers()
            const optional = call(wrap(["B", "C", "D", "E"]), "slice", [0, width.promise])
            const source = wrap(call(wrap(["A"]), "concat", [optional, ["Z"]]))
            const copy = wrap(call(source, "copyWithin", [0, 2, 5]))
            const last = observe(r.export(wrap(call(copy, "slice", [-1])), [], ctx))
            await tick()
            assert.deepEqual(last(), ["Z"])
            width.resolve(2)
        })

        it(`exposes an appended Error through reverse and flat while the issuer can append again in mode ${mode}`, async () => {
            const { ctx, wrap, call } = setup(mode)
            for (const method of ["toReversed", "flat"]) for (const missing of [false, true]) {
                const a = wrap([]), gate = Promise.withResolvers(), cause = r.createPoisonError("open append", ctx)
                let inside
                const close = r.enter(a, [], ctx, { mayPoisonScope: false, maximumCount: 3, mayEmitMissingOutput: missing }, ch => {
                    inside = ch
                    return gate.promise
                })
                const mapped = wrap(call(a, method, [])), error = observe(r.hasError(mapped, [], ctx))
                call(inside, "push", ["healthy"], mutation)
                await tick()
                assert.equal(error(), pending)
                if (missing) r.appendMissingOutput(inside, cause, ctx)
                else call(inside, "push", [cause], mutation)
                await tick()
                assert.equal(error(), true)
                gate.resolve()
                await close
                assert.equal(await r.getErrors(mapped, [], ctx), cause)
            }
        })

        it(`counts one permanent sort marker once across an unresolved capacity boundary in mode ${mode}`, async () => {
            const { ctx, wrap, call } = setup(mode), limit = 0xffffffff
            const error = r.createPoisonError("single marker", ctx)
            const marked = call(wrap([]), "concat", [error, new Array(3)])
            for (const count of [0, 2]) for (const late of [false, true]) for (const method of ["sort", "toSorted"]) {
                const width = Promise.withResolvers()
                const holes = call(wrap(new Array(6)), "slice", [0, late ? width.promise : count])
                const a = wrap(call(wrap(new Array(limit - 4)), "concat", [holes, marked]))
                const result = observe(call(a, method, [42], method === "sort" ? mutation : {}))
                await tick()
                if (late) {
                    assert.equal(result(), pending)
                    width.resolve(count)
                    await tick()
                }
                if (count) assert.equal(result().kind, r.ERROR_KIND.NotAFunction)
                else {
                    assert.equal(r.isPoisonError(result()), false)
                    assert.equal(await r.lookupPath(wrap(result()), [0], ctx), error)
                }
            }
        })

        it(`publishes the first occupied slot of a growing flat contribution in mode ${mode}`, async () => {
            const { ctx, wrap, call } = setup(mode), tail = Promise.withResolvers()
            const low = Promise.withResolvers(), high = Promise.withResolvers()
            const a = wrap(call(wrap(["A"]), "concat", [tail.promise]))
            r.enter(a, [4], ctx, true, ch => low.promise.then(() => r.assignPath(ch, [], "four", ctx)))
            r.enter(a, [5], ctx, true, () => high.promise)
            const flat = wrap(call(wrap(call(a, "concat", [])), "flat", [0]))
            const read = observe(r.lookupPath(flat, [1], ctx))
            tail.resolve([])
            low.resolve()
            await tick()
            assert.equal(read(), "four")
            high.resolve()
        })

        it(`recognizes uniform holes and structural markers across an undecided copy in mode ${mode}`, async () => {
            const { ctx, wrap, call } = setup(mode)
            const start = Promise.withResolvers(), tail = Promise.withResolvers()
            const holes = wrap(call(wrap([, , "C"]), "concat", [tail.promise]))
            const absent = observe(r.lookupPath(wrap(call(holes, "copyWithin", [0, start.promise, 2])), [0], ctx))
            const a = r.createPoisonError("first", ctx), b = r.createPoisonError("second", ctx)
            const source = wrap(call(wrap([]), "concat", [a, b, ["C"], tail.promise]))
            const copy = wrap(call(source, "copyWithin", [0, start.promise, 2]))
            const query = observe(r.hasError(copy, [], ctx))
            let cursor, step
            if (mode === r.CHAIN_MODE.Scatter) {
                cursor = r.iterate(copy, [], ctx, { windowEnd: 1, onSkip: () => cursor.setWindow(0, 3) })
                step = observe(cursor.next())
            }
            await tick()
            assert.equal(absent(), undefined)
            assert.equal(query(), true)
            if (cursor) {
                assert.equal(r.lookupPath(step().value, [], ctx), "C")
                await cursor.return()
            }
            start.resolve(1)
            tail.resolve([])
        })

        it(`exposes a mapped indexed Error before a higher entry closes in mode ${mode}`, async () => {
            const { ctx, wrap, call } = setup(mode), a = wrap(["A"])
            const low = Promise.withResolvers(), high = Promise.withResolvers(), error = r.createPoisonError("four", ctx)
            r.enter(a, [4], ctx, true, ch => low.promise.then(() => r.assignPath(ch, [], error, ctx)))
            r.enter(a, [5], ctx, true, () => high.promise)
            const query = observe(r.hasError(wrap(call(a, "toReversed", [])), [], ctx))
            low.resolve()
            await tick()
            assert.equal(query(), true)
            high.resolve()
        })

        it(`publishes a flattened contribution and validates a required comparator with an open tail in mode ${mode}`, async () => {
            const { ctx, wrap, call, exported } = setup(mode)
            for (const depth of [0, 1, Infinity]) {
                const p = Promise.withResolvers(), q = Promise.withResolvers()
                const source = wrap(call(wrap(["A"]), "concat", [p.promise, ["B"], q.promise]))
                const point = observe(r.lookupPath(wrap(call(source, "flat", [depth])), [1], ctx))
                const error = r.validationError("bad comparator", ctx, r.ERROR_KIND.OperationInputFailed)
                const bad = observe(call(source, "toSorted", [error]))
                const sorted = observe(exported(call(source, "toSorted", [])))
                p.resolve([])
                await tick()
                assert.equal(point(), "B")
                assert.equal(bad(), error)
                assert.equal(sorted(), pending)
                q.resolve(["C"])
                await tick()
                assert.deepEqual(sorted(), ["A", "B", "C"])
            }
            const tail = Promise.withResolvers()
            const single = wrap(call(wrap(["A"]), "concat", [tail.promise]))
            const result = observe(exported(call(single, "toSorted", [42])))
            await tick()
            assert.equal(result(), pending)
            tail.resolve([])
            await tick()
            assert.deepEqual(result(), ["A"])
        })

        it(`publishes certain sort failure as a later guaranteed operand arrives in mode ${mode}`, async () => {
            for (const kind of ["default", "callable", "pending", "select-default", "accept-symbol", "nested-key", "nested-export"]) {
                const { ctx, wrap, call } = setup(mode)
                const part = Promise.withResolvers(), tail = Promise.withResolvers(), comparator = Promise.withResolvers()
                const error = r.createPoisonError("later operand", ctx), compare = () => 0
                const a = wrap(call(wrap(["A"]), "concat", [part.promise, tail.promise]))
                const operand = kind === "nested-key" ? [Symbol("nested key")] : kind === "nested-export" ? { child: error } :
                    kind === "callable" || kind === "pending" ? error :
                    kind === "select-default" ? Object.create(null) : Symbol("key")
                const args = kind === "default" || kind === "nested-key" ? [] :
                    [kind === "callable" || kind === "nested-export" ? compare : comparator.promise]
                const direct = observe(call(a, "sort", args, mutation))
                const status = observe(r.hasError(a, [], ctx))
                r.assignPath(a, [0], "written", ctx, 1)
                r.repairPath(a, [], ctx)
                const repaired = observe(r.lookupPath(a, [0], ctx))
                part.resolve([operand])
                await tick()
                if (kind === "select-default" || kind === "accept-symbol") {
                    assert.equal(status(), pending)
                    comparator.resolve(kind === "select-default" ? undefined : compare)
                    await tick()
                }
                const healthy = kind === "accept-symbol"
                assert.equal(status(), healthy ? pending : true)
                assert.equal(repaired(), healthy ? pending : "A")
                assert.equal(direct(), pending)
                tail.resolve([])
                if (kind === "pending") comparator.resolve(compare)
                await tick()
                assert.equal(status(), !healthy)
                assert.equal(repaired(), healthy ? "written" : "A")
                if (operand === error || kind === "nested-export") assert.equal(direct(), error)
                else if (!healthy) assert.equal(direct().kind, r.ERROR_KIND.ScalarConversionFailed)
            }
        })

        it(`reuses the comparator snapshot across partial and final sort preparation in mode ${mode}`, async () => {
            const { ctx, wrap, call } = setup(mode)
            const part = Promise.withResolvers(), tail = Promise.withResolvers(), key = Promise.withResolvers()
            const shared = { n: key.promise }, alias = wrap(shared), calls = []
            const a = wrap(call(wrap([shared]), "concat", [part.promise, tail.promise]))
            const sorted = observe(call(a, "sort", [(x, y) => { calls.push([x === y, x.n, y.n]); return 0 }], mutation))
            part.resolve([shared])
            await tick()
            r.assignPath(alias, ["n"], 99, ctx)
            key.resolve(7)
            await tick()
            assert.deepEqual(calls, [])
            assert.equal(sorted(), pending)
            tail.resolve([])
            await tick()
            assert.deepEqual(calls, [[true, 7, 7]])
            assert.equal(r.lookupPath(alias, ["n"], ctx), 99)
        })

        it(`keeps indexed coordinates through reversal and two potentially capped appends in mode ${mode}`, async () => {
            const { ctx, wrap, call, exported } = setup(mode)
            for (const method of ["reverse", "toReversed"]) {
                const tail = Promise.withResolvers(), low = Promise.withResolvers(), high = Promise.withResolvers()
                const a = wrap(call(wrap(["A"]), "concat", [tail.promise]))
                const first = r.enter(a, [4], ctx, true, child => low.promise.then(() => r.assignPath(child, [], "four", ctx)))
                const second = r.enter(a, [5], ctx, true, () => high.promise)
                const reverse = wrap(call(a, method, []))
                const point = observe(call(reverse, "at", [-5]))
                const crop = observe(exported(call(wrap(call(reverse, "concat", [["Z"]])), "slice", [-2])))
                tail.resolve([])
                low.resolve()
                await tick()
                assert.equal(point(), "four")
                assert.deepEqual(crop(), ["A", "Z"])
                high.resolve()
                await Promise.all([first, second])
            }
        })

        it(`refines a rear point and a cropped sparse placement while a delete count stays open in mode ${mode}`, async () => {
            const { ctx, wrap, call, exported } = setup(mode)
            const k = Promise.withResolvers(), tail = Promise.withResolvers()
            const a = wrap(["B", "A"])
            call(a, "splice", [-1, k.promise], mutation)
            const last = observe(call(wrap(call(a, "concat", [tail.promise])), "at", [-1]))
            tail.resolve(["P", "Q"])
            await tick()
            assert.equal(last(), "Q")
            const b = wrap(["A", "B", "C", "D", "E"]), low = Promise.withResolvers(), high = Promise.withResolvers()
            call(b, "splice", [1, k.promise], mutation)
            r.enter(b, [5], ctx, true, () => low.promise)
            r.enter(b, [6], ctx, true, ch => high.promise.then(() => r.assignPath(ch, [], "w6", ctx)))
            call(b, "push", ["P"], mutation)
            const crop = observe(exported(call(b, "slice", [5, 6])))
            low.resolve()
            await tick()
            high.resolve()
            await tick()
            assert.deepEqual(crop(), Array(1))
            k.resolve(1)
        })
    }

    for (const receiving of Object.values(r.CHAIN_MODE)) {
        it(`notifies an existing Error query when a fill preserves flat's failed slot, receiving mode ${receiving}`, async () => {
            const { ctx, wrap, call } = setup(r.CHAIN_MODE.Scatter)
            for (const start of [0, 1]) {
                const s = Promise.withResolvers(), f = Promise.withResolvers(), payload = Promise.withResolvers()
                const a = wrap(["A"])
                call(a, "splice", [s.promise, 2, payload.promise], mutation)
                const flat = wrap(call(a, "flat", [1]))
                const copy = wrap(call(flat, "fill", ["X", f.promise]), receiving)
                const query = observe(r.hasError(copy, [], ctx))
                s.reject(Error("start"))
                await tick()
                assert.equal(query(), pending)
                f.resolve(start)
                await tick()
                if (start) assert.equal(query(), true)
                else assert.notEqual(query(), true)
                payload.resolve("A")
                await tick()
                assert.equal(query(), Boolean(start))
            }
        })
    }
})
