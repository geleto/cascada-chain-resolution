import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [root, method, count = '450'] = process.argv.slice(2)
const n = Number(count)
const anchor = 'storedPlacements(head, (index, p) => transferPlacement(p, region.producers, String(index), ctx, undefined, undefined, false))'
let instrumented = false
globalThis.countPrefixTransfers = 0
registerHooks({ load(url, context, next) {
    const loaded = next(url, context)
    if (!url.endsWith('/src/array-region.js')) return loaded
    const source = String(loaded.source)
    assert.equal(source.split(anchor).length, 2)
    instrumented = true
    const replacement = `storedPlacements(head, (index, p) => {
        globalThis.countPrefixTransfers++
        transferPlacement(p, region.producers, String(index), ctx, undefined, undefined, false)
    })`
    return { ...loaded, source: source.replace(anchor, replacement) }
} })

const runtime = await import(pathToFileURL(resolve(root, 'src/index.js')))
const ctx = { execution: new runtime.Execution(), errorContext: 'prefix publication work' }
const mutation = { mutationScopeDepth: 0 }
const chain = value => new runtime.Chain(value, ctx, runtime.CHAIN_MODE.Unordered)
let target = chain(['A', 'B', 'C'])
const deliveries = []
function pending(value) {
    const signal = Promise.withResolvers()
    deliveries.push(() => signal.resolve(value))
    return signal.promise
}
runtime.run(target, [], 'splice', [1, pending(1)], ctx, mutation)
globalThis.countPrefixTransfers = 0
for (let i = 0; i < n; i++) {
    const value = pending(i)
    if (method === 'splice') runtime.run(target, [], 'splice', [0, 0, value], ctx, mutation)
    else if (method === 'toSpliced') target = chain(runtime.run(target, [], 'toSpliced', [0, 0, value], ctx, {}))
    else if (method === 'prependConcat') {
        const prefix = chain([value])
        target = chain(runtime.run(prefix, [], 'concat', [runtime.lookupPath(target, [], ctx)], ctx, {}))
    } else if (method === 'push' || method === 'unshift') runtime.run(target, [], method, [value], ctx, mutation)
    else throw new Error('Unknown method ' + method)
}
const prefixTransfers = globalThis.countPrefixTransfers
for (let i = deliveries.length - 1; i >= 0; i--) deliveries[i]()
const values = Array.from({ length: n }, (_, i) => i)
const expected = method === 'push' ? ['A', 'C', ...values] : [...values.reverse(), 'A', 'C']
assert.deepEqual(await runtime.export(target, [], ctx), expected)
assert(instrumented)
console.log(JSON.stringify({ method, n, prefixTransfers }))
