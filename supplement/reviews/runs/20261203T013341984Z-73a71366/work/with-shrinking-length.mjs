import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js'),tick=()=>new Promise(setImmediate)
const defer=k=>{const x=k==='ordered'?new OrderedThenable():Promise.withResolvers();return {v:x.promise??x,close:()=>x.resolve()}}
function watch(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s}
function make(mode,kind,flag,when,closeFirst,append,receive){
 const ctx={execution:new r.Execution(),errorContext:'shrinking rear replacement'},w=(v,m=mode)=>new r.Chain(v,ctx,m)
 const prefix=w([{a:0},{a:1}]),err=r.validationError('prefix member',ctx,r.ERROR_KIND.OperationInputFailed)
 r.poisonPath(prefix,[flag,'a'],err,ctx)
 const old=r.capturePath(prefix,[],ctx),g=[defer(kind),defer(kind)],children=[]
 const suffix=g.map((gate,i)=>{const a=w([]);const done=r.enter(a,[],ctx,{maximumCount:1,mayPoisonScope:false},inner=>{children[i]=inner;return gate.v});return {a,done}})
 const cat=w(r.run(prefix,[],'concat',suffix.map(x=>r.lookupPath(x.a,[],ctx)),ctx,{}))
 const raw=r.run(cat,[],'with',[-3,'new'],ctx,{}),out=r.capturePath(w(raw),[],ctx,receive)
 const limit=watch(r.run(cat,[],'with',[3,'n'],ctx,{}))
 const shallow=when==='solo'?undefined:watch(r.isPoisoned(out,[],ctx)),exact=when==='solo'?undefined:watch(r.getErrors(out,[],ctx))
 const calls=[];let who,at,done
 const late=1-closeFirst
 function supply(actor){if(who)return;who=actor;queueMicrotask(()=>{if(append)r.run(children[late],[],'push',['z'],ctx,{mutationScopeDepth:0});g[late].close()})}
 const host=new r.ContextChain({x:r.externalState({use(v){calls.push(v);at={shallow:shallow?.done,exact:exact?.done};if(v)supply('host');return v}})},ctx,{x:{}})
 function ask(){done=watch(r.run(host,['x'],'use',[r.hasError(out,[],ctx)],ctx,{mutationScopeDepth:1}))}
 if(when!=='fresh')ask()
 r.repairPath(prefix,[flag,'a'],ctx)
 return {mode,kind,flag,when,closeFirst,append,receive,ctx,raw,out,err,old,limit,calls,supply,ask,who:()=>who,at:()=>at,done:()=>done,first:()=>g[closeFirst].close(),suffix}
}
const rows=[],items=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const receive of Object.values(r.CHAIN_MODE))for(const k of ['ordered','native'])
for(const f of [0,1])for(const when of ['early','fresh','solo'])for(const first of [0,1])for(const grow of [true,false])items.push(make(mode,k,f,when,first,grow,receive))
await tick();for(const x of items){x.pre={host:x.who(),limit:x.limit.done};x.first()}
await tick();for(const x of items)if(x.when==='fresh')x.ask()
await new Promise(res=>process.once('beforeExit',res))
for(const x of items){x.idle={host:x.who()??null,limit:x.limit.value?.kind,at:x.at()};x.supply('outside')}
await tick();await tick()
for(const x of items){
 const val=await x.raw,has=!x.append||x.flag===1,e=await r.getErrors(x.out,[],x.ctx)
 let ok=x.calls.length===1&&x.calls[0]===has&&x.done().value===has&&await r.lookupPath(x.old,[x.flag,'a'],x.ctx)===x.err
 if(x.append){
  const reverse=new r.Chain(r.run(x.out,[],'toReversed',[],x.ctx,{}),x.ctx,x.mode)
  ok&&=e===(has?x.err:null)&&await r.lookupPath(reverse,[0],x.ctx)==='z'&&await r.lookupPath(reverse,[2],x.ctx)==='new'
 }else ok&&=val===e&&val.kind===r.ERROR_KIND.InvalidArrayOperation
 rows.push({mode:x.mode,receive:x.receive,kind:x.kind,flag:x.flag,when:x.when,pre:x.pre,idle:x.idle,final:ok})
}
function p(area,expected,rs,fn){const bad=rs.filter(x=>!fn(x)),groups={};for(const x of rs){const g=groups[x.when]??=[0,0];g[0]++;if(x.idle.host==='host')g[1]++}return {area,expected,actual:JSON.stringify({cases:rs.length,failures:bad.length,groups,examples:bad.slice(0,2)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'newly-excluded-position':p('progress','The index-three width control becomes invalid. With maximum width three, with(-3) can only replace position zero on success, so the old Error at one releases the host before the remaining entry closes.',rows.filter(x=>x.flag===1),x=>!x.pre.host&&!x.pre.limit&&x.idle.limit===r.ERROR_KIND.InvalidArrayOperation&&x.idle.host==='host'&&(x.when==='solo'||!x.idle.at.shallow&&!x.idle.at.exact)),
 'still-reachable-position':p('progress','The same width rules leave the only Error at zero removable by growing to length three. Closing empty instead yields root poison. The host remains pending.',rows.filter(x=>x.flag===0),x=>!x.pre.host&&!x.idle.host&&x.idle.limit===r.ERROR_KIND.InvalidArrayOperation),
 'reversal-and-exact-identity':p('ordering and repair','After either legal resolution, the original capture retains its exact Error, root invalidity has its own cause, and a reversed successful replacement selects the expected endpoints.',rows,x=>x.final)
}}))
