import assert from 'node:assert/strict'

const [revision, order, stepText, countText = '450', repetition = '1'] = process.argv.slice(2)
const step = Number(stepText), count = Number(countText)
const runtime = await import(new URL('../' + revision + '/src/index.js', import.meta.url))
const ctx = { execution: new runtime.Execution(), errorContext: 'retained array versions' }
const mutation = { mutationScopeDepth: 0 }
const tick = () => new Promise(setImmediate)
const heap = () => { global.gc(); return process.memoryUsage().heapUsed }
const bind = value => new runtime.Chain(value, ctx)
const target = bind(['A', 'B', 'C'])
const width = Promise.withResolvers()
runtime.run(target, [], 'splice', [1, width.promise], ctx, mutation)
await tick()
const start = heap()
const signals = [], holders = []
for (let k = 1; k <= count; k++) {
    const item = Promise.withResolvers()
    signals.push(item)
    runtime.run(target, [], 'push', [item.promise], ctx, mutation)
    if (step && k % step === 0)
        holders.push({ length: k + 2, view: bind(runtime.lookupPath(target, [], ctx)) })
}
await tick()
const pending = heap() - start
function deliverItems() {
    for (let i = signals.length - 1; i >= 0; i--) signals[i].resolve(i)
    signals.length = 0
}
if (order === 'width-first') width.resolve(1)
else deliverItems()
await tick(); await tick()
const first = heap() - start
if (order === 'width-first') deliverItems()
else width.resolve(1)
await tick(); await tick()
const settled = heap() - start
const expected = ['A','C',...Array.from({length:count}, (_, i) => i)]
for (const {length, view} of holders)
    assert.deepEqual(await runtime.export(view, [], ctx), expected.slice(0, length))
assert.deepEqual(await runtime.export(target, [], ctx), expected)
assert.equal(ctx.execution.fatalError, null)
console.log(JSON.stringify({revision, order, step, count, repetition:Number(repetition), holders:holders.length, pending, first, settled}))
