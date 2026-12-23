// Public probes with non-serializable host inputs. Never turn a physical
// observation or a particular successful ordering into a rewrite deadline.
import assert from "node:assert/strict"
import { setImmediate as drain } from "node:timers/promises"
import * as r from "../../src/index.js"
import { modes } from "./program.mjs"

const mutation = { mutationScopeDepth: 0 }

// docs/array-recovery.md, Failure origins and reporting. Assign a name on
// first sight, then compare actual references, including after storage.
async function origins(mode, prepares, k) {
    const execution = new r.Execution(), context = errorContext => ({ execution, errorContext })
    const ctx = context("lookup"), wrap = v => new r.Chain(v, ctx, r.CHAIN_MODE[mode])
    const lookup = (a, key) => r.lookupPath(a, [key], ctx)
    const delayed = Promise.withResolvers(), left = Promise.withResolvers(), right = Promise.withResolvers()
    const host = new Error("member"), record = { right: right.promise }
    const a = wrap(r.import({ left: left.promise, delayed: delayed.promise }, context("A")))
    let b
    if (prepares === "B") b = wrap(r.import(record, context("B")))
    delayed.resolve(record)
    await drain()
    if (!b) b = wrap(r.import(record, context("B")))
    left.reject(host)
    right.reject(host)
    const [e1, other] = await Promise.all([lookup(a, "left"), lookup(b, "right")])
    assert.notEqual(e1, other)
    assert.equal(e1.cause, host)
    assert.equal(other.cause, host)
    const e2 = prepares === "repeat" ? e1 : other
    const names = new Map([[host, "host"], [e1, "left"], [other, "right"]])
    const id = v => {
        if (!names.has(v)) names.set(v, "result" + (names.size - 2))
        return names.get(v)
    }
    const describe = e => ({ id: id(e), leaves: (e.errors ?? [e]).map(v =>
        ({ id: id(v), host: id(v.cause), source: v.errorContext, kind: v.kind })) })
    function join(cells) {
        const input = wrap(cells)
        const result = r.run(input, [], "join", [","], ctx, {})
        r.assignPath(input, [], null, ctx)
        return result
    }
    const x = await join([e1, e2]), y = await join([e2, e1])
    if (prepares === "B") {
        assert.equal(x.errors.length, 2)
        assert.equal(y.errors.length, 2)
    } else {
        assert.equal(x, e1)
        assert.equal(y, e2)
    }
    const start = Promise.withResolvers()
    const base = wrap(r.run(wrap([1]), [], "slice", [0, start.promise], ctx, {}))
    const count = r.run(base, [], "push", [x, y], ctx, mutation)
    const selected = lookup(base, 1), stored = wrap(selected)
    const early = r.hasError(stored, [], ctx)
    const uses = [[id(e1), id(e2)], [id(e2), id(e1)]]
    const joins = [describe(x), describe(y)]
    start.resolve(k)
    const actual = await selected, copy = await r.lookupPath(stored, [], ctx)
    assert.equal(copy, actual)
    if (prepares !== "B") assert.equal(actual, k === 0 ? y : x)
    return { mode, prepares, k, uses, joins, pending: selected instanceof Promise,
        early: early instanceof Promise ? "pending" : early, has: await early, count: await count,
        selected: describe(actual), stored: id(copy) }
}

// Preserve opaque skip transport via an actual receiver in each destination
// mode. The same combined diagnostic can encode opposite position orders.
async function markers(reverse) {
    const ctx = { execution: new r.Execution(), errorContext: "skip" }
    const wrap = (v, mode = "Scatter") => new r.Chain(v, ctx, r.CHAIN_MODE[mode])
    const error = key => r.validationError(key, ctx, r.ERROR_KIND.OperationInputFailed)
    let source = wrap([])
    const first = error(reverse ? "F" : "E"), last = error(reverse ? "E" : "F")
    r.appendMissingOutput(source, first, ctx)
    r.appendMissingOutput(source, last, ctx)
    for (let i = 0; i < 4; i++) {
        const old = source
        source = wrap(r.run(old, [], "concat", [r.lookupPath(old, [], ctx)], ctx, {}))
        r.assignPath(old, [], null, ctx)
    }
    r.run(source, [], "push", ["B"], ctx, mutation)
    const output = wrap([]), complete = wrap([], "Complete"), batches = []
    const cursor = r.iterate(source, [], ctx, { windowEnd: 33, onSkip(start, end, cause, count, capture) {
        batches.push({ start, end, count, causes: (cause.errors ?? [cause]).map(e => e.message).sort() })
        r.appendMissingOutput(output, cause, ctx, capture)
        r.appendMissingOutput(complete, cause, ctx, capture)
    } })
    const item = await cursor.next()
    const value = await r.lookupPath(item.value, [], ctx)
    assert.equal(value, "B")
    await cursor.return()
    const gate = await r.lookupPath(complete, [], ctx)
    const positions = await Promise.all([0, 1, 30, 31].map(i => r.lookupPath(output, [i], ctx)))
    assert.equal(gate, first)
    for (const [i, v] of positions.entries()) assert.equal(v, i % 2 ? last : first)
    assert.equal(batches.reduce((n, batch) => n + batch.count, 0), 32)
    return { batches, value, rank: await item.index, positions: positions.map(e => e.message), complete: gate.message }
}

export async function identityProbes() {
    const rows = {}
    for (const mode of modes) for (const prepares of ["A", "B", "repeat"]) for (const k of [0, 1])
        rows["origins-" + mode + "-" + prepares + "-" + k] = await origins(mode, prepares, k)
    for (const reverse of [false, true]) rows["markers-" + +reverse] = await markers(reverse)
    return rows
}

const operations = {
    splice: [32, 64, "x"], toSpliced: [32, 64, "x"], copyWithin: [1, 0, 127], toReversed: [], with: [40, 33]
}

// §5.9. Count from the end of import. Keep per-key counts, including zeros.
// No queries, callback ordering assumptions or export inside the measured cut.
async function physical(mode, method, form) {
    const ctx = { execution: new r.Execution(), errorContext: method + "/" + form }
    const wrap = v => new r.Chain(v, ctx, r.CHAIN_MODE[mode])
    const data = Array.from({ length: 128 }, (_, i) => i)
    const keys = new Uint8Array(128)
    let scans = 0
    const input = new Proxy(data, {
        getOwnPropertyDescriptor(o, k) {
            if (typeof k === "string" && /^\d+$/.test(k)) keys[Number(k)]++
            return Reflect.getOwnPropertyDescriptor(o, k)
        },
        ownKeys(o) { scans++; return Reflect.ownKeys(o) }
    })
    const source = wrap(input)
    const args = [...operations[method]], native = data.slice()
    const expected = native[method](...args)
    const writes = method === "splice" || method === "copyWithin"
    const token = Promise.withResolvers()
    const slot = form === "item" ? 2 : form === "count" ? 1 : 0
    const supplied = args[slot]
    if (form === "sync") args[slot] = { then(ok) { return ok(supplied) } }
    else if (form !== "ready") args[slot] = token.promise
    const before = r.capturePath(source, [], ctx, r.CHAIN_MODE[mode])
    const read = () => ({ scans, total: keys.reduce((a, b) => a + b, 0), keys: keys.join("") })
    keys.fill(0)
    scans = 0
    const out = wrap(r.run(source, [], method, args, ctx, writes ? mutation : {}))
    const issued = read()
    token.resolve(supplied)
    await drain()
    const settled = read()
    assert(Math.max(...keys) <= 1, method + "/" + form)
    if (form !== "start" && form !== "count") {
        if (method === "toSpliced") assert.equal(keys.slice(32, 96).some(Boolean), false)
        if (method === "with") assert.equal(keys[40], 0)
    }
    assert.deepEqual(await r.export(out, [], ctx), expected)
    assert.deepEqual(await r.export(source, [], ctx), native)
    const bag = wrap([r.lookupPath(before, [], ctx)])
    const same = await r.run(bag, [], "includes", [r.lookupPath(source, [], ctx)], ctx, {})
    assert.equal(same, !writes)
    r.assignPath(source, [0], "later", ctx)
    assert.deepEqual(await r.export(before, [], ctx), data)
    return { mode, method, form, issued, settled, changed: !same, valuesChecked: true }
}

export async function physicalProbes() {
    const rows = []
    for (const mode of modes) for (const method of Object.keys(operations)) {
        const forms = ["ready"]
        if (method !== "toReversed") forms.push("sync", "start")
        if (method === "splice" || method === "toSpliced") forms.push("count", "item")
        for (const form of forms) rows.push(await physical(mode, method, form))
    }
    return rows
}
