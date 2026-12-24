import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [root, workload, count = '450'] = process.argv.slice(2)
const n = Number(count)
const runtime = await import(pathToFileURL(resolve(root, 'src', 'index.js')))
const ctx = { execution: new runtime.Execution(), errorContext: 'operation memory comparison' }
const mutation = { mutationScopeDepth: 0 }
const deliveries = [], results = []
const sequence = Array.from({ length: n }, (_, i) => i)
function pending(value) {
    const signal = Promise.withResolvers()
    deliveries.push(() => signal.resolve(value))
    return signal.promise
}
function chain(value) { return new runtime.Chain(value, ctx, runtime.CHAIN_MODE.Unordered) }
let source
const edit = (method, args) => runtime.run(source, [], method, args, ctx, mutation)
const read = (method, args) => runtime.run(source, [], method, args, ctx, {})
let issue, verify

if (['push', 'unshift', 'reverse'].includes(workload)) {
    source = chain(['A', 'B', 'C'])
    edit('splice', [1, pending(1)])
    issue = workload === 'reverse' ? () => { edit('reverse', []) } : i => { edit(workload, [pending(i)]) }
    verify = async () => {
        const expected = workload === 'push' ? ['A', 'C', ...sequence] :
            workload === 'unshift' ? [...sequence].reverse().concat(['A', 'C']) :
            n % 2 ? ['C', 'A'] : ['A', 'C']
        assert.deepEqual(await runtime.export(source, [], ctx), expected)
    }
} else if (workload === 'slice') {
    const original = ['A', 'B', 'C', 'D']
    source = chain(original)
    issue = i => { results.push(chain(read('slice', [1, pending(1 + i % 4)]))) }
    verify = async () => {
        for (const i of sequence) assert.deepEqual(await runtime.export(results[i], [], ctx), original.slice(1, 1 + i % 4))
    }
} else if (workload === 'includes') {
    source = chain([1, 2, pending(3)])
    issue = i => { results.push(read('includes', [i % 2 ? 4 : 3])) }
    verify = async () => assert.deepEqual(await Promise.all(results), sequence.map(i => i % 2 === 0))
} else if (workload === 'lookup' || workload === 'export') {
    source = chain({ child: pending({ value: 7 }) })
    issue = workload === 'lookup' ? () => { results.push(runtime.lookupPath(source, ['child', 'value'], ctx)) } :
        () => { results.push(runtime.export(source, [], ctx)) }
    verify = async () => {
        const delivered = await Promise.all(results)
        if (workload === 'lookup') assert.deepEqual(delivered, sequence.map(() => 7))
        else {
            assert.equal(new Set(delivered).size, n)
            for (const result of delivered) assert.deepEqual(result, { child: { value: 7 } })
        }
    }
} else if (workload === 'assign') {
    source = chain({ value: -1 })
    issue = i => { results.push(runtime.assignPath(source, ['value'], pending(i), ctx)) }
    verify = async () => {
        assert.deepEqual(await Promise.all(results), sequence.map(() => undefined))
        assert.deepEqual(await runtime.export(source, [], ctx), { value: n - 1 })
    }
} else {
    throw new Error('Unknown workload ' + workload)
}

global.gc()
const start = process.memoryUsage().heapUsed
for (const i of sequence) issue(i)
global.gc()
const extraHeapBytes = process.memoryUsage().heapUsed - start
for (let i = deliveries.length - 1; i >= 0; i--) deliveries[i]()
await verify()
assert.equal(ctx.execution.fatalError, null)
console.log(JSON.stringify({ workload, n, extraHeapBytes }))
