import assert from 'node:assert/strict'
import * as r from '../src/index.js'
import { OrderedThenable } from './ordered-thenable.js'
import { verifyRefCounts } from './verify-refcounts.js'

const cases = [
    ['fill', [9, 0, 1], true], ['fill', [1, 0, 1], true], ['fill', [9, 1, 1], false],
    ['copyWithin', [1, 0, 1], true], ['copyWithin', [0, 0, 1], false], ['copyWithin', [0, 1, 1], false],
]
describe('localized Array write identity', () => {
    for (const mode of Object.values(r.CHAIN_MODE)) for (const bounded of [false, true]) {
        it(`publishes effective fill identity after an open entry closes: ${mode}/bounded=${bounded}`, async () => {
            for (const args of [['X'], ['X', 1], ['X', -2], ['X', 1, 1], ['X', 3]]) {
                const ctx = { execution: new r.Execution(), errorContext: 'open fill identity' }, gate = Promise.withResolvers()
                const source = new r.Chain(['A'], ctx, mode)
                const declaration = bounded ? { mayPoisonScope: false, maximumCount: 10 } : { mayPoisonScope: false }
                const entered = r.enter(source, [], ctx, declaration, async child => {
                    await gate.promise
                    await r.run(child, [], 'push', ['B', 'C'], ctx, { mutationScopeDepth: 0 })
                })
                const old = new r.Chain([r.lookupPath(source, [], ctx)], ctx, mode)
                const before = r.run(old, [], 'includes', [r.lookupPath(source, [], ctx)], ctx, {})
                const fill = r.run(source, [], 'fill', args, ctx, { mutationScopeDepth: 0 })
                const after = r.run(old, [], 'includes', [r.lookupPath(source, [], ctx)], ctx, {})
                gate.resolve()
                await Promise.all([entered, fill])
                const expected = ['A', 'B', 'C']
                expected.fill(...args)
                assert.deepEqual(await r.export(source, [], ctx), expected)
                assert.equal(await before, true)
                assert.equal(await after, args.length === 3 || args[1] === 3, 'only an empty fill preserves identity')
            }
        })
        it(`reports a required fill control Error after open extent narrows: ${mode}/bounded=${bounded}`, async () => {
            for (const deferred of [false, true]) {
                const ctx = { execution: new r.Execution(), errorContext: 'open fill failure' }
                const gate = Promise.withResolvers(), end = Promise.withResolvers(), source = new r.Chain(['A', 'B', 'C'], ctx, mode)
                const error = r.validationError('end', ctx, r.ERROR_KIND.OperationInputFailed)
                const declaration = bounded ? { mayPoisonScope: false, maximumCount: 10 } : { mayPoisonScope: false }
                const entered = r.enter(source, [], ctx, declaration, () => gate.promise)
                const result = r.run(source, [], 'fill', ['X', -2, deferred ? end.promise : error], ctx, { mutationScopeDepth: 0 })
                gate.resolve()
                await entered
                end.resolve(error)
                assert.equal(await result, error)
                assert.equal(await r.export(source, [], ctx), error)
            }
        })
    }
    it('distinguishes a prescribed copy between equal aliases from a self-copy', async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) for (const self of [false, true])
        for (const deferred of [false, true]) {
            const ctx = { execution: new r.Execution(), errorContext: 'equal aliases' }, child = { n: 1 }
            const source = new r.Chain([child, child], ctx, mode), end = Promise.withResolvers(), later = Promise.withResolvers()
            const search = r.run(new r.Chain([later.promise], ctx, mode), [], 'includes', [r.lookupPath(source, [], ctx)], ctx, {})
            const last = self ? 1 : 2
            const result = r.run(source, [], 'copyWithin', [0, self ? 0 : 1, deferred ? end.promise : last], ctx, { mutationScopeDepth: 0 })
            if (self) assert.equal(r.isPending(result, ctx), false)
            end.resolve(last)
            await result
            later.resolve(r.lookupPath(source, [], ctx))
            assert.equal(await search, self, 'Array identity follows the prescribed write')
            assert.equal(r.lookupPath(source, [0], ctx), r.lookupPath(source, [1], ctx))
        }
    })
    for (const [method, args, writes] of cases) for (const view of [false, true])
    for (const delivery of ['native', 'ordered']) for (const searchMethod of ['includes', 'indexOf', 'lastIndexOf']) {
        it(`publishes ${method}(${args}) identity to a pending ${searchMethod}, view=${view}, ${delivery}`, async () => {
            for (const indexed of [false, true]) {
                const ctx = { execution: new r.Execution(), errorContext: 'range write identity' }
                const source = new r.Chain(view ? [77, 1, 2, 3, 88] : [1, 2, 3], ctx)
                const chain = view ? new r.Chain(r.run(source, [], 'slice', [1, 4], ctx, {}), ctx) : source
                if (view) r.deletePath(source, [], ctx)
                if (indexed) assert.equal(r.hasError(chain, [], ctx), false)
                const signal = delivery === 'native' ? Promise.withResolvers() : new OrderedThenable()
                const haystack = new r.Chain([signal.promise ?? signal], ctx)
                // The search retains an identity token, not another owner of the Array.
                const search = r.run(haystack, [], searchMethod, [r.lookupPath(chain, [], ctx)], ctx, {})
                r.run(chain, [], method, args, ctx, { mutationScopeDepth: 0 })
                signal.resolve(r.lookupPath(chain, [], ctx))
                assert.equal(await search, searchMethod === 'includes' ? !writes : writes ? -1 : 0)
                const expected = [1, 2, 3]
                expected[method](...args)
                assert.deepEqual(await r.export(chain, [], ctx), expected)
                verifyRefCounts(ctx, chain._state, haystack._state)
                assert.equal(ctx.execution.fatalError, null)
            }
        })
    }
})
