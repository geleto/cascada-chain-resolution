import path from 'node:path'
import {pathToFileURL} from 'node:url'
async function readyReceiver(){
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable,ready}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function gate(kind){const d=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {input:d.promise??d,send:v=>d.resolve(v)}}
function state(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),e=>Object.assign(s,{done:true,e}));return s}
function program(mode,receive,timing,payload,facade,observer,index,when){
 const ctx={execution:new r.Execution(),errorContext:'with replacement capture'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m)
 const idx=gate(timing), delivery=gate(timing),error=r.validationError('replacement',ctx,r.ERROR_KIND.OperationInputFailed)
 const src=wrap([['a'],['b']]),savedSrc=r.capturePath(src,[],ctx),child=wrap({x:payload==='healthy'?7:error})
 const rv=payload==='nested'?r.lookupPath(child,[],ctx):payload==='late'?delivery.input:payload==='healthy'?r.lookupPath(child,[],ctx):error
 const readyIndex=timing==='ready'||timing==='sync',arg=readyIndex?(timing==='ready'?index:ready(index)):idx.input
 const raw=r.run(src,[],'with',[arg,rv],ctx,{}),out=r.capturePath(wrap(raw),[],ctx,receive)
 const selected=facade==='direct'?out:r.capturePath(out,[],ctx,receive)
 const actions=[];let actor,atHost,effect,deep
 const shallow=observer==='only'?undefined:state(r.isPoisoned(selected,[],ctx))
 const exact=observer==='only'?undefined:state(r.getErrors(selected,[],ctx))
 const coordinate=observer==='only'?undefined:state(r.hasError(selected,[0],ctx))
 const complete=observer==='only'?undefined:state(raw)
 function supply(who){if(actor)return;actor=who;idx.send(index)}
 const host=new r.ContextChain({port:r.externalState({release(value){
  actions.push(value);atHost={shallow:shallow?.done,exact:exact?.done,coordinate:coordinate?.done,complete:complete?.done}
  if(value)supply('host');return value
 }})},ctx,{port:{}})
 function issue(){
  const has=r.hasError(selected,[],ctx);deep=state(has)
  effect=state(r.run(host,['port'],'release',[has],ctx,{mutationScopeDepth:1}))
 }
 if(when==='early')issue()
 r.assignPath(src,[0],['later'],ctx)
 if(payload==='nested')r.assignPath(child,['x'],99,ctx)
 function deliver(){delivery.send(error)}
 return {mode,receive,timing,payload,facade,observer,index,when,ctx,raw,src,savedSrc,selected,error,readyIndex,issue,deliver,supply,actions,actor:()=>actor,atHost:()=>atHost,effect:()=>effect,deep:()=>deep}
}
const rows=[],cases=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const receive of Object.values(r.CHAIN_MODE))
for(const timing of ['ready','sync','native','ordered'])for(const payload of ['direct','nested','late','healthy'])
for(const index of [0,-1,2])for(const when of ['early','fresh']){
 const observer=when==='early'?'only':'mixed',facade=index===-1?'handoff':'direct'
 cases.push(program(mode,receive,timing,payload,facade,observer,index,when))
}
await tick()
for(const c of cases){c.beforeDelivery=c.actor();c.deliver()}
await tick()
for(const c of cases)if(c.when==='fresh')c.issue()
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const c of cases){c.idle={actor:c.actor(),actions:[...c.actions],deep:c.deep().done?c.deep().value:'pending'};c.supply('control')}
await tick();await tick()
for(const c of cases){
 const result=await c.raw,has=c.payload!=='healthy'||c.index===2
 const shallow=await r.isPoisoned(c.selected,[],c.ctx),error=await r.getErrors(c.selected,[],c.ctx)
 const old=await r.lookupPath(c.savedSrc,[0,0],c.ctx),current=await r.lookupPath(c.src,[0,0],c.ctx)
 let final=c.deep().value===has&&c.effect().value===has&&c.actions.length===1&&c.actions[0]===has&&shallow===(c.index===2)&&old==='a'&&current==='later'
 if(c.index===2) final&&=error===result&&result.kind===r.ERROR_KIND.InvalidArrayOperation
 else {
   const i=c.index===0?0:1
   const v=await r.lookupPath(c.selected,c.payload==='healthy'||c.payload==='nested'?[i,'x']:[i],c.ctx)
   final&&=error===(has?c.error:null)&&v===(has?c.error:7)&&await r.lookupPath(c.selected,[1-i,0],c.ctx)===(i===0?'b':'a')
 }
 rows.push({mode:c.mode,receive:c.receive,timing:c.timing,payload:c.payload,index:c.index,when:c.when,ready:c.readyIndex,observer:c.observer,before:c.beforeDelivery??null,idle:c.idle,at:c.atHost(),final,shallow})
}
function point(area,expected,xs,accept){const bad=xs.filter(x=>!accept(x));const groups={};for(const x of xs){const g=groups[x.payload]??=[0,0];g[0]++;if(x.idle.actor==='host')g[1]++}return {area,expected,actual:JSON.stringify({cases:xs.length,failed:bad.length,groups,examples:bad.slice(0,2)}),pass:!bad.length}}
return {
 'replacement-proves-deep-status':point('progress','Before the index arrives, a captured erroneous replacement guarantees whole-result hasError. Its host supplies the index unaided. Shallow, point, root and exact observations may still differ.',rows.filter(x=>!x.ready&&x.payload!=='healthy'),x=>x.idle.actor==='host'&&(x.observer!=='mixed'||!x.at.shallow&&!x.at.complete&&!x.at.exact&&!x.at.coordinate)&&(x.payload!=='late'||x.before===null)),
 'healthy-replacement-needs-index':point('progress','A healthy replacement permits both a clean result and root invalid-index poison. Its sole host receives no Boolean until an independent index arrives.',rows.filter(x=>!x.ready&&x.payload==='healthy'),x=>!x.idle.actor&&x.idle.deep==='pending'&&!x.idle.actions.length),
 'capture-and-validation-precedence':point('ordering and repair','All-ready, synchronous and reverse-order deliveries preserve source history, the untouched sibling and exact replacement Error; invalidity selects its own root Error and consumes no replacement diagnosis.',rows,x=>x.final)
}
}
async function awaitedReceiver(){
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f))),r=await load('src/index.js')
const {OrderedThenable}=await load('test/ordered-thenable.js'),tick=()=>new Promise(setImmediate)
const gate=kind=>{const d=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {v:d.promise??d,set:v=>d.resolve(v)}}
function make(mode,receive,kind,bad,index,reader){
 const ctx={execution:new r.Execution(),errorContext:'deferred receiver with'},w=(v,m=mode)=>new r.Chain(v,ctx,m)
 const recv=gate(kind),idx=gate(kind),e=r.validationError('selected replacement',ctx,r.ERROR_KIND.OperationInputFailed)
 const src=w(recv.v),old=r.capturePath(src,[],ctx),replacement=w({code:bad?e:'healthy'})
 const raw=r.run(src,[],'with',[idx.v,r.lookupPath(replacement,[],ctx)],ctx,{}),view=r.capturePath(w(raw),[],ctx,receive)
 const reversed=w(r.run(view,[],'toReversed',[],ctx,{}),receive)
 const parentWrite=r.assignPath(src,[1],'parent',ctx)
 r.assignPath(replacement,['code'],'later',ctx)
 let actor,resolved=false,exact=false,events=[],effect
 Promise.resolve(raw).then(()=>resolved=true);Promise.resolve(r.getErrors(view,[],ctx)).then(()=>exact=true)
 function release(who){if(actor)return;actor=who;idx.set(index)}
 const endpoint=new r.ContextChain({x:r.externalState({commit(status){events.push([status,resolved,exact]);if(status)release('host');return status}})},ctx,{x:{}})
 function ask(){effect=r.run(endpoint,['x'],'commit',[r.hasError(view,[],ctx)],ctx,{mutationScopeDepth:1})}
 if(reader==='early')ask()
 return {mode,receive,kind,bad,index,reader,ctx,src,old,replacement,raw,view,reversed,parentWrite,recv,e,release,ask,actor:()=>actor,events,effect:()=>effect}
}
const cases=[],rows=[]
for(const m of Object.values(r.CHAIN_MODE))for(const v of Object.values(r.CHAIN_MODE))for(const k of ['native','ordered'])
for(const b of [false,true])for(const i of [0,2])for(const when of ['early','fresh'])cases.push(make(m,v,k,b,i,when))
await tick()
for(const c of cases)c.recv.set(['old','sibling'])
await tick()
for(const c of cases)if(c.reader==='fresh')c.ask()
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const c of cases){c.idle={actor:c.actor()??null,events:[...c.events]};c.release('outside')}
await tick();await tick()
for(const c of cases){
 const val=await c.raw,has=c.bad||c.index===2,diagnostic=await r.getErrors(c.reversed,[],c.ctx)
 const good=c.index===2?val.kind===r.ERROR_KIND.InvalidArrayOperation&&diagnostic===val:
 diagnostic===(c.bad?c.e:null)&&await r.lookupPath(c.reversed,[0],c.ctx)==='sibling'&&await r.lookupPath(c.reversed,[1,'code'],c.ctx)===(c.bad?c.e:'healthy')
 await c.parentWrite
 const ok=good&&c.events.length===1&&await c.effect()===has&&await r.lookupPath(c.old,[1],c.ctx)==='sibling'&&await r.lookupPath(c.src,[1],c.ctx)==='parent'&&await r.lookupPath(c.replacement,['code'],c.ctx)==='later'
 rows.push({mode:c.mode,receive:c.receive,kind:c.kind,bad:c.bad,index:c.index,reader:c.reader,idle:c.idle,ok})
}
function p(area,expected,rs,f){const bad=rs.filter(x=>!f(x));return {area,expected,actual:JSON.stringify({cases:rs.length,failures:bad.length,hosts:rs.filter(x=>x.idle.actor==='host').length,examples:bad.slice(0,2)}),pass:!bad.length}}
return {
 'selected-receiver-releases-host':p('progress','After a delayed Array receiver is selected, its captured bad replacement authorizes the sole index supplier while root and exact cause remain pending.',rows.filter(x=>x.bad),x=>x.idle.actor==='host'&&x.idle.events[0]?.join(',')==='true,false,false'),
 'selected-healthy-waits':p('progress','The healthy replacement permits clean success or index failure. The host waits for independent index delivery.',rows.filter(x=>!x.bad),x=>!x.idle.actor&&!x.idle.events.length),
 'parent-write-and-issued-reversal':p('ordering and repair','A reversal issued before receiver availability preserves the successful captured replacement, the old sibling or the original invalidity Error. Parent and replacement writes update only current views.',rows,x=>x.ok)
}
}
const a=await readyReceiver(),b=await awaitedReceiver()
function pair(expected,p,q){return {area:'progress',expected,actual:JSON.stringify([JSON.parse(p.actual),JSON.parse(q.actual)]),pass:p.pass&&q.pass}}
console.log(JSON.stringify({checkout:path.resolve(process.argv[2]),points:{
 'replacement-proves-deep-status':pair('A selected managed Array and its captured erroneous replacement authorize the index-producing host before exact validation, including across delayed receiver selection.',a['replacement-proves-deep-status'],b['selected-receiver-releases-host']),
 'healthy-replacement-needs-index':pair('A valid and invalid index remain possible for the same healthy replacement, on both initially ready and initially pending receivers.',a['healthy-replacement-needs-index'],b['selected-healthy-waits']),
 'capture-and-validation-precedence':a['capture-and-validation-precedence'],
 'parent-write-and-issued-reversal':b['parent-write-and-issued-reversal']
}}))
