import assert from "node:assert/strict"
import * as r from "../../src/index.js"

const streamAndScatter = [r.CHAIN_MODE.Stream, r.CHAIN_MODE.Scatter]
function intervalCopy(mode, method, saved, mask) {
    const ctx = { execution: new r.Execution(), errorContext: "interval copy" }
    const wrap = value => new r.Chain(value, ctx, mode)
    const bound = Promise.withResolvers(), fill = Promise.withResolvers()
    const child = { label: "source" }, payload = { label: "fill" }
    const source = wrap(["C", "A", child, "D"])
    const copy = wrap(r.run(source, [], method, method === "fill" ? [payload, bound.promise] : [1, bound.promise], ctx, {}))
    const old = saved && r.capturePath(copy, [], ctx, mode)
    r.deletePath(source, [], ctx)
    if (mask) {
        r.run(copy, [], "fill", ["X", fill.promise], ctx, { mutationScopeDepth: 0 })
        fill.resolve(1)
    } else r.deletePath(copy, [], ctx)
    return { ctx, bound, old, copy, method, mask, child: new WeakRef(child), payload: new WeakRef(payload) }
}
const copies = []
function failedFill(mode) {
    const ctx = { execution: new r.Execution(), errorContext: "failed fill" }
    const source = new r.Chain([1, 2], ctx, mode), bound = Promise.withResolvers(), failed = Promise.withResolvers()
    const payload = { label: "unused" }, result = new r.Chain(r.run(source, [], "fill", [payload, failed.promise, bound.promise], ctx, {}), ctx)
    failed.reject(new Error("start"))
    return { ctx, bound, result, payload: new WeakRef(payload) }
}
const failedCopies = streamAndScatter.map(failedFill)
for (const mode of streamAndScatter) for (const saved of [false, true])
    for (const [method, mask] of [["fill", false], ["copyWithin", false], ["copyWithin", true]])
        copies.push(intervalCopy(mode, method, saved, mask))
for (let i = 0; i < 8; i++) { await new Promise(setImmediate); global.gc() }
for (const { ctx, bound, result, payload } of failedCopies) {
    assert.equal(payload.deref(), undefined, "a failed fill cannot store its payload at any remaining bound")
    bound.resolve(0)
    assert.deepEqual(await r.export(result, [], ctx), [1, 2])
}
for (const { ctx, bound, old, copy, method, mask, child, payload } of copies) {
    assert.equal(Boolean(child.deref()), Boolean(old), "only the historical copy can still select the source child")
    assert.equal(Boolean(payload.deref()), Boolean(old) && method === "fill", "only a live fill can select its payload")
    if (mask) assert.deepEqual(await r.export(copy, [], ctx), ["C", "X", "X", "X"])
    bound.resolve(method === "fill" ? 3 : 2)
    if (old) {
        assert.equal(await r.lookupPath(old, [method === "fill" ? 2 : 1], ctx), child.deref())
        if (method === "fill") assert.equal(await r.lookupPath(old, [3], ctx), payload.deref())
    }
}

function issue(method, mode, route, snapshot) {
    const ctx = { execution: new r.Execution(), errorContext: method }
    const wrap = value => new r.Chain(value, ctx, mode)
    const count = Promise.withResolvers(), tail = Promise.withResolvers()
    const x = { id: "X" }, y = { id: "Y" }
    const raw = method === "concat" ? [x] : method === "join then splice" ? ["A", x] : ["A", x, y]
    const source = wrap(r.import(raw, ctx)), saved = snapshot && r.capturePath(source, [], ctx, mode)
    const joined = method === "splice" ? source : wrap(r.run(source, [], "concat", [tail.promise], ctx, {}))
    const result = method === "concat" ? joined : wrap(r.run(joined, [], "toSpliced", [1, count.promise], ctx, {}))
    const index = method === "concat" ? 1 : 2
    const point = route === "capture" ? r.capturePath(result, [index], ctx, mode) :
        wrap(route === "lookup" ? r.lookupPath(result, [index], ctx) : r.run(result, [], "at", [index], ctx, {}))
    const other = wrap(y)
    for (const h of new Set([source, joined, result])) r.assignPath(h, [], undefined, ctx)
    return { count, tail, ctx, saved, point, x: new WeakRef(x), other }
}

const cases = []
for (const mode of streamAndScatter) for (const method of ["concat", "splice", "join then splice"])
for (const route of ["at", "lookup", "capture"]) for (const snapshot of [false, true])
    cases.push({ mode, method, route, snapshot, ...issue(method, mode, route, snapshot) })
// Index 4 belongs to the full copy. Only the placement at 5 can supply the
// pending point, although the same run includes both indexes and the open 6.
function indexedPoint(mode, snapshot, openTail) {
    const ctx = { execution: new r.Execution(), errorContext: "indexed point" }
    const wrap = value => new r.Chain(value, ctx, mode)
    const tail = Promise.withResolvers(), low = Promise.withResolvers(), high = Promise.withResolvers()
    const source = wrap(r.run(wrap(["A"]), [], "concat", [openTail ? tail.promise : []], ctx, {}))
    const selected = wrap({ n: 0 }), excluded = { n: "excluded" }
    r.assignPath(selected, ["n"], 1, ctx)
    const lower = r.enter(source, [5], ctx, true, child => low.promise.then(value => r.assignPath(child, [], value, ctx)))
    const higher = r.enter(source, [6], ctx, true, () => high.promise)
    r.assignPath(source, [4], excluded, ctx)
    const copy = wrap(r.run(source, [], "concat", [], ctx, {}))
    const saved = snapshot && r.capturePath(copy, [], ctx, mode)
    const point = wrap(r.run(copy, [], "at", [5], ctx, {}))
    r.deletePath(source, [4], ctx)
    r.deletePath(copy, [], ctx)
    r.deletePath(source, [], ctx)
    tail.resolve([])
    return { ctx, low, high, lower, higher, selected, saved, point, excluded: new WeakRef(excluded) }
}
const indexed = []
for (const mode of streamAndScatter) for (const saved of [false, true]) for (const openTail of [false, true])
    indexed.push(indexedPoint(mode, saved, openTail))
for (let i = 0; i < 6; ++i) { await new Promise(setImmediate); global.gc() }
const retained = []
for (const { mode, method, route, snapshot, count, tail, ctx, saved, point, x, other } of cases) {
    if (Boolean(x.deref()) !== snapshot) retained.push([method, route, mode, snapshot])
    if (saved) assert.equal(r.lookupPath(saved, [method === "concat" ? 0 : 1], ctx), x.deref())
    tail.resolve([r.lookupPath(other, [], ctx)])
    await new Promise(setImmediate)
    r.assignPath(other, ["id"], "changed", ctx)
    count.resolve(0)
    assert.equal(await r.lookupPath(point, ["id"], ctx), "Y")
}
assert.deepEqual(retained, [], "excluded point candidates while controls are open")
for (const { ctx, low, high, lower, higher, selected, saved, point, excluded } of indexed) {
    assert.equal(Boolean(excluded.deref()), Boolean(saved), "only the full indexed copy retains index 4")
    if (saved) assert.equal(await r.lookupPath(saved, [4], ctx), excluded.deref())
    low.resolve(r.lookupPath(selected, [], ctx))
    await lower
    await new Promise(setImmediate)
    r.assignPath(selected, ["n"], 9, ctx)
    assert.equal(await r.lookupPath(point, ["n"], ctx), 1)
    if (saved) assert.equal(await r.lookupPath(saved, [5, "n"], ctx), 1)
    high.resolve()
    await higher
}
console.log((cases.length + indexed.length) + " excluded-child and live-snapshot cases")

// Each window excludes X for every deletion and tail length. A closed
// cursor still owes a pull it issued before returning.
function cropReader(mode, open, cursor, snapshot, deletion, windows, childAtEnd = false, nested = false) {
    const ctx = { execution: new r.Execution(), errorContext: "cropped suffix" }
    const wrap = value => new r.Chain(value, ctx, mode)
    const count = Promise.withResolvers(), tail = Promise.withResolvers(), x = { id: "excluded" }
    const raw = childAtEnd ? ["A", x] : ["A", x, "B", "C"]
    const source = wrap(r.import(raw, ctx))
    const saved = snapshot && r.capturePath(source, [], ctx)
    const joined = open ? wrap(r.run(source, [], "concat", [tail.promise], ctx, {})) : source
    const earlier = nested && Promise.withResolvers()
    const base = earlier ? wrap(r.run(joined, [], "toSpliced", [1, earlier.promise], ctx, {})) : joined
    const edited = wrap(r.run(base, [], "toSpliced", [1, count.promise], ctx, {}))
    const holders = new Set([source, joined, base, edited])
    let crop = edited
    for (const bounds of windows) {
        crop = wrap(r.run(crop, [], "slice", bounds, ctx, {}))
        holders.add(crop)
    }
    let result
    if (cursor) {
        const iter = r.iterate(crop, [], ctx)
        result = iter.next()
        iter.return()
    } else result = r.export(crop, [], ctx)
    if (saved) r.assignPath(source, [1, "id"], "changed", ctx)
    for (const h of holders) r.assignPath(h, [], undefined, ctx)
    return { ctx, saved, result, ref: new WeakRef(x), raw: new WeakRef(raw), count, earlier, tail, cursor, deletion, windows, open, mode }
}
const crops = []
for (const nested of [false, true])
for (const windows of nested ? [[[2, 3]], [[-1]]] : [[[2, 4]], [[-1]], [[2, -1]], [[-2, -1]], [[-2], [1]], [[1], [-1]]])
for (const mode of streamAndScatter) for (const open of [false, true]) for (const cursor of [false, true])
for (const saved of [false, true]) for (const deletion of [0, 4, "reject"])
    crops.push(cropReader(mode, open, cursor, saved, deletion, windows, false, nested))
// An empty tail and zero deletion can still select X without any snapshot.
const candidates = streamAndScatter.flatMap(mode => [false, true].map(cursor => cropReader(mode, true, cursor, false, 0, [[-1]], true)))
for (let i = 0; i < 8; i++) { await new Promise(setImmediate); global.gc() }
for (const { ctx, mode, ref, tail, count, cursor, result } of candidates) {
    const child = ref.deref()
    assert(child, "a possible rear candidate was released")
    r.assignPath(new r.Chain(child, ctx, mode), ["id"], "later", ctx)
    tail.resolve([])
    count.resolve(0)
    if (cursor) assert.equal(r.lookupPath((await result).value, [], ctx), child)
    else assert.deepEqual(await result, [{ id: "excluded" }])
}
const mismatches = []
for (const { ctx, saved, result, ref, raw, count, earlier, tail, cursor, deletion, windows, open, mode } of crops) {
    if (Boolean(ref.deref()) !== Boolean(saved)) {
        assert.equal(raw.deref(), undefined, "an original native backing is still live")
        mismatches.push([windows, open, mode, cursor ? "cursor" : "export", deletion, Boolean(saved)])
    }
    if (saved) {
        assert.equal(r.lookupPath(saved, [1], ctx), ref.deref())
        assert.equal(r.lookupPath(saved, [1, "id"], ctx), "excluded")
    }
    const cause = r.validationError("count", ctx, r.ERROR_KIND.OperationInputFailed)
    tail.resolve(["T"])
    if (deletion === "reject") count.reject(cause)
    else count.resolve(deletion)
    if (earlier) earlier.resolve(0)
    const model = ["A", "X", "B", "C"]
    if (open) model.push("T")
    if (deletion === "reject") model.fill(cause, 1)
    else model.splice(1, deletion)
    const expected = windows.reduce((items, bounds) => items.slice(...bounds), model)
    assert(!expected.includes("X"))
    if (!cursor) {
        if (expected.includes(cause)) assert.equal(await result, cause)
        else assert.deepEqual(await result, expected)
    } else if (expected[0] === cause) await assert.rejects(result, error => error === cause)
    else if (!expected.length) assert((await result).done)
    else assert.equal(r.lookupPath((await result).value, [], ctx), expected[0])
}
assert.deepEqual(mismatches, [], "a cropped consumer kept an excluded splice child")
console.log(crops.length + " cropped-export, cursor and historical-holder cases")

// Settling one deletion can remove the last route to a child even if a
// later deletion still blocks the crop. Pair each exclusion with a recovery.
function partialCrop(rear, excluded) {
    const ctx = { execution: new r.Execution(), errorContext: "partial crop" }
    const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Stream)
    const first = Promise.withResolvers(), second = Promise.withResolvers(), child = { id: 3 }
    const source = wrap([,, child])
    const one = wrap(r.run(source, [], "toSpliced", [0, first.promise], ctx, {}))
    const two = wrap(r.run(one, [], "toSpliced", [0, second.promise], ctx, {}))
    const crop = wrap(r.run(two, [], "slice", rear ? [-1] : [1, 2], ctx, {}))
    const result = r.export(crop, [], ctx)
    for (const holder of [source, one, two, crop]) r.assignPath(holder, [], undefined, ctx)
    return { rear, excluded, first, second, result, ref: new WeakRef(child) }
}
const partial = [false, true].flatMap(rear => [false, true].map(excluded => partialCrop(rear, excluded)))
for (let i = 0; i < 6; i++) { await new Promise(setImmediate); global.gc() }
for (const { rear, excluded, first, ref } of partial) {
    assert(ref.deref())
    first.resolve(excluded ? (rear ? 3 : 2) : 0)
}
for (let i = 0; i < 6; i++) { await new Promise(setImmediate); global.gc() }
for (const { rear, excluded, second, result, ref } of partial) {
    assert.equal(Boolean(ref.deref()), !excluded)
    second.resolve(rear ? 0 : 1)
    assert.deepEqual(await result, excluded ? [] : [{ id: 3 }])
}

// A single point and a determined overwrite can exclude the middle child
// even while a concat could still overflow. The whole copy remains an owner.
function heldWindow(method, mode, saved) {
    const ctx = { execution: new r.Execution(), errorContext: "held window" }
    const wrap = v => new r.Chain(v, ctx, mode)
    const call = (a, name, args) => r.run(a, [], name, args, ctx, {})
    const tail = Promise.withResolvers(), owner = wrap({ n: 1 }), child = r.lookupPath(owner, [], ctx)
    const overwrite = method === "copyWithin"
    const a = wrap(call(wrap(overwrite ? [child, "B"] : ["A", child, "B"]), "concat", [tail.promise]))
    const old = saved && r.capturePath(a, [], ctx, mode)
    const view = wrap(call(a, overwrite ? method : "toReversed", overwrite ? [0, 1, 2] : []))
    const result = method === "at" ? call(view, "at", [-1]) : method === "lookup" ?
        r.lookupPath(view, [0], ctx) : r.export(wrap(call(view, "slice", overwrite ? [0, 2] : [-1])), [], ctx)
    for (const holder of [a, view]) r.deletePath(holder, [], ctx)
    r.assignPath(owner, ["n"], 2, ctx)
    r.deletePath(owner, [], ctx)
    return { method, tail, old, result, ref: new WeakRef(child), ctx }
}
const windows = streamAndScatter.flatMap(mode => [false, true].flatMap(saved =>
    ["at", "lookup", "slice", "copyWithin"].map(method => heldWindow(method, mode, saved))))
for (let i = 0; i < 6; i++) { await new Promise(setImmediate); global.gc() }
for (const { method, tail, old, result, ref, ctx } of windows) {
    assert.equal(Boolean(ref.deref()), Boolean(old), method)
    tail.resolve([])
    assert.deepEqual(await result, { at: "A", lookup: "B", slice: ["A"], copyWithin: ["B", "B"] }[method])
    if (old) assert.deepEqual(await r.export(old, [], ctx), method === "copyWithin" ? [{ n: 1 }, "B"] : ["A", { n: 1 }, "B"])
}
