import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [holding = 'current', count = '450'] = process.argv.slice(2)
assert(['current', 'lengths', 'points', 'views'].includes(holding))
const n = Number(count), regions = []
globalThis.recordPushRegion = region => regions.push(new WeakRef(region))
registerHooks({ load(url, context, next) {
    const mod = next(url, context)
    if (!url.endsWith('/src/array-region.js')) return mod
    const src = String(mod.source), anchor = 'super(span(0))'
    assert.equal(src.split(anchor).length, 2, 'Check the ArrayRegion constructor anchor')
    return { ...mod, source: src.replace(anchor, anchor + '\n        globalThis.recordPushRegion(this)') }
} })
const r = await import(pathToFileURL(resolve('src/index.js')))
const ctx = { execution: new r.Execution(), errorContext: 'region obligations' }
const mut = { mutationScopeDepth: 0 }, bind = x => new r.Chain(x, ctx, r.CHAIN_MODE.Unordered)
const turn = () => new Promise(setImmediate)
const width = Promise.withResolvers(), inputs = [], lengths = [], views = [], points = []
const target = bind(['A', 'B', 'C'])
r.run(target, [], 'splice', [1, width.promise], ctx, mut)
regions.length = 0 // Count only the following pushes.
for (let i = 0; i < n; i++) {
    const input = Promise.withResolvers()
    inputs.push(input)
    const length = r.run(target, [], 'push', [input.promise], ctx, mut)
    if (holding === 'lengths') lengths.push(length)
    if (holding === 'views') views.push(bind(r.lookupPath(target, [], ctx)))
    if (holding === 'points' && (i + 1) % 10 === 0)
        points.push([r.lookupPath(target, [i + 2], ctx), i])
}
async function census() {
    await turn(); global.gc(); await turn(); global.gc()
    const counts = { live: 0, owners: 0, unselectedWithoutOwner: 0, gates: 0, readers: 0,
        indexes: 0, shape: 0, sequence: 0, settlement: 0 }
    const bases = new Set()
    for (const ref of regions) {
        const region = ref.deref()
        if (!region) continue
        counts.live++
        const owned = Boolean(region.producers?.backing.owners.size)
        if (owned) counts.owners++
        if (region.gates?.size) counts.gates++
        if (region.readers?.size) counts.readers++
        if (region.indexed?.size) counts.indexes++
        if (!owned && !region.gates?.size && !region.readers?.size && !region.indexed?.size)
            counts.unselectedWithoutOwner++
        if (region.shape) counts.shape++
        if (region.sequence) counts.sequence++
        if (region.sequence?.parts) bases.add(region.sequence.parts[0])
        if (region.settlement) counts.settlement++
    }
    return { ...counts, distinctLeftParts: bases.size }
}
const before = await census()
for (let i = n - 1; i >= 0; i--) inputs[i].resolve(i)
inputs.length = 0
const payloads = await census()
width.resolve(1)
const settled = await census()
for (let i = 0; i < lengths.length; i++) assert.equal(await lengths[i], i + 3)
for (const [result, expected] of points) assert.equal(await result, expected)
for (let i = 0; i < views.length; i++) assert.equal(await r.lookupPath(views[i], ['length'], ctx), i + 3)
assert.deepEqual(await r.export(target, [], ctx), ['A', 'C', ...Array.from({ length: n }, (_, i) => i)])
for (const view of views) r.assignPath(view, [], undefined, ctx)
views.length = points.length = lengths.length = 0
r.assignPath(target, [], undefined, ctx)
const released = await census()
assert.equal(ctx.execution.fatalError, null)
console.log(JSON.stringify({ holding, n, before, payloads, settled, released }))
