import assert from "node:assert/strict"
import * as r from "../src/index.js"

const pending = Symbol("pending")
const checkpoint = value => Promise.race([value, new Promise(resolve => setImmediate(resolve, pending))])
const modes = Object.values(r.CHAIN_MODE)

function runtime(mode) {
    const ctx = { execution: new r.Execution(), errorContext: "Array failure handoff" }
    const wrap = (value, channel = mode) => new r.Chain(value, ctx, channel)
    const run = (source, method, args, mutation = false) =>
        r.run(source, [], method, args, ctx, mutation ? { mutationScopeDepth: 0 } : {})
    const has = source => r.hasError(source, [], ctx)
    const errors = source => r.getErrors(source, [], ctx)
    return { ctx, wrap, run, has, errors }
}

describe("Array failure across a pending result handoff", () => {
    it("observes an upstream root failure at each required argument and preserves its exact cause", async () => {
        const cases = [
            ["at", [7], p => [p]], ["with", [7], p => [p, 1]],
            ...["includes", "indexOf", "lastIndexOf"].flatMap(method => [
                [method, [7], p => [7, p]], [method, [7], p => [p]],
            ]),
            ["slice", [1, 2], p => [p, 2]], ["splice", [1, 2], p => [0, p, 4]],
            ["toSpliced", [1, 2], p => [p, 1]], ["fill", [1, 2], p => [5, p, 2]],
            ["copyWithin", [1, 2], p => [0, p, 2]], ["flat", [[7]], p => [p]],
            ["join", [1, 2], p => [p]], ["sort", [2, 1], p => [p]], ["toSorted", [2, 1], p => [p]],
        ]
        for (const mode of modes) for (const [method, data, args] of cases) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const first = Promise.withResolvers(), last = Promise.withResolvers()
            const cause = r.createPoisonError("original", ctx)
            const producer = wrap(run(wrap([first.promise, last.promise]), "join", []))
            const result = wrap(run(wrap(data), method, args(r.lookupPath(producer, [], ctx))))
            const status = has(result), exact = errors(result)
            first.resolve(cause)
            assert.equal(await checkpoint(status), true, method)
            assert.equal(await checkpoint(exact), pending, method)
            last.resolve(0)
            assert.equal(await exact, cause, method)
        }
    })

    it("keeps unused inputs, healthy objects with an erroneous child, and native Promise replacements independent", async () => {
        for (const mode of modes) {
            const { ctx, wrap, run, has } = runtime(mode)
            const cause = r.createPoisonError("unused", ctx), gate = Promise.withResolvers()
            const failed = run(wrap([cause, gate.promise]), "join", [])
            const outcomes = [
                run(wrap([]), "at", [failed]), run(wrap([1]), "join", [failed]),
                run(wrap([1]), "sort", [failed]), run(wrap([7]), "includes", [failed, 2]),
                run(wrap([1, 2]), "copyWithin", [2, failed, 2]),
            ]
            for (const result of outcomes) assert.equal(await checkpoint(has(wrap(result))), false)
            const recovering = wrap(run(wrap([7]), "at", [failed.then(() => 0)]))
            const deep = run(wrap([{ inner: cause }], r.CHAIN_MODE.Complete), "concat", [gate.promise])
            const converted = wrap(run(wrap([7]), "at", [deep]))
            const first = has(recovering), second = has(converted)
            assert.equal(await checkpoint(first), pending)
            assert.equal(await checkpoint(second), pending)
            gate.resolve([])
            assert.equal(await first, false)
            assert.equal(await second, false)
        }
    })

    it("projects the retained and removed occurrences separately while Complete endpoint capacity is open", async () => {
        for (const method of ["shift", "push", "pop", "unshift", "reverse", "toReversed", "copyWithin"])
        for (const overflow of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Complete)
            const cause = r.createPoisonError("prefix", ctx), tail = Promise.withResolvers()
            const partial = run(wrap([cause, 1, 2], r.CHAIN_MODE.Unordered), "concat", [tail.promise])
            const source = wrap(partial), copying = method === "toReversed"
            const args = method === "copyWithin" ? [2, 1, 2] : method === "push" || method === "unshift" ? [4] : []
            const result = wrap(run(source, method, args, !copying))
            const old = errors(result), status = has(result), successor = has(source)
            const returnsError = method === "shift" || method === "reverse" || copying || method === "copyWithin"
            assert.equal(await checkpoint(status), returnsError ? true : pending, method)
            assert.equal(await checkpoint(successor), method === "shift" ? pending : true, method)
            tail.resolve(overflow ? new Array(0xffffffff) : [])
            assert.equal(await status, overflow || returnsError)
            assert.equal(await successor, overflow || method !== "shift")
            const exact = await old
            if (overflow) assert.equal(exact.kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(exact, returnsError ? cause : null)
        }
    })

    it("preserves a known member through growth on a pending Complete receiver", async () => {
        for (const mode of modes) for (const method of ["push", "unshift"]) for (const mutation of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const tail = Promise.withResolvers(), cause = r.createPoisonError("old member", ctx)
            const input = wrap(run(wrap([cause, 2], r.CHAIN_MODE.Complete), "concat", [tail.promise]))
            const out = wrap(run(input, method, [4], mutation))
            const direct = has(out), successor = has(input)
            assert.equal(await checkpoint(direct), mutation ? pending : true, method)
            assert.equal(await checkpoint(successor), true, method)
            tail.resolve([])
            assert.equal(await direct, !mutation)
            assert.equal(await successor, true)
            assert.equal(await errors(out), mutation ? null : cause)
        }
    })

    it("uses only the selected part of an unpublished Complete receiver", async () => {
        const cases = [
            ["at", [0], true], ["at", [1], false], ["slice", [0, 1], true], ["slice", [1, 3], false],
            ["fill", [0, 1, 3], true], ["fill", [0, 0, 3], false],
            ["copyWithin", [2, 1, 2], true], ["copyWithin", [0, 1, 2], false],
            ["with", [2, 4], true], ["with", [0, 4], false],
            ["splice", [2, 0, 4], true], ["splice", [0, 1, 4], false],
            ["toSpliced", [2, 0, 4], true], ["toSpliced", [0, 1, 4], false],
            ["pop", [], true], ["shift", [], false], ["join", [], true], ["toString", [], true],
        ]
        for (const mode of modes) for (const [method, args, kept] of cases) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const tail = Promise.withResolvers(), cause = r.createPoisonError("first slot", ctx)
            const input = wrap(run(wrap([cause, 2, 3], r.CHAIN_MODE.Complete), "concat", [tail.promise]))
            const out = wrap(run(input, method, args)), status = has(out), exact = errors(out)
            assert.equal(await checkpoint(status), kept ? true : pending, method)
            assert.equal(await checkpoint(exact), pending, method)
            tail.resolve([])
            assert.equal(await status, kept, method)
            assert.equal(await exact, kept ? cause : null, method)
        }
    })

    it("proves an unpublished concat's selected rear member without waiting for its prefix", async () => {
        for (const mode of modes) for (const ending of ["ready", "overflow", "rejected"]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const head = Promise.withResolvers(), member = r.createPoisonError("last slot", ctx)
            const joined = wrap(run(wrap([], r.CHAIN_MODE.Complete), "concat", [head.promise, [7, member]]))
            const last = wrap(run(joined, "at", [-1])), tail = wrap(run(joined, "slice", [-1]))
            const earlier = wrap(run(joined, "at", [-2])), front = wrap(run(joined, "at", [0]))
            const checks = [last, tail, earlier, front].map(has)
            const exact = errors(tail)
            assert.deepEqual(await Promise.all(checks.map(checkpoint)), [true, true, pending, pending])
            assert.equal(await checkpoint(exact), pending)
            if (ending === "rejected") head.reject(new Error("prefix rejected"))
            else head.resolve(ending === "overflow" ? new Array(0xffffffff) : [])
            assert.deepEqual(await Promise.all(checks), [true, true, ending !== "ready", ending !== "ready"])
            if (ending === "overflow") assert.equal((await exact).kind, r.ERROR_KIND.InvalidArrayLength)
            else if (ending === "rejected") assert.equal(await exact, await errors(joined))
            else assert.equal(await exact, member)
        }
    })

    it("updates rear readers when the trailing operand settles in either order", async () => {
        for (const tailFirst of [true, false]) for (const append of [true, false]) {
            const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Complete)
            const head = Promise.withResolvers(), tail = Promise.withResolvers(), member = r.createPoisonError("member", ctx)
            const joined = wrap(run(wrap([]), "concat", [head.promise, [{ bad: member, ok: 1 }], tail.promise]))
            const last = wrap(run(joined, "at", [-1])), previous = wrap(run(joined, "at", [-2]))
            const range = wrap(run(joined, "slice", [-2])), empty = wrap(run(joined, "slice", [-1, -1]))
            const readers = [last, previous, range, empty].map(has)
            const healthyChild = r.hasError(last, ["ok"], ctx), exact = errors(last)
            assert.deepEqual(await Promise.all(readers.map(checkpoint)), [pending, pending, pending, pending])
            if (tailFirst) {
                tail.resolve(append ? [{ ok: 7 }] : [])
                assert.deepEqual(await Promise.all(readers.map(checkpoint)), [append ? pending : true, append ? true : pending, true, pending])
                assert.equal(await checkpoint(has(last)), append ? pending : true)
                assert.equal(await checkpoint(healthyChild), pending)
                assert.equal(await checkpoint(exact), pending)
                head.resolve([])
            } else {
                head.resolve([])
                assert.deepEqual(await Promise.all(readers.map(checkpoint)), [pending, pending, pending, pending])
                tail.resolve(append ? [{ ok: 7 }] : [])
            }
            assert.deepEqual(await Promise.all(readers), [!append, append, true, false])
            assert.equal(await healthyChild, false)
            assert.equal(await exact, append ? null : member)
        }
    })

    it("clamps chained rear and front slices to the captured result", async () => {
        for (const failed of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Complete)
            const head = Promise.withResolvers(), member = r.createPoisonError("middle", ctx), failure = r.createPoisonError("prefix", ctx)
            const joined = wrap(run(wrap([]), "concat", [head.promise, [1, member, 3]]))
            const slice = (source, ...bounds) => wrap(run(source, "slice", bounds))
            const at = (source, index) => wrap(run(source, "at", [index]))
            const pair = slice(joined, -3, -1), lastTwo = slice(joined, -2)
            const extended = wrap(run(joined, "concat", [[7]]))
            const kept = [at(pair, -1), at(lastTwo, 0), slice(lastTwo, 0, 1), slice(slice(joined, 1), -2, -1),
                wrap(run(extended, "pop", []))]
            const excluded = [at(pair, 0), at(pair, -3), at(lastTwo, 1), slice(pair, -1, 0),
                at(extended, -1), at(slice(extended, 0, -1), -1)]
            const readers = [...kept, ...excluded].map(has), exact = errors(kept[0])
            for (const result of readers.slice(0, kept.length)) assert.equal(await checkpoint(result), true)
            for (const result of readers.slice(kept.length)) assert.equal(await checkpoint(result), pending)
            assert.equal(await checkpoint(exact), pending)
            head.resolve(failed ? failure : [])
            assert.deepEqual(await Promise.all(readers), [...kept.map(() => true), ...excluded.map(() => failed)])
            assert.equal(await exact, failed ? failure : member)
        }
    })

    it("uses the same rear coordinates during Complete concat's capacity check", async () => {
        const max = 0xffffffff
        for (const grows of [false, true]) for (const append of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Complete)
            const member = r.createPoisonError("fitting last slot", ctx), gate = Promise.withResolvers()
            const open = wrap([], r.CHAIN_MODE.Unordered)
            let inside
            const entry = r.enter(open, [], ctx, { maximumCount: 1, mayPoisonScope: false }, ref => { inside = ref; return gate.promise })
            const sparse = new Array(max - 1), operand = r.lookupPath(open, [], ctx)
            const joined = wrap(append ? run(wrap(sparse), "concat", [[member], operand]) :
                run(wrap(sparse), "concat", [operand, [member]]))
            const last = wrap(run(joined, "at", [-1])), tail = wrap(run(joined, "slice", [-1]))
            const status = has(last), exact = errors(tail)
            assert.equal(await checkpoint(status), true)
            assert.equal(await checkpoint(has(tail)), true)
            assert.equal(await checkpoint(exact), pending)
            if (grows) run(inside, "push", [7], true)
            gate.resolve()
            await entry
            if (grows) assert.equal((await exact).kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(await exact, member)
        }
    })

    it("uses the captured rear of a streaming receiver or operand and respects an intervening write", async () => {
        for (const receiver of [false, true]) for (const overwrite of [false, true]) for (const grows of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Complete)
            const head = Promise.withResolvers(), member = r.createPoisonError("old rear", ctx)
            const source = wrap(run(wrap([], r.CHAIN_MODE.Unordered), "concat", [head.promise, [0, member]]), r.CHAIN_MODE.Unordered)
            if (overwrite) r.assignPath(source, [1], 7, ctx)
            const value = r.lookupPath(source, [], ctx)
            const joined = wrap(receiver ? run(wrap(value), "concat", []) : run(wrap([]), "concat", [value]))
            const last = wrap(run(joined, "at", ["-1"])), trimmed = wrap(run(joined, "slice", [1]))
            const readers = [has(last), has(wrap(run(trimmed, "at", [-1])))]
            const exact = errors(last)
            for (const result of readers) assert.equal(await checkpoint(result), overwrite ? pending : true)
            assert.equal(await checkpoint(exact), pending)
            head.resolve(grows ? [1] : [])
            const survives = !overwrite || grows
            assert.deepEqual(await Promise.all(readers), [survives, survives])
            assert.equal(await exact, survives ? member : null)
        }
    })

    it("uses a delivered selector once and wakes readers issued before or after its delivery", async () => {
        for (const method of ["at", "slice"]) for (const keep of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Complete)
            const head = Promise.withResolvers(), bound = Promise.withResolvers(), member = r.createPoisonError("rear", ctx)
            let subscriptions = 0
            const index = { then(resolve, reject) { subscriptions++; return bound.promise.then(resolve, reject) } }
            const joined = wrap(run(wrap([]), "concat", [head.promise, [1, member]]))
            const selected = wrap(run(joined, method, method === "at" ? [index] : [-2, index]))
            const target = method === "slice" ? wrap(run(selected, "at", [-1])) : selected
            const old = has(selected), nested = has(target), exact = errors(selected)
            assert.equal(await checkpoint(old), pending)
            bound.resolve(method === "at" ? keep ? -1 : -2 : keep ? Infinity : -1)
            assert.equal(await checkpoint(old), keep ? true : pending)
            assert.equal(await checkpoint(nested), keep ? true : pending)
            assert.equal(await checkpoint(has(target)), keep ? true : pending)
            assert.equal(await checkpoint(exact), pending)
            head.resolve([])
            assert.deepEqual(await Promise.all([old, nested]), [keep, keep])
            assert.equal(await exact, keep ? member : null)
            assert.equal(subscriptions, 1)
        }
    })

    it("locates a captured concat operand as soon as earlier widths fix the selected point", async () => {
        for (const mode of modes) for (const head of ["fixed", "empty", "nonempty"])
        for (const ending of ["empty", "failure", "overflow"]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const prefix = Promise.withResolvers(), tail = Promise.withResolvers()
            const member = r.createPoisonError("operand", ctx), failure = r.createPoisonError("tail", ctx)
            const args = head === "fixed" ? [[member], tail.promise] : [prefix.promise, [member], tail.promise]
            const joined = wrap(run(wrap([], r.CHAIN_MODE.Complete), "concat", args))
            const first = wrap(run(joined, "at", [0])), status = has(first), exact = errors(first)
            if (head !== "fixed") {
                assert.equal(await checkpoint(status), pending)
                prefix.resolve(head === "empty" ? [] : [7])
            }
            const selected = head !== "nonempty"
            assert.equal(await checkpoint(status), selected ? true : pending)
            assert.equal(await checkpoint(has(first)), selected ? true : pending)
            assert.equal(await checkpoint(exact), pending)
            tail.resolve(ending === "empty" ? [] : ending === "failure" ? failure : new Array(0xffffffff))
            assert.equal(await status, selected || ending !== "empty")
            if (ending === "overflow") assert.equal((await exact).kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(await exact, ending === "failure" ? failure : selected ? member : null)
        }
    })

    it("observes a concat member inside a window before its position or the final length is exact", async () => {
        for (const mode of modes) for (const grows of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const gate = Promise.withResolvers(), tail = Promise.withResolvers()
            const prefix = wrap([], r.CHAIN_MODE.Unordered), member = r.createPoisonError("operand", ctx)
            let inside
            const entry = r.enter(prefix, [], ctx, { maximumCount: 1, mayPoisonScope: false }, ref => {
                inside = ref
                return gate.promise
            })
            const joined = wrap(run(wrap([], r.CHAIN_MODE.Complete), "concat",
                [r.lookupPath(prefix, [], ctx), [member], tail.promise]))
            const window = wrap(run(joined, "slice", [0, 2]))
            const first = wrap(run(joined, "at", [0])), second = wrap(run(joined, "at", [1]))
            const left = has(first), right = has(second), exact = errors(window)
            assert.equal(await checkpoint(has(window)), true)
            assert.equal(await checkpoint(left), pending)
            assert.equal(await checkpoint(right), pending)
            if (grows) run(inside, "push", [7], true)
            gate.resolve()
            await entry
            assert.equal(await checkpoint(left), grows ? pending : true)
            assert.equal(await checkpoint(right), grows ? true : pending)
            assert.equal(await checkpoint(exact), pending)
            tail.resolve([])
            assert.equal(await left, !grows)
            assert.equal(await right, grows)
            assert.equal(await exact, member)
        }
    })

    it("restricts a near-limit sparse concat operand to the requested coordinates", async () => {
        const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Complete)
        const tail = Promise.withResolvers(), member = r.createPoisonError("far slot", ctx)
        const sparse = new Array(0xfffffffe)
        sparse[7] = 1
        sparse[sparse.length - 1] = member
        const joined = wrap(run(wrap([]), "concat", [sparse, tail.promise]))
        const at = index => wrap(run(joined, "at", [index]))
        const last = at(sparse.length - 1), hole = at(sparse.length - 2)
        const wide = wrap(run(joined, "slice", [1, sparse.length]))
        const holeStatus = has(hole), exact = errors(last)
        assert.equal(await checkpoint(has(wide)), true)
        assert.equal(await checkpoint(has(last)), true)
        assert.equal(await checkpoint(holeStatus), pending)
        tail.resolve([])
        assert.equal(await holeStatus, false)
        assert.equal(await exact, member)
    })

    it("keeps the full selection window across independently moving concat boundaries", async () => {
        for (const mode of modes) for (const nested of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const member = r.createPoisonError("moving slot", ctx), tail = Promise.withResolvers()
            const leading = [0, 1].map(() => {
                const array = wrap([], r.CHAIN_MODE.Unordered), gate = Promise.withResolvers()
                const entry = r.enter(array, [], ctx, { maximumCount: 1, mayPoisonScope: false }, () => gate.promise)
                return { value: r.lookupPath(array, [], ctx), gate, entry }
            })
            const suffix = [leading[1].value, [member]]
            const args = [leading[0].value, [1], ...(nested ? [run(wrap([], r.CHAIN_MODE.Unordered), "concat", suffix)] : suffix), tail.promise]
            const joined = wrap(run(wrap([0, 0], r.CHAIN_MODE.Complete), "concat", args))
            const range = wrap(run(joined, "slice", [2, 5])), status = has(range), exact = errors(range)
            assert.equal(await checkpoint(status), pending) // slot 5 is still possible
            leading[0].gate.resolve()
            await leading[0].entry
            assert.equal(await checkpoint(status), true) // only slots 3 and 4 remain
            assert.equal(await checkpoint(has(range)), true)
            assert.equal(await checkpoint(exact), pending)
            leading[1].gate.resolve()
            await leading[1].entry
            tail.resolve([])
            assert.equal(await exact, member)
        }
    })

    it("uses the native capacity bound when selecting a Complete concat suffix", async () => {
        const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Complete)
        const max = 0xffffffff, member = r.createPoisonError("last slot", ctx)
        for (const full of [false, true]) for (const overflow of [false, true]) {
            const width = Promise.withResolvers()
            const joined = wrap(run(wrap(full ? new Array(max - 1) : []), "concat", [width.promise, [member]]))
            const selection = wrap(full ? run(joined, "at", [max - 1]) : run(joined, "slice", [0, max]))
            const status = has(selection), exact = errors(selection)
            assert.equal(await checkpoint(status), true)
            assert.equal(await checkpoint(exact), pending)
            width.resolve(overflow ? new Array(max) : [])
            if (overflow) assert.equal((await exact).kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(await exact, member)
        }
    })

    it("uses the room left by a concat suffix to bound an earlier operand", async () => {
        for (const room of [0, 1]) for (const delayed of [false, true]) for (const grows of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Complete)
            const prefix = Promise.withResolvers(), suffix = Promise.withResolvers()
            const member = r.createPoisonError("first fitting slot", ctx), sparse = new Array(0xfffffffe - room)
            const joined = wrap(run(wrap([]), "concat", [prefix.promise, [member], delayed ? suffix.promise : sparse]))
            const point = wrap(run(joined, "at", [0])), status = has(point), exact = errors(point)
            if (delayed) {
                assert.equal(await checkpoint(status), pending)
                suffix.resolve(sparse)
            }
            assert.equal(await checkpoint(status), room ? pending : true)
            assert.equal(await checkpoint(has(point)), room ? pending : true)
            assert.equal(await checkpoint(exact), pending)
            prefix.resolve(grows ? [7] : [])
            assert.equal(await status, !grows || !room)
            if (grows && !room) assert.equal((await exact).kind, r.ERROR_KIND.InvalidArrayLength)
            else assert.equal(await exact, grows ? null : member)
        }
    })

    it("uses the same final coordinate for at, indexed paths and captured indexed results", async () => {
        for (const mode of modes) for (const key of [1, "1"]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const tail = Promise.withResolvers(), member = r.createPoisonError("child", ctx)
            const result = run(wrap([], r.CHAIN_MODE.Complete), "concat", [[7, { bad: member }], tail.promise])
            const joined = wrap(result), parent = wrap({ items: result })
            const captures = [wrap(run(joined, "at", [1])), wrap(r.lookupPath(joined, [key], ctx)),
                r.capturePath(parent, ["items", key], ctx)]
            const status = r.hasError(joined, [key], ctx), nested = r.hasError(parent, ["items", key], ctx)
            const healthy = r.hasError(joined, [0], ctx), other = r.hasError(joined, ["01"], ctx)
            const shallow = r.isPoisoned(joined, [key], ctx), exact = r.getErrors(joined, [key], ctx)
            for (const q of [status, nested, ...captures.map(has)]) assert.equal(await checkpoint(q), true)
            for (const q of [healthy, other, shallow, exact]) assert.equal(await checkpoint(q), pending)
            tail.resolve([])
            assert.equal(await exact, member)
            assert.deepEqual(await Promise.all(captures.map(errors)), [member, member, member])
            assert.deepEqual(await Promise.all([healthy, other, shallow]), [false, false, false])
        }
    })

    it("updates existing pop readers when later concat operands guarantee a retained prefix", async () => {
        for (const mode of modes) for (const mutation of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const middle = Promise.withResolvers(), tail = Promise.withResolvers()
            const member = r.createPoisonError("prefix", ctx)
            const joined = wrap(run(wrap([], r.CHAIN_MODE.Complete), "concat", [[member], middle.promise, tail.promise]))
            const result = wrap(run(joined, "pop", [], mutation))
            const retained = mutation ? joined : result
            const status = has(retained), exact = errors(retained)
            const removed = mutation && has(result)
            assert.equal(await checkpoint(status), pending)
            middle.resolve([7])
            assert.equal(await checkpoint(status), true)
            assert.equal(await checkpoint(has(retained)), true)
            assert.equal(await checkpoint(exact), pending)
            if (mutation) assert.equal(await checkpoint(removed), pending)
            tail.resolve([])
            assert.equal(await exact, member)
            if (mutation) assert.equal(await removed, false)
        }
    })

    it("counts later concat slots independently of a popped member's position", async () => {
        for (const mode of modes) for (const count of [1, 2]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const prefix = Promise.withResolvers(), tail = Promise.withResolvers()
            const later = Array.from({ length: count }, () => Promise.withResolvers())
            const member = r.createPoisonError("before the removed slots", ctx)
            let result = wrap(run(wrap([], r.CHAIN_MODE.Complete), "concat",
                [prefix.promise, [member], ...later.map(g => g.promise), tail.promise]))
            for (let i = 0; i < count; i++) result = wrap(run(result, "pop", []))
            const status = has(result), exact = errors(result)
            for (const slot of later) {
                assert.equal(await checkpoint(status), pending)
                slot.resolve([7])
            }
            assert.equal(await checkpoint(status), true)
            assert.equal(await checkpoint(exact), pending)
            prefix.resolve([])
            tail.resolve([])
            assert.equal(await exact, member)
        }
    })

    it("distinguishes text conversion from a deep Error query before Complete concat settles", async () => {
        for (const mode of modes) for (const nestedArray of [false, true]) {
            const { ctx, wrap, run, has } = runtime(mode)
            const tail = Promise.withResolvers(), e = r.createPoisonError("child", ctx)
            const input = wrap(run(wrap([nestedArray ? [e] : { child: e }], r.CHAIN_MODE.Complete), "concat", [tail.promise]))
            const status = has(wrap(run(input, "join", [])))
            assert.equal(await checkpoint(has(input)), true)
            assert.equal(await checkpoint(status), nestedArray ? true : pending)
            tail.resolve([])
            assert.equal(await status, nestedArray)
        }
    })

    it("follows present nested Errors through flat and waits when flattening can drop a flagged hole", async () => {
        for (const mode of modes) for (const hole of [false, true]) for (const depth of [0, Infinity]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const cause = r.createPoisonError("nested", ctx), bound = Promise.withResolvers()
            const child = wrap(hole ? Array(1) : [cause])
            if (hole) r.poisonPath(child, [0], cause, ctx)
            const input = wrap([r.lookupPath(child, [], ctx)]), result = wrap(run(input, "flat", [bound.promise]))
            const status = has(result)
            assert.equal(await checkpoint(status), hole ? pending : true)
            bound.resolve(depth)
            const survives = !hole || depth === 0
            assert.equal(await status, survives)
            assert.equal(await errors(result), survives ? cause : null)
        }
    })

    it("uses a present marker before its cause arrives through an unfinished flattening", async () => {
        for (const mode of modes) for (const depth of [1, Infinity]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const cause = r.createPoisonError("nested", ctx), late = Promise.withResolvers(), tail = Promise.withResolvers()
            const element = run(wrap([cause, late.promise]), "join", [])
            const source = wrap(run(wrap([element, 9]), "concat", [tail.promise]))
            const result = wrap(run(source, "flat", [depth])), status = has(result), exact = errors(result)
            assert.equal(await checkpoint(status), true)
            assert.equal(await checkpoint(exact), pending)
            tail.resolve([])
            late.resolve(1)
            assert.equal(await exact, cause)
        }
    })

    it("keeps a flagged hole out of flat's early answer while an upstream concat can still add a member", async () => {
        for (const mode of modes) for (const nested of [false, true]) for (const addError of [false, true]) {
            const { ctx, wrap, run, has, errors } = runtime(mode)
            const missing = r.createPoisonError("hole", ctx), member = r.createPoisonError("tail", ctx)
            const hole = wrap(Array(1)), tail = Promise.withResolvers()
            r.poisonPath(hole, [0], missing, ctx)
            const input = r.lookupPath(hole, [], ctx)
            const source = wrap(nested ? [input] : input, r.CHAIN_MODE.Complete)
            const result = wrap(run(wrap(run(source, "concat", [tail.promise])), "flat", [Infinity]))
            const status = has(result)
            assert.equal(await checkpoint(status), pending)
            tail.resolve(addError ? [member] : [])
            assert.equal(await status, addError)
            assert.equal(await errors(result), addError ? member : null)
        }
    })

    it("propagates a newly certain failure through a long history before its exact cause settles", async () => {
        const { ctx, wrap, run, has, errors } = runtime(r.CHAIN_MODE.Sequential)
        const first = Promise.withResolvers(), last = Promise.withResolvers()
        const cause = r.createPoisonError("first join", ctx)
        let result = run(wrap([first.promise, last.promise]), "join", [])
        for (let i = 0; i < 1500; i++) result = run(wrap([result]), "join", [])
        const end = wrap(result), status = has(end), exact = errors(end)
        first.resolve(cause)
        assert.equal(await checkpoint(status), true)
        assert.equal(await checkpoint(exact), pending)
        last.resolve(7)
        assert.equal(await exact, cause)
    })
})
