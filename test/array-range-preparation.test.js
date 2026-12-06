import assert from "node:assert/strict"
import * as r from "../src/index.js"
import { OrderedThenable, ready, rejected } from "./ordered-thenable.js"
import { verifyRefCounts } from "./verify-refcounts.js"

const context = () => ({ execution: new r.Execution(), errorContext: "range preparation" })
const turn = () => new Promise(setImmediate)
const poison = (message, ctx) => r.validationError(message, ctx, r.ERROR_KIND.OperationInputFailed)
const noopCases = [
    ["empty fill", "fill", [], p => [p, p, p]],
    ["empty copy", "copyWithin", [], p => [p, p, p]],
    ["zero fill end", "fill", [1, 2], p => [p, p, 0]],
    ["fill start at length", "fill", [1, 2], p => [p, Infinity, p]],
    ["zero copy end", "copyWithin", [1, 2], p => [p, 0, 0]],
    ["copy target at length", "copyWithin", [1, 2], p => [2, p, p]],
    ["copy start at length", "copyWithin", [1, 2], p => [p, 2, p]],
    ["self copy", "copyWithin", [1, 2], p => [0, 0, p]],
    ["normalized self copy", "copyWithin", [1, 2], p => [-1, 1, p]],
]

describe("Array range argument relevance", () => {
    const numericCases = [
        ["at", p => [p]], ["includes", p => [7, p]], ["indexOf", p => [7, p]], ["lastIndexOf", p => [7, p]],
        ["slice", p => [p]], ["splice", p => [p, 1]], ["toSpliced", p => [p, 1]],
        ["copyWithin", p => [0, p, 2]], ["fill", p => [5, p, 2]], ["flat", p => [p]],
    ]

    it("publishes a required index failure before its Array fits and skips the same index on an empty receiver", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        for (const required of [false, true]) for (const overflow of [false, true]) {
            const ctx = context(), tail = Promise.withResolvers(), cause = poison("index", ctx)
            const wrap = value => new r.Chain(value, ctx, mode)
            const index = wrap(r.run(wrap([cause]), [], "concat", [tail.promise], ctx, {}))
            const result = wrap(r.run(wrap(required ? [7] : []), [], "at", [r.lookupPath(index, [], ctx)], ctx, {}))
            const exact = r.getErrors(result, [], ctx)
            const release = Promise.resolve(r.hasError(result, [], ctx)).then(status => {
                assert.equal(status, required)
                tail.resolve(overflow ? new Array(0xffffffff) : [])
            })
            const pending = Symbol("pending")
            assert.notEqual(await Promise.race([release, turn().then(() => pending)]), pending)
            if (required && overflow) assert.equal((await exact).kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(await exact, required ? cause : null)
        }
    })

    it("uses only surviving members to prove a structural Array's text or numeric conversion failed", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        for (const method of ["join", "at", "with", "indexOf"]) for (const survives of [false, true]) {
            const ctx = context(), end = Promise.withResolvers(), leaf = Promise.withResolvers()
            const wrap = value => new r.Chain(value, ctx, mode)
            const call = (a, m, args) => r.run(a, [], m, args, ctx, {})
            const input = wrap(call(wrap([leaf.promise, 2]), "fill", [0, survives ? 1 : 0, end.promise]))
            const value = r.lookupPath(input, [], ctx)
            const args = method === "indexOf" ? [7, value] : method === "with" ? [value, 42] : [value]
            const result = wrap(method === "join" ? call(input, method, []) : call(wrap([7]), method, args))
            const status = r.hasError(result, [], ctx), exact = r.getErrors(result, [], ctx)
            const pending = Symbol("pending")
            const checkpoint = () => Promise.race([status, turn().then(() => pending)])
            assert.equal(await checkpoint(), pending, method)
            leaf.resolve(Symbol("cannot convert"))
            assert.equal(await checkpoint(), survives ? true : pending, method)
            end.resolve(1)
            assert.equal(await status, survives, method)
            assert.equal((await exact)?.kind, survives ? r.ERROR_KIND.ScalarConversionFailed : undefined, method)
        }
    })

    it("attributes fallible nested inspection to the conversion branch that consumes it", async () => {
        for (const outcome of ["healthy", "oversized", "unreadable"]) {
            const ctx = context(), tail = Promise.withResolvers(), error = new Error("nested descriptor")
            const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
            let armed = false
            const nested = new Proxy([0], { getOwnPropertyDescriptor(target, key) {
                if (armed && key === "0") { armed = false; throw error }
                return Reflect.getOwnPropertyDescriptor(target, key)
            } })
            const arg = wrap(r.run(wrap([nested]), [], "concat", [tail.promise], ctx, {}))
            const index = r.lookupPath(arg, [], ctx), base = wrap([7])
            armed = true
            const result = wrap(r.run(base, [], "at", [index], ctx, {}))
            const status = r.hasError(result, [], ctx), exact = r.getErrors(result, [], ctx), pending = Symbol("pending")
            assert.equal(await Promise.race([status, turn().then(() => pending)]), pending)
            armed = outcome === "unreadable"
            tail.resolve(outcome === "oversized" ? new Array(0xffffffff) : [])
            assert.equal(await status, outcome !== "healthy")
            const failure = await exact
            if (outcome === "unreadable") assert.equal(failure.cause, error)
            else if (outcome === "oversized") assert.equal(failure.kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(await r.export(result, [], ctx), 7)
        }
    })

    it("lets the Boolean observer supply the remaining cause of a required numeric conversion", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const [method, args] of numericCases) {
            const ctx = context(), head = new OrderedThenable(), tail = Promise.withResolvers()
            const first = poison("first", ctx), last = poison("last", ctx), calls = []
            const input = new r.Chain(method === "flat" ? [[7], 8] : [7, 8, 9], ctx, mode)
            const result = new r.Chain(r.run(input, [], method, args([head, tail.promise]), ctx, {}), ctx, mode)
            const exact = r.getErrors(result, [], ctx)
            const host = new r.ContextChain({ sink: r.externalState({
                publish(answer) { calls.push(answer); tail.resolve(last) },
            }) }, ctx, { sink: {} })
            const sent = r.run(host, ["sink"], "publish", [r.hasError(result, [], ctx)], ctx, { mutationScopeDepth: 1 })
            await turn()
            assert.deepEqual(calls, [], method)
            head.resolve(first)
            await turn()
            assert.deepEqual(calls, [true], method)
            await sent
            assert.deepEqual(new Set((await exact).errors), new Set([first, last]), method)
        }
    })

    it("discharges a failed conversion when the receiver, comparisons or range make it irrelevant", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) {
            const ctx = context(), tail = Promise.withResolvers(), p = [poison("unused", ctx), tail.promise]
            const cases = [
                ["at", [], [p]], ["includes", [1], [7, p]], ["indexOf", [1], [7, p]], ["lastIndexOf", [1], [7, p]],
                ["flat", [1, 2], [p]], ["slice", [1, 2], [p, 0]], ["fill", [1, 2], [5, p, 0]],
                ["copyWithin", new Array(3), [0, p, 2]], ["splice", [1, 2], [p, 0]], ["toSpliced", [1, 2], [p, 0]],
            ]
            const answers = cases.map(([method, base, args]) => {
                const input = new r.Chain(base, ctx, mode)
                const result = new r.Chain(r.run(input, [], method, args, ctx, {}), ctx, mode)
                return r.hasError(result, [], ctx)
            })
            assert.deepEqual(await Promise.race([Promise.all(answers), turn()]), cases.map(() => false))
            tail.resolve(0)
        }
    })

    it("preserves marked receiver recovery and the original diagnosis after early failure", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const [method, args] of numericCases) {
            if (!["copyWithin", "fill", "splice"].includes(method)) continue
            const ctx = context(), tail = Promise.withResolvers(), first = poison("first", ctx), last = poison("last", ctx)
            const receiver = new r.Chain([7, 8, 9], ctx, mode)
            const direct = new r.Chain(r.run(receiver, [], method, args([first, tail.promise]), ctx, { mutationScopeDepth: 0 }), ctx, mode)
            const causes = [direct, receiver].map(chain => r.getErrors(chain, [], ctx))
            const answers = [direct, receiver].map(chain => r.hasError(chain, [], ctx))
            assert.deepEqual(await Promise.race([Promise.all(answers), turn()]), [true, true], method)
            assert.equal(await r.isPoisoned(receiver, [], ctx), mode === r.CHAIN_MODE.Complete, method)
            await r.repairPath(receiver, [], ctx)
            if (mode === r.CHAIN_MODE.Complete) assert.deepEqual(await r.export(receiver, [], ctx), [7, 8, 9], method)
            tail.resolve(last)
            for (const error of await Promise.all(causes))
                assert.deepEqual(new Set(error.errors), new Set([first, last]), method)
        }
    })

    it("collects both failed splice bounds after a streaming placement has proved failure", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
            const ctx = context(), a = Promise.withResolvers(), b = Promise.withResolvers()
            const errors = ["start", "late start", "count", "late count"].map(name => poison(name, ctx))
            const receiver = new r.Chain([1, 2, 3], ctx, mode)
            const direct = new r.Chain(r.run(receiver, [], "splice",
                [[errors[0], a.promise], [errors[2], b.promise], "inserted"], ctx, { mutationScopeDepth: 0 }), ctx, mode)
            const exact = r.getErrors(direct, [], ctx)
            assert.equal(await Promise.race([r.hasError(receiver, [0], ctx), turn()]), true)
            b.resolve(errors[3])
            const held = Symbol("held")
            assert.equal(await Promise.race([exact, turn().then(() => held)]), held)
            a.resolve(errors[1])
            assert.deepEqual(new Set((await exact).errors), new Set(errors))
            assert.deepEqual(new Set((await r.getErrors(receiver, [0], ctx)).errors), new Set(errors))
        }
    })

    it("keeps permanent flat markers distinguishable from flags while depth diagnostics are pending", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
            const ctx = context(), tail = Promise.withResolvers(), first = poison("depth", ctx), last = poison("tail", ctx)
            const source = new r.Chain([[7], 8, [9], 10], ctx, mode)
            const out = new r.Chain(r.run(source, [], "flat", [[first, tail.promise]], ctx, {}), ctx, mode)
            const queries = [0, 1, 2, 3].map(i => r.hasError(out, [i], ctx))
            const ordered = mode === r.CHAIN_MODE.Sequential
            assert.deepEqual(await Promise.race([Promise.all(queries), turn()]), [true, ordered, true, ordered])
            tail.resolve(last)
            for (const i of [0, 1, 2, 3]) await r.repairPath(out, [i], ctx)
            for (const i of [0, 2]) assert.deepEqual(new Set((await r.getErrors(out, [i], ctx)).errors), new Set([first, last]))
            assert.equal(await r.lookupPath(out, [1], ctx), 8)
            assert.equal(await r.lookupPath(out, [3], ctx), 10)
        }
    })

    it("narrows a pending deletion against its predecessor for every reader", async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) {
            const ctx = context(), first = Promise.withResolvers(), second = Promise.withResolvers()
            const a = new r.Chain([0, 1, 2, 3, 4, 5, 6], ctx, mode), mutation = { mutationScopeDepth: 0 }
            r.run(a, [], "splice", [first.promise, 3], ctx, mutation)
            r.run(a, [], "splice", [0, second.promise], ctx, mutation)
            const capture = r.capturePath(a, [], ctx, mode)
            const read = () => {
                const suffix = new r.Chain(r.run(capture, [], "slice", [4], ctx, {}), ctx, mode)
                return Promise.all([r.lookupPath(suffix, ["length"], ctx), r.run(capture, [], "at", [4], ctx, {}),
                    r.run(capture, [], "includes", ["absent", 4], ctx, {})])
            }
            const early = read(), held = Symbol("held")
            first.resolve(0)
            await turn()
            const fresh = read()
            for (const result of [early, fresh]) assert.deepEqual(await Promise.race([result, turn().then(() => held)]),
                mode === r.CHAIN_MODE.Complete ? held : [0, undefined, false])
            second.resolve(1)
            assert.deepEqual(await early, [0, undefined, false])
            assert.deepEqual(await r.export(a, [], ctx), [4, 5, 6])
        }
    })

    it("truncates slots with a pending read selection while preserving the older read", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const n of [0, 1]) {
            const ctx = context(), bound = Promise.withResolvers()
            const source = new r.Chain(["A", "B", "C"], ctx, mode)
            const a = new r.Chain(r.run(source, [], "copyWithin", [-1, bound.promise], ctx, {}), ctx, mode)
            const old = r.lookupPath(a, [2], ctx)
            r.assignPath(a, ["length"], n, ctx)
            assert.equal(await r.lookupPath(a, ["length"], ctx), n)
            assert.deepEqual(await r.export(a, [], ctx), ["A"].slice(0, n))
            bound.resolve(1)
            assert.equal(await old, "B")
        }
    })

    it("keeps the captured fill payload across a selected bound and an open source length", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
            const ctx = context(), tail = Promise.withResolvers(), start = Promise.withResolvers()
            const wrap = value => new r.Chain(value, ctx, mode), owner = wrap({ tag: "imported" })
            r.assignPath(owner, ["tag"], "captured", ctx)
            const open = wrap(r.run(wrap([0]), [], "concat", [tail.promise], ctx, {}))
            const filled = wrap(r.run(open, [], "fill", [r.lookupPath(owner, [], ctx), start.promise], ctx, {}))
            start.resolve(-1)
            await turn()
            r.assignPath(owner, ["tag"], "later", ctx)
            tail.resolve([1])
            assert.deepEqual(await r.export(filled, [], ctx), [0, { tag: "captured" }])
            assert.equal(r.lookupPath(owner, ["tag"], ctx), "later")
        }
    })

    it("preserves a Complete interval result while capacity or the relevance of a failed bound is pending", async () => {
        for (const method of ["fill", "copyWithin"]) for (const outcome of ["healthy", "empty", "failed"]) {
            const ctx = context(), tail = Promise.withResolvers(), cause = poison("bound", ctx)
            const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
            const owner = wrap({ tag: "initial" })
            r.assignPath(owner, ["tag"], "old", ctx)
            const prefix = wrap([r.lookupPath(owner, [], ctx), 1, 2, 3])
            const open = wrap(r.run(prefix, [], "concat", [tail.promise], ctx, {}))
            const complete = r.capturePath(open, [], ctx, r.CHAIN_MODE.Complete)
            const bounds = outcome === "healthy" ? method === "fill" ? [-1] : [-2, -1] : [4, cause]
            const direct = r.run(complete, [], method, method === "fill" ? ["X", ...bounds] : bounds, ctx, {})
            for (const holder of [prefix, open, complete]) r.deletePath(holder, [], ctx)
            r.assignPath(owner, ["tag"], "later", ctx)
            tail.resolve(outcome === "empty" ? [] : [4])
            if (outcome === "failed") assert.equal(await direct, cause)
            else {
                const expected = [{ tag: "old" }, 1, 2, 3]
                if (outcome === "healthy") { expected.push(4); expected[method](...(method === "fill" ? ["X", -1] : [-2, -1])) }
                assert.deepEqual(await r.export(wrap(await direct), [], ctx), expected)
            }
            assert.equal(r.lookupPath(owner, ["tag"], ctx), "later")
        }
    })

    it("keeps an issued pull across a Complete interval handoff and cursor close", async () => {
        for (const method of ["fill", "copyWithin"]) for (const [modeName, receiver] of Object.entries(r.CHAIN_MODE))
        for (const suffix of [[], [4]]) for (const delivery of ["ready", "sync", "native", "ordered"]) {
            const ctx = context(), cause = poison("bound", ctx)
            const scenario = `${method} into ${modeName}, ${delivery}, tail length ${suffix.length}`
            const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
            const owner = wrap({ tag: "initial" })
            r.assignPath(owner, ["tag"], "old", ctx)
            const prefix = wrap([r.lookupPath(owner, [], ctx), 1, 2, 3])
            const pending = delivery === "ordered" ? new OrderedThenable() :
                delivery === "native" ? Promise.withResolvers() : undefined
            const tail = pending ? pending.promise ?? pending : delivery === "sync" ? ready(suffix) : suffix
            const open = wrap(r.run(prefix, [], "concat", [tail], ctx, {}))
            const complete = r.capturePath(open, [], ctx, r.CHAIN_MODE.Complete)
            const args = method === "fill" ? ["X", 4, cause] : [4, cause]
            const received = new r.Chain(r.run(complete, [], method, args, ctx, {}), ctx, receiver)
            const cursor = r.iterate(received, [], ctx, { windowEnd: 1 })
            const first = cursor.next().then(step => ({ step }), error => ({ error }))
            const closed = cursor.return(), afterClose = cursor.next()
            for (const holder of [prefix, open, complete, received]) r.deletePath(holder, [], ctx)
            r.assignPath(owner, ["tag"], "later", ctx)
            assert.equal((await closed).done, true, scenario)
            assert.equal((await afterClose).done, true, scenario)
            assert.equal(r.lookupPath(owner, ["tag"], ctx), "later", scenario)
            if (pending) {
                const held = Symbol("held")
                assert.equal(await Promise.race([first, turn().then(() => held)]), held,
                    `the possible whole-result failure must block delivery of the step itself (${scenario})`)
                pending.resolve(suffix)
            }
            const outcome = await first
            if (suffix.length) assert.equal(outcome.error, cause, scenario)
            else {
                assert.equal(outcome.step?.done, false, `close must preserve the already issued pull (${scenario})`)
                assert.equal(await r.lookupPath(outcome.step.value, ["tag"], ctx), "old", scenario)
            }
        }
    })

    it("delivers each whole observation independently when a later range masks its only unknowns", async () => {
        const readers = [(a, ctx) => r.export(a, [], ctx), (a, ctx) => r.hasError(a, [], ctx),
            (a, ctx) => r.getErrors(a, [], ctx), (a, ctx) => r.run(a, [], "join", [], ctx, {})]
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const shape of ["fill", "partial copy", "reverse"])
        for (const [i, observe] of readers.entries()) {
            const ctx = context(), older = Promise.withResolvers(), newer = Promise.withResolvers()
            const filling = shape !== "reverse", target = Promise.withResolvers()
            const child = { label: "child" }, a = new r.Chain(filling ? ["C", "A", child, "D"] : ["b", "a"], ctx, mode)
            const mut = (method, args) => r.run(a, [], method, args, ctx, { mutationScopeDepth: 0 })
            let direct
            if (filling) {
                direct = mut("copyWithin", [shape === "partial copy" ? target.promise : 1, older.promise])
                mut("fill", ["X", newer.promise])
            } else {
                mut("splice", [older.promise, 0, "ins"])
                r.assignPath(a, [0], "w2", ctx)
                mut("splice", [-1, newer.promise])
                mut("reverse", [])
                r.assignPath(a, [0], "w5", ctx)
            }
            const chain = r.capturePath(a, [], ctx, mode), early = observe(chain, ctx)
            if (shape === "partial copy") { target.resolve(1); await turn() }
            newer.resolve(filling ? 1 : 2)
            const values = filling ? ["C", "X", "X", "X"] : ["w5", "w2"]
            const expected = [values, false, null, values.join()][i]
            assert.deepEqual(await early, expected)
            assert.deepEqual(await observe(chain, ctx), expected)
            older.resolve(2)
            if (direct) {
                const old = new r.Chain(await direct, ctx, mode)
                assert.equal(r.lookupPath(old, [1], ctx), child)
            }
        }
    })

    it("follows a masked interval through a symbolic predecessor and an open tail", async () => {
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const open of [false, true])
        for (const method of ["fill", "copyWithin"]) for (const newestFirst of [false, true]) {
            const ctx = context(), wrap = x => new r.Chain(x, ctx, mode)
            const base = wrap(["C", "A", "B", "D"]), tail = Promise.withResolvers()
            const a = open ? wrap(r.run(base, [], "concat", [tail.promise], ctx, {})) : base
            const first = Promise.withResolvers(), last = Promise.withResolvers()
            const old = Promise.withResolvers(), other = Promise.withResolvers()
            const mutate = (m, args) => r.run(a, [], m, args, ctx, { mutationScopeDepth: 0 })
            mutate("copyWithin", [1, old.promise])
            mutate(method, method === "fill" ? ["Y", first.promise, other.promise] : [first.promise, other.promise])
            mutate("fill", ["X", last.promise])
            const output = open ? wrap(r.run(a, [], "slice", [0, 4], ctx, {})) : a
            const joined = r.run(output, [], "join", [], ctx, {})
            const bounds = newestFirst ? [last, first] : [first, last]
            bounds[0].resolve(1)
            await turn()
            bounds[1].resolve(1)
            assert.equal(await joined, "C,X,X,X")
            old.reject(poison("masked", ctx)); other.resolve(2); tail.resolve([])
            assert.deepEqual(await r.export(a, [], ctx), ["C", "X", "X", "X"])
        }
    })

    it("releases a captured subrange when only the owner's padding reaches it", async () => {
        const held = Symbol("held")
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const removed of [0, 1]) {
            const ctx = context(), p = Promise.withResolvers(), k = Promise.withResolvers(), wrap = x => new r.Chain(x, ctx, mode)
            const prefix = wrap(r.run(wrap(["A", "B"]), [], "slice", [0, p.promise], ctx, {}))
            const a = wrap(r.run(prefix, [], "toSpliced", [0, k.promise], ctx, {}))
            r.assignPath(a, [2], "PAD", ctx)
            const slice = wrap(r.run(a, [], "slice", [1, 2], ctx, {}))
            const result = r.export(slice, [], ctx)
            k.resolve(removed)
            await turn()
            assert.deepEqual(await Promise.race([result, Promise.resolve(held)]), removed ? new Array(1) : held)
            p.resolve(2)
            assert.deepEqual(await result, removed ? new Array(1) : ["B"])
        }
    })

    it("visits only the captured span once its width excludes the remaining data", async () => {
        const held = Symbol("held")
        const readers = [
            [(a, ctx) => r.export(a, [], ctx), value => value],
            [(a, ctx) => r.run(a, [], "join", [], ctx, {}), value => Array.isArray(value) ? value.join() : value],
            [(a, ctx) => r.hasError(a, [], ctx), value => r.isPoisonError(value)],
            [(a, ctx) => r.getErrors(a, [], ctx), value => r.isPoisonError(value) ? value : null],
        ]
        const check = (actual, expected) => Array.isArray(expected) ? assert.deepEqual(actual, expected) : assert.equal(actual, expected)
        for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        for (const shape of ["prefix", "suffix", "empty", "tail", "hole", "poison"])
        for (const [read, expected] of readers) {
            const ctx = context(), p = Promise.withResolvers(), q = Promise.withResolvers(), cause = poison("span", ctx)
            const wrap = x => new r.Chain(x, ctx, mode)
            const copy = (a, method, args) => wrap(r.run(a, [], method, args, ctx, {}))
            const data = shape === "hole" ? new Array(1) : shape === "empty" ? ["A", "B"] : [shape === "poison" ? cause : "A"]
            let a = copy(wrap(data), "slice", [0, p.promise])
            if (shape === "empty") {
                r.run(a, [], "fill", ["F", q.promise, 2], ctx, { mutationScopeDepth: 0 })
                a = copy(a, "slice", [1, 2])
            } else if (shape === "suffix") {
                const left = copy(wrap(["Z"]), "slice", [0, q.promise])
                a = copy(copy(left, "concat", [r.lookupPath(a, [], ctx)]), "slice", [-1])
            } else a = copy(copy(a, "concat", [q.promise]), "slice", [0, 1])
            const result = read(a, ctx)
            p.resolve(shape === "tail" ? 0 : 1)
            await turn()
            const outcome = shape === "poison" || shape === "tail" ? cause : shape === "empty" ? [] : data
            check(await Promise.race([result, Promise.resolve(held)]), shape === "tail" ? held : expected(outcome))
            q.reject(cause)
            check(await result, expected(outcome))
        }
    })

    for (const method of ["fill", "copyWithin"]) for (const length of [0, 1, 2, 3])
    it(`matches all normalized ${method} control completions at length ${length}`, function () {
        this.timeout(10000)
        const unknown = Symbol("unknown"), domain = Array.from({ length: length + 1 }, (_, index) => index)
        const product = (options, count) => count === 0 ? [[]] :
            product(options, count - 1).flatMap(prefix => options.map(value => [...prefix, value]))
        const initial = Array.from({ length }, (_, index) => index)
        const apply = controls => {
            const output = [...initial]
            output[method](...(method === "fill" ? [9, ...controls] : controls))
            return output
        }
        for (const controls of product([...domain, unknown], method === "fill" ? 2 : 3)) {
            const unknownCount = controls.filter(value => value === unknown).length
            // Enumerate independent successful values for each unknown position.
            // On these dense, distinct payloads, a changed native result proves
            // a write; unchanged results cover precisely the specified no-ops.
            const unchanged = product(domain, unknownCount).every(completion => {
                let index = 0
                return JSON.stringify(apply(controls.map(value => value === unknown ? completion[index++] : value))) ===
                    JSON.stringify(initial)
            })
            for (const pending of [false, true]) {
                const ctx = context(), chain = new r.Chain([...initial], ctx, r.CHAIN_MODE.Complete)
                const unavailable = pending ? new OrderedThenable() : poison("unknown control", ctx)
                const args = controls.map(value => value === unknown ? unavailable : value)
                const result = r.run(chain, [], method, method === "fill" ? [9, ...args] : args, ctx, {})
                const label = `${method}/${length}/${controls.map(String)}/${pending}`
                if (unknownCount && !unchanged) {
                    assert.equal(pending ? r.isPending(result, ctx) : r.isPoisonError(result), true, label)
                } else {
                    assert.equal(r.isPending(result, ctx), false, label)
                    assert.deepEqual(r.export(new r.Chain(result, ctx), [], ctx), unknownCount ? initial : apply(controls), label)
                }
                assert.deepEqual(r.export(chain, [], ctx), initial, label)
            }
        }
    })

    for (const [name, method, initial, args] of noopCases)
    for (const mutation of [false, true]) for (const delivery of ["poison", "invalid", "sync", "native", "ordered"])
    it(`${name} ignores unused ${delivery} inputs, mutation=${mutation}`, async () => {
        const ctx = context(), chain = new r.Chain([...initial], ctx)
        const failure = poison("unused", ctx)
        const signal = delivery === "ordered" ? new OrderedThenable() : Promise.withResolvers()
        signal.promise?.catch(() => {}) // An unconsumed argument remains host-owned.
        const unused = delivery === "poison" ? failure : delivery === "invalid" ? Symbol("unused") :
            delivery === "sync" ? rejected(failure) : signal.promise ?? signal
        const result = r.run(chain, [], method, args(unused), ctx, mutation ? { mutationScopeDepth: 0 } : {})
        assert.equal(r.isPending(result, ctx), false, "The determined result must be synchronous")
        const output = new r.Chain(result, ctx)
        assert.deepEqual(await r.export(output, [], ctx), initial)
        assert.deepEqual(await r.export(chain, [], ctx), initial)
        const identities = new r.Chain([r.lookupPath(chain, [], ctx)], ctx)
        assert.equal(r.run(identities, [], "includes", [r.lookupPath(output, [], ctx)], ctx, {}), mutation)
        if (delivery === "ordered" && !mutation) assert.equal(signal.subscriptions, 0)
        signal.reject(failure)
        await turn()
        assert.equal(r.hasError(chain, [], ctx), false)
        verifyRefCounts(ctx, chain._state, output._state, identities._state)
        assert.equal(ctx.execution.fatalError, null)
    })

    for (const method of ["fill", "copyWithin"]) for (const mutation of [false, true])
    for (const empty of [false, true]) for (const errorFirst of [false, true])
    for (const ordered of [false, true])
    it(`keeps ${method} failure conditional, mutation=${mutation}, empty=${empty}, errorFirst=${errorFirst}, ordered=${ordered}`, async () => {
        const ctx = context(), chain = new r.Chain([1, 2], ctx, r.CHAIN_MODE.Complete)
        const first = ordered ? new OrderedThenable() : Promise.withResolvers()
        const end = ordered ? new OrderedThenable() : Promise.withResolvers()
        const failure = poison("conditional control", ctx)
        const args = method === "fill" ? [9, first.promise ?? first, end.promise ?? end] :
            [first.promise ?? first, 0, end.promise ?? end]
        const result = r.run(chain, [], method, args, ctx, mutation ? { mutationScopeDepth: 0 } : {})
        let settled = false
        Promise.resolve(result).then(() => { settled = true })
        if (errorFirst) first.resolve(failure)
        else end.resolve(empty ? 0 : 1)
        await turn()
        assert.equal(settled, !errorFirst && empty)
        if (errorFirst) end.resolve(empty ? 0 : 1)
        else first.resolve(failure)
        const value = await result
        if (empty) assert.deepEqual(await r.export(new r.Chain(value, ctx), [], ctx), [1, 2])
        else assert.equal(value, failure)
        assert.equal(r.hasError(chain, [], ctx), mutation && !empty)
        if (mutation && !empty) r.repairPath(chain, [], ctx)
        assert.deepEqual(await r.export(chain, [], ctx), [1, 2])
        verifyRefCounts(ctx, chain._state)
    })

    for (const ordered of [false, true]) for (const mutation of [false, true])
    it(`discards an unfinished end after normalized self-copy, ordered=${ordered}, mutation=${mutation}`, async () => {
        const ctx = context(), chain = new r.Chain([1, , 3], ctx)
        const target = ordered ? new OrderedThenable() : Promise.withResolvers()
        const start = ordered ? new OrderedThenable() : Promise.withResolvers()
        const end = new OrderedThenable()
        const result = r.run(chain, [], "copyWithin", [target.promise ?? target, start.promise ?? start, end],
            ctx, mutation ? { mutationScopeDepth: 0 } : {})
        target.resolve(-2)
        start.resolve(1)
        assert.deepEqual(await r.export(new r.Chain(await result, ctx), [], ctx), [1, , 3])
        assert.deepEqual(await r.export(chain, [], ctx), [1, , 3])
        end.reject(new Error("irrelevant end"))
        await turn()
        assert.equal(r.hasError(chain, [], ctx), false)
    })

    for (const created of [false, true])
    it(`waits for captured shape before deciding range failure, growth=${created}`, async () => {
        const ctx = context(), chain = new r.Chain({ a: [] }, ctx, r.CHAIN_MODE.Complete), gate = Promise.withResolvers()
        const entry = r.enter(chain, ["a", 1], ctx, true, inside => gate.promise.then(() => {
            if (created) r.assignPath(inside, [], 7, ctx)
        }))
        const failure = poison("range control", ctx)
        const result = r.run(chain, ["a"], "fill", [9, failure, 2], ctx, {})
        let settled = false
        Promise.resolve(result).then(() => { settled = true })
        await turn()
        assert.equal(settled, false)
        gate.resolve()
        await entry
        const value = await result
        if (created) assert.equal(value, failure)
        else assert.deepEqual(await r.export(new r.Chain(value, ctx), [], ctx), [])
        verifyRefCounts(ctx, chain._state)
    })

    for (const method of ["fill", "copyWithin"]) for (const ordered of [false, true])
    it(`collects every required ${method} control failure, ordered=${ordered}`, async () => {
        const ctx = context(), chain = new r.Chain([1, 2], ctx, r.CHAIN_MODE.Complete)
        const end = ordered ? new OrderedThenable() : Promise.withResolvers()
        const first = poison("first", ctx), last = poison("last", ctx)
        const result = r.run(chain, [], method,
            method === "fill" ? [9, first, end.promise ?? end] : [first, 0, end.promise ?? end], ctx, {})
        end.resolve(last)
        const value = await result
        assert.deepEqual(new Set(value.errors), new Set([first, last]))
        assert.deepEqual(await r.export(chain, [], ctx), [1, 2])
    })

    it("protects a borrowed fill payload while range selection waits", async () => {
        const ctx = context(), source = new r.Chain({ x: 1 }, ctx), chain = new r.Chain([0], ctx)
        const end = Promise.withResolvers()
        const result = r.run(chain, [], "fill", [r.lookupPath(source, [], ctx), 0, end.promise], ctx, {})
        r.assignPath(source, ["x"], 2, ctx)
        end.resolve(1)
        assert.deepEqual(await r.export(new r.Chain(await result, ctx), [], ctx), [{ x: 1 }])
        assert.deepEqual(await r.export(source, [], ctx), { x: 2 })
    })

    it("does not infer equal starts from a shared failed argument", async () => {
        const ctx = context(), chain = new r.Chain([1, 2], ctx, r.CHAIN_MODE.Complete), input = new OrderedThenable()
        const result = r.run(chain, [], "copyWithin", [input, input, 2], ctx, {})
        const failure = poison("independent controls", ctx)
        input.resolve(failure)
        assert.equal(await result, failure)
    })

    it("normalizes synchronous controls and retains fill payload poison as data", async () => {
        const ctx = context(), chain = new r.Chain([1, 2], ctx), failure = poison("payload", ctx)
        const output = new r.Chain(r.run(chain, [], "fill", [failure, ready(1), ready(2)], ctx, {}), ctx)
        assert.equal(r.lookupPath(output, [0], ctx), 1)
        assert.equal(r.lookupPath(output, [1], ctx), failure)
        assert.deepEqual(await r.export(chain, [], ctx), [1, 2])
    })
})
