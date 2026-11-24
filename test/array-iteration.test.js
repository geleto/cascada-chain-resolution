import assert from "node:assert/strict"
import * as r from "../src/index.js"
import { OrderedThenable, ready } from "./ordered-thenable.js"

const context = () => ({ execution: new r.Execution(), errorContext: "Array iteration" })
const payload = (step, ctx) => r.lookupPath(step.value, [], ctx)

describe("captured Array iteration", () => {
    it("keeps a moved slot's own failure when the cursor consumes it after publication", async () => {
        for (const failureFirst of [false, true]) {
            const ctx = context(), source = new r.Chain([10, 20], ctx)
            const write = Promise.withResolvers(), growth = Promise.withResolvers()
            const failed = r.enter(source, [1], ctx, true, ref => write.promise.then(() => r.assignPath(ref, ["x"], 7, ctx)))
            const entry = r.enter(source, [3], ctx, true, () => growth.promise)
            const copy = new r.Chain(r.run(source, [], "unshift", [5], ctx, {}), ctx)
            const cursor = r.iterate(copy, [], ctx)
            if (failureFirst) { write.resolve(); await failed; growth.resolve() }
            else { growth.resolve(); await entry; write.resolve() }
            await Promise.all([entry, failed])
            const cause = await r.lookupPath(copy, [2], ctx), items = []
            assert.equal(cause.kind, r.ERROR_KIND.ScalarLookup)
            await assert.rejects(async () => {
                for (;;) {
                    const step = await cursor.next()
                    if (step.done) break
                    items[await step.index] = await payload(step, ctx)
                }
            }, error => error === cause)
            assert.deepEqual(items, [5, 10])
            r.repairPath(copy, [2], ctx)
            assert.equal(await r.lookupPath(copy, [2], ctx), 20)
        }
    })

    it("applies a new position flag to the selected predecessor and preserves its data for repair", async () => {
        for (const priorFailure of [false, true]) for (const delayed of [false, true]) {
            const ctx = context(), hold = Promise.withResolvers(), data = Promise.withResolvers()
            const source = new r.Chain([priorFailure ? 10 : data.promise], ctx)
            const cause = r.validationError("missing", ctx, r.ERROR_KIND.OperationInputFailed)
            const write = ref => priorFailure ? r.assignPath(ref, ["x"], 7, ctx) : undefined
            const entry = r.enter(source, [0], ctx, true, ref => delayed ? hold.promise.then(() => write(ref)) : write(ref))
            const base = new r.Chain([], ctx, r.CHAIN_MODE.Sequential)
            const copy = new r.Chain(r.run(base, [], "concat", [cause, r.lookupPath(source, [], ctx)], ctx, {}), ctx)
            const cursor = r.iterate(copy, [], ctx), pull = cursor.next()
            const skipped = assert.rejects(pull, error => error === cause || error.errors.includes(cause))
            const reported = r.getErrors(copy, [1], ctx)
            hold.resolve()
            const flagged = await r.lookupPath(copy, [1], ctx)
            if (priorFailure) assert.deepEqual(new Set(flagged.errors), new Set([cause, await r.lookupPath(source, [0], ctx)]))
            else assert.equal(flagged, cause)
            assert.equal(await reported, flagged)
            await skipped
            r.repairPath(copy, [1], ctx)
            const value = r.lookupPath(copy, [1], ctx)
            if (!priorFailure) assert(r.isPending(value, ctx))
            data.resolve(20)
            await entry
            assert.equal(await value, priorFailure ? 10 : 20)
        }
    })

    it("protects a captured Array between source publication and destination delivery", async () => {
        const ctx = context(), source = new r.Chain({ a: [] }, ctx)
        r.assignPath(source, ["a", 0], 2, ctx)
        const held = new OrderedThenable(), key = new OrderedThenable()
        const entry = r.enter(source, ["a"], ctx, true, () => held)
        const saved = r.capturePath(source, [key], ctx)
        key.resolve("a")
        await new Promise(setImmediate)
        held.resolve()
        await Promise.resolve()
        r.assignPath(source, ["a", 5], 44, ctx)
        await entry
        assert.equal(await r.lookupPath(source, ["a", "length"], ctx), 6)
        assert.deepEqual(await r.export(saved, [], ctx), [2])
    })

    for (const mode of Object.values(r.CHAIN_MODE)) for (const timing of ["ready", "sync", "deferred"])
        it(`orders a failing sort, a body effect and a sibling write through repair in ${mode}/${timing}`, async () => {
            const ctx = context(), calls = []
            const host = new r.ContextChain({ db: r.externalState({ write(n) { calls.push(n) } }) }, ctx, { db: {} })
            const source = new r.Chain({ items: [2, 1], tag: 0 }, ctx, mode)
            const earlier = r.iterate(source, ["items"], ctx), control = Promise.withResolvers()
            const cmp = timing === "ready" ? 7 : timing === "sync" ? ready(7) : control.promise
            const sorted = r.run(source, ["items"], "sort", [cmp], ctx, { mutationScopeDepth: 0 })
            const cursor = r.iterate(source, ["items"], ctx)
            const body = cursor.next().then(step => r.run(host, ["db"], "write", [payload(step, ctx)], ctx, { mutationScopeDepth: 1 }))
            r.assignPath(source, ["tag"], 9, ctx)
            const repaired = r.repairPath(source, [], ctx)
            assert.equal(payload(await earlier.next(), ctx), 2)
            await earlier.return()
            control.resolve(7)
            const failure = await sorted
            await assert.rejects(body, error => error === failure)
            await repaired
            assert.deepEqual(calls, [])
            assert.equal(r.lookupPath(source, ["tag"], ctx), mode === r.CHAIN_MODE.Complete ? 0 : 9)
            if (mode !== r.CHAIN_MODE.Complete) {
                assert.equal(r.lookupPath(source, ["items"], ctx), failure)
                r.repairPath(source, ["items"], ctx)
            }
            assert.deepEqual(r.export(source, ["items"], ctx), [2, 1])
        })
    it("densifies a captured slot even when its entry later publishes a hole", async () => {
        const ctx = context(), mode = r.CHAIN_MODE.Unordered, hold = Promise.withResolvers()
        const source = new r.Chain(r.run(new r.Chain([, "Z"], ctx, mode), [], "concat", [], ctx, {}), ctx, mode)
        const entry = r.enter(source, [0], ctx, true, () => hold.promise)
        const result = new r.Chain(r.run(source, [], "toReversed", [], ctx, {}), ctx, mode)
        assert.equal(r.lookupPath(result, [0], ctx), "Z")
        hold.resolve()
        await entry
        const copy = await r.export(result, [], ctx)
        assert.deepEqual(copy, ["Z", undefined])
    })
    for (const deferred of [false, true])
        it(`transfers reached status and its retained data across modes (deferred=${deferred})`, async () => {
            const ctx = context(), hold = Promise.withResolvers()
            const chain = new r.Chain({ a: [2, 1] }, ctx, r.CHAIN_MODE.Complete)
            const sorted = r.run(chain, ["a"], "sort", [deferred ? hold.promise : 42], ctx, { mutationScopeDepth: 1 })
            const received = r.capturePath(chain, ["a"], ctx, r.CHAIN_MODE.Unordered)
            const descendant = r.capturePath(chain, ["a", 0], ctx)
            const before = r.lookupPath(received, [], ctx)
            if (deferred) {
                assert(r.isPending(before, ctx))
                r.assignPath(chain, ["a"], [], ctx)
                hold.resolve(42)
            }
            const failure = await sorted
            assert.equal(await before, failure)
            r.repairPath(received, [], ctx)
            assert.deepEqual(await r.export(received, [], ctx), [2, 1])
            r.repairPath(descendant, [], ctx)
            assert.equal(await r.lookupPath(descendant, [], ctx), failure)
            if (deferred) assert.deepEqual(await r.export(chain, ["a"], ctx), [])
            else assert.equal(r.lookupPath(chain, ["a"], ctx), failure)
        })
    for (const mode of Object.values(r.CHAIN_MODE))
        it(`preserves presence independently of a hole's status in mode ${mode}`, async () => {
            const ctx = context(), source = new r.Chain(new Array(1), ctx, mode)
            const cause = r.validationError("position", ctx, r.ERROR_KIND.OperationInputFailed)
            r.poisonPath(source, [0], cause, ctx)
            const call = (method, args = []) => r.run(source, [], method, args, ctx, {})
            assert.equal(call("indexOf", [undefined]), -1)
            assert.equal(call("includes", [undefined]), cause)
            assert.equal(call("at", [0]), cause)
            assert.deepEqual(r.export(new r.Chain(call("flat", [0]), ctx), [], ctx), [])
            for (const [method, present] of [["slice", false], ["toReversed", true]]) {
                const copy = new r.Chain(call(method), ctx, mode)
                assert.equal(r.lookupPath(copy, [0], ctx), cause)
                r.repairPath(copy, [0], ctx)
                assert.equal(Object.hasOwn(r.export(copy, [], ctx), "0"), present)
            }
        })
    for (const delivery of ["ready", "synchronous", "deferred", "repeated"])
    it(`publishes skipped positions in order across output modes: ${delivery}`, async () => {
        const ctx = context(), wrap = value => new r.Chain(value, ctx)
        const source = wrap(["left", "right"]), empty = wrap([]), signal = Promise.withResolvers()
        const [left, right] = ["left", "right"].map(name => r.validationError(name, ctx, r.ERROR_KIND.OperationInputFailed))
        r.poisonPath(source, [0], left, ctx)
        r.poisonPath(source, [1], right, ctx)
        const reversed = wrap(r.run(source, [], "reverse", [], ctx, {})), value = r.lookupPath(reversed, [], ctx)
        const part = delivery === "ready" ? value : delivery === "synchronous" ? ready(value) : signal.promise
        let copy = wrap(r.run(empty, [], "concat", [part], ctx, {})), length = 2
        if (delivery === "repeated") {
            signal.resolve(value)
            await r.lookupPath(copy, ["length"], ctx)
            while (length < 1024) {
                copy = wrap(r.run(copy, [], "concat", [r.lookupPath(copy, [], ctx)], ctx, {}))
                length *= 2
            }
        }
        const output = wrap([]), complete = new r.Chain(["baseline"], ctx, r.CHAIN_MODE.Complete)
        const credits = []
        const cursor = r.iterate(copy, [], ctx, { windowEnd: 1, onSkip(first, end, cause, count, markers) {
            credits.push(count)
            r.appendMissingOutput(output, cause, ctx, markers)
            assert.equal(r.appendMissingOutput(complete, cause, ctx, markers), right)
            cursor.setWindow(end, end + 1)
        } })
        const terminal = assert.rejects(cursor.next(), cause => {
            assert.deepEqual(new Set(cause.errors), new Set([left, right]))
            return true
        })
        signal.resolve(value)
        await terminal
        assert.equal(credits.reduce((sum, n) => sum + n, 0), length)
        if (length > 2) assert(credits.length <= 16, `Expanded one repeated range into ${credits.length} callbacks`)
        assert.equal(r.lookupPath(output, ["length"], ctx), length)
        for (const index of new Set([0, 1, length - 2, length - 1])) {
            r.repairPath(copy, [index], ctx)
            r.repairPath(output, [index], ctx)
            assert.equal(r.lookupPath(copy, [index], ctx), index % 2 ? "left" : "right")
            assert.equal(r.lookupPath(output, [index], ctx), index % 2 ? left : right)
        }
        assert.equal(r.lookupPath(complete, [], ctx), right)
        r.assignPath(complete, [0], "blocked", ctx)
        r.repairPath(complete, [], ctx)
        assert.deepEqual(r.export(complete, [], ctx), ["baseline"])
    })
    it("keeps a skipped slot's visible cause after output repair while an earlier width is open", async () => {
        const ctx = context(), wrap = value => new r.Chain(value, ctx)
        const [old, next, flag] = ["old", "next", "flag"].map(name => r.validationError(name, ctx, r.ERROR_KIND.OperationInputFailed))
        const source = wrap([]), prefix = wrap([]), output = wrap([])
        r.appendMissingOutput(source, old, ctx)
        r.appendMissingOutput(source, next, ctx)
        r.poisonPath(source, [0], flag, ctx)
        const hold = Promise.withResolvers()
        const entry = r.enter(prefix, [], ctx, { maximumCount: 1, mayPoisonScope: false }, () => hold.promise)
        const joined = wrap(r.run(prefix, [], "concat", [r.lookupPath(source, [], ctx)], ctx, {}))
        const cursor = r.iterate(joined, [], ctx, { onSkip(first, end, cause, count, markers) {
            r.appendMissingOutput(output, cause, ctx, markers)
        } })
        const exhausted = assert.rejects(cursor.next(), error => {
            assert.deepEqual(new Set(error.errors), new Set([flag, next]))
            return true
        })
        assert.equal(r.lookupPath(output, ["length"], ctx), 2)
        r.repairPath(source, [0], ctx)
        r.repairPath(output, [0], ctx)
        assert.equal(r.lookupPath(source, [0], ctx), old)
        assert.equal(r.lookupPath(output, [0], ctx), flag)
        assert.equal(r.lookupPath(output, [1], ctx), next)
        hold.resolve()
        await entry
        await exhausted
    })
    for (const [delivery, input] of Object.entries({ direct: value => value, synchronous: ready, deferred: value => Promise.resolve(value) })) {
        it(`owns unread items across root, index and nested writes (${delivery})`, async () => {
            const ctx = context(), pending = Promise.withResolvers()
            const shared = { n: 1 }
            const source = new r.Chain(input([pending.promise, shared, , shared]), ctx)
            const cursor = r.iterate(source, [], ctx)
            assert.equal(cursor[Symbol.asyncIterator](), cursor)
            const first = await cursor.next().then(step => step.value)
            r.assignPath(source, [1, "n"], 8, ctx)
            r.assignPath(source, [], [], ctx)
            const rest = []
            for await (const item of cursor) rest.push(item)
            assert.equal(rest.length, 3)
            assert.deepEqual(r.export(rest[0], [], ctx), { n: 1 })
            assert.equal(r.lookupPath(rest[1], [], ctx), undefined)
            r.assignPath(rest[0], ["n"], 7, ctx)
            assert.deepEqual(r.export(rest[2], [], ctx), { n: 1 })
            pending.reject(new Error("payload"))
            assert(r.isPoisonError(await r.lookupPath(first, [], ctx)))
            assert((await cursor.return()).done)
        })
    }

    for (const reject of [false, true]) it(`preserves an issued pull after close: reject=${reject}`, async () => {
        const ctx = context(), pending = Promise.withResolvers()
        const cause = r.validationError("source", ctx, r.ERROR_KIND.OperationInputFailed)
        const source = new r.Chain(pending.promise, ctx)
        const cursor = r.iterate(source, [], ctx), issued = cursor.next()
        await cursor.return().then(step => assert(step.done))
        assert((await cursor.next()).done)
        if (reject) {
            pending.reject(cause)
            await assert.rejects(issued, error => error === cause)
        } else {
            pending.resolve([2])
            assert.equal(payload(await issued, ctx), 2)
        }
    })

    it("closes an unused pending selection before its path is consumed", async () => {
        const ctx = context(), source = Promise.withResolvers()
        const cursor = r.iterate(new r.Chain(source.promise, ctx), ["a"], ctx)
        assert((await cursor.return()).done)
        source.resolve({ a: [1] })
        await new Promise(resolve => setImmediate(resolve))
        assert((await cursor.next()).done)
        assert.equal(ctx.execution.fatalError, null)
    })

    it("rejects a pending pull and subsequent iterator calls with the execution fatal", async () => {
        const ctx = context()
        const cursor = r.iterate(new r.Chain(new Promise(() => {}), ctx), [], ctx)
        const pending = cursor.next()
        assert.throws(() => r.failExecution(ctx, new Error("fatal")), r.isFatalError)
        for (const step of [pending, cursor.return(), cursor.next()])
            await assert.rejects(step, error => error === ctx.execution.fatalError)
    })

    it("reads a sparse ArrayView through the same captured placements", async () => {
        const ctx = context(), source = new r.Chain([], ctx)
        r.run(source, [], "push", ["a", "b", "c"], ctx, { mutationScopeDepth: 0 })
        const slice = new r.Chain(r.run(source, [], "slice", [1], ctx, {}), ctx)
        r.deletePath(slice, [0], ctx)
        const cursor = r.iterate(slice, [], ctx)
        r.assignPath(slice, [1], "later", ctx)
        assert.equal(payload(await cursor.next(), ctx), undefined)
        assert.equal(payload(await cursor.next(), ctx), "c")
        assert((await cursor.next()).done)
    })

    it("separates a failed whole-Array version from an earlier captured view", async () => {
        const ctx = context(), pending = Promise.withResolvers()
        const source = new r.Chain({ items: [2, 1], tag: 0 }, ctx, r.CHAIN_MODE.Complete)
        const earlier = r.iterate(source, ["items"], ctx)
        const effect = r.run(source, ["items"], "splice", [0, pending.promise], ctx, { mutationScopeDepth: 0 })
        const after = r.iterate(source, ["items"], ctx)
        const request = after.next()
        r.assignPath(source, ["tag"], 8, ctx)
        const repair = r.repairPath(source, [], ctx)
        assert.equal(payload(await earlier.next(), ctx), 2)
        pending.reject(new Error("count"))
        const failure = await effect
        await assert.rejects(request, error => error === failure)
        assert((await after.next()).done)
        await repair
        assert.equal(r.lookupPath(source, ["tag"], ctx), 0)
        assert.equal(payload(await earlier.next(), ctx), 1)
    })

    it("transfers inert external data and preserves the failure at its actual use", async () => {
        const ctx = context(), resource = r.externalState({})
        const source = new r.Chain([resource], ctx)
        const cursor = r.iterate(source, [], ctx)
        new r.ContextChain({ resource }, ctx, { resource: {} })
        const item = await cursor.next()
        assert.equal(item.done, false)
        assert.equal(payload(item, ctx).kind, r.ERROR_KIND.ExternalLocationConflict)
    })

    it("rejects structural or source failure, and delivers stored poison as an item", async () => {
        const ctx = context(), failure = r.validationError("input", ctx, r.ERROR_KIND.OperationInputFailed)
        for (const value of [failure, 4]) {
            const cursor = r.iterate(new r.Chain(value, ctx), [], ctx)
            await assert.rejects(cursor.next(), error => value === failure ? error === failure : error.kind === r.ERROR_KIND.NotIterable)
            assert((await cursor.next()).done)
        }
        const source = new r.Chain([failure, {}], ctx)
        const status = r.run(source, [1], "missing", [], ctx, { mutationScopeDepth: 1 })
        const cursor = r.iterate(source, [], ctx)
        assert.equal(payload(await cursor.next(), ctx), failure)
        await assert.rejects(cursor.next(), error => error === status)
        assert((await cursor.next()).done)
    })
})
