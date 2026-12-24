import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=file=>import(pathToFileURL(path.join(checkout,file)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
function watch(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s}
const tick=()=>new Promise(setImmediate),rows=[]
function create(method,kind,entryType,finish,receiver){
 const ctx={execution:new r.Execution(),errorContext:'sort behind a private entry'}
 const make=(v,m=r.CHAIN_MODE.Complete)=>new r.Chain(v,ctx,m)
 const error=r.validationError('member',ctx,r.ERROR_KIND.OperationInputFailed)
 const origin=make([{mark:0}]);r.poisonPath(origin,[0,'mark'],error,ctx)
 const old=r.capturePath(origin,[],ctx)
 const gate=kind==='native'?Promise.withResolvers():new OrderedThenable()
 let child
 const original=r.enter(origin,[],ctx,entryType==='push'?{maximumCount:1,mayPoisonScope:false,mayEmitMissingOutput:true}:true,ref=>{child=ref;return gate.promise??gate})
 const inputStatus=watch(r.hasError(origin,[],ctx))
 const mutation=method==='mutation',raw=r.run(origin,[],mutation?'sort':method,[],ctx,mutation?{mutationScopeDepth:0}:{})
 const out=r.capturePath(mutation?origin:make(raw),[],ctx,receiver)
 const edited=make(r.run(out,[],'fill',['replaced',1,2],ctx,{}))
 const editedStatus=watch(r.hasError(edited,[],ctx))
 const deep=watch(r.hasError(out,[],ctx)),shallow=watch(r.isPoisoned(out,[],ctx)),exact=watch(r.getErrors(out,[],ctx)),first=watch(r.hasError(out,[0],ctx)),direct=watch(raw)
 const effects=[];let actor,when
 function release(who){if(actor)return;actor=who;queueMicrotask(()=>{
   if(entryType==='push')r.run(child,[],'push',[finish==='front'?'!':'z'],ctx,{mutationScopeDepth:0})
   else if(finish==='front')r.assignPath(child,[],['!'],ctx)
   gate.resolve()
 })}
 const port=new r.ContextChain({port:r.externalState({resume(status){effects.push(status);when={direct:direct.done,exact:exact.done,first:first.done,shallow:shallow.done,edited:editedStatus.done};if(status)release('host');return status}})},ctx,{port:{}})
 const effect=watch(r.run(port,['port'],'resume',[r.hasError(out,[],ctx)],ctx,{mutationScopeDepth:1}))
 return {method,kind,entryType,finish,receiver,ctx,old,error,out,original,inputStatus,deep,shallow,exact,first,editedStatus,direct,effect,effects,release,actor:()=>actor,when:()=>when}
}
const cases=[]
for(const method of ['sort','toSorted','mutation','concat'])for(const kind of ['native','ordered'])
for(const entryType of ['push','editable'])for(const finish of ['front','back'])for(const receiver of Object.values(r.CHAIN_MODE))cases.push(create(method,kind,entryType,finish,receiver))
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const c of cases){c.idle={actor:c.actor(),actions:[...c.effects],deep:c.deep.done?c.deep.value:'pending',prefix:c.inputStatus.done?c.inputStatus.value:'pending'};c.release('outside')}
await tick()
for(const c of cases){
 await c.original;await tick()
 const has=c.entryType==='push'||c.finish==='back',isFirst=has&&(c.method==='concat'||c.finish==='back')
 const saved=await r.lookupPath(c.old,[0,'mark'],c.ctx)
 const ok=c.direct.done&&c.effect.done&&c.effects.length===1&&c.effects[0]===has&&c.deep.value===has&&c.shallow.value===false&&c.first.value===isFirst&&c.editedStatus.value===isFirst&&c.exact.value===(has?c.error:null)&&saved===c.error
 rows.push({method:c.method,kind:c.kind,entryType:c.entryType,finish:c.finish,receiver:c.receiver,idle:c.idle,final:ok,when:c.when()})
}
function pt(area,expected,rs,check){const bad=rs.filter(x=>!check(x)),groups={};for(const x of rs){const g=groups[x.method]??=[0,0];g[0]++;if(x.idle.actor==='host')g[1]++}return {area,expected,actual:JSON.stringify({cases:rs.length,failures:bad.length,groups,examples:bad.slice(0,2)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'issued-sort-retains-known-prefix':pt('progress','An issued sort preserves the Error from a push-only prefix or fails. Deep status can therefore invoke the host which closes the entry, before exact output, first position or the deep status of a position-dependent overwrite.',rows.filter(x=>x.entryType==='push'&&x.method!=='concat'),x=>x.idle.prefix===true&&x.idle.actor==='host'&&!x.when.direct&&!x.when.exact&&!x.when.first&&!x.when.edited),
 'editable-entry-can-remove-member':pt('progress','An unrestricted private entry can replace the formerly flagged data. The host waits and both legal final answers occur.',rows.filter(x=>x.entryType==='editable'),x=>!x.idle.actor&&x.idle.deep==='pending'&&!x.idle.actions.length),
 'concat-forwards-the-same-prefix':pt('progress','An issued copying concat consuming the identical gated prefix permits its own host before the entry closes.',rows.filter(x=>x.entryType==='push'&&x.method==='concat'),x=>x.idle.prefix===true&&x.idle.actor==='host'),
 'prefix-order-history-and-exact-cause':pt('ordering and repair','Each host runs once with issued deep status. A later sortable item can displace the old member, while the saved source retains the exact Error.',rows,x=>x.final)
}}))
