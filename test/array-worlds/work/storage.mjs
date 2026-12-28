// Incumbent-only §8.2 split points. Keep the public inputs and outcomes
// when these private counters are replaced. No production import in L0.
import assert from "node:assert/strict"
import { resolve, sep } from "node:path"
import { pathToFileURL } from "node:url"
import { instrumentRuntime } from "../../runtime-transform.js"

const root = pathToFileURL(resolve(process.argv[2], "src") + sep)
let compactions = 0, rejectedWindow = 0, shifts = 0
globalThis.compactedSlice = () => compactions++
globalThis.skippedGrow = () => rejectedWindow++
globalThis.checkedShift = () => shifts++
const receipt = instrumentRuntime([
    ["array-remap.js", [["overrides >= ArrayView.storedIndexes(source, operationContext) / 4)) {",
        "$& globalThis.compactedSlice()"]]],
    ["array-view.js", [["if (count > 0 && range?.start > logicalLength) return",
        "if (count > 0 && range?.start > logicalLength) { globalThis.skippedGrow(); return }"]]],
    ["array-layout-methods.js", [["function sharesScalarBacking(receiver, ctx) {",
        "$& globalThis.checkedShift()"]]],
], true, root)
const r = await import(new URL("index.js", root))
const { ArrayView } = await import(new URL("array-view.js", root))
receipt("incumbent storage witnesses")

function setup(mode) {
    const ctx = { execution: new r.Execution(), errorContext: "Array work split" }
    const wrap = input => new r.Chain(input, ctx, mode)
    const observe = (a, method, ...args) => wrap(r.run(a, [], method, args, ctx, {}))
    const snapshot = a => r.capturePath(a, [], ctx)
    const get = (a, i) => r.lookupPath(a, [i], ctx)
    const exported = a => r.export(a, [], ctx)
    const regional = a => !!ArrayView.region(r.lookupPath(a, [], ctx), ctx)
    return { ctx, wrap, observe, snapshot, get, exported, regional }
}

async function compact(mode, n, k, region, expected) {
    const { ctx, wrap, observe, snapshot, get, exported, regional } = setup(mode)
    const p = Promise.withResolvers(), t = Promise.withResolvers()
    const source = Array.from({ length: n }, (_, i) => i < k ? p.promise : i)
    const input = wrap(source)
    const a = region ? observe(input, "concat", t.promise) : input
    assert.equal(regional(a), region)
    compactions = 0
    const b = observe(a, "slice", 0, n - 1)
    assert.equal(compactions, expected[0])
    const c = observe(b, "slice", 0, n - 2)
    assert.equal(compactions, expected[0] + expected[1])
    const before = snapshot(c)
    const point = get(before, 0)
    assert(r.isPending(point, ctx))
    r.assignPath(c, [0], "changed", ctx)
    assert.equal(get(c, 0), "changed")
    assert.equal(get(b, k), k)
    t.resolve(["tail"])
    p.resolve(42)
    assert.equal(await point, 42)
    const values = Array.from({ length: n }, (_, i) => i < k ? 42 : i)
    assert.deepEqual(await exported(before), values.slice(0, -2))
    assert.deepEqual(await exported(c), values.slice(0, -2).with(0, "changed"))
    assert.deepEqual(await exported(b), values.slice(0, -1))
    assert.deepEqual(await exported(a), region ? values.concat("tail") : values)
}

function crop(mode, start, count) {
    const { wrap, observe, exported } = setup(mode)
    const values = Array.from({ length: 10 }, (_, i) => i)
    const source = observe(wrap(values), "toReversed")
    const slice = observe(source, "slice", start)
    const items = count ? ["tail"] : []
    rejectedWindow = 0
    const joined = observe(slice, "concat", items)
    assert.equal(rejectedWindow, +(start > 5 && !!count))
    assert.deepEqual(exported(joined), values.toReversed().slice(start).concat(items))
    assert.deepEqual(exported(slice), values.toReversed().slice(start))
    assert.deepEqual(exported(source), values.toReversed())
}

function splice(mode, managed, cut, items) {
    const { ctx, wrap, observe, exported, regional } = setup(mode)
    const data = Array.from({ length: 10 }, (_, i) => managed ? { i } : i)
    const source = wrap(data), a = observe(source, "slice", 0, 9)
    const final = data.slice(0, 9)
    const removed = final.splice(2, cut, ...items)
    shifts = 0
    const direct = r.run(a, [], "splice", [2, cut, ...items], ctx, { mutationScopeDepth: 0 })
    assert.equal(shifts, +(cut > 0 && cut !== items.length))
    assert.equal(regional(a), cut === 0 || !managed && cut !== items.length)
    assert.deepEqual(exported(a), final)
    assert.deepEqual(exported(wrap(direct)), removed)
    assert.deepEqual(exported(source), data)
}

const results = { compact: 0, moving: 0, shift: 0 }
for (const mode of Object.values(r.CHAIN_MODE)) {
    for (const [n, k, expected] of [[256, 64, [0, 0]], [260, 65, [1, 0]], [261, 65, [0, 1]]]) {
        await compact(mode, n, k, false, expected)
        results.compact++
    }
    if (mode !== r.CHAIN_MODE.Complete) {
        await compact(mode, 260, 65, true, [0, 1])
        results.compact++
    }
    for (const start of [4, 5, 6]) for (const count of [0, 1]) {
        crop(mode, start, count)
        results.moving++
    }
    for (const managed of [false, true]) for (const [cut, items] of [[1, []], [0, [9]], [1, [9]]]) {
        splice(mode, managed, cut, items)
        results.shift++
    }
}
console.log(results)
