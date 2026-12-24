import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f))),r=await load('src/index.js')
const {ready,OrderedThenable}=await load('test/ordered-thenable.js'),tick=()=>new Promise(setImmediate)
function watch(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s}
function gate(t){const d=t==='ordered'?new OrderedThenable():Promise.withResolvers();return {input:d.promise??d,send:v=>d.resolve(v)}}
function create(mode,received,timing,shape,role,append,reader){
 const ctx={execution:new r.Execution(),errorContext:'with selected range'},w=(v,m=mode)=>new r.Chain(v,ctx,m)
 const rear=shape.startsWith('rear'),target=rear?-3:2,flag=shape==='rear-stable'?1:0
 const error=r.validationError('old position',ctx,r.ERROR_KIND.OperationInputFailed)
 const data=[{mark:0},{mark:1}];if(role==='hole')delete data[flag]
 const src=w(data),path=role==='hole'?[flag]:[flag,'mark']
 if(role!=='healthy')r.poisonPath(src,path,error,ctx)
 const old=r.capturePath(src,[],ctx),h=gate(timing),key=gate(timing)
 let inner
 const close=r.enter(src,[],ctx,{maximumCount:1,mayPoisonScope:false},ch=>{inner=ch;return h.input})
 const index=timing==='ready'?target:timing==='sync'?ready(target):key.input
 const copy=r.run(src,[],'with',[index,'new'],ctx,{}),out=r.capturePath(w(copy),[],ctx,received)
 const raw=reader==='solo'?null:watch(copy),shallow=reader==='solo'?null:watch(r.isPoisoned(out,[],ctx)),exact=reader==='solo'?null:watch(r.getErrors(out,[],ctx))
 const accesses=[]
 let actor,effect,when
 function supply(who){if(actor)return;actor=who;queueMicrotask(()=>{
   if(append)r.run(inner,[],'push',['tail'],ctx,{mutationScopeDepth:0});h.send()
 })}
 const port=new r.ContextChain({port:r.externalState({release(value){
   accesses.push(value);when=[raw?.done,shallow?.done,exact?.done]
   if(value)supply('host');return value
 }})},ctx,{port:{}})
 function ask(){effect=watch(r.run(port,['port'],'release',[r.hasError(out,[],ctx)],ctx,{mutationScopeDepth:1}))}
 if(reader!=='fresh')ask()
 return {mode,received,timing,shape,role,append,reader,target,flag,ctx,copy,out,src,old,error,path,close,key,raw,shallow,exact,accesses,ask,actor:()=>actor,supply,when:()=>when,effect:()=>effect}
}
const cases=[],rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const received of Object.values(r.CHAIN_MODE))for(const timing of ['ready','sync','native','ordered'])
for(const shape of ['front-stable','rear-stable','rear-reachable'])for(const role of ['record','hole','healthy'])
for(const append of [false,true])for(const reader of ['early','fresh','solo'])cases.push(create(mode,received,timing,shape,role,append,reader))
await tick()
for(const c of cases){c.before=c.actor();c.key.send(c.target)}
await tick()
for(const c of cases)if(c.reader==='fresh')c.ask()
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const c of cases){c.idle={actor:c.actor()??null,calls:c.accesses.length,when:c.when()};c.supply('outside')}
await tick();await tick()
for(const c of cases){
 await c.close
 const out=await c.copy,deep=await r.hasError(c.out,[],c.ctx),shallow=await r.isPoisoned(c.out,[],c.ctx),exact=await r.getErrors(c.out,[],c.ctx)
 const survive=c.role!=='healthy'&&c.shape!=='rear-reachable',has=!c.append||survive
 let ok=c.accesses.length===1&&c.accesses[0]===has&&c.effect().value===has&&deep===has&&shallow===!c.append
 if(c.append){
   ok&&=exact===(survive?c.error:null)&&await r.lookupPath(c.out,[c.target===2?2:0],c.ctx)==='new'
   if(survive){ok&&=await r.lookupPath(c.out,c.path,c.ctx)===c.error;await r.repairPath(c.out,c.path,c.ctx)
     if(c.role==='hole'){const a=await r.export(c.out,[],c.ctx);ok&&=c.flag in a&&a[c.flag]===undefined}}
 }else ok&&=exact===out&&out.kind===r.ERROR_KIND.InvalidArrayOperation
 if(c.role!=='healthy')ok&&=await r.lookupPath(c.old,c.path,c.ctx)===c.error
 rows.push({mode:c.mode,received:c.received,timing:c.timing,shape:c.shape,role:c.role,reader:c.reader,append:c.append,survive,idle:c.idle,before:c.before??null,final:ok})
}
function point(area,expected,xs,f){const bad=xs.filter(x=>!f(x));const by={};for(const x of xs){const g=by[x.shape]??=[0,0];g[0]++;if(x.idle.actor==='host')g[1]++}return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,groups:by,examples:bad.slice(0,2)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'survivor-before-validity':point('progress','A captured Error outside every legal replacement coordinate authorizes the only host able to append or close. Exact index validity and root poison still wait.',rows.filter(x=>x.survive),x=>x.idle.actor==='host'&&(x.reader==='solo'||x.idle.when.every(v=>v===false))&&(!['native','ordered'].includes(x.timing)||!x.before)),
 'reachable-source-can-be-clean':point('progress','A reachable sole Error can be overwritten if one item is appended. A healthy source can also succeed; closing without growing instead fails. No host runs before outside input.',rows.filter(x=>!x.survive),x=>!x.idle.actor&&!x.idle.calls),
 'dense-role-and-source-history':point('representation and identity','The closed-empty case yields the index Error. On growth the replacement lands at its selected edge, any surviving record or hole keeps its exact own Error, and repairing a copied hole exposes present undefined. The old capture keeps the original Error.',rows,x=>x.final)
}}))
