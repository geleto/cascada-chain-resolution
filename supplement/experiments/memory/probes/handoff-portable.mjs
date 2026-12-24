import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [method = 'push', count = '450', keep = '0', order = 'payloads-first', instrument] = process.argv.slice(2)
const n = Number(count), counts = {}
let phase = 'setup'
if (instrument === 'work') {
    globalThis.noteArrayWork = name => {
        const bucket = counts[phase] ??= {}
        bucket[name] = (bucket[name] ?? 0) + 1
    }
    registerHooks({ load(url, context, next) {
        const mod = next(url, context)
        let anchor, change
        if (url.endsWith('/src/array-region.js')) {
            anchor = 'storedPlacements(head, (index, p) => transferPlacement(p, region.producers, String(index), ctx, undefined, undefined, false))'
            change = "storedPlacements(head, (index, p) => { globalThis.noteArrayWork('prefixTransfers'); transferPlacement(p, region.producers, String(index), ctx, undefined, undefined, false) })"
        } else if (url.endsWith('/src/array-layout.js')) {
            anchor = 'for (let offset = 0; offset < part.length; offset++) visit(index + offset, part.placement)'
            change = "for (let offset = 0; offset < part.length; offset++) { globalThis.noteArrayWork('storedSlotVisits'); visit(index + offset, part.placement) }"
        } else return mod
        const src = String(mod.source)
        assert.equal(src.split(anchor).length, 2, 'Check the counter anchor in ' + url)
        return { ...mod, source: src.replace(anchor, change) }
    } })
}
const r = await import(pathToFileURL(resolve('src/index.js')))
const ctx = { execution: new r.Execution(), errorContext: 'memory review' }
const mut = { mutationScopeDepth: 0 }
const bind = x => new r.Chain(x, ctx, r.CHAIN_MODE.Unordered)
const turn = () => new Promise(setImmediate)
const heap = () => { global.gc(); return process.memoryUsage().heapUsed }
const width = Promise.withResolvers(), signals = [], holders = [], lengths = []
let target = bind(['A', 'B', 'C'])
r.run(target, [], 'splice', [1, width.promise], ctx, mut)
await turn()
const initial = heap(), heaps = {}
phase = 'issue'
for (let i = 0; i < n; i++) {
    const signal = Promise.withResolvers()
    signals.push(signal)
    const value = signal.promise
    let result
    if (method === 'push' || method === 'unshift') {
        result = r.run(target, [], method, [value], ctx, mut)
    } else if (method === 'splice') {
        r.run(target, [], method, [0, 0, value], ctx, mut)
    } else {
        const previous = target
        if (method === 'toSpliced') {
            target = bind(r.run(previous, [], method, [0, 0, value], ctx, {}))
        } else {
            assert.equal(method, 'concat')
            const prefix = bind([value])
            target = bind(r.run(prefix, [], method, [r.lookupPath(previous, [], ctx)], ctx, {}))
            r.assignPath(prefix, [], undefined, ctx)
        }
        r.assignPath(previous, [], undefined, ctx)
    }
    if (keep === 'lengths') {
        assert(method === 'push' || method === 'unshift')
        lengths.push(result)
    } else if (Number(keep) && (i + 1) % Number(keep) === 0) {
        holders.push([i + 1, bind(r.lookupPath(target, [], ctx))])
    }
}
heaps.issue = heap() - initial
await turn()
heaps.pending = heap() - initial
function deliverValues() {
    for (let i = n - 1; i >= 0; i--) signals[i].resolve(i)
    signals.length = 0
}
assert(['width-first', 'payloads-first'].includes(order))
phase = 'first'
if (order === 'width-first') width.resolve(1); else deliverValues()
await turn(); await turn()
heaps.first = heap() - initial
phase = 'second'
if (order === 'width-first') deliverValues(); else width.resolve(1)
await turn(); await turn()
heaps.settled = heap() - initial
phase = 'verify'
function expected(k) {
    const values = Array.from({ length: k }, (_, i) => i)
    return method === 'push' ? ['A', 'C', ...values] : [...values.reverse(), 'A', 'C']
}
assert.deepEqual(await r.export(target, [], ctx), expected(n))
for (const [k, holder] of holders) assert.deepEqual(await r.export(holder, [], ctx), expected(k))
for (let i = 0; i < lengths.length; i++) assert.equal(await lengths[i], 3 + i)
for (const [, holder] of holders) r.assignPath(holder, [], undefined, ctx)
r.assignPath(target, [], undefined, ctx)
target = undefined
holders.length = lengths.length = 0
await turn(); await turn()
heaps.released = heap() - initial
assert.equal(ctx.execution.fatalError, null)
console.log(JSON.stringify({ method, n, keep, order, heaps, counts }))
