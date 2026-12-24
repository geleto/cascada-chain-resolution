import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const checkout = path.resolve(process.argv[2])
const load = file => import(pathToFileURL(path.join(checkout,file)))
const plain = process.argv[3] === 'plain'
let counts, phase
globalThis.entryWork = key => {
    if (!counts) return
    const values = counts[phase] ??= {}
    values[key] = (values[key] ?? 0) + 1
}
const count = (anchor,key) => [anchor, anchor + '\n globalThis.entryWork("' + key + '")']
const {instrumentRuntime} = await load('test/runtime-transform.js')
const receipt = !plain && instrumentRuntime([
    ['array-append.js',[
        [/    remainingCount\([^)]*\) \{/g, '$&\n globalThis.entryWork("budgets");'],
        ['class OpenAppend extends SelectionQuestions {',
         'class OpenAppend extends SelectionQuestions {'+
         '\n get prefix() { globalThis.entryWork("prefixReads"); return this.countedPrefix }'+
         '\n set prefix(value) { this.countedPrefix=value }'],
        count('        const update = (_lo, _hi, pending) => {','updates'),
        count('    while (next.maximum <= MAX_ARRAY_LENGTH && next.parts) {','relativeLinks')]],
    ['array-width.js',[count('function notifyReader(reader, active) {','notifications'),count('    root() {','widthRoots')]],
    ['array-view.js',[count('    static captureExtent(array, ctx, limit) {','extents')]]
])
const r = await load('src/index.js')
const {OrderedThenable} = await load('test/ordered-thenable.js')
const tick = () => new Promise(setImmediate)
const watch = input => {const s={done:false}; Promise.resolve(input).then(value=>Object.assign(s,{done:true,value}));return s}
const rows=[]
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
for(const variable of [false,true]) for(const pushed of [false,true])
for(const order of ['oldest','newest']) for(const readers of [0,1]) for(const n of [12,24,48]) {
    const ctx={execution:new r.Execution(),errorContext:'nested entry history'}
    const root = new r.Chain(['A'],ctx,mode), access={maximumCount:1,mayPoisonScope:false}
    const gate = () => order === 'newest' ? new OrderedThenable() : Promise.withResolvers()
    const before=gate(), entries=[], gates=[]
    const prefix=variable ? r.enter(root,[],ctx,access,()=>before.promise??before) : undefined
    const old=r.capturePath(root,[],ctx)
    counts={}; phase='issue'
    let inner=root
    for(let i=0;i<n;i++) {
        const closed=gate()
        gates.push(closed)
        let next
        entries.push(r.enter(inner,[],ctx,access,ref=>{next=ref;return closed.promise??closed}))
        assert.ok(next)
        inner=next
    }
    phase='observe'
    const first=readers && watch(r.lookupPath(root,[0],ctx))
    const size=readers && watch(r.lookupPath(root,['length'],ctx))
    await tick()
    const firstOK=!readers||first.done&&first.value==='A'
    const stillOpen=!readers||!size.done
    phase='settle'
    if(pushed) r.run(inner,[],'push',['B'],ctx,{mutationScopeDepth:0})
    if(variable) before.resolve()
    for(const g of order==='oldest'?gates:gates.toReversed()) g.resolve()
    await Promise.all([prefix,...entries])
    await tick()
    phase='export'
    const native=await r.export(root,[],ctx), history=await r.export(old,[],ctx)
    const values=JSON.stringify(native)===JSON.stringify(pushed?['A','B']:['A']) &&
        history.length===1&&history[0]==='A'&&(!readers||size.done&&size.value===native.length)
    phase='release'
    r.assignPath(old,[],null,ctx); r.assignPath(root,[],null,ctx);await tick()
    rows.push({mode,variable,pushed,order,readers,n,firstOK,stillOpen,values,counts})
    counts=undefined
}
if(receipt)receipt('nested entry work')
function outcome(area,expected,actual,pass) {return {area,expected,actual:JSON.stringify(actual),pass}}
const series=[]
for(const last of rows.filter(x=>x.n===48)){
    const group=rows.filter(x=>['mode','variable','pushed','order','readers'].every(key=>x[key]===last[key]))
    for(const stage of ['issue','observe','settle','export','release']){
        const keys=new Set(group.flatMap(x=>Object.keys(x.counts[stage]??{})))
        for(const key of keys){
            const visits=group.map(x=>x.counts[stage]?.[key]??0)
            series.push({mode:last.mode,variable:last.variable,pushed:last.pushed,order:last.order,readers:last.readers,stage,key,visits,
                fits:visits.slice(1).every((v,i)=>v<3*visits[i]+16)})
        }
    }
}
const bad=rows.filter(x=>!x.firstOK||!x.stillOpen||!x.values)
const expensive=series.filter(s=>!s.fits)
console.log(JSON.stringify({checkout,points:{
    'captured-prefix-and-export':outcome('ordering and repair','The first stable slot progresses before closure, the length still waits and all captured outputs match issuance order.',{programs:rows.length,failures:bad.map(({counts,...x})=>x).slice(0,6)},!bad.length),
    'nested-prefix-read-growth':outcome('work','Reading the prefix of one-slot entries has bounded growth at settlement across 12,24,48 unfinished commands. Each doubling stays below 3x plus 16 reads.',
        series.filter(s=>s.variable&&s.stage==='settle'&&s.key==='prefixReads'),
        plain||series.some(s=>s.variable&&s.key==='prefixReads')&&series.filter(s=>s.variable&&s.stage==='settle'&&s.key==='prefixReads').every(s=>s.fits)),
    'known-prefix-opposite':outcome('work','Identical command counts, release routes, values and observers with a fixed initial prefix stay within the same bound.',
        series.filter(s=>!s.variable&&s.stage==='settle'&&s.key==='prefixReads'),
        plain||series.some(s=>!s.variable&&s.key==='prefixReads')&&series.filter(s=>!s.variable&&s.stage==='settle'&&s.key==='prefixReads').every(s=>s.fits)),
    'phase-counts':outcome('work','Measure issuance, observation, settlement, export and release for each depth, including zero readers. Record series whose visits grow at least threefold plus 16 on doubling.',{histories:rows.length,series:series.length,expensive:expensive.slice(0,24),expensiveSeries:expensive.length,maxByKey:Object.fromEntries([...new Set(series.map(s=>s.key))].map(k=>[k,series.filter(s=>s.key===k).sort((a,b)=>b.visits[2]-a.visits[2])[0]]))},plain||series.length>0)
}}))
