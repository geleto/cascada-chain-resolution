import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const local = file => import(pathToFileURL(resolve('src', file)))
const r = await local('index.js')
const { getParentPlacements } = await local('parent-placements.js')
const ctx = { execution: new r.Execution(), errorContext: 'managed child release' }
const mut = { mutationScopeDepth: 0 }, bind = x => new r.Chain(x, ctx)
const turn = () => new Promise(setImmediate)
const cut = Promise.withResolvers(), slow = Promise.withResolvers(), fast = Promise.withResolvers()

function issue() {
    const source = bind(['A', 'B', 'C'])
    const child = bind(r.import({ value: 7 }, ctx))
    const id = r.lookupPath(child, [], ctx)
    r.run(source, [], 'splice', [1, cut.promise], ctx, mut)
    r.run(source, [], 'unshift', [slow.promise, fast.promise, id], ctx, mut)
    function keys() {
        return getParentPlacements(id, ctx)
            .filter(p => p.parent === source._state.value).map(p => p.key).sort()
    }
    assert.deepEqual(keys(), ['2']) // Before any point read of the result.
    const held = bind(r.lookupPath(source, [], ctx))
    const ref = new WeakRef(id)
    r.assignPath(child, [], undefined, ctx)
    return { source, held, ref }
}

const state = issue()
// Keep the healthy second input independent of the managed child. The native
// Promise for fast therefore cannot itself keep the child alive in this probe.
fast.resolve(8)
cut.resolve(1)
await turn()
assert.equal(await r.lookupPath(state.held, ['length'], ctx), 5)
assert.equal(await r.lookupPath(state.held, [1], ctx), 8)
assert.equal(await r.lookupPath(state.held, [2, 'value'], ctx), 7)
r.assignPath(state.source, [], undefined, ctx)
r.assignPath(state.held, [], undefined, ctx)
state.source = state.held = undefined
await turn(); global.gc(); await turn(); global.gc()
assert.equal(state.ref.deref(), undefined)
slow.resolve(0)
await turn()
assert.equal(ctx.execution.fatalError, null)
console.log('Immediate parent publication and last-use release passed')
