import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import * as r from "cascada-chain-resolution"

describe("Array sort failure boundaries", function () {
    this.timeout(15000)
    it("publishes a failed nested default key and allows repair before exact collection", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ["sort!", "sort", "toSorted"]) {
            const ctx = { execution: new r.Execution(), errorContext: "nested default key" }
            const wrap = value => new r.Chain(value, ctx, mode), tail = Promise.withResolvers()
            const late = r.validationError("late key", ctx, r.ERROR_KIND.OperationInputFailed)
            const source = wrap([[Symbol("bad key"), tail.promise], 4]), mutating = method === "sort!"
            const result = wrap(r.run(source, [], mutating ? "sort" : method, [], ctx, mutating ? { mutationScopeDepth: 0 } : {}))
            const exact = r.getErrors(result, [], ctx), owner = mutating ? source : result
            const progress = Promise.resolve(r.isPoisoned(owner, [], ctx)).then(async failed => {
                assert.equal(failed, true)
                if (mutating) {
                    await r.repairPath(source, [], ctx)
                    await r.assignPath(source, [0], "replacement", ctx)
                }
                tail.resolve(late)
            })
            const pending = Symbol("pending")
            assert.notEqual(await Promise.race([progress, new Promise(resolve => setImmediate(resolve, pending))]), pending, method)
            const failure = await exact
            assert.equal(failure.errors.length, 2)
            assert(failure.errors.includes(late))
            assert(failure.errors.some(e => e.kind === r.ERROR_KIND.ScalarConversionFailed))
            if (mutating) assert.deepEqual(await r.export(source, [], ctx), ["replacement", 4])
        }
    })

    it("keeps nested Symbols usable when sorting needs no default key", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const custom of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "unused default key" }
            const wrap = value => new r.Chain(value, ctx, mode), key = Symbol("payload"), tail = Promise.withResolvers()
            const input = [[key, tail.promise]]
            if (custom) input.push(4)
            let calls = 0
            const result = wrap(r.run(wrap(input), [], "sort", custom ? [() => { calls++; return 0 }] : [], ctx, {}))
            tail.resolve(7)
            assert.equal(await r.hasError(result, [], ctx), false)
            assert.deepEqual(await r.export(result, [], ctx), custom ? [[key, 7], 4] : [[key, 7]])
            assert.equal(calls, Number(custom))
        }
    })

    it("publishes certain copying-sort failure before the last diagnostic arrives", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ["sort", "toSorted"]) {
            const ctx = { execution: new r.Execution(), errorContext: "sort certainty" }
            const pending = Promise.withResolvers(), wrap = value => new r.Chain(value, ctx, mode)
            const source = wrap([Symbol("key"), 1, pending.promise])
            const result = wrap(r.run(source, [], method, [], ctx, {}))
            const late = r.validationError("last input", ctx, r.ERROR_KIND.OperationInputFailed)
            let root, exact
            Promise.resolve(r.isPoisoned(result, [], ctx)).then(value => { root = value })
            const report = Promise.resolve(r.getErrors(result, [], ctx)).then(value => { exact = value })
            await new Promise(setImmediate)
            assert.equal(root, true)
            assert.equal(exact, undefined)
            pending.resolve(late)
            await report
            assert(exact.errors.includes(late))
            assert(exact.errors.some(e => e.kind === r.ERROR_KIND.ScalarConversionFailed))
        }
    })

    it("publishes a nested sort failure only at the scope that owns it", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) {
            const ctx = { execution: new r.Execution(), errorContext: "nested sort scope" }
            const receiver = Promise.withResolvers(), payload = Promise.withResolvers()
            const source = new r.Chain({ items: receiver.promise, other: "untouched" }, ctx, mode)
            const sorting = r.run(source, ["items"], "sort", [], ctx, { mutationScopeDepth: 0 })
            const query = () => Promise.all([r.isPoisoned(source, [], ctx), r.isPoisoned(source, ["items"], ctx),
                r.hasError(source, ["other"], ctx), r.hasError(source, [], ctx)])
            let historical
            const early = query().then(status => { historical = status })
            receiver.resolve([Symbol("key"), 1, payload.promise])
            await new Promise(setImmediate)
            const outer = mode === r.CHAIN_MODE.Complete
            assert.deepEqual(historical, [outer, true, outer, true])
            payload.resolve(2)
            assert.equal((await sorting).kind, r.ERROR_KIND.ScalarConversionFailed)
            await early
            assert.deepEqual(await query(), historical)
            await r.repairPath(source, outer ? [] : ["items"], ctx)
            assert.equal(await r.lookupPath(source, ["other"], ctx), "untouched")
            assert.equal(await r.isPoisoned(source, ["items"], ctx), false)
        }
    })

    it("preserves a sort's certain failure across early and late receiver reads", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const point of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "forwarded sort proof" }
            const tail = Promise.withResolvers(), wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
            const open = wrap(r.run(wrap([Symbol("key"), 1]), [], "concat", [tail.promise], ctx, {}))
            const gate = Promise.withResolvers(), sorted = wrap(r.run(wrap(gate.promise), [], "toSorted", [], ctx, {}))
            const first = r.isPoisoned(sorted, [], ctx)
            const receiver = r.capturePath(sorted, point ? [0] : [], ctx, mode)
            const result = point ? receiver : wrap(r.run(receiver, [], "fill", ["clean"], ctx, {}))
            gate.resolve(r.lookupPath(open, [], ctx))
            await new Promise(setImmediate)
            let failed
            Promise.resolve(r.isPoisoned(result, [], ctx)).then(value => { failed = value })
            await new Promise(setImmediate)
            assert.equal(failed, true)
            assert.equal(await first, true)
            tail.resolve([])
            assert.equal((await r.getErrors(result, [], ctx)).kind, r.ERROR_KIND.ScalarConversionFailed)
        }
    })

    it("carries a push-only prefix through nested permutations without assigning it an output position", async () => {
        for (const mutating of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: "sort membership" }
            const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Complete)
            const source = wrap({ items: [{ mark: 0 }] }), gate = Promise.withResolvers()
            const error = r.validationError("retained child", ctx, r.ERROR_KIND.OperationInputFailed)
            r.poisonPath(source, ["items", 0, "mark"], error, ctx)
            let child
            const entry = r.enter(source, ["items"], ctx, { maximumCount: 1, mayPoisonScope: false, mayEmitMissingOutput: true },
                ref => { child = ref; return gate.promise })
            const initial = r.run(source, ["items"], "sort", [], ctx, mutating ? { mutationScopeDepth: 1 } : {})
            const first = mutating ? r.capturePath(source, ["items"], ctx) : wrap(initial)
            const sorted = wrap(r.run(first, [], "toSorted", [], ctx, {}))
            const joined = wrap(r.run(sorted, [], "concat", [["z"]], ctx, {}))
            const overwritten = wrap(r.run(joined, [], "fill", ["clean"], ctx, {}))
            let member, position, removed
            const read = (owner, path, save) => Promise.resolve(r.hasError(owner, path, ctx)).then(save)
            const reads = [read(joined, [], v => { member = v }), read(joined, [0], v => { position = v }),
                read(overwritten, [], v => { removed = v })]
            await new Promise(setImmediate)
            assert.equal(member, true)
            assert.equal(position, undefined)
            assert.equal(removed, undefined)
            r.run(child, [], "push", ["!"], ctx, { mutationScopeDepth: 0 })
            gate.resolve()
            await entry
            await initial
            await Promise.all(reads)
            assert.equal(position, false)
            assert.equal(removed, false)
            assert.equal(await r.getErrors(joined, [], ctx), error)
        }
    })

    it("keeps a sorted child's membership evidence relative to the child", async () => {
        const ctx = { execution: new r.Execution(), errorContext: "parent range" }
        const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Complete)
        const tail = Promise.withResolvers(), source = wrap(["safe", [{ flag: 0 }]])
        const cause = r.validationError("child marker", ctx, r.ERROR_KIND.OperationInputFailed)
        r.poisonPath(source, [1, 0, "flag"], cause, ctx)
        const gate = r.enter(source, [1], ctx, { maximumCount: 1, mayPoisonScope: false }, () => tail.promise)
        const sorting = r.run(source, [1], "sort", [], ctx, { mutationScopeDepth: 0 })
        const cleared = wrap(r.run(source, [], "fill", ["clear", 1], ctx, {}))
        const observed = []
        const checks = [r.hasError(source, [], ctx), r.hasError(source, [0], ctx), r.hasError(cleared, [], ctx)]
            .map((result, i) => Promise.resolve(result).then(value => { observed[i] = value }))
        await new Promise(setImmediate)
        assert.deepEqual(observed, [true])
        tail.resolve()
        await Promise.all([gate, sorting, ...checks])
        assert.deepEqual(observed, [true, false, false])
        assert.equal(await r.getErrors(source, [], ctx), cause)
    })

    for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ["sort", "toSorted"])
        for (const two of [false, true]) it(`publishes a pending singleton before value preparation: ${mode}, ${method}, two=${two}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "singleton transfer" }
            const payload = Promise.withResolvers(), comparator = Promise.withResolvers()
            const source = new r.Chain([payload.promise, two ? 1 : undefined, ,], ctx, mode)
            const result = new r.Chain(r.run(source, [], method, [comparator.promise], ctx, {}), ctx, mode)
            const cursor = r.iterate(result, [], ctx, { bindingMode: r.CHAIN_MODE.Sequential })
            let item, suffix, itemReady = false, suffixReady = false
            const step = cursor.next().then(value => { item = value; itemReady = true })
            Promise.resolve(r.lookupPath(result, [1], ctx)).then(value => { suffix = value; suffixReady = true })
            await new Promise(setImmediate)
            assert.equal(itemReady, !two)
            assert.equal(suffixReady, !two)
            if (!two) { assert.equal(item.done, false); assert.equal(suffix, undefined) }
            assert.equal((await cursor.return()).done, true)
            assert.equal((await cursor.next()).done, true)
            payload.resolve(3)
            comparator.resolve((a, b) => a - b)
            await step
            const expected = method === "toSorted" ? (two ? [1, 3, undefined] : [3, undefined, undefined]) :
                (two ? [1, 3, ,] : [3, undefined, ,])
            assert.deepEqual(await r.export(result, [], ctx), expected)
            assert.equal(ctx.execution.fatalError, null)
        })

    it("collects sort diagnostics from the version captured before repair", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) {
            const ctx = { execution: new r.Execution(), errorContext: "historical sort" }
            const e = r.validationError("before", ctx, r.ERROR_KIND.OperationInputFailed)
            const later = r.validationError("after", ctx, r.ERROR_KIND.OperationInputFailed)
            const cmp = Promise.withResolvers(), a = new r.Chain([e, { x: 1 }], ctx, mode)
            const sorting = r.run(a, [], "sort", [cmp.promise], ctx, { mutationScopeDepth: 0 })
            await r.repairPath(a, [], ctx)
            await r.assignPath(a, [1, "x"], later, ctx)
            cmp.resolve(() => 0)
            assert.equal(await sorting, e)
            assert.equal(await r.lookupPath(a, [1, "x"], ctx), later)
        }
    })

    it("counts only inspected candidates and preserves stable ties between repeated placements", async () => {
        const ctx = { execution: new r.Execution(), errorContext: "sort candidates" }
        const cause = new Error("unread"), nested = Promise.withResolvers()
        let active = false
        const source = new r.Chain(r.import(new Proxy([1, { x: nested.promise }], {
            getOwnPropertyDescriptor(target, key) {
                if (active && key === "0") throw cause
                return Reflect.getOwnPropertyDescriptor(target, key)
            },
        }), ctx), ctx)
        active = true
        for (const comparator of [() => 0, Promise.resolve(() => 0), 42])
            assert.equal((await r.run(source, [], "toSorted", [comparator], ctx, {})).cause, cause)
        const first = [1], second = [1], a = new r.Chain([first, second, first], ctx)
        const result = new r.Chain(r.run(a, [], "toSorted", [], ctx, {}), ctx)
        for (let i = 0; i < 3; i++) assert.equal(await r.lookupPath(result, [i], ctx), r.lookupPath(a, [i], ctx))
    })
    it("captures a sole possible comparison input across repair until the second value decides demand", async () => {
        for (const second of [undefined, 2]) {
            const ctx = { execution: new r.Execution(), errorContext: "conditional sort" }
            const unread = new Error("unread"), old = r.validationError("old", ctx, r.ERROR_KIND.OperationInputFailed)
            const p = Promise.withResolvers()
            let armed = false
            const raw = new Proxy([0, { x: old }, p.promise], {
                getOwnPropertyDescriptor(target, key) {
                    if (armed && key === "0") throw unread
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            })
            const a = new r.Chain(raw, ctx)
            armed = true
            const result = r.run(a, [], "sort", [() => assert.fail("known failed sort")], ctx, { mutationScopeDepth: 0 })
            await r.repairPath(a, [], ctx)
            armed = false
            await r.assignPath(a, [1, "x"], 10, ctx)
            p.resolve(second)
            const failure = await result
            const causes = (failure.errors ?? [failure]).map(e => e === old ? e : e.cause)
            assert.deepEqual(new Set(causes), new Set(second === undefined ? [unread] : [unread, old]))
        }
    })
    for (const method of ["sort", "toSorted"]) for (const pending of [false, true]) {
        for (const outcome of ["throw", "return Error", "return poison", "invalid", "Promise"]) {
            it(`${method} keeps explicit comparator failure recoverable: ${outcome}, pending=${pending}`, async () => {
                const reports = [], execution = new r.Execution(error => reports.push(error))
                const initialization = { execution, errorContext: "initialization" }
                const ctx = { execution, errorContext: "comparison" }
                const signal = pending ? Promise.withResolvers() : undefined
                const original = [pending ? signal.promise : 2, 1]
                const chain = new r.Chain(r.import(original, initialization), initialization)
                const cause = new Error("comparator failed")
                const poison = r.createPoisonError(cause, initialization, r.ERROR_KIND.InvocationFailed)
                const comparator = () => {
                    if (outcome === "throw") throw cause
                    if (outcome === "return Error") return cause
                    if (outcome === "return poison") return poison
                    if (outcome === "Promise") return Promise.resolve(0)
                    return "invalid"
                }
                const result = r.run(chain, [], method, [comparator], ctx,
                    method === "sort" ? { mutationScopeDepth: 0 } : {})
                if (pending) {
                    assert(result instanceof Promise)
                    signal.resolve(2)
                }
                const failure = await result
                assert(r.isPoisonError(failure))
                if (outcome === "return poison") assert.equal(failure, poison)
                else {
                    assert.equal(failure.errorContext, ctx.errorContext)
                    assert.equal(failure.kind, outcome === "throw"
                        ? r.ERROR_KIND.ControlledCallbackFailed : r.ERROR_KIND.InvalidCallbackResult)
                    if (outcome === "throw") assert.equal(failure.cause, cause)
                }
                assert.equal(execution.fatalError, null)
                assert.deepEqual(reports, [])
                assert.equal(original[0], pending ? signal.promise : 2)
                assert.equal(original[1], 1)
                if (method === "sort") assert.equal(r.lookupPath(chain, [], ctx), failure)
                else assert.deepEqual(r.export(chain, [], ctx), [2, 1])
                assert.equal(r.import(3, ctx), 3)
            })
        }
    }

    it("keeps internal comparator and thenability defects fatal before and after suspension", () => {
        // Inject defects into trusted helpers, leaving all public calls, host
        // values, primordials, and runtime integration facts intact.
        const sourceRoot = new URL("../src/", import.meta.url).href
        const script = `
            import assert from "node:assert/strict"
            import { registerHooks } from "node:module"
            const root = ${JSON.stringify(sourceRoot)}
            let armed, checkingResult = false
            globalThis.sortBoundaryFault = site => {
                if (!armed || armed.site !== site || site === "pending" && !checkingResult) return
                const cause = armed.cause
                armed = undefined
                throw cause
            }
            registerHooks({ load(url, context, next) {
                const result = next(url, context)
                let source = String(result.source)
                const markers = url === root + "array-methods.js" ? [
                    ["function comparePreparedKeys(left, right) {", "default"],
                    ["function compareExported(comparator, left, right, operationContext) {", "custom"],
                ] : url === root + "thenable-subscription.js" ? [
                    ["function mayBeThenable(value, operationContext) {", "pending"],
                ] : []
                for (const [marker, site] of markers) {
                    assert(source.includes(marker), "Sort fault anchor needs updating")
                    source = source.replace(marker, marker + ' globalThis.sortBoundaryFault("' + site + '");')
                }
                return markers.length ? { ...result, source } : result
            } })
            const r = await import(root + "index.js")
            for (const method of ["sort", "toSorted"])
            for (const pending of [false, true])
            for (const site of ["default", "custom", "pending"])
            for (const poison of [false, true]) {
                const label = [method, pending, site, poison].join(" ")
                const reports = [], execution = new r.Execution(error => reports.push(error))
                const initialization = { execution, errorContext: "initialization" }
                const ctx = { execution, errorContext: label }
                const signal = pending ? Promise.withResolvers() : undefined
                const original = [pending ? signal.promise : 2, 1]
                const chain = new r.Chain(r.import(original, initialization), initialization)
                const sibling = r.import(new Promise(() => {}), initialization)
                    .then(value => ({ value }), error => ({ error }))
                const cause = poison ? r.createPoisonError(new Error("internal defect"),
                    initialization, r.ERROR_KIND.InvocationFailed) : new Error("internal defect")
                checkingResult = false
                armed = { site, cause }
                const comparator = () => { checkingResult = true; return 0 }
                let result, synchronousFailure
                try {
                    result = r.run(chain, [], method, site === "default" ? [] : [comparator], ctx,
                        method === "sort" ? { mutationScopeDepth: 0 } : {})
                } catch (error) { synchronousFailure = error }
                const outcome = Promise.resolve(result).then(value => ({ value }), error => ({ error }))
                if (pending) {
                    assert(result instanceof Promise, label)
                    signal.resolve(2)
                }
                const observed = await outcome
                const fatal = execution.fatalError
                assert(r.isFatalError(fatal), label)
                assert.equal(fatal.cause, cause, label)
                assert.equal(fatal.errorContext, ctx.errorContext, label)
                assert.equal(pending ? observed.error : synchronousFailure, fatal, label)
                assert.equal((await sibling).error, fatal, label)
                assert.deepEqual(reports, [fatal], label)
                assert.equal(original[0], pending ? signal.promise : 2, label)
                assert.equal(original[1], 1, label)
                assert.throws(() => r.assignPath(chain, [0], 3, ctx), error => error === fatal, label)
                armed = undefined
            }
        `
        const child = spawnSync(process.execPath,
            ["--unhandled-rejections=strict", "--input-type=module", "-e", script],
            { encoding: "utf8", timeout: 10000 })
        assert.equal(child.status, 0, child.stdout + child.stderr)
    })
})
