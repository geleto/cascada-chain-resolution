import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2])
const load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'), {OrderedThenable,ready}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const watch=q=>{const s={state:'pending'}; Promise.resolve(q).then(value=>Object.assign(s,{state:'ok',value}),value=>Object.assign(s,{state:'error',value}));return s}
const points={}
function record(key,area,expected,ok,detail) {
    const p=points[key]??={area,expected,pass:true,actual:{total:0,misses:0,examples:[]}}
    p.actual.total++
    if(!ok){p.pass=false;p.actual.misses++;if(p.actual.examples.length<16)p.actual.examples.push(detail)}
}
for (const layout of ['original','slice','concat','reverse!','toReversed','toSpliced','with']) {
 for (const mode of Object.values(r.CHAIN_MODE)) for(const delivery of ['ready','sync','native','ordered']) for(const before of [true,false]) {
    const ctx={execution:new r.Execution(),errorContext:'mapped skip'}
    const chain=(value,m=mode)=>new r.Chain(value,ctx,m)
    const run=(v,m,a=[],mut=false)=>r.run(v,[],m,a,ctx,mut?{mutationScopeDepth:0}:{})
    const E=r.validationError('owed E',ctx,r.ERROR_KIND.OperationInputFailed)
    const cause=delivery==='ordered'?new OrderedThenable():Promise.withResolvers()
    const held=delivery==='native'||delivery==='ordered'
    const payload=Promise.withResolvers()
    // Create the permanent marker on a streaming holder. Copy its layout into the selected receiver mode.
    const backwards=layout==='reverse!'||layout==='toReversed'
    let src=chain(before&&backwards?[payload.promise]:[],r.CHAIN_MODE.Unordered)
    r.appendMissingOutput(src,held?(cause.promise??cause):delivery==='sync'?ready(E):E,ctx)
    if(before&&!backwards)run(src,'push',[payload.promise],true)
    if(layout==='with')run(src,'push',[0],true)
    let mapped=r.capturePath(src,[],ctx,mode)
    if(layout==='reverse!')run(mapped,'reverse',[],true)
    else if(layout!=='original')mapped=chain(run(mapped,layout,layout==='with'?[-1,0]:layout==='toSpliced'?[10,0]:[]))
    // 'with' deliberately keeps a second item after the marker. Test its rank without mistaking a new root for poison.
    if(!before)run(mapped,'push',[payload.promise],true)
    const expectedIndex=1
    let end=1,credited=0
    const reader=r.iterate(mapped,[],ctx,{bindingMode:r.CHAIN_MODE.Unordered,windowEnd:1,onSkip(i,j,c,n){credited+=n;reader.setWindow(credited,end+=n)}})
    const pulled=watch(reader.next())
    await tick()
    const beforeState=pulled.state
    const creditEarly=credited
    const role=watch(r.isPoisoned(mapped,[0],ctx))
    await tick()
    const earlyRole={state:role.state,value:role.value}
    if(held)cause.resolve(E)
    await tick()
    const eventually=pulled.state
    if (mode===r.CHAIN_MODE.Unordered) {
        const idx=pulled.value?.index===undefined?null:await pulled.value.index
        const where={layout,mode,delivery,before,beforeState,creditEarly,earlyRole,eventually,idx}
        record('ready-role-or-held-cause','progress','A fixed permanent structural slot earns bound-one skip credit before diagnosis and admits the following item',beforeState==='ok'&&creditEarly===1,where)
        record('eventual-index','method and cursor surface','After the exact cause is available, the bounded cursor admits the first surviving index',eventually==='ok'&&idx===expectedIndex&&credited===1,where)
    } else {
        record('ordered-failure','ordering and repair','An ordered pull on a marker rejects with its original cause and earns no unordered credits',eventually==='error'&&pulled.value===E&&credited===0,{layout,mode,delivery,before,eventually,credited})
    }
    payload.resolve('value');await reader.return()
 }
}
// A pending root may still supply a healthy item. Keep the outstanding pull until its membership is determined.
for(const healthy of [true,false]){
 const ctx={execution:new r.Execution(),errorContext:'unknown root'}, gate=Promise.withResolvers()
 const E=r.validationError('root',ctx,r.ERROR_KIND.OperationInputFailed)
 const c=new r.Chain(gate.promise,ctx,r.CHAIN_MODE.Unordered)
 let n=0
 const cursor=r.iterate(c,[],ctx,{windowEnd:1,onSkip(){n++}})
 const p=watch(cursor.next());await tick()
 const held=p.state==='pending'&&n===0
 gate.resolve(healthy?['A']:E);await tick()
 record('unknown-root-control','progress','A possible healthy first placement cannot be credited or delivered before root selection',held&&(healthy?p.state==='ok'&&await r.lookupPath(p.value.value,[],ctx)==='A':p.state==='error'&&p.value===E),{healthy,state:p.state,n})
 await cursor.return()
}
for(const p of Object.values(points))p.actual=JSON.stringify(p.actual)
console.log(JSON.stringify({checkout,points}))
