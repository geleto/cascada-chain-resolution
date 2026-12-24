import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const checkout = path.resolve(process.argv[2])
const url = file => pathToFileURL(path.join(checkout,file))
const plain = process.argv[3] === 'plain'
const totals = [], series = []
let counts, stage
globalThis.scalarCount = key => {
    if (counts) counts[stage][key]++
}
const counter = (anchor,key) => [anchor,anchor + '\n globalThis.scalarCount("' + key + '");']
const {instrumentRuntime} = await import(url('test/runtime-transform.js'))
const verify = plain ? undefined : instrumentRuntime([
    ['captured-identity.js',[
        counter('function compareIdentities(left, right, owner, sameValueZero = false) {','compare'),
        ['if (left.domain !== right.domain) return false',
            'if (left.domain !== right.domain) {globalThis.scalarCount("differentDomain"); return false}']
    ]],
    ['language-conversion.js',[counter('function joinArrayText(array, separator, ancestry, operation) {','array')]],
    ['array-flat-stream.js',[
        counter('function activeAncestors(path, key) {','lookup'),
        counter('path = path[key % 2]','lookupEdge'),
        counter('function pushAncestor(path, key, identity) {','insertNode')
    ]]
],true,url('src/'))
const r = await import(url('src/index.js'))
const {OrderedThenable,ready} = await import(url('test/ordered-thenable.js'))
const tick = () => new Promise(setImmediate)
const phases = ['issue','deliver','read','release']
const keys = ['compare','differentDomain','array','lookup','lookupEdge','insertNode']
function nested(n,leaf) {
    while (n--) leaf = [leaf]
    return leaf
}
async function run(mode,delivery,method,n) {
    const wide = method === 'wide-join'
    const p = delivery === 'ordered' ? new OrderedThenable() : Promise.withResolvers()
    const deferred = delivery === 'native' || delivery === 'ordered'
    const final = wide ? ['1'] : nested(n/2,'1')
    const mid = deferred ? p.promise ?? p : delivery === 'sync' ? ready(final) : final
    // N distinct singleton Arrays plus the shallow receiver, or N singletons
    // along one path. The measured text and the consumer's output are constant.
    const input = wide ? [...Array.from({length:n-1},()=>['']),mid] : nested(n/2,mid)
    const ctx = {execution:new r.Execution(),errorContext:'scalar ancestry'}
    const wrap = v => new r.Chain(v,ctx,mode)
    const target = wrap(r.import(method === 'at' ? ['X','Y'] : method === 'separator' ? ['L','R'] :
        method === 'toSorted' ? [input,'0'] : input,ctx))
    const operand = ['at','separator'].includes(method) ? wrap(r.import(input,ctx)) : undefined
    const args = operand ? [r.lookupPath(operand,[],ctx)] : method.endsWith('join') ? [''] : []
    const operation = wide || method === 'separator' ? 'join' : method
    counts = Object.fromEntries(phases.map(phase => [phase,Object.fromEntries(keys.map(k => [k,0]))]))
    stage = 'issue'
    const result = wrap(r.run(target,[],operation,args,ctx,{}))
    const observed = r.lookupPath(result,method === 'toSorted' ? [0] : [],ctx)
    const early = r.isPending(observed,ctx)
    stage = 'deliver'
    if (deferred) {p.resolve(final); await tick()}
    stage = 'read'
    const value = await observed
    const expected = method === 'at' ? 'Y' : method === 'separator' ? 'L1R' : method === 'toSorted' ? '0' : '1'
    stage = 'release'
    for (const holder of [target,operand,result]) if (holder) r.assignPath(holder,[],undefined,ctx)
    await tick()
    const row = {n,counts,expected,value,wait:early === deferred}
    counts = undefined
    return row
}
for (const mode of Object.values(r.CHAIN_MODE))
for (const delivery of ['ready','sync','native','ordered'])
for (const method of ['join','toString','at','separator','toSorted','wide-join']) {
    const rows = []
    for (const n of [16,32,64]) rows.push(await run(mode,delivery,method,n))
    totals.push({mode,delivery,method,rows})
    if (plain) continue
    for (const phase of phases) for (const key of keys) {
        const visits = rows.map(row=>row.counts[phase][key])
        series.push({mode,delivery,method,phase,key,visits,
            pass:visits.slice(1).every((v,i)=>v <= visits[i]*3+12)})
    }
}
verify?.('scalar conversion work')
const points = {}
function record(id,area,expected,actual,pass) {
    points[id] = {area,expected,actual:JSON.stringify(actual),pass}
}
const badValues = totals.flatMap(g=>g.rows.filter(x=>x.value!==x.expected || !x.wait).map(x=>({...g,rows:x})))
record('scalar-result-and-delivery','ordering and repair','Native results and required waits agree for every route and schedule',
    {programs:totals.length*3,failures:badValues.slice(0,3)},!badValues.length)
if (!plain) {
    for (const [key,wide] of [['nested-scalar-ancestry',false],['shallow-scalar-opposite',true]]) {
        const all = series.filter(x=>(x.method==='wide-join') === wide)
        const bad = all.filter(x=>!x.pass)
        record(key,'work','No counted phase grows more than 3x + 12 per doubling of distinct Array inputs',
            {series:all.length,failed:bad.length,examples:bad.slice(0,8),joinReady:all.filter(x=>
                x.mode===0 && x.delivery==='ready' && x.method===(wide?'wide-join':'join') && x.phase==='issue')},
            !bad.length)
    }
    const recorded = totals.flatMap(x=>x.rows)
    assert.ok(recorded.every(x=>phases.reduce((sum,phase)=>sum+x.counts[phase].array,0)>=x.n))
    record('observed-kernel-visits','work','All phases retained for every size; every conversion actually visits its nested Arrays',
        totals,true)
}
console.log(JSON.stringify({checkout,points}))
