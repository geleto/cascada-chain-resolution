import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
const cwd = path.resolve(process.argv[2])
const mod = name => import(pathToFileURL(path.join(cwd, name)))
const r = await mod('src/index.js')
const { OrderedThenable, ready } = await mod('test/ordered-thenable.js')
const wait = () => new Promise(setImmediate), pending = Symbol('pending')
function observer(value) {
    const box = { value: pending }
    box.done = Promise.resolve(value).then(x => { box.value = x; return x })
    return box
}
let count = 0, emptyEarly = 0
for (const [pname, producer] of Object.entries(r.CHAIN_MODE)) for (const consumer of Object.values(r.CHAIN_MODE))
for (const delivery of ['ready', 'sync', 'native', 'fifo']) for (const timing of ['early','late','paired'])
for (const k of [0,1]) for (const empty of [false,true]) {
    const ctx = { execution: new r.Execution(), errorContext: 'fixed-length copy' }
    const c = (v, m) => new r.Chain(v, ctx, m)
    const input = new Array(4); input[1] = 'B'; input[2] = 'C'
    const original = input.slice(), expected = input.slice(); expected.copyWithin(k,2,empty ? 2 : 3)
    const dense = expected.toReversed()
    const gate = delivery === 'fifo' ? new OrderedThenable() : Promise.withResolvers()
    const delayed = ['fifo','native'].includes(delivery)
    const control = delayed ? (gate.promise ?? gate) : delivery === 'sync' ? ready(k) : k
    const live = new r.ContextChain(input, ctx, undefined, producer)
    const direct = r.run(live, [], 'copyWithin', [control,2,empty ? 2 : 3], ctx, {mutationScopeDepth:0})
    const received = c(r.run(live, [], 'toReversed', [], ctx, {}), consumer)
    r.assignPath(live,[1],'later',ctx)
    const at = () => observer(r.export(received,[2],ctx))
    const old = timing === 'late' ? undefined : at()
    if (delayed) {
        await wait()
        if (old && !empty) assert.equal(old.value,pending, [pname,delivery,timing,k])
        if (old && empty && producer !== r.CHAIN_MODE.Complete) { assert.equal(old.value,'B'); emptyEarly++ }
        gate.resolve(k)
    }
    await direct
    await wait()
    const fresh = timing === 'early' ? undefined : at()
    if (old) assert.equal(await old.done,dense[2])
    if (fresh) assert.equal(await fresh.done,dense[2])
    assert.deepEqual(await r.export(received,[],ctx),dense)
    expected[1] = 'later'
    assert.deepEqual(await r.export(live,[],ctx),expected)
    assert.deepEqual(input,original)
    assert.equal(ctx.execution.fatalError,null)
    count++
}
console.log({count,emptyEarly})
