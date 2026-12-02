import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import * as r from "cascada-chain-resolution"

describe("Array sort failure boundaries", function () {
    this.timeout(15000)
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
