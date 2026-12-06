import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import * as r from "../src/index.js"

const tick = () => new Promise(setImmediate)

describe("Array membership history", () => {
    it("preserves whole-array failure through reversal while a point and the exact cause depend on capacity", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const overflow of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "reversed membership" }
            const wrap = value => new r.Chain(value, ctx, mode)
            const cause = r.createPoisonError("prefix", ctx), tail = Promise.withResolvers()
            const source = wrap(r.run(wrap([cause, 7]), [], "concat", [tail.promise], ctx, {}))
            const result = wrap(r.run(source, [], "reverse", [], ctx, {}))
            const point = r.hasError(result, [0], ctx), exact = r.getErrors(result, [], ctx)
            assert.equal(r.hasError(result, [], ctx), true)
            const joined = wrap(r.run(result, [], "join", [], ctx, {}))
            assert.equal(r.hasError(joined, [], ctx), true)
            const pending = Symbol("pending")
            assert.equal(await Promise.race([point, tick().then(() => pending)]), pending)
            assert.equal(await Promise.race([exact, tick().then(() => pending)]), pending)
            tail.resolve(overflow ? new Array(0xffffffff) : [])
            assert.equal(await point, overflow)
            if (overflow) assert.equal((await exact).kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(await exact, cause)
        }
    })

    it("publishes Sequential splice failure when a zero deletion preserves an Error before its start arrives", async () => {
        for (const removed of [false, true]) for (const failedStart of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "splice membership" }
            const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
            const cause = r.createPoisonError("old", ctx), failure = r.createPoisonError("start", ctx)
            const start = Promise.withResolvers(), count = Promise.withResolvers()
            const result = wrap(r.run(wrap([cause, 7]), [], "splice", [start.promise, count.promise, 0], ctx, {}))
            const exact = r.getErrors(result, [], ctx), status = r.hasError(result, [], ctx)
            const pending = Symbol("pending"), checkpoint = value => Promise.race([value, tick().then(() => pending)])
            assert.equal(await checkpoint(status), pending)
            count.resolve(removed ? 1 : 0)
            assert.equal(await checkpoint(status), removed ? pending : true)
            assert.equal(await checkpoint(exact), pending)
            start.resolve(failedStart ? failure : 0)
            assert.equal(await status, failedStart || !removed)
            assert.equal(await exact, failedStart ? failure : removed ? null : cause)
        }
    })

    it("forwards a whole insertion's failure into a numeric consumer while its source width and start are both open", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        for (const method of ["splice", "toSpliced"]) for (const overflow of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "open insertion membership" }
            const wrap = value => new r.Chain(value, ctx, mode), call = (a, name, args) => wrap(r.run(a, [], name, args, ctx, {}))
            const cause = r.createPoisonError("prefix", ctx), suffix = Promise.withResolvers(), start = Promise.withResolvers()
            const open = call(wrap([cause, 7]), "concat", [suffix.promise])
            const inserted = call(open, method, [start.promise, 0, 0])
            const result = call(wrap([7]), "at", [r.lookupPath(inserted, [], ctx)])
            const exact = r.getErrors(result, [], ctx)
            const pending = Symbol("pending")
            assert.equal(await Promise.race([r.hasError(result, [], ctx), tick().then(() => pending)]), true)
            assert.equal(await Promise.race([exact, tick().then(() => pending)]), pending)
            start.resolve(1)
            suffix.resolve(overflow ? new Array(0xffffffff) : [])
            if (overflow) assert.equal((await exact).kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(await exact, cause)
        }
    })

    for (const flagged of [false, true]) {
        it(`collects the whole inherited membership before completing: flag=${flagged}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "inherited membership" }
            const a = new r.Chain(["A"], ctx, r.CHAIN_MODE.Unordered)
            if (flagged) r.assignPath(a, [0, "v"], "write", ctx)
            const marker = r.validationError("marker", ctx, r.ERROR_KIND.OperationInputFailed)
            r.appendMissingOutput(a, marker, ctx)
            const expected = await r.getErrors(a, [], ctx)
            const start = Promise.withResolvers(), payload = Promise.withResolvers()
            const b = new r.Chain(r.run(a, [], "toSpliced", [start.promise, 0, payload.promise], ctx, {}), ctx, r.CHAIN_MODE.Unordered)
            assert.equal(r.hasError(b, [], ctx), true)
            const early = r.getErrors(b, [], ctx)
            payload.resolve("X")
            const causes = error => new Set(error?.errors ?? [error])
            assert.deepEqual(causes(await early), causes(expected))
            start.resolve(2)
            assert.deepEqual(causes(await r.getErrors(b, [], ctx)), causes(expected))
            assert.deepEqual(causes(await r.export(b, [], ctx)), causes(expected))
        })
    }

    it("answers healthy Unordered insertion histories before their positions", async () => {
        const ctx = { execution: new r.Execution(), errorContext: "healthy membership" }
        const a = new r.Chain(["A"], ctx, r.CHAIN_MODE.Unordered), starts = [], results = []
        const error = r.validationError("start", ctx, r.ERROR_KIND.OperationInputFailed)
        for (let i = 0; i < 80; i++) {
            const start = Promise.withResolvers()
            starts.push(start)
            results.push(r.run(a, [], "splice", [start.promise, 0, i], ctx, { mutationScopeDepth: 0 }))
            assert.equal(r.hasError(a, [], ctx), false)
            assert.equal(r.getErrors(a, [], ctx), null)
        }
        for (const start of starts) start.resolve(error)
        for (const result of results) assert.equal(await result, error, "direct mutation completion still reports the failed start")
        assert.equal(r.hasError(a, [], ctx), false)
        assert.deepEqual(await r.export(a, [], ctx), ["A", ...Array.from({ length: 80 }, (_, i) => i)])
    })

    for (const poisoned of [false, true]) for (const existing of [false, true]) {
        it(`waits only for an unknown member: old=${existing}/poison=${poisoned}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "pending membership" }
            const payload = Promise.withResolvers(), start = Promise.withResolvers()
            const a = new r.Chain([existing ? payload.promise : "A"], ctx, r.CHAIN_MODE.Unordered)
            r.run(a, [], "splice", [start.promise, 0, existing ? "X" : payload.promise], ctx, { mutationScopeDepth: 0 })
            let answer
            const read = Promise.resolve(r.hasError(a, [], ctx)).then(value => answer = value)
            await tick()
            assert.equal(answer, undefined)
            payload.resolve(poisoned ? r.validationError("payload", ctx, r.ERROR_KIND.OperationInputFailed) : { healthy: true })
            await tick()
            assert.equal(answer, poisoned)
            start.resolve(0)
            await read
        })
    }

    for (const mode of [r.CHAIN_MODE.Complete, r.CHAIN_MODE.Sequential]) {
        it(`keeps a start that can introduce failure pending: ${mode}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "start can fail" }
            const start = Promise.withResolvers(), a = new r.Chain(["A"], ctx, mode)
            r.run(a, [], "splice", [start.promise, 0, "X"], ctx, { mutationScopeDepth: 0 })
            let answer
            const read = Promise.resolve(r.hasError(a, [], ctx)).then(value => answer = value)
            await tick()
            assert.equal(answer, undefined)
            start.resolve(r.validationError("start", ctx, r.ERROR_KIND.OperationInputFailed))
            await read
            assert.equal(answer, true)
        })
    }

    it("keeps a count that can introduce failure pending", async () => {
        const ctx = { execution: new r.Execution(), errorContext: "count can fail" }
        const count = Promise.withResolvers(), a = new r.Chain(["A", "B"], ctx, r.CHAIN_MODE.Unordered)
        r.run(a, [], "splice", [1, count.promise, "X"], ctx, { mutationScopeDepth: 0 })
        let answer
        const read = Promise.resolve(r.hasError(a, [], ctx)).then(value => answer = value)
        await tick()
        assert.equal(answer, undefined)
        count.resolve(r.validationError("count", ctx, r.ERROR_KIND.OperationInputFailed))
        await read
        assert.equal(answer, true)
    })

    for (const length of [0, 0xffffffff]) {
        it(`waits for a possible capacity failure, then releases the unused position: ${length}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "capacity membership" }
            const width = Promise.withResolvers(), start = Promise.withResolvers()
            const input = new r.Chain(new Array(0xffffffff), ctx, r.CHAIN_MODE.Unordered)
            const a = new r.Chain(r.run(input, [], "slice", [0, width.promise], ctx, {}), ctx, r.CHAIN_MODE.Unordered)
            r.run(a, [], "splice", [start.promise, 0, "X"], ctx, { mutationScopeDepth: 0 })
            let answer
            const read = Promise.resolve(r.hasError(a, [], ctx)).then(value => answer = value)
            await tick()
            assert.equal(answer, undefined)
            width.resolve(length)
            await tick()
            assert.equal(answer, length > 0)
            start.resolve(0)
            await read
        })
    }

    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
        it(`keeps early Error readers current as restricted rear edges move: ${mode}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "rear membership" }
            const wrap = value => new r.Chain(value, ctx, mode)
            const call = (a, name, args) => r.run(a, [], name, args, ctx, {})
            const left = Promise.withResolvers(), right = Promise.withResolvers()
            const error = r.validationError("tail", ctx, r.ERROR_KIND.OperationInputFailed)
            const a = wrap(call(wrap(["A"]), "concat", [
                call(wrap(["B", "C"]), "slice", [0, left.promise]),
                call(wrap(["D", "E"]), "slice", [0, right.promise]), [error],
            ]))
            const reads = []
            for (const start of [-5, -3, -1, 0, 1, 3]) for (const end of [-3, -1, 2, 4, 6, undefined]) {
                const crop = wrap(call(a, "slice", [start, end]))
                const record = { crop, start, end }
                record.result = Promise.resolve(r.hasError(crop, [], ctx)).then(value => record.value = value)
                reads.push(record)
            }
            left.resolve(2)
            await tick()
            for (const read of reads) {
                const late = r.hasError(read.crop, [], ctx)
                if (late === true) assert.equal(read.value, true, `${read.start}/${read.end}`)
            }
            right.resolve(1)
            await Promise.all(reads.map(read => read.result))
            const native = ["A", "B", "C", "D", error]
            for (const read of reads)
                assert.equal(read.value, native.slice(read.start, read.end).includes(error), `${read.start}/${read.end}`)
        })

        it(`a restricted splice still waits for which contribution it contains: ${mode}`, async () => {
            for (const selected of [0, 1]) {
                const ctx = { execution: new r.Execution(), errorContext: "restricted splice" }
                const start = Promise.withResolvers(), error = r.validationError("inserted", ctx, r.ERROR_KIND.OperationInputFailed)
                const a = new r.Chain(["A"], ctx, mode)
                r.run(a, [], "splice", [start.promise, 0, error], ctx, { mutationScopeDepth: 0 })
                const crop = new r.Chain(r.run(a, [], "slice", [0, 1], ctx, {}), ctx, mode)
                let answer
                const pending = Promise.resolve(r.hasError(crop, [], ctx)).then(value => answer = value)
                await tick()
                assert.equal(answer, undefined)
                start.resolve(selected)
                await pending
                assert.equal(answer, selected === 0)
            }
        })
    }

    it("bounds shared query work across replacement and insertion histories", function () {
        this.timeout(45000)
        const args = [...process.execArgv, "--unhandled-rejections=strict", "test/fixtures/array-membership-history.mjs"]
        const options = { encoding: "utf8", timeout: 40000, stdio: "pipe" }
        assert.throws(() => execFileSync(process.execPath, [...args, "--without-counters"], options),
            error => error.status === 1 && error.stderr.includes("Array membership history counters"))
        assert.match(execFileSync(process.execPath, args, options), /Bounded membership histories verified: 34 paired cases/)
    })
})
