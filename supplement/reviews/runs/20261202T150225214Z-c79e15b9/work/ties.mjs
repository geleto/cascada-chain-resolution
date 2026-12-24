import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'

const checkout = path.resolve(process.argv[2])
const url = file => pathToFileURL(path.join(checkout, file))
const r = await import(url('src/index.js'))
const {ready, OrderedThenable} = await import(url('test/ordered-thenable.js'))
const tick = () => new Promise(setImmediate)
const checks = new Map()

function check(key, area, description, pass, example) {
    if (!checks.has(key)) checks.set(key, {area, expected:description, total:0, failures:0, examples:[]})
    const x = checks.get(key)
    x.total++
    if (!pass) {
        x.failures++
        if (x.examples.length < 3) x.examples.push(example)
    }
}
function observe(value) {
    const state = {kind:'pending'}
    Promise.resolve(value).then(value => Object.assign(state, {kind:'value',value}),
        value => Object.assign(state, {kind:'failure',value}))
    return state
}
function gate(delivery, final) {
    const p = delivery === 'ordered' ? new OrderedThenable() : Promise.withResolvers()
    return {input: delivery === 'ready' ? final : delivery === 'sync' ? ready(final) : p.promise ?? p,
        release:() => p.resolve(final)}
}
function layout(values, a, b) {
    return Array.from({length:values.length}, (_,i) => !(i in values) ? 'hole' :
        values[i] === a ? 'A' : values[i] === b ? 'B' : values[i] === undefined ? 'undefined' : 'other')
}
async function run(spec) {
    const {mode,history,variant,keys,delivery,sequence} = spec
    const ctx = {execution:new r.Execution(), errorContext:'stable order'}
    const receive = (mode + 1) % 3
    const wrap = (v,m=mode) => new r.Chain(v,ctx,m)
    const get = (holder,route=[]) => r.lookupPath(holder,route,ctx)
    const method = (holder,name,args,mutation=false) =>
        r.run(holder,[],name,args,ctx,mutation ? {mutationScopeDepth:0} : {})
    const ea = r.validationError('key A',ctx,r.ERROR_KIND.OperationInputFailed)
    const eb = r.validationError('key B',ctx,r.ERROR_KIND.OperationInputFailed)
    const av = keys === 'failed' ? ea : 'm', bv = keys === 'failed' ? eb : keys === 'unequal' ? 'a' : 'm'
    const gates = {A:gate(delivery,av), B:gate(delivery,bv), S:gate(delivery,history === 'skip' ? 0 : 1)}
    const left = wrap(r.import([gates.A.input],ctx)), right = wrap(r.import([[gates.B.input]],ctx))
    const a = get(left), b = get(right)
    let source
    if (history === 'fill') {
        source = wrap(new Array(5))
        method(source,'fill',[a,0,3],true)
        r.assignPath(source,[1],b,ctx)
        r.assignPath(source,[3],undefined,ctx)
    } else if (history === 'repeat') {
        const block = wrap([a,b])
        source = wrap(method(block,'concat',[get(block),[undefined],new Array(1)]))
    } else if (history === 'copy' || history === 'skip') {
        source = wrap([a,b,,undefined,,])
        method(source,'copyWithin',[2,0,gates.S.input],true)
    } else source = wrap([a,b,a,undefined,,])
    const old = r.capturePath(source,[],ctx)
    const logs = []
    const cmp = (x,y) => {logs.push([String(x),String(y)]); return 0}
    const out = wrap(method(source, variant === 'dense' ? 'toSorted' : 'sort',
        keys === 'callback' ? [cmp] : [],variant === 'mutate'),receive)
    const exact = observe(r.getErrors(out,[],ctx))
    const cursor = r.iterate(out,[],ctx,{bindingMode:mode, ...(receive === r.CHAIN_MODE.Unordered ?
        {windowEnd:1,onSkip(_first,end){cursor.setWindow(end,end+1)}} : {})})
    const item = observe(cursor.next())
    const closed = await cursor.return()
    r.assignPath(left,[0],'later-A',ctx)
    r.assignPath(right,[0,0],'later-B',ctx)
    const laterWrites = await get(left,[0]) === 'later-A' && await get(right,[0,0]) === 'later-B'
    const deferred = ['ordered','native'].includes(delivery)
    let seen = new Set()
    for (const id of sequence) {
        if (deferred) {
            await tick()
            if (!seen.has('A') || !seen.has('B')) {
                check('sort-key-gate','progress','No issued item or comparator call while a required nested key remains open',
                    item.kind === 'pending' && logs.length === 0, {...spec,prior:[...seen],state:item.kind,logs})
            }
            gates[id].release()
            seen.add(id)
        }
    }
    await tick()
    const expectedSource = history === 'skip' ? [a,b,,undefined,,] :
        history === 'repeat' ? [a,b,a,b,undefined,,] : [a,b,a,undefined,,]
    const reference = expectedSource.map(x => x === a ? ['m'] : x === b ? [[keys === 'unequal' ? 'a' : 'm']] : x)
    const ma = reference[0], mb = reference[1]
    for (let i=2;i<reference.length;i++) if (i in expectedSource) {
        if (expectedSource[i] === a) reference[i] = ma
        if (expectedSource[i] === b) reference[i] = mb
    }
    const expected = variant === 'dense' ? reference.toSorted(keys === 'callback' ? ()=>0 : undefined) :
        reference.slice().sort(keys === 'callback' ? ()=>0 : undefined)
    const afterClose = await cursor.next()
    if (keys === 'failed') {
        const causes = failure => {
            const leaves = failure?.errors ?? [failure]
            return leaves.length === 2 && leaves.includes(ea) && leaves.includes(eb)
        }
        const direct = await get(out)
        check('distinct-key-failures','ordering and repair','Two original leaf identities reach the result, getErrors and the issued step',
            causes(direct) && causes(exact.value) && item.kind === 'failure' && causes(item.value),
            {...spec, kinds:[direct?.kind,exact.value?.kind,item.kind], count:direct?.errors?.length})
        if (variant === 'mutate') await r.repairPath(source,[],ctx)
        check('retained-failed-source','ownership','Later independent alias writes succeed; repair and an earlier capture retain both original payload failures',
            laterWrites && await get(source,[0,0]) === ea && await get(source,[1,0,0]) === eb &&
            await get(old,[0,0]) === ea && await get(old,[1,0,0]) === eb,spec)
    } else {
        const group = wrap([get(old),get(out),get(source)],receive)
        const [before,after,current] = await r.export(group,[],ctx), aa = before[0], bb = before[1]
        const actual = layout(after,aa,bb), want = layout(expected,ma,mb)
        const key = keys === 'equal' ? 'stable-equal-keys' : keys === 'unequal' ? 'unequal-key-control' : 'supplied-stability'
        check(key,'representation and identity','Exact native occurrence order, sharing, holes and present undefined',
            equal(actual,want),{...spec,want,actual})
        check('history-and-current','ownership','Historical Array values keep old nested strings through ordinary alias writes; receiver publishes exactly the prescribed permutation',
            laterWrites && equal(aa,['m']) && equal(bb,[[bv]]) && equal(layout(before,aa,bb),layout(reference,ma,mb)) &&
            equal(layout(current,aa,bb), variant === 'mutate' ? want : layout(reference,ma,mb)),
            {...spec, before:layout(before,aa,bb),current:layout(current,aa,bb)})
        const first = item.kind === 'value' && !item.value.done && await r.export(item.value.value,[],ctx)
        check('issued-item','method and cursor surface','Mixed-mode first pull survives return, preserves the old value and closes subsequent pulls',
            equal(first,expected[0]) && closed.done && afterClose.done && exact.kind === 'value' && exact.value === null,
            {...spec,first,expected:expected[0]})
        if (keys === 'callback') check('callback-snapshot','ordering and repair','Supplied comparator sees only complete captured key strings',
            logs.length>0 && logs.flat().every(v=>v==='m'),{...spec,logs})
    }
}
for (const mode of Object.values(r.CHAIN_MODE))
for (const history of ['literal','fill','repeat','copy','skip'])
for (const variant of ['mutate','observe','dense'])
for (const keys of ['equal','unequal','callback','failed'])
for (const [delivery,schedules] of [['ready',['ABS']],['sync',['ABS']],['native',['ABS','SBA','BSA']],['ordered',['ABS','SBA','BSA']]])
for (const sequence of schedules) await run({mode,history,variant,keys,delivery,sequence})

const points = {}
for (const [key,{area,expected,total,failures,examples}] of checks) {
    points[key] = {area,expected,actual:JSON.stringify({total,failures,examples}),pass:total>0 && !failures}
}
console.log(JSON.stringify({checkout,points}))
