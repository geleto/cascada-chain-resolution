import { Execution } from "../src/index.js"
import assert from "node:assert/strict"
import * as runtime from "../src/index.js"
import { LengthState } from "../src/array-length.js"
import { captureSequence, inRange, selectedExtent } from "../src/array-sequence.js"
import { ArrayView } from "../src/array-view.js"
import { fixedWidth, LinkedWidth, projectedCount, widthInRange } from "../src/array-width.js"
import { metaOf } from "../src/meta.js"
import { readLanguageProperty } from "../src/language-properties.js"
import { OperationOwner } from "../src/operation-lifecycle.js"
import { arrayBacking, flushMicrotasks, lengthNotificationCount } from "./support.js"
import { OrderedThenable, ready } from "./ordered-thenable.js"
import { verifyRefCounts } from "./verify-refcounts.js"
import { concatFromInterior, createRandom, randomInteger } from "./native-equivalence-support.js"

// Count traversal work instead of relying on machine-dependent timings. This
// instruments the existing list without adding a production profiling hook.
function countLinkReads(state) {
    let reads = 0
    for (let node = state.head; node; node = node.next) {
        for (const key of ["previous", "next"]) {
            let value = node[key]
            Object.defineProperty(node, key, {
                get() { reads++; return value },
                set(next) { value = next },
            })
        }
    }
    return () => reads
}

function pendingPaddedArray(ctx, mode, route, start) {
    const a = new runtime.Chain(["a", "b", "c", "d", "e"], ctx, mode)
    const q = Promise.withResolvers(), t = Promise.withResolvers(), mutation = { mutationScopeDepth: 0 }
    runtime.run(a, [], "splice", [start, 4], ctx, mutation)
    runtime.run(a, [], "push", ["P"], ctx, mutation)
    runtime.run(a, [], "fill", ["F", q.promise, 5], ctx, mutation)
    runtime.run(a, [], "splice", [-1, t.promise], ctx, mutation)
    if (route === "length") runtime.assignPath(a, ["length"], 5, ctx)
    else {
        runtime.assignPath(a, [4], "W", ctx)
        runtime.run(a, [], "push", ["T"], ctx, mutation)
    }
    return { a, q, t }
}

function indexedCapture(mode, timing = "deferred") {
    const ctx = { execution: new Execution(), errorContext: "indexed capture" }
    const tail = Promise.withResolvers(), wrap = value => new runtime.Chain(value, ctx, mode)
    const call = (source, method, args) => runtime.run(source, [], method, args, ctx, {})
    const input = timing === "ready" ? [] : timing === "sync" ? ready([]) : tail.promise
    const source = wrap(call(wrap(["A"]), "concat", [input]))
    function open(index) {
        const gate = Promise.withResolvers()
        const entry = runtime.enter(source, [index], ctx, true, child => gate.promise.then(values => {
            if (values.length) return runtime.assignPath(child, [], values[0], ctx)
        }))
        return (...values) => { gate.resolve(values); return entry }
    }
    return { ctx, tail, source, open, call, wrap }
}

describe("captured Array length knowledge", () => {
    it("agrees with sequential width bounds after interleaved growth floors and clipped cuts", async () => {
        const random = createRandom(9023), draw = n => randomInteger(random, n)
        for (let trial = 0; trial < 72; trial++) {
            const ctx = { execution: new Execution(), errorContext: "width reference" }, cuts = []
            const initial = 2 + draw(9)
            let width = fixedWidth(initial)
            for (let i = 0; i < 10; i++) {
                const offset = draw(5) - 1, floor = draw(9), cap = draw(3) ? 30 : floor + draw(8)
                const limit = draw(8) + 1, amount = draw(limit + 1), gate = Promise.withResolvers()
                const source = projectedCount(width, offset, ctx, floor, cap)
                width = selectedExtent(gate.promise, k => projectedCount(source, -k, ctx), source, ctx, () => limit)
                cuts.push({ offset, floor, cap, limit, gate, amount })
            }
            const index = draw(17)
            const answer = widthInRange(width, index), remaining = cuts.slice()
            do {
                let lo = initial, hi = initial
                for (const cut of cuts) {
                    const clip = n => Math.max(cut.floor, Math.min(n + cut.offset, cut.cap))
                    lo = Math.max(0, clip(lo) - (cut.done ? cut.amount : cut.limit))
                    hi = Math.max(0, clip(hi) - (cut.done ? cut.amount : 0))
                }
                assert(width.minimum <= lo && width.maximum >= hi)
                const observed = await Promise.race([answer, Promise.resolve("held")])
                if (observed === true) assert(index < lo)
                if (observed === false) assert(index >= hi)
                if (index < width.minimum || index >= width.maximum) assert.equal(observed, index < width.minimum)
                if (!remaining.length) { assert.equal(lo, hi); break }
                const [cut] = remaining.splice(draw(remaining.length), 1)
                cut.done = true
                cut.gate.resolve(cut.amount)
                await new Promise(setImmediate)
            } while (true)
        }
    })
    it("wakes historical membership when a newer finite deletion budget shrinks", async () => {
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered]) for (const order of [[4, 0], [0, 4]]) {
            const ctx = { execution: new Execution(), errorContext: "membership" }
            const input = Array.from({ length: 20 }, (_, i) => i), a = new runtime.Chain(input, ctx, mode)
            const counts = [9, 1, 1, 1, 6, 1], starts = counts.map(() => Promise.withResolvers())
            for (const [i, count] of counts.entries())
                runtime.run(a, [], "splice", [starts[i].promise, count], ctx, { mutationScopeDepth: 0 })
            const replacement = runtime.run(a, [], "with", [12, "Z"], ctx, {})
            for (const i of order) { starts[i].resolve(20); await new Promise(setImmediate) }
            const result = await Promise.race([replacement, Promise.resolve("held")])
            assert.notEqual(result, "held")
            const copy = new runtime.Chain(result, ctx, mode)
            assert.equal(runtime.lookupPath(copy, [12], ctx), "Z")
            for (const [i, start] of starts.entries()) if (!order.includes(i)) start.resolve(0)
            assert.deepEqual(await runtime.export(copy, [], ctx), input.slice(4).with(12, "Z"))
        }
    })

    it("resizes a pending sequence at the native limit without expanding its holes", async () => {
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered]) for (const width of [0, 1, 3, 0xffffffff]) {
            const ctx = { execution: new Execution(), errorContext: "sparse resize" }, p = Promise.withResolvers()
            const a = new runtime.Chain(["A", , "C"], ctx, mode)
            runtime.run(a, [], "splice", [1, p.promise], ctx, { mutationScopeDepth: 0 })
            const before = runtime.capturePath(a, [], ctx, mode)
            await runtime.assignPath(a, ["length"], width, ctx)
            assert.equal(runtime.lookupPath(a, ["length"], ctx), width)
            if (width > 3) assert.equal(runtime.lookupPath(a, [width - 1], ctx), undefined)
            p.resolve(1)
            assert.deepEqual(await runtime.export(before, [], ctx), ["A", "C"])
            const sample = runtime.run(a, [], "slice", [0, 4], ctx, {})
            const expected = ["A", "C"]
            expected.length = Math.min(4, width)
            assert.deepEqual(await runtime.export(new runtime.Chain(sample, ctx, mode), [], ctx), expected)
        }
    })

    it("delivers proved padding to existing and new readers while the old layout is still open", async () => {
        const tick = () => new Promise(setImmediate), held = Symbol("pending")
        const peek = value => Promise.race([value, Promise.resolve(held)])
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered])
        for (const route of ["length", "index"])
        for (const read of ["lookup", "at", "rear", "slice", "includes", "cursor"])
        for (const timing of ["early", "fresh", "both"])
        for (const ordered of [false, true]) {
            if (read === "cursor" && mode !== runtime.CHAIN_MODE.Unordered) continue
            const ctx = { execution: new Execution(), errorContext: [mode, route, read, timing, ordered].join("/") }
            const p = ordered ? new OrderedThenable() : Promise.withResolvers()
            const { a, q, t } = pendingPaddedArray(ctx, mode, route, ordered ? p : p.promise), cursors = []
            function observe() {
                if (read === "lookup") return runtime.lookupPath(a, [3], ctx)
                if (read === "slice") return runtime.export(new runtime.Chain(runtime.run(a, [], "slice", [3, 5], ctx, {}), ctx, mode), [], ctx)
                if (read === "includes") return runtime.run(a, [], "includes", [undefined], ctx, {})
                if (read === "cursor") {
                    const cursor = runtime.iterate(a, [], ctx, { windowEnd: 3, metadata: ["index0", "first", "last"] })
                    cursors.push(cursor)
                    return cursor.next().then(async step => Promise.all([step.index, step.metadata.index0, step.metadata.first,
                        step.metadata.last, runtime.lookupPath(step.value, [], ctx)]))
                }
                return runtime.run(a, [], "at", [read === "at" ? 3 : route === "length" ? -2 : -3], ctx, {})
            }
            const answers = timing === "fresh" ? [] : [observe()]
            p.resolve(1)
            await tick()
            if (timing !== "early") answers.push(observe())
            await tick()
            const expected = read === "slice" ? route === "length" ? Array(2) : [, "W"] :
                read === "includes" ? true : read === "cursor" ? [2, 2, false, false, undefined] : undefined
            for (const answer of answers) assert.deepEqual(await peek(answer), expected, ctx.errorContext)
            for (const cursor of cursors) await cursor.return()
            q.resolve(1); t.resolve(1)
            assert.deepEqual(await runtime.export(a, [], ctx), route === "length" ? ["a", , , , ,] : ["a", , , , "W", "T"])
        }
    })

    it("keeps a padded point pending when the old slot can still win", async () => {
        for (const fillStart of [0, 4]) {
            const ctx = { execution: new Execution(), errorContext: "undecided padding" }
            const p = Promise.withResolvers(), { a, q, t } = pendingPaddedArray(ctx, runtime.CHAIN_MODE.Unordered, "length", p.promise)
            const point = runtime.lookupPath(a, [3], ctx)
            p.resolve(5)
            await new Promise(setImmediate)
            assert.equal(await Promise.race([point, Promise.resolve("held")]), "held")
            t.resolve(1); q.resolve(fillStart)
            assert.equal(await point, fillStart ? "d" : "F")
        }
    })

    it("projects padded positions, sparse presence and reverse indexes through mapped views", async () => {
        for (const reversed of [false, true]) for (const dense of [false, true]) {
            const ctx = { execution: new Execution(), errorContext: "mapped padding" }, mode = runtime.CHAIN_MODE.Unordered
            const p = Promise.withResolvers(), { a, q, t } = pendingPaddedArray(ctx, mode, "length", p.promise)
            const wrap = (source, method, args = []) => new runtime.Chain(runtime.run(source, [], method, args, ctx, {}), ctx, mode)
            let view = dense ? wrap(a, "toReversed") : a
            if (reversed !== dense) view = wrap(view, "reverse")
            const first = reversed ? 0 : 2, suffix = wrap(view, "slice", [first, first + 3])
            const exported = runtime.export(suffix, [], ctx), index = runtime.run(suffix, [], "indexOf", [undefined], ctx, {})
            const cursor = runtime.iterate(view, [], ctx, { metadata: ["revindex0", "first", "last"] })
            const step = cursor.next().then(item => Promise.all([item.index, item.metadata.revindex0, item.metadata.first, item.metadata.last]))
            p.resolve(1)
            await new Promise(setImmediate)
            const peek = result => Promise.race([result, Promise.resolve("held")])
            assert.deepEqual(await peek(exported), dense ? Array(3).fill(undefined) : Array(3))
            assert.equal(await peek(index), dense ? 0 : -1)
            assert.deepEqual(await peek(step), [first, 4 - first, reversed, false])
            await cursor.return()
            q.resolve(0); t.resolve(0)
        }
    })

    it("reads the rear of a padded capture while both old and new widths are inexact", async () => {
        for (const create of [false, true]) {
            const mode = runtime.CHAIN_MODE.Unordered, ctx = { execution: new Execution(), errorContext: "open padding" }
            const p = Promise.withResolvers(), { a, q, t } = pendingPaddedArray(ctx, mode, "length", p.promise)
            const high = Promise.withResolvers()
            const entry = runtime.enter(a, [8], ctx, true, ref => high.promise.then(() => {
                if (create) runtime.assignPath(ref, [], "outside", ctx)
            }))
            const wrap = (c, method, args) => new runtime.Chain(runtime.run(c, [], method, args, ctx, {}), ctx, mode)
            const b = wrap(wrap(a, "concat", []), "slice", [0, 8])
            const point = runtime.run(b, [], "at", [-1], ctx, {}), suffix = runtime.export(wrap(b, "slice", [-2]), [], ctx)
            const length = runtime.lookupPath(b, ["length"], ctx)
            p.resolve(1)
            await new Promise(setImmediate)
            const peek = value => Promise.race([value, Promise.resolve("held")])
            assert.equal(await peek(length), "held")
            assert.equal(await peek(point), undefined)
            assert.deepEqual(await peek(suffix), Array(2))
            high.resolve(); q.resolve(0); t.resolve(0)
            await entry
            const ready = ["F", "F"]
            ready.length = create ? 8 : 5
            assert.equal(await length, ready.length)
            assert.deepEqual(await runtime.export(b, [], ctx), ready)
        }
    })

    it("preserves the native capacity boundary across newly proved padding", async () => {
        const max = 0xffffffff, mode = runtime.CHAIN_MODE.Unordered
        const ctx = { execution: new Execution(), errorContext: "padding at capacity" }, p = Promise.withResolvers()
        const { a, q, t } = pendingPaddedArray(ctx, mode, "length", p.promise)
        const prefix = new runtime.Chain(new Array(max - 3), ctx, mode)
        const joined = new runtime.Chain(runtime.run(prefix, [], "concat", [runtime.lookupPath(a, [], ctx)], ctx, {}), ctx, mode)
        const hit = runtime.run(joined, [], "includes", [undefined, max - 1], ctx, {})
        const lost = runtime.lookupPath(joined, [max], ctx), search = runtime.run(joined, [], "includes", [undefined, max], ctx, {})
        p.resolve(1)
        await new Promise(setImmediate)
        const peek = result => Promise.race([result, Promise.resolve("held")])
        const cause = await peek(lost)
        assert.equal(await peek(hit), true)
        assert.equal(cause.kind, runtime.ERROR_KIND.InvalidArrayLength)
        assert.equal(await peek(search), cause)
        q.resolve(1); t.resolve(0)
    })

    it("assigns an open concat length with bounded point work", async () => {
        const ctx = { execution: new Execution(), errorContext: "open resize" }, tail = Promise.withResolvers()
        const source = new runtime.Chain(["A"], ctx, runtime.CHAIN_MODE.Unordered)
        const a = new runtime.Chain(runtime.run(source, [], "concat", [tail.promise], ctx, {}), ctx)
        const region = ArrayView.region(runtime.lookupPath(a, [], ctx), ctx), versionAt = region.versionAt
        let points = 0
        region.versionAt = function (...args) {
            assert(++points <= 16, "resize visited unrequested sparse positions")
            return versionAt.apply(this, args)
        }
        try {
            assert.equal(await runtime.assignPath(a, ["length"], 4096, ctx), undefined)
        } finally { delete region.versionAt }
        assert.equal(runtime.lookupPath(a, ["length"], ctx), 4096)
        tail.resolve(["B"])
        assert.equal(await runtime.lookupPath(a, [1], ctx), "B")
        assert.equal(await runtime.lookupPath(a, [4095], ctx), undefined)
    })

    it("retains the Array for exact repair when a computed length write fails after key selection", async () => {
        for (const mode of Object.values(runtime.CHAIN_MODE)) for (const path of [[], ["a"]])
        for (const reject of [false, true]) {
            const ctx = { execution: new Execution(), errorContext: "computed length" }
            const original = ["A", , "C"], source = new runtime.Chain(path.length ? { a: original } : original, ctx, mode)
            const before = runtime.capturePath(source, path, ctx, mode)
            const key = Promise.withResolvers(), value = Promise.withResolvers()
            const cause = runtime.validationError("length input", ctx, runtime.ERROR_KIND.OperationInputFailed)
            const write = runtime.assignPath(source, [...path, key.promise], value.promise, ctx, path.length + 1, path.length)
            key.resolve("length")
            await new Promise(setImmediate)
            if (reject) value.reject(cause)
            else value.resolve(-1)
            await write
            const failure = await runtime.lookupPath(source, path, ctx)
            if (reject) assert.equal(failure, cause)
            else assert.equal(failure.kind, runtime.ERROR_KIND.InvalidArrayLength)
            assert.deepEqual(await runtime.export(before, [], ctx), original)
            await runtime.repairPath(source, path, ctx)
            assert.deepEqual(await runtime.export(source, path, ctx), original)
        }
    })

    it("preserves clipped historical thresholds across selections near the safe-integer limit", async () => {
        const ctx = { execution: new Execution(), errorContext: "clipped widths" }
        const k = Number.MAX_SAFE_INTEGER, source = LinkedWidth.pending(0, 12, ctx)
        const selectors = [], questions = []
        let last = source, values = Array.from({ length: 13 }, (_, i) => i)
        for (const [offset, floor, ceiling] of [[k - 6, 0, k], [-(k - 4), 1, 4], [k - 2, 0, k], [-(k - 2), 0, 12]]) {
            const projected = projectedCount(last, offset, ctx, floor, ceiling)
            last = LinkedWidth.pending(projected.minimum, projected.maximum, ctx)
            selectors.push([last, projected])
            const state = new LengthState(0, last)
            values = values.map(n => {
                const shifted = BigInt(n) + BigInt(offset)
                return shifted < BigInt(floor) ? floor : shifted > BigInt(ceiling) ? ceiling : Number(shifted)
            })
            for (const index of [undefined, ...values, ...values]) {
                const owner = new OperationOwner(ctx), capture = state.capture(owner, index)
                const q = { values: values.map(n => index === undefined ? n : index < n) }
                Promise.resolve(capture?.read ? capture.read() : capture).then(n => { q.answer = n })
                if (capture?.read && questions.length % 7 === 0) { owner.close(); q.released = true }
                questions.push(q)
            }
        }
        for (const [selector, width] of selectors.reverse()) selector.select(width)
        for (const [lo, hi] of [[0, 12], [1, 8], [2, 5], [3, 5], [4, 4]]) {
            source.narrow(lo, hi)
            await new Promise(setImmediate)
            for (const q of questions) {
                const possible = new Set(q.values.slice(lo, hi + 1))
                assert.equal(q.answer, !q.released && possible.size === 1 ? q.values[lo] : undefined)
            }
        }
    })

    it("exposes each determined indexed placement while an adjacent entry keeps the captured length open", async () => {
        const held = Symbol("held"), peek = value => Promise.race([value, Promise.resolve(held)])
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered])
        for (const timing of ["ready", "sync", "deferred"])
        for (const key of [5, 6]) for (const lower of [[], [undefined], ["four"]]) for (const create of [false, true]) {
            const { ctx, tail, source, open, call, wrap } = indexedCapture(mode, timing)
            const low = open(4), high = open(key), copy = wrap(call(source, "concat", []))
            const point = runtime.lookupPath(copy, [4], ctx), range = wrap(call(copy, "slice", [4, 5]))
            const slice = runtime.export(range, [], ctx), length = runtime.lookupPath(copy, ["length"], ctx)
            tail.resolve([])
            await low(...lower)
            await new Promise(setImmediate)
            assert.equal(await peek(point), lower[0])
            assert.equal(await peek(call(copy, "at", [4])), lower[0])
            assert.deepEqual(await peek(slice), lower.length ? lower : held)
            assert.equal(await peek(length), held)
            await (create ? high("high") : high())
            const expected = ["A"]
            if (lower.length) expected[4] = lower[0]
            if (create) expected[key] = "high"
            assert.deepEqual(await slice, expected.slice(4, 5))
            assert.deepEqual(await runtime.export(copy, [], ctx), expected)
        }
    })

    it("captures possible indexed entries without inspecting an empty physical window", async () => {
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered]) {
            const ctx = { execution: new Execution(), errorContext: "empty physical window" }
            let capturing = false
            const input = new Proxy([], { ownKeys(target) {
                if (capturing) throw new Error("unneeded storage read")
                return Reflect.ownKeys(target)
            } })
            const source = new runtime.Chain(input, ctx, mode), high = Promise.withResolvers()
            const entry = runtime.enter(source, [8], ctx, true, child => high.promise.then(() => runtime.assignPath(child, [], "H", ctx)))
            capturing = true
            const copy = new runtime.Chain(runtime.run(source, [], "concat", [], ctx, {}), ctx, mode)
            capturing = false
            assert.equal(await Promise.race([runtime.lookupPath(copy, [4], ctx), Promise.resolve("held")]), undefined)
            high.resolve()
            await entry
            const expected = Array(9)
            expected[8] = "H"
            assert.deepEqual(await runtime.export(copy, [], ctx), expected)
        }
    })

    it("keeps an indexed window at its original position through copies and crops", async () => {
        const held = Symbol("held"), peek = value => Promise.race([value, Promise.resolve(held)])
        for (const mode of [runtime.CHAIN_MODE.Sequential, runtime.CHAIN_MODE.Unordered])
        for (const suffix of [[], ["B", "C", "D", "E"]]) for (const create of [false, true]) {
            const { ctx, tail, source, open, call, wrap } = indexedCapture(mode)
            const moving = wrap(call(source, "concat", [["R"]]))
            const high = open(8), copy = wrap(call(source, "concat", [])), crop = wrap(call(copy, "slice", [0, 8]))
            const point = call(copy, "at", [4]), cropped = call(crop, "at", [4]), relative = call(moving, "at", [1])
            const untilHigh = [runtime.lookupPath(copy, ["length"], ctx), runtime.lookupPath(copy, [8], ctx)]
            for (const read of [point, cropped, relative, ...untilHigh]) assert.equal(await peek(read), held)
            tail.resolve(suffix)
            await new Promise(setImmediate)
            assert.equal(await peek(relative), suffix[0] ?? "R")
            assert.equal(await peek(point), suffix[3])
            assert.equal(await peek(cropped), suffix[3])
            for (const read of untilHigh) assert.equal(await peek(read), held)
            await (create ? high("high") : high())
            const expected = ["A", ...suffix]
            if (create) expected[8] = "high"
            assert.deepEqual(await runtime.export(copy, [], ctx), expected)
            assert.deepEqual(await runtime.export(crop, [], ctx), expected.slice(0, 8))
        }
    })

    it("publishes proved growth through copies and numeric captures while a higher index stays open", async () => {
        const ctx = { execution: new Execution(), errorContext: "captured growth" }
        const source = new runtime.Chain(["X"], ctx, runtime.CHAIN_MODE.Sequential)
        const first = Promise.withResolvers(), last = Promise.withResolvers()
        let inside
        const low = runtime.enter(source, [4], ctx, true, child => { inside = child; return first.promise })
        const high = runtime.enter(source, [8], ctx, true, () => last.promise)
        const widthOnly = captureSequence(runtime.lookupPath(source, [], ctx), ctx, { limit: 0, keepExtent: true })
        const wrap = v => new runtime.Chain(v, ctx, runtime.CHAIN_MODE.Sequential)
        const copy = wrap(runtime.run(source, [], "concat", [], ctx, {}))
        const cropped = wrap(runtime.run(copy, [], "slice", [0, 3], ctx, {}))
        let full, short, includesIndex
        Promise.resolve(inRange(widthOnly, 2, ctx)).then(result => { includesIndex = result })
        Promise.resolve(runtime.lookupPath(copy, ["length"], ctx)).then(n => { full = n })
        Promise.resolve(runtime.lookupPath(cropped, ["length"], ctx)).then(n => { short = n })
        runtime.assignPath(source, [14], "later", ctx)
        runtime.assignPath(inside, [], "four", ctx)
        first.resolve()
        await low
        await new Promise(setImmediate)
        assert.equal(includesIndex, true)
        assert.equal(short, 3)
        assert.equal(full, undefined)
        last.resolve()
        await high
        await new Promise(setImmediate)
        assert.equal(full, 5)
        assert.deepEqual(await runtime.export(copy, [], ctx), ["X", , , , "four"])
        assert.equal(await runtime.lookupPath(source, ["length"], ctx), 15)
    })

    it("keeps an earlier unfinished index inside a later assigned length on a concat result", async () => {
        for (const fail of [false, true]) {
            const ctx = { execution: new Execution(), errorContext: "resize during index creation" }
            const chain = new runtime.Chain(concatFromInterior([1, 2], ctx), ctx)
            const gate = Promise.withResolvers()
            const entry = runtime.enter(chain, [2], ctx, true, inside => gate.promise.then(() =>
                runtime.assignPath(inside, fail ? ["missing"] : [], 7, ctx)))
            runtime.assignPath(chain, ["length"], 4, ctx)
            assert.equal(runtime.lookupPath(chain, ["length"], ctx), 4)
            const value = runtime.lookupPath(chain, [2], ctx)
            gate.resolve()
            await entry
            if (fail) {
                assert(runtime.isPoisonError(await value))
                runtime.repairPath(chain, [2], ctx)
                assert.deepEqual(await runtime.export(chain, [], ctx), [1, 2, , ,])
            } else assert.equal(await value, 7)
        }
    })

    it("unregisters delivered length questions while their owner remains open", async () => {
        const work = new OperationOwner({ execution: new Execution(), errorContext: "delivered length cleanup" })
        for (let index = 0; index < 100; index++) {
            const state = new LengthState(0), source = state.add(6)
            const captured = state.capture(work)
            const pending = captured.read()
            assert.equal(work.releases.size, 1)
            source.complete(index % 2 === 0 ? source.bound : 0)
            assert.equal(work.open, true)
            assert.equal(work.releases, undefined, "Delivered questions cannot accumulate until owner closure")
            assert.equal(state.retentions, 0)
            assert.equal(await pending, index % 2 === 0 ? 6 : 0)
        }
        work.close()
    })

    for (const created of [false, true]) {
        it(`keeps possible growth logical and preserves earlier questions, created=${created}`, async () => {
            const context = { execution: new Execution(), errorContext: "possible growth" }, storage = [1, 2]
            const chain = new runtime.Chain(storage, context, runtime.CHAIN_MODE.Complete), hold = Promise.withResolvers()
            const entry = runtime.enter(chain, [5], context, true, inside => hold.promise.then(() => {
                if (created) runtime.assignPath(inside, [], 5, context)
            }))
            const view = chain._state.value
            assert.equal(ArrayView.minimumLength(view, context), 2)
            assert.equal(ArrayView.readyLength(view, context), undefined)
            assert.equal(storage.length, 2)
            assert.equal(Object.hasOwn(storage, 5), false)
            const earlier = runtime.lookupPath(chain, ["length"], context)
            runtime.assignPath(chain, [7], 7, context)
            assert.equal(runtime.lookupPath(chain, ["length"], context), 8)
            // Derivation can share the now-known range while the older question
            // still waits for its own prefix. Later writes must preserve the shared backing.
            const appended = runtime.run(chain, [], "concat", [[9]], context, {})
            const output = new runtime.Chain(appended, context)
            assert.equal(arrayBacking(appended, context), storage)
            hold.resolve()
            await entry
            assert.equal(await earlier, created ? 6 : 2)
            const expected = [1, 2]
            expected.length = 8
            if (created) expected[5] = 5
            expected[7] = 7
            assert.deepEqual(await runtime.export(output, [], context), expected.concat(9))
            assert.deepEqual(await runtime.export(chain, [], context), expected)
            assert.equal(storage.length, 9)
        })
    }

    it("reuses unchanged backing after a no-op entry", async () => {
        const context = { execution: new Execution(), errorContext: "no-op backing reuse" }, storage = [1, 2]
        const chain = new runtime.Chain(storage, context, runtime.CHAIN_MODE.Complete), hold = Promise.withResolvers()
        const entry = runtime.enter(chain, [9], context, true, () => hold.promise)
        assert.equal(storage.length, 2)
        hold.resolve()
        await entry
        assert.equal(runtime.lookupPath(chain, ["length"], context), 2)
        const appended = runtime.run(chain, [], "concat", [[3]], context, {})
        assert.equal(arrayBacking(appended, context), storage)
        assert.deepEqual(storage, [1, 2, 3])
        assert.deepEqual(runtime.export(chain, [], context), [1, 2])
        assert.deepEqual(runtime.export(new runtime.Chain(appended, context), [], context), [1, 2, 3])
    })

    it("starts new length history without retargeting earlier questions", async () => {
        const context = { execution: new Execution(), errorContext: "successive length histories" }, chain = new runtime.Chain([], context)
        const first = Promise.withResolvers(), second = Promise.withResolvers()
        const earlierEntry = runtime.enter(chain, [5], context, true, () => first.promise)
        const earlierLength = runtime.lookupPath(chain, ["length"], context)
        runtime.assignPath(chain, [7], 7, context)
        assert.equal(runtime.lookupPath(chain, ["length"], context), 8)
        const laterEntry = runtime.enter(chain, [9], context, true, inside => second.promise.then(() =>
            runtime.assignPath(inside, [], 9, context)))
        const laterLength = runtime.lookupPath(chain, ["length"], context)
        second.resolve()
        await laterEntry
        assert.equal(await laterLength, 10)
        first.resolve()
        await earlierEntry
        assert.equal(await earlierLength, 0)
        assert.equal(runtime.lookupPath(chain, ["length"], context), 10)
    })

    it("copies before entering storage shared with another view", async () => {
        const context = { execution: new Execution(), errorContext: "occupied tail" }, storage = [1, 2]
        const chain = new runtime.Chain(storage, context, runtime.CHAIN_MODE.Complete)
        const longer = runtime.run(chain, [], "concat", [[3]], context, {})
        const retained = new runtime.Chain(longer, context)
        const hold = Promise.withResolvers()
        const entry = runtime.enter(chain, [5], context, true, inside => hold.promise.then(() =>
            runtime.assignPath(inside, [], 6, context)))
        const owned = readLanguageProperty(chain._state, "value", context)
        assert.notEqual(arrayBacking(owned, context), storage)
        assert.equal(arrayBacking(owned, context).length, 2)
        assert.deepEqual(storage, [1, 2, 3])
        hold.resolve()
        await entry
        assert.deepEqual(runtime.export(chain, [], context), [1, 2, , , , 6])
        assert.deepEqual(runtime.export(retained, [], context), [1, 2, 3])
    })

    for (const start of [0, 1]) {
        it(`preserves source length when a shared slice is extended, start=${start}`, () => {
            const context = { execution: new Execution(), errorContext: "derived tail growth" }
            const source = new runtime.Chain([1, 2], context, runtime.CHAIN_MODE.Complete)
            const sliced = new runtime.Chain(runtime.run(source, [], "slice", [start], context, {}), context, runtime.CHAIN_MODE.Complete)
            const grown = new runtime.Chain(runtime.run(sliced, [], "concat", [[3]], context, {}), context)

            assert.equal(runtime.lookupPath(source, ["length"], context), 2)
            assert.deepEqual(runtime.export(source, [], context), [1, 2])
            assert.deepEqual(runtime.export(sliced, [], context), [1, 2].slice(start))
            assert.deepEqual(runtime.export(grown, [], context), [...[1, 2].slice(start), 3])
            assert.equal(context.execution.fatalError, null)
        })
    }

    for (const projected of [false, true]) {
        it(`preserves shared backing without a physical tail, projected=${projected}`, () => {
            const context = { execution: new Execution(), errorContext: "shared equal bounds" }, storage = [1, 2]
            const chain = new runtime.Chain(storage, context)
            if (projected) runtime.enter(chain, [5], context, true, () => undefined)
            const retained = runtime.run(chain, [], "slice", [], context, {})
            const output = new runtime.Chain(retained, context)
            assert.equal(arrayBacking(retained, context), storage)
            assert.equal(storage.length, 2)
            runtime.assignPath(chain, [0], 9, context)
            assert.notEqual(arrayBacking(chain._state.value, context), storage)
            assert.deepEqual(runtime.export(chain, [], context), [9, 2])
            assert.deepEqual(runtime.export(output, [], context), [1, 2])
        })
    }

    it("keeps truncated values absent after indexed mutation and later growth", () => {
        const context = { execution: new Execution(), errorContext: "shrink then grow" }, storage = [1, 2, 3]
        const chain = new runtime.Chain(storage, context)
        runtime.enter(chain, [5], context, true, () => undefined)
        runtime.assignPath(chain, ["length"], 1, context)
        assert.equal(storage.length, 3)
        runtime.assignPath(chain, [0], 9, context)
        assert.notEqual(arrayBacking(chain._state.value, context), storage)
        runtime.assignPath(chain, ["length"], 3, context)
        assert.deepEqual(runtime.export(chain, [], context), [9, , ,])
    })

    it("keeps discarded region placements absent when a later indexed write grows the Array", () => {
        const ctx = { execution: new Execution(), errorContext: "truncate a remap" }
        const array = new runtime.Chain(new Array(96), ctx)
        runtime.run(array, [], "fill", ["old"], ctx, { mutationScopeDepth: 0 })
        const earlier = runtime.capturePath(array, [], ctx)
        runtime.assignPath(array, ["length"], 2, ctx)
        runtime.assignPath(array, [6], "new", ctx)
        assert.deepEqual(runtime.export(array, [], ctx), ["old", "old", , , , , "new"])
        assert.equal(runtime.lookupPath(earlier, [4], ctx), "old")
    })

    for (const shared of [false, true]) {
        it(`copies only the retained range for length assignment, shared=${shared}`, () => {
            const context = { execution: new Execution(), errorContext: "bounded resize copy" }
            let discardedReads = 0, subscriptions = 0
            const storage = [1, 2, 3, 4, { then(resolve) { subscriptions++; resolve(5) } }]
            if (!shared) Object.defineProperty(storage, "length", { writable: false })
            const source = new Proxy(storage, {
                getOwnPropertyDescriptor(target, key) {
                    if (/^[1-4]$/.test(key)) discardedReads++
                    return Reflect.getOwnPropertyDescriptor(target, key)
                },
            })
            const chain = new runtime.Chain(source, context)
            if (shared) runtime.lookupPath(chain, [], context)
            discardedReads = 0
            const preparedSubscriptions = subscriptions

            assert.equal(runtime.assignPath(chain, ["length"], 1, context), undefined)
            assert.equal(discardedReads, 0, "copying must not inspect discarded elements")
            assert.equal(subscriptions, preparedSubscriptions, "copying must not consume discarded payloads again")
            assert.deepEqual(runtime.export(chain, [], context), [1])
            assert.equal(storage.length, 5)
            verifyRefCounts(context, chain._state)
        })
    }
    it("preserves independent backing and length after COW", async () => {
        const context = { execution: new Execution(), errorContext: "copied length" }, storage = [1, 2]
        const chain = new runtime.Chain(storage, context, runtime.CHAIN_MODE.Complete), hold = Promise.withResolvers()
        const entry = runtime.enter(chain, [9], context, true, () => hold.promise)
        const earlier = new runtime.Chain(runtime.lookupPath(chain, [], context), context, runtime.CHAIN_MODE.Complete)
        runtime.assignPath(chain, [0], 8, context)
        const copiedBacking = arrayBacking(chain._state.value, context)
        assert.notEqual(copiedBacking, storage)
        assert.equal(copiedBacking.length, 2)
        hold.resolve()
        await entry
        await flushMicrotasks()
        const first = runtime.run(earlier, [], "concat", [[3]], context, {})
        const second = runtime.run(chain, [], "concat", [[4]], context, {})
        assert.equal(arrayBacking(first, context), storage)
        assert.equal(arrayBacking(second, context), copiedBacking)
        assert.deepEqual(storage, [1, 2, 3])
        assert.deepEqual(copiedBacking, [8, 2, 4])
    })

    it("prepares native receiver length after no-growth completion", async () => {
        const context = { execution: new Execution(), errorContext: "native receiver length" }
        const chain = new runtime.Chain({ items: [1, 2], size() { return this.items.length } }, context)
        const hold = Promise.withResolvers()
        const entry = runtime.enter(chain, ["items", 9], context, true, () => hold.promise)
        const size = runtime.run(chain, [], "size", [], context, {})
        hold.resolve()
        await entry
        assert.equal(await size, 2)
    })

    it("protects imported storage through entry and resize", async () => {
        const context = { execution: new Execution(), errorContext: "imported tail" }, original = [1, 2]
        let writes = 0
        const source = new Proxy(original, {
            set() { writes++; throw new Error("imported storage was written") },
            defineProperty() { writes++; throw new Error("imported storage was written") },
        })
        const chain = new runtime.ContextChain(source, context), hold = Promise.withResolvers()
        const entry = runtime.enter(chain, [7], context, true, () => hold.promise)
        assert.equal(writes, 0)
        assert.deepEqual(original, [1, 2])
        hold.resolve()
        await entry
        runtime.run(chain, [], "push", [3], context, { mutationScopeDepth: 0 })
        assert.deepEqual(runtime.export(chain, [], context), [1, 2, 3])
        assert.deepEqual(original, [1, 2])
        assert.equal(writes, 0)
    })

    it("keeps sparse traversal bounded beside possible growth", async () => {
        const context = { execution: new Execution(), errorContext: "sparse pending growth" }
        const storage = new Array(100000)
        storage[0] = 1
        let descriptors = 0
        const source = new Proxy(storage, {
            getOwnPropertyDescriptor(target, key) { descriptors++; return Reflect.getOwnPropertyDescriptor(target, key) },
        })
        const chain = new runtime.Chain(source, context), hold = Promise.withResolvers()
        const entry = runtime.enter(chain, [200000], context, true, () => hold.promise)
        descriptors = 0
        const error = runtime.hasError(chain, [], context)
        assert(descriptors < 20, `Sparse traversal read ${descriptors} descriptors`)
        hold.resolve()
        await entry
        assert.equal(await error, false)
    })

    it("commits index growth without a fallible length read after the write", () => {
        const context = { execution: new Execution(), errorContext: "atomic Array growth" }
        let written = false
        const chain = new runtime.ContextChain({
            make() {
                this.items = new Proxy([1], {
                    get(target, key, receiver) {
                        if (key === "length" && written) throw new Error("post-write length read")
                        return Reflect.get(target, key, receiver)
                    },
                    defineProperty(target, key, descriptor) {
                        const result = Reflect.defineProperty(target, key, descriptor)
                        if (key === "2") written = true
                        return result
                    },
                })
            },
        }, context)
        runtime.run(chain, [], "make", [], context, { mutationScopeDepth: 0 })
        const result = runtime.assignPath(chain, ["items", 2], 3, context)
        written = false
        assert.equal(result, undefined)
        assert.deepEqual(runtime.export(chain, ["items"], context), [1, , 3])
    })

    for (const reverse of [false, true]) {
        it(`issues independent element entries without copying or multiplying length work, reverse=${reverse}`, async () => {
            const count = 256, context = { execution: new Execution(), errorContext: "independent element entries" }
            const chain = new runtime.Chain([], context)
            const holds = Array.from({ length: count }, () => Promise.withResolvers())
            let owned
            const entries = holds.map((hold, index) => {
                const entry = runtime.enter(chain, [index], context, true,
                    inside => hold.promise.then(() => runtime.assignPath(inside, [], index, context)))
                const current = readLanguageProperty(chain._state, "value", context)
                owned ??= current
                assert.equal(current, owned)
                return entry
            })
            const reads = countLinkReads(metaOf(owned, context).arrayRange.lengthState)
            for (let turn = 0; turn < count; turn++) {
                const index = reverse ? count - turn - 1 : turn
                holds[index].resolve()
                await entries[index]
            }
            assert.deepEqual(await runtime.export(chain, [], context), Array.from({ length: count }, (_, index) => index))
            assert(reads() < count * 64, `Entry completion used ${reads()} link reads`)
        })
    }

    it("captures many reads with one notification per source and no history copies", () => {
        const count = 256, state = new LengthState(0)
        const sources = Array.from({ length: count }, (_, index) => state.add(index + 1))
        const reads = countLinkReads(state)
        const captures = Array.from({ length: count }, () => state.capture())
        assert(sources.every(source => lengthNotificationCount(source) === 1))
        assert(reads() < count * 16, `Captures used ${reads()} link reads`)
        state.grow(count + 1) // Earlier markers must exclude later growth.
        for (const source of sources) source.complete(0)
        for (const capture of captures) assert.equal(capture.read(), 0)
        assert.equal(state.minimum, count + 1)
        assert.equal(state.head, undefined)
    })

    it("releases captures independently from other length questions", async () => {
        const state = new LengthState(0), source = state.add(6)
        const owner = new OperationOwner({ execution: new Execution(), errorContext: "capture lifetime" })
        const discarded = state.capture(owner), retained = state.capture()
        const pending = state.resolve(owner, value => value)
        owner.close()
        discarded.release()
        assert.equal(lengthNotificationCount(source), 1, "The retained capture still needs its answer")
        source.complete(source.bound)
        assert.equal(retained.read(), 6)
        assert.equal(state.head, undefined)
        // Closing the owner releases its question; it does not settle its wait.
        assert(pending instanceof Promise)
    })

    it("matches an independent model for captures across forks and closure", async () => {
        const random = createRandom(0x9fc319)
        const pick = n => randomInteger(random, n)
        const bounds = facts => [Math.max(0, ...facts.map(fact => fact.value ?? 0)),
            Math.max(0, ...facts.map(fact => fact.value ?? fact.bound))]
        for (let run = 0; run < 160; run++) {
            const states = [{ state: new LengthState(0), facts: [] }], sources = [], captures = [], questions = []
            for (let turn = 0; turn < 50; turn++) {
                const { state, facts } = states[pick(states.length)], action = pick(8)
                if (action === 0) {
                    const fact = { bound: pick(30) + 1 }
                    facts.push(fact)
                    sources.push({ fact, source: state.add(fact.bound) })
                } else if (action === 1) {
                    const value = pick(35)
                    facts.push({ bound: value, value })
                    state.grow(value)
                } else if (action === 2 && sources.length) {
                    const { fact, source } = sources[pick(sources.length)]
                    if (fact.value === undefined) {
                        fact.value = pick(2) ? fact.bound : 0
                        source?.complete(fact.value)
                    }
                } else if (action === 3) captures.push({ length: state.capture(), facts: facts.slice() })
                else if (action === 4) {
                    const copy = state.fork()
                    states.push({ state: typeof copy === "number" ? new LengthState(copy) : copy, facts: facts.slice() })
                } else if (action === 5) {
                    const work = new OperationOwner({ execution: new Execution(), errorContext: "mixed length questions" })
                    const question = { work, index: pick(2) ? pick(35) : undefined, facts: facts.slice() }
                    state.resolve(work, value => { question.answer = value }, question.index)
                    questions.push(question)
                } else if (action === 6 && captures.length) captures.splice(pick(captures.length), 1)[0].length.release?.()
                else if (action === 7 && questions.length) questions[pick(questions.length)].work.close()
                await flushMicrotasks()
                // Leave most captures unread, so later reads exercise lazy refresh.
                if (captures.length) {
                    const index = pick(captures.length), capture = captures[index], [low, high] = bounds(capture.facts)
                    if (low === high) {
                        assert.equal(typeof capture.length === "number" ? capture.length : capture.length.read(), low)
                        captures.splice(index, 1)
                    }
                }
                for (const question of questions) {
                    if (!question.work.open) continue
                    const [low, high] = bounds(question.facts)
                    question.expected ??= question.index === undefined ? low === high ? low : undefined :
                        question.index < low ? true : question.index >= high ? false : undefined
                    assert.equal(question.answer, question.expected)
                }
            }
            for (const { fact, source } of sources) if (fact.value === undefined) {
                fact.value = 0
                source?.complete(0)
            }
            for (const { length, facts } of captures)
                assert.equal(typeof length === "number" ? length : length.read(), bounds(facts)[0])
            for (const question of questions) question.work.close()
        }
    })

    for (const largestFirst of [false, true]) {
        it(`reclaims dominated growth before repeated ready reads, largest first=${largestFirst}`, () => {
            const count = 1000, state = new LengthState(0)
            const largest = largestFirst ? state.add(count + 1) : undefined
            const sources = Array.from({ length: count }, (_, index) => state.add(index + 1))
            const last = largest ?? state.add(count + 1)
            const work = new OperationOwner({ execution: new Execution(), errorContext: "dominated growth" })
            const reads = countLinkReads(state)
            last.complete(last.bound)
            assert.equal(state.resolve(work, value => value), count + 1)
            assert(!state.head, "Dominated contributions were not reclaimed")
            for (let index = count - 1; index >= 0; index--) {
                sources[index].complete(index % 2 === 0 ? sources[index].bound : 0)
                assert.equal(state.resolve(work, value => value), count + 1)
                assert.equal(state.resolve(work, value => value, count), true)
                assert.equal(state.resolve(work, value => value, count + 1), false)
            }
            assert(reads() < count * 64, `Ready reads used ${reads()} link reads`)
            assert(sources.every(source => lengthNotificationCount(source) === 0))
            work.close()
        })
    }

    for (const created of [false, true]) {
        it(`settles backwards without rescanning an unaffected prefix, created=${created}`, async () => {
            const count = 1000, state = new LengthState(0)
            const sources = Array.from({ length: count }, (_, index) => state.add(count - index))
            const work = new OperationOwner({ execution: new Execution(), errorContext: "incremental length settlement" })
            const pending = state.resolve(work, value => value)
            const reads = countLinkReads(state)
            for (let index = count - 1; index >= 0; index--) sources[index].complete(created ? sources[index].bound : 0)
            assert.equal(await pending, created ? count : 0)
            assert(reads() < count * 64, `Settlement used ${reads()} link reads`)
            assert.equal(state.head, undefined)
            assert(sources.every(source => lengthNotificationCount(source) === 0))
            work.close()
        })
    }

    it("updates subscriptions only where the last pending question changes", () => {
        const count = 1000, state = new LengthState(0)
        const sources = Array.from({ length: count }, (_, index) => state.add(index + 1))
        const reads = countLinkReads(state)
        const work = Array.from({ length: count }, () => {
            const owner = new OperationOwner({ execution: new Execution(), errorContext: "incremental length subscriptions" })
            state.resolve(owner, value => value)
            return owner
        })
        for (let index = count - 1; index >= 0; index--) work[index].close()
        assert(reads() < count * 32, `Subscription changes used ${reads()} link reads`)
        assert(sources.every(source => lengthNotificationCount(source) === 0))
    })

    it("refreshes an unobserved tail without adding its growth to earlier questions", async () => {
        const state = new LengthState(0), earlier = state.add(6), later = state.add(9)
        const work = new OperationOwner({ execution: new Execution(), errorContext: "partly observed length" })
        const exact = state.resolve(work, value => value)
        const range = state.resolve(work, value => value, 5)
        const copy = state.fork(), tail = state.add(12)
        tail.complete(tail.bound)
        assert.equal(lengthNotificationCount(tail), 0)
        later.complete(0) // Starts after the still-pending earlier source.
        assert.equal(state.minimum, 12)
        assert.equal(state.maximum, 12)
        assert.equal(copy.minimum, 0)
        assert.equal(copy.maximum, 6)
        earlier.complete(0)
        assert.equal(await exact, 0)
        assert.equal(await range, false)
        assert.equal(copy.minimum, 0)
        assert.equal(copy.maximum, 0)
        assert.equal(state.minimum, 12)
        work.close()
    })

    it("agrees with a branching oracle across active and lazy captures", async () => {
        let seed = 0x913adc
        const random = n => Math.floor(((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n)
        const bounds = facts => [Math.max(0, ...facts.map(source => source.value ?? 0)),
            Math.max(0, ...facts.map(source => source.value ?? source.bound))]
        for (let run = 0; run < 600; run++) {
            const startSeed = seed, context = { execution: new Execution(), errorContext: "branching length oracle" }
            const states = [{ state: new LengthState(0), facts: [] }], sources = [], questions = [], trace = []
            for (let turn = 0; turn < 55; turn++) {
                const branch = random(states.length), { state, facts } = states[branch], action = random(6)
                const command = { branch, action }
                trace.push(command)
                if (action === 0) {
                    const bound = command.bound = random(30) + 1, fact = { bound }
                    sources.push({ source: state.add(bound), fact })
                    facts.push(fact)
                } else if (action === 1) {
                    const value = command.value = random(35)
                    state.grow(value)
                    facts.push({ value })
                } else if (action === 2 && sources.length) {
                    const { source, fact } = sources[command.source = random(sources.length)]
                    if (fact.value === undefined) {
                        fact.value = command.value = random(2) ? fact.bound : 0
                        source?.complete(fact.value)
                    }
                } else if (action === 3) {
                    const copy = state.fork()
                    states.push({ state: typeof copy === "number" ? new LengthState(copy) : copy, facts: facts.slice() })
                } else if (action === 4) {
                    const index = command.index = random(2) ? random(35) : undefined
                    const work = new OperationOwner(context), question = { facts: facts.slice(), index, work }
                    questions.push(question)
                    state.resolve(work, value => question.answer = value, index)
                } else if (action === 5 && questions.length) {
                    questions[command.question = random(questions.length)].work.close()
                }
                await flushMicrotasks()
                const message = `seed=${startSeed}, turn=${turn}: ${JSON.stringify(trace)}`
                for (const question of questions) {
                    if (!question.work.open) continue
                    const [minimum, maximum] = bounds(question.facts)
                    question.expected ??= question.index === undefined
                        ? minimum === maximum ? minimum : undefined
                        : question.index < minimum ? true : question.index >= maximum ? false : undefined
                    assert.equal(question.answer, question.expected, message)
                }
                // Vary which inactive copies get read; inspecting every copy
                // on every turn would hide stale state in incremental updates.
                const inspected = states[random(states.length)]
                assert.deepEqual([inspected.state.minimum, inspected.state.maximum], bounds(inspected.facts), message)
            }
            for (const { state, facts } of states) {
                assert.deepEqual([state.minimum, state.maximum], bounds(facts))
            }
            for (const question of questions) question.work.close()
        }
    })

    it("agrees with an independent prefix oracle across settlement and capture orders", async () => {
        const generator = createRandom(9)
        const random = n => randomInteger(generator, n)
        const coverage = new Set()
        for (let schedule = 0; schedule < 1000; schedule++) {
            const state = new LengthState(random(3))
            const baseline = state.baseline
            const sources = []
            const questions = []
            const work = new OperationOwner({ execution: new Execution(), errorContext: "length oracle" })
            function ask(index) {
                const question = { index, prefix: [...sources] }
                questions.push(question)
                const answer = state.resolve(work, value => { question.answer = value; return value }, index)
                coverage.add(`${index === undefined ? "length" : index % 2 ? "odd" : "even"}:${answer instanceof Promise ? "pending" : "ready"}`)
                if (!(answer instanceof Promise)) assert.notEqual(question.answer, undefined)
            }
            for (let turn = 0; turn < 12; turn++) {
                const action = random(4)
                if (action === 0 || sources.length === 0) {
                    const bound = random(9) + 1
                    sources.push({ bound, source: state.add(bound) })
                } else if (action === 1) {
                    const source = sources[random(sources.length)]
                    if (source.value === undefined) {
                        source.value = random(2) ? source.bound : 0
                        source.source?.complete(source.value)
                    }
                } else if (action === 2) {
                    const value = random(10)
                    sources.push({ bound: value, value })
                    state.grow(value)
                } else ask(random(2) ? random(10) : undefined)
                await flushMicrotasks()
                for (const question of questions) {
                    if (question.expected !== undefined) continue
                    const minimum = Math.max(baseline, ...question.prefix.map(source => source.value ?? 0))
                    const maximum = Math.max(minimum, ...question.prefix.map(source => source.value ?? source.bound))
                    question.expected = question.index === undefined
                        ? minimum === maximum ? minimum : undefined
                        : question.index < minimum ? true : question.index >= maximum ? false : undefined
                    assert.equal(question.answer, question.expected, `schedule ${schedule}, turn ${turn}`)
                }
            }
            work.close()
        }
        for (const kind of ["length", "even", "odd"]) for (const readiness of ["ready", "pending"])
            assert(coverage.has(`${kind}:${readiness}`), `missing ${kind} ${readiness} question`)
    })

    it("answers later dominated captures without crossing an earlier watcher", async () => {
        const state = new LengthState(0)
        const work = new OperationOwner({ execution: new Execution(), errorContext: "length boundaries" })
        const source = state.add(6)
        let first
        const pending = state.resolve(work, value => first = value)
        const inRange = state.resolve(work, value => value, 5)
        const copy = state.fork()
        state.grow(8)
        assert.equal(state.resolve(work, value => value), 8)
        assert.equal(first, undefined)
        source.complete(0)
        await pending
        assert.equal(first, 0)
        assert.equal(await inRange, false)
        assert.equal(copy.resolve(work, value => value), 0)
        assert.equal(state.minimum, 8)
        assert.equal(state.head, undefined)
        work.close()
    })

    it("coalesces settled history behind an unresolved head and releases closed watchers", () => {
        const state = new LengthState(0)
        const work = new OperationOwner({ execution: new Execution(), errorContext: "length reclamation" })
        const source = state.add(100000)
        state.resolve(work, value => value)
        for (let length = 1; length <= 10000; length++) state.grow(length)
        let count = 0
        for (let node = state.head; node; node = node.next) count++
        assert.equal(count, 3)
        work.close()
        assert.equal(state.head.next, state.tail)
        source.complete(0)
        assert.equal(state.minimum, 10000)
        assert.equal(state.head, undefined)
    })

    it("subscribes captured sequences only while a question needs delivery", async () => {
        const state = new LengthState(0), source = state.add(6)
        const copies = Array.from({ length: 1000 }, () => state.fork())
        assert.equal(lengthNotificationCount(source), 0)
        const work = new OperationOwner({ execution: new Execution(), errorContext: "fork subscriptions" })
        const pending = copies[0].resolve(work, value => value)
        assert.equal(lengthNotificationCount(source), 1)
        state.grow(8)
        assert.equal(state.minimum, 8)
        source.complete(source.bound)
        assert.equal(await pending, 6)
        assert.equal(lengthNotificationCount(source), 0)
        for (const copy of copies) {
            assert.equal(copy.minimum, 6)
            assert.equal(copy.maximum, 6)
            assert.equal(copy.head, undefined)
        }
        assert.equal(state.minimum, 8)
        work.close()
    })

    it("invalidates only retained dependent sequences and releases their counter registrations", () => {
        const state = new LengthState(0)
        state.retain()
        const shared = state.add(6), copy = state.fork()
        copy.retain()
        const privateSource = copy.add(9)
        assert.notEqual(state.outcomes, copy.outcomes)
        assert.equal(shared.consumers.size, 2)
        const before = state.outcomes.revision
        privateSource.complete(0)
        assert.equal(state.outcomes.revision, before)
        assert.equal(copy.maximum, 6)
        copy.release()
        assert.equal(shared.consumers.size, 1)
        shared.complete(shared.bound)
        assert.equal(state.minimum, 6)
        assert.equal(copy.minimum, 6, "Inactive copies read the authoritative outcome when used")
        copy.retain()
        assert.equal(copy.maximum, 6)
        assert.equal(shared.consumers.size, 0)
        copy.release()
        state.release()
    })

    it("keeps independent captures subscribed after their Array's retention ends", async () => {
        const state = new LengthState(0)
        state.retain()
        const source = state.add(6), capture = state.capture()
        const work = new OperationOwner({ execution: new Execution(), errorContext: "detached shape capture" })
        const pending = state.resolve(work, value => value)
        state.release()
        assert.equal(source.consumers.size, 1)
        source.complete(0)
        assert.equal(await pending, 0)
        assert.equal(capture.read(), 0)
        assert.equal(state.retentions, 0)
        assert.equal(source.consumers.size, 0)
        assert.equal(lengthNotificationCount(source), 0)
        work.close()
    })

    for (const capture of [false, true]) it(`retires fork counters and restores captured outcomes: export=${capture}`, async () => {
        const ctx = { execution: new Execution(), errorContext: "retired length forks" }
        const source = new runtime.Chain([0], ctx), pause = Promise.withResolvers()
        const entry = runtime.enter(source, [3], ctx, true, child => pause.promise.then(() => {
            runtime.assignPath(child, [], 9, ctx)
        }))
        const state = metaOf(runtime.lookupPath(source, [], ctx), ctx).arrayRange.lengthState
        const outcome = state.head.source
        let retired, captured
        for (let index = 0; index < 40; index++) {
            const fork = new runtime.Chain(runtime.lookupPath(source, [], ctx), ctx)
            runtime.assignPath(fork, [0], index, ctx)
            retired = runtime.lookupPath(fork, [], ctx)
            if (capture && index === 39) captured = runtime.export(fork, [], ctx)
            runtime.assignPath(fork, [], null, ctx)
            await flushMicrotasks()
            assert.equal(metaOf(retired, ctx).relationshipsActive, false)
            assert.equal(outcome.consumers.size, capture && index === 39 ? 2 : 1)
        }
        pause.resolve()
        await entry
        assert.equal(outcome.consumers.size, 0)
        if (capture) assert.deepEqual(await captured, [39, , , 9])
        const restored = new runtime.Chain(runtime.import(retired, ctx), ctx)
        assert.equal(runtime.lookupPath(restored, ["length"], ctx), 4)
        assert.deepEqual(await runtime.export(restored, [], ctx), [39, , , 9])
        verifyRefCounts(ctx, source._state, restored._state)
    })

    it("drops a fork's subscriptions on closure without changing its captured outcomes", () => {
        const state = new LengthState(0), earlier = state.add(3), later = state.add(6)
        const copy = state.fork(), work = new OperationOwner({ execution: new Execution(), errorContext: "closed fork" })
        copy.resolve(work, value => value)
        assert.equal(lengthNotificationCount(earlier), 1)
        assert.equal(lengthNotificationCount(later), 1)
        work.close()
        assert.equal(lengthNotificationCount(earlier), 0)
        assert.equal(lengthNotificationCount(later), 0)
        earlier.complete(earlier.bound)
        assert.equal(copy.minimum, 3)
        assert.equal(copy.maximum, 6)
        later.complete(0)
        assert.equal(copy.minimum, 3)
        assert.equal(copy.maximum, 3)
    })
})
