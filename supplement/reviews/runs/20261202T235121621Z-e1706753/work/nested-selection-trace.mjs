import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const {instrumentRuntime}=await load('test/runtime-transform.js')
let phase='issue',rows=[]
const ids=new WeakMap()
let next=1
globalThis.entryId=x=>{if(!x||typeof x!=='object')return null;if(!ids.has(x))ids.set(x,next++);return ids.get(x)}
globalThis.entryTrace=(...x)=>rows.push([phase,...x])
const add=(line,extra)=>[line,line+'\n'+extra]
const loaded=instrumentRuntime([['enter.js',[
    add('    const remaining = append && enclosing?.remainingCount()', '    globalThis.entryTrace("reserve",globalThis.entryId(enclosing),append?.maximumCount,remaining)'),
    add('            holderMeta.entryGate = gate','            globalThis.entryTrace("install",globalThis.entryId(entered),values.isPending(captured.value,operationContext),metadata.metaOf(captured.value,operationContext)?.type)')]],
    ['array-append.js',[
    add('        this.ctx = ctx','        globalThis.entryTrace("new",globalThis.entryId(this),bound)'),
    add('        this.placement = placement','        globalThis.entryTrace("update",globalThis.entryId(this),Boolean(placement.transition))'),
    add('            const value = selected.value','            globalThis.entryTrace("selected",globalThis.entryId(this))'),
    add('            if (this.final || current.minimum === maximum) {','                globalThis.entryTrace("exhaust",globalThis.entryId(this),current.minimum, maximum)'),
    add('                this.widths.narrow(current.minimum, maximum, pending)','                globalThis.entryTrace("narrow",globalThis.entryId(this),globalThis.entryId(this.prefix),current.minimum,maximum)')]]])
const r=await load('src/index.js'),tick=()=>new Promise(setImmediate)
function watch(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s}
const traces=[]
for(const via of ['direct','slice','selected']){
    rows=[];phase='issue'
    const ctx={execution:new r.Execution(),errorContext:'nested selection trace'}
    const wrap=(v,m=r.CHAIN_MODE.Complete)=>new r.Chain(v,ctx,m),hold=Promise.withResolvers()
    const gates=Array.from({length:3},()=>Promise.withResolvers())
    const base=wrap(['A','B','C'],via==='selected'?r.CHAIN_MODE.Sequential:r.CHAIN_MODE.Complete)
    const root=wrap(via==='direct'?hold.promise:r.run(base,[],'slice',[0,hold.promise],ctx,{}))
    const pushes=[],children=[],privateLengths=[],targets=[]
    const add=(a,s)=>watch(r.run(a,[],'push',[s],ctx,{mutationScopeDepth:0}))
    const owner=r.enter(root,[],ctx,{maximumCount:2,mayPoisonScope:false},outer=>{
        pushes.push(add(outer,'O'))
        children.push(r.enter(outer,[],ctx,true,one=>{
            pushes.push(add(one,'I'));privateLengths.push(watch(r.lookupPath(one,['length'],ctx)))
            targets.push(one); return gates[0].promise
        }))
        children.push(r.enter(outer,[],ctx,true,two=>{
            targets.push(two);privateLengths.push(watch(r.lookupPath(two,['length'],ctx)))
            return gates[1].promise
        }))
        return gates[2].promise
    })
    const publicSize=watch(r.lookupPath(root,['length'],ctx))
    phase='receive'
    hold.resolve(via==='direct'?['A']:1)
    await tick();await tick()
    const before={steps:pushes.map(x=>x.value),private:privateLengths.map(x=>x.value??null),public:publicSize.value??null,active:targets.length}
    phase='close'
    for(const g of gates)g.resolve()
    await Promise.all([owner,...children]);await tick()
    const value=await r.export(root,[],ctx)
    traces.push({via,before,value,events:rows})
}
loaded('nested receiver selection trace')
console.log(JSON.stringify({checkout,points:{
 'private-public-selection-trace':{area:'ordering and repair',expected:'Record nested issuer reservations, captured placements and public length at receiver delivery. Every final output contains the prefix and the two writes in order.',actual:JSON.stringify(traces),pass:traces.every(t=>JSON.stringify(t.value)==='["A","O","I"]')}
}}))
