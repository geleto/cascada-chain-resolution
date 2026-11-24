import assert from 'node:assert/strict'
import { instrumentRuntime } from '../runtime-transform.js'

let visits = 0
let sortCopies
globalThis.countRangePlacement = () => { visits++ }
globalThis.countSortCopy = () => {
    if (sortCopies !== undefined) assert(++sortCopies < 100, "Sort expanded a counted undefined run")
}
const verifyInstrumentation = instrumentRuntime(new Map([['property-versions.js', [[
    'function capturePlacement(owner, key, operationContext, capturedVersion, storage) {',
    '$&\n    globalThis.countRangePlacement();',
], [
    'if (index < sourceStart || index >= sourceEnd) continue',
    '$&\n        globalThis.countRangePlacement();',
]]], ['array-methods.js', [[
    'entries.push(p)',
    '{ globalThis.countSortCopy(); entries.push(p) }',
]]]]), !process.argv.includes('--no-op-loader'))
const r = await import('../../src/index.js')
const { verifyRefCounts } = await import('../verify-refcounts.js')
verifyInstrumentation('Range work instrumentation must execute')
const samples = []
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
    assert(sortCopies > 0)
    sortCopies = undefined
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
