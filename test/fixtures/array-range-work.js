import assert from 'node:assert/strict'
import { instrumentRuntime } from '../runtime-transform.js'

let visits = 0
let sortCopies
globalThis.membershipVisits = globalThis.overlayVisits = 0
globalThis.occurrenceLeaves = globalThis.insertionVisits = 0
globalThis.countRangePlacement = () => { visits++ }
globalThis.countSortCopy = () => {
    if (sortCopies !== undefined) assert(++sortCopies < 100, "Sort expanded a counted undefined run")
}
const verifyInstrumentation = instrumentRuntime(new Map([['property-versions.js', [[
    'function capturePlacement(owner, key, operationContext, capturedVersion, storage, readOpenPoint) {',
    '$&\n    globalThis.countRangePlacement();',
], [
    'if (index < sourceStart || index >= sourceEnd) continue',
    '$&\n        globalThis.countRangePlacement();',
], [
    'for (const [key, placement] of placements) {',
    '$&\n        globalThis.overlayVisits++;',
], [
    'const key = String(index), placement = placements.get(key)',
    '$&\n            globalThis.overlayVisits++;',
]]], ['array-region.js', [[
    'const [part, first, end] = todo.pop()',
    '$&\n                globalThis.membershipVisits++;',
]]], ['array-occurrences.js', [[
    'leaf(part) {', '$& globalThis.occurrenceLeaves++;',
], [
    'const i = this.scan, { node, width, cut } = groups[i], local = this.used[i] ?? 0',
    '$&; globalThis.insertionVisits++;',
]]], ['array-interval.js', [[
    'query =>\n                selection.observeUnchanged((first, end) => work.receiver && query.inspectArrayRange(work.receiver, first, end), query)',
    `query => {
        const registered = globalThis.traceIntervalObservation?.(selection, query)
        selection.observeUnchanged((first, end) => work.receiver && query.inspectArrayRange(work.receiver, first, end), query)
        registered?.()
    }`,
]]], ['array-methods.js', [[
    'entries.push(part.placement)',
    '{ globalThis.countSortCopy(); entries.push(part.placement) }',
]]]]), !process.argv.includes('--no-op-loader'))
const r = await import('../../src/index.js')
const { verifyRefCounts } = await import('../verify-refcounts.js')
verifyInstrumentation('Range work instrumentation must execute')
const samples = []
{
    let registrations
    function added(current, before) {
        const entries = [...current].filter(entry => !before.has(entry))
        assert.equal(entries.length, 1, 'one interval observer must register at each end')
        return entries[0]
    }
    globalThis.traceIntervalObservation = (selection, query) => {
        const listeners = new Set(selection.pending), releases = new Set(query.releases)
        return () => {
            const listener = added(selection.pending, listeners), release = added(query.releases, releases)
            registrations = () => [selection.pending.has(listener), query.releases?.has(release) ?? false]
        }
    }
    for (const method of ['fill', 'copyWithin']) for (const mutation of [false, true]) for (const selectionFirst of [false, true]) {
        const ctx = { execution: new r.Execution(), errorContext: 'interval observer release' }
        const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Complete)
        const bound = Promise.withResolvers(), sibling = Promise.withResolvers()
        const result = r.run(wrap([0, 1]), [], method, [method === 'fill' ? 4 : 0, bound.promise], ctx,
            mutation ? { mutationScopeDepth: 0 } : {})
        registrations = undefined
        const query = r.hasError(wrap({ result, sibling: sibling.promise }), [], ctx)
        assert.deepEqual(registrations(), [true, true], 'selection and query must both own the live observation')
        if (selectionFirst) {
            bound.resolve(1)
            await result
            const held = Symbol('held')
            assert.equal(await Promise.race([query, new Promise(resolve => setImmediate(resolve, held))]), held)
            assert.deepEqual(registrations(), [false, false], 'a completed selection must unregister from a live query')
            sibling.resolve(0)
            assert.equal(await query, false)
        } else {
            sibling.resolve(r.validationError('sibling', ctx, r.ERROR_KIND.OperationInputFailed))
            assert.equal(await query, true)
            assert.deepEqual(registrations(), [false, false], 'a closed query must unregister from a live selection')
            bound.resolve(1)
            await result
        }
    }
    delete globalThis.traceIntervalObservation
}
{
    const ctx = { execution: new r.Execution(), errorContext: 'shared membership' }, hold = Promise.withResolvers()
    const wrap = value => new r.Chain(value, ctx)
    let source = wrap([])
    const depth = 16, entry = r.enter(source, [], ctx, { maximumCount: 1, mayPoisonScope: false }, () => hold.promise)
    for (let i = 0; i < depth; i++)
        source = wrap(r.run(source, [], 'concat', [r.lookupPath(source, [], ctx)], ctx, {}))
    const before = globalThis.membershipVisits
    const query = r.hasError(source, [], ctx)
    hold.resolve()
    await entry
    assert.equal(await query, false)
    assert.equal(await r.lookupPath(source, ['length'], ctx), 0)
    assert(globalThis.membershipVisits - before <= 4 * depth, 'membership work must follow shared structure')
}
{
    const ctx = { execution: new r.Execution(), errorContext: 'skipped ranges' }
    const wrap = value => new r.Chain(value, ctx), size = 1024
    const cause = r.validationError('missing', ctx, r.ERROR_KIND.OperationInputFailed)
    let source = wrap([])
    r.appendMissingOutput(source, cause, ctx)
    for (let n = 1; n < size; n *= 2)
        source = wrap(r.run(source, [], 'concat', [r.lookupPath(source, [], ctx)], ctx, {}))
    for (let i = 2; i < size; i += 3) r.assignPath(source, [i], 7, ctx)
    const before = globalThis.overlayVisits
    let items = 0, skipped = 0
    const cursor = r.iterate(source, [], ctx, { onSkip(first, end, error, count) {
        assert.equal(error, cause)
        skipped += count
    } })
    await assert.rejects(async () => {
        for await (const item of cursor) {
            items++
            assert.equal(r.lookupPath(item, [], ctx), 7)
        }
    }, error => error === cause)
    assert.equal(items, Math.floor(size / 3))
    assert.equal(items + skipped, size)
    assert(globalThis.overlayVisits - before <= 2 * size, 'skip discovery must not rescan every override per run')
}
{
    const ctx = { execution: new r.Execution(), errorContext: 'compact sort' }
    const sparse = new Array(0xffffffff)
    sparse[0] = 'b'
    sparse[sparse.length - 1] = 'a'
    const source = new r.Chain(sparse, ctx)
    const dense = new r.Chain(r.run(source, [], 'toSpliced', [], ctx, {}), ctx)
    sortCopies = 0
    const sorted = new r.Chain(r.run(dense, [], 'toSorted', [], ctx, {}), ctx)
    assert.equal(r.lookupPath(sorted, [0], ctx), 'a')
    assert.equal(r.lookupPath(sorted, [1], ctx), 'b')
    assert.equal(r.lookupPath(sorted, [sparse.length - 1], ctx), undefined)
    assert.equal(r.run(sorted, [], 'indexOf', [undefined, sparse.length - 1], ctx, {}), sparse.length - 1)
    assert.equal(r.lookupPath(sorted, ['length'], ctx), sparse.length)
    assert.equal(sortCopies, 0)
    const pair = new r.Chain(Array(512), ctx)
    r.run(pair, [], 'fill', ['b', 0, 256], ctx, { mutationScopeDepth: 0 })
    r.run(pair, [], 'fill', ['a', 256], ctx, { mutationScopeDepth: 0 })
    const compact = new r.Chain(r.run(pair, [], 'toSorted', [], ctx, {}), ctx)
    assert.equal(r.lookupPath(compact, [255], ctx), 'a')
    assert.equal(r.lookupPath(compact, [256], ctx), 'b')
    assert.equal(sortCopies, 0)
    r.run(new r.Chain([3, 4, 2, 1], ctx), [], 'toSorted', [(a, b) => a - b], ctx, {})
    assert(sortCopies > 0, 'a real comparator still consumes individual occurrences')
    sortCopies = undefined
}
for (const delayed of [false, true]) for (const depth of [4, 8]) {
    const ctx = { execution: new r.Execution(), errorContext: 'shared concat membership' }
    const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Unordered)
    const cut = Promise.withResolvers(), operand = Promise.withResolvers()
    let source = wrap(r.run(wrap([1]), [], 'toSpliced', [cut.promise, 0, 2], ctx, {}))
    for (let i = 0; i < depth; i++)
        source = wrap(r.run(source, [], 'concat', [r.lookupPath(source, [], ctx)], ctx, {}))
    const selected = r.lookupPath(source, [], ctx)
    const result = wrap(r.run(wrap([0]), [], 'concat', [delayed ? operand.promise : selected], ctx, {}))
    globalThis.occurrenceLeaves = 0
    const miss = r.run(result, [], 'includes', [9], ctx, {})
    operand.resolve(selected)
    cut.resolve(0)
    assert.equal(await miss, false)
    assert(globalThis.occurrenceLeaves > 0 && globalThis.occurrenceLeaves <= 4 * depth + 8)
    assert.equal(await r.lookupPath(result, ['length'], ctx), 1 + 2 * 2 ** depth)
}
for (const n of [16, 32]) {
    const ctx = { execution: new r.Execution(), errorContext: 'single-credit insertion window' }
    const a = new r.Chain(['start'], ctx), cuts = []
    for (let i = 0; i < n; i++) {
        const cut = Promise.withResolvers()
        cuts.push(cut)
        r.run(a, [], 'splice', [cut.promise, 0, i], ctx, { mutationScopeDepth: 0 })
    }
    const cursor = r.iterate(a, [], ctx, { windowEnd: 1 })
    globalThis.insertionVisits = 0
    for (let i = n - 1; i >= 0; i--) {
        const item = cursor.next()
        cuts[i].resolve(0)
        assert.equal(await r.lookupPath((await item).value, [], ctx), i)
        cursor.setWindow(n - i, n - i + 1)
    }
    assert.equal(await r.lookupPath((await cursor.next()).value, [], ctx), 'start')
    assert((await cursor.next()).done)
    assert(globalThis.insertionVisits >= n && globalThis.insertionVisits <= 3 * n)
}
for (const method of ['fill', 'copyWithin', 'splice']) for (const size of [64, 128, 256]) {
    const ctx = { execution: new r.Execution(), errorContext: 'range work' }
    const model = Array.from({ length: size }, (_, index) => index)
    const chain = new r.Chain({ array: [...model] }, ctx)
    visits = 0
    for (let index = 0; index < size; index++) {
        const source = (index + 1) % size
        const args = method === 'splice' ? [index, 1, -index] :
            method === 'fill' ? [-index, index, index + 1] : [index, source, source + 1]
        model[method](...args)
        const result = r.run(chain, ['array'], method, args, ctx, { mutationScopeDepth: 1 })
        assert.equal(r.isPending(result, ctx), false)
    }
    const measured = visits
    assert.deepEqual(r.export(chain, ['array'], ctx), model)
    verifyRefCounts(ctx, chain._state)
    assert.equal(ctx.execution.fatalError, null)
    samples.push({ method, size, visits: measured })
}
console.log(JSON.stringify({ samples }))
for (const sample of samples) assert(sample.visits <= 40 * sample.size,
    `Point Array mutation inspected unrelated placements: ${JSON.stringify(sample)}`)
