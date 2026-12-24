import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable,ready}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate),MAX=0xffffffff
const cases=[]
globalThis.describe=(_name,declare)=>declare()
globalThis.it=(name,body)=>cases.push({name,body})
await load('test/array-open-append.test.js')
delete globalThis.describe;delete globalThis.it
const failed=[]
for(const {name,body} of cases){
    try {await body.call({timeout(){}})}
    catch(e){if(e.code!=='ERR_ASSERTION')throw e;failed.push({name,message:e.message.slice(0,160)})}
}
const watch=x=>{const s={done:false};Promise.resolve(x).then(value=>Object.assign(s,{done:true,value}));return s}
const gate=kind=>{const d=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {input:d.promise??d,resolve:x=>d.resolve(x)}}
const rows=[]
for(const kind of ['ready','sync','native','ordered'])for(const test of ['scope','missing','capacity','unused','poison'])
for(const mode of Object.values(r.CHAIN_MODE)){
    if((test==='missing'||test==='capacity')&&mode!==r.CHAIN_MODE.Complete)continue
    const ctx={execution:new r.Execution(),errorContext:'entry guard'}
    const late=gate(kind),hold=gate(kind),cause=r.validationError('gated target',ctx,r.ERROR_KIND.OperationInputFailed)
    const underlying=test==='poison'?cause:test==='capacity'?new Array(MAX):['A']
    const input=kind==='ready'?underlying:kind==='sync'?ready(underlying):late.input
    const chain=new r.Chain(input,ctx,mode)
    let inside,called=0,arrived=false
    const entry=watch(r.enter(chain,[],ctx,{maximumCount:1,mayPoisonScope:test==='scope',mayEmitMissingOutput:test==='missing'},inner=>{
        inside=inner;called++
        return test==='unused'?'unused':hold.input
    }))
    const result=watch(r.lookupPath(chain,['length'],ctx))
    const effects=[],sink=new r.ContextChain({h:r.externalState({note(x){effects.push(x);return x}})},ctx,{h:{}})
    const done=watch(r.run(sink,['h'],'note',[r.lookupPath(chain,['length'],ctx)],ctx,{mutationScopeDepth:1}))
    await tick()
    const unusedOK=test!=='unused'||entry.done&&entry.value==='unused'&&called===1
    late.resolve(underlying)
    await tick()
    const before=result.done, beforeCalls=effects.length
    if(test==='scope')r.poisonPath(inside,[],cause,ctx)
    if(test==='missing')r.appendMissingOutput(inside,cause,ctx)
    if(test==='capacity')r.run(inside,[],'push',['X'],ctx,{mutationScopeDepth:0})
    hold.resolve()
    await tick()
    const blocked=['scope','missing','capacity'].includes(test)
    const selected=result.value
    let ok
    if(test==='unused')ok=entry.value==='unused'&&selected===1&&equal(effects,[1])&&done.value===1
    else if(test==='capacity')ok=selected?.kind===r.ERROR_KIND.InvalidArrayLength&&done.value===selected&&!effects.length
    else ok=selected===cause&&done.value===cause&&!effects.length
    rows.push({kind,mode,test,before,beforeCalls,unusedOK,ok:ok&&entry.done&&called===1&&(!blocked||!before&&!beforeCalls),got:selected?.kind})
}
function point(area,expected,xs,check){const bad=xs.filter(x=>!check(x));return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,examples:bad.slice(0,4)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'declared-or-capacity-gate':point('ordering and repair','Possible whole-scope failure, Complete missing output and incalculable successful capacity hold the host. Each eventual failure propagates its own cause.',rows.filter(x=>['scope','capacity','missing'].includes(x.test)),x=>x.ok),
 'unused-and-failed-target':point('progress','Unused references can close before an input arrives. A failed target retains its original Error and suppresses the length-dependent effect.',rows.filter(x=>['unused','poison'].includes(x.test)),x=>x.ok&&x.unusedOK),
 'pinned-append-methods':{area:'method and cursor surface',expected:'All pinned open-append cases retain ordered entry, bounded search/cursor progress, capture, failure and repair.',actual:JSON.stringify({cases:cases.length,failures:failed}),pass:cases.length>20&&!failed.length}
}}))
