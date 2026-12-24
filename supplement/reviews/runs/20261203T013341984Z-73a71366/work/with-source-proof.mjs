import path from 'node:path'
import {pathToFileURL} from 'node:url'
async function fixedRange(){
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
return {
 'survivor-before-validity':point('progress','A captured Error outside every legal replacement coordinate authorizes the only host able to append or close. Exact index validity and root poison still wait.',rows.filter(x=>x.survive),x=>x.idle.actor==='host'&&(x.reader==='solo'||x.idle.when.every(v=>v===false))&&(!['native','ordered'].includes(x.timing)||!x.before)),
 'reachable-source-can-be-clean':point('progress','A reachable sole Error can be overwritten if one item is appended. A healthy source can also succeed; closing without growing instead fails. No host runs before outside input.',rows.filter(x=>!x.survive),x=>!x.idle.actor&&!x.idle.calls),
 'dense-role-and-source-history':point('representation and identity','The closed-empty case yields the index Error. On growth the replacement lands at its selected edge, any surviving record or hole keeps its exact own Error, and repairing a copied hole exposes present undefined. The old capture keeps the original Error.',rows,x=>x.final)
}
}
async function shrinkingWidth(){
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
return {
 'newly-excluded-position':p('progress','The index-three width control becomes invalid. With maximum width three, with(-3) can only replace position zero on success, so the old Error at one releases the host before the remaining entry closes.',rows.filter(x=>x.flag===1),x=>!x.pre.host&&!x.pre.limit&&x.idle.limit===r.ERROR_KIND.InvalidArrayOperation&&x.idle.host==='host'&&(x.when==='solo'||!x.idle.at.shallow&&!x.idle.at.exact)),
 'still-reachable-position':p('progress','The same width rules leave the only Error at zero removable by growing to length three. Closing empty instead yields root poison. The host remains pending.',rows.filter(x=>x.flag===0),x=>!x.pre.host&&!x.idle.host&&x.idle.limit===r.ERROR_KIND.InvalidArrayOperation),
 'reversal-and-exact-identity':p('ordering and repair','After either legal resolution, the original capture retains its exact Error, root invalidity has its own cause, and a reversed successful replacement selects the expected endpoints.',rows,x=>x.final)
}
}
async function twoPositions(){
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f))),r=await load('src/index.js')
const {OrderedThenable,ready}=await load('test/ordered-thenable.js'),tick=()=>new Promise(setImmediate)
const gate=kind=>{const d=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {v:d.promise??d,set:v=>d.resolve(v)}}
function see(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s}
function make(mode,recv,kind,shape,idx,late,reader){
 const ctx={execution:new r.Execution(),errorContext:'one overwritten position'},w=(v,m=mode)=>new r.Chain(v,ctx,m),index=gate(kind),p=gate(kind)
 const error=n=>r.validationError(n,{...ctx,errorContext:n},r.ERROR_KIND.OperationInputFailed),a=error('left'),b=error('right')
 const only=shape==='one-position',alias=shape==='alias'||shape==='span',holes=shape==='flagged-holes'
 const left={e:a,...(only?{f:b}:{})},right=only?{ok:1}:alias?left:{e:b}
 const input=late?p.v:right
 let src
 if(holes){src=w(new Array(2));r.poisonPath(src,[0],a,ctx);r.poisonPath(src,[1],alias?a:b,ctx)}
 else if(shape==='span'){src=w(new Array(2));r.run(src,[],'fill',[late?p.v:left,0,2],ctx,{mutationScopeDepth:0})}
 else src=w([left,input])
 const old=r.capturePath(src,[],ctx),raw=r.run(src,[],'with',[index.v,'new'],ctx,{}),out=r.capturePath(w(raw),[],ctx,recv)
 const exact=reader==='solo'?undefined:see(r.getErrors(out,[],ctx)),shallow=reader==='solo'?undefined:see(r.isPoisoned(out,[],ctx)),direct=reader==='solo'?undefined:see(raw)
 let host,actor,when;const calls=[]
 function supply(who){if(actor)return;actor=who;index.set(idx)}
 const port=new r.ContextChain({port:r.externalState({resume(value){calls.push(value);when=[exact?.done,shallow?.done,direct?.done];if(value)supply('host');return value}})},ctx,{port:{}})
 function ask(){host=see(r.run(port,['port'],'resume',[r.hasError(out,[],ctx)],ctx,{mutationScopeDepth:1}))}
 if(reader!=='fresh')ask()
 r.assignPath(src,[],['current'],ctx)
 return {mode,recv,kind,shape,idx,late,reader,ctx,raw,out,old,src,a,b,only,alias,holes,actor:()=>actor,supply,ask,deliver:()=>p.set(right),calls,when:()=>when,host:()=>host}
}
const cases=[],rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const recv of Object.values(r.CHAIN_MODE))for(const kind of ['native','ordered'])
for(const shape of ['different','alias','span','flagged-holes','one-position'])for(const idx of [0,-1,2])
for(const late of shape==='flagged-holes'?[false]:[false,true])for(const reader of ['early','fresh','solo'])cases.push(make(mode,recv,kind,shape,idx,late,reader))
await tick()
for(const c of cases){c.before=c.actor();c.deliver()}
await tick();for(const c of cases)if(c.reader==='fresh')c.ask()
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const c of cases){c.idle={actor:c.actor()??null,when:c.when(),calls:c.calls.length};c.supply('control')}
await tick();await tick()
for(const c of cases){
 const val=await c.raw,exact=await r.getErrors(c.out,[],c.ctx),invalid=c.idx===2,has=invalid||!c.only||c.idx===-1
 let ok=c.calls.length===1&&c.calls[0]===has&&c.host().value===has&&(await r.isPoisoned(c.out,[],c.ctx))===invalid&&await r.lookupPath(c.src,[0],c.ctx)==='current'
 if(invalid)ok&&=exact===val&&val.kind===r.ERROR_KIND.InvalidArrayOperation
 else{
   const replaced=c.idx===0?0:1,other=1-replaced
   const leaves=exact?.errors??(exact?[exact]:[])
   const expected=c.only?(replaced===0?[]:[c.a,c.b]):[c.alias||other===0?c.a:c.b]
   ok&&=expected.length===leaves.length&&expected.every(x=>leaves.includes(x))&&await r.lookupPath(c.out,[replaced],c.ctx)==='new'
   if(c.holes){await r.repairPath(c.out,[other],c.ctx);const dense=await r.export(c.out,[],c.ctx);ok&&=other in dense&&dense[other]===undefined}
 }
 const before=await r.lookupPath(c.old,c.holes?[0]:[0,'e'],c.ctx);ok&&=before===c.a
 rows.push({mode:c.mode,recv:c.recv,kind:c.kind,shape:c.shape,idx:c.idx,late:c.late,reader:c.reader,only:c.only,before:c.before??null,idle:c.idle,final:ok})
}
function point(area,expected,xs,pred){const bad=xs.filter(x=>!pred(x)),groups={};for(const x of xs){const g=groups[x.shape]??=[0,0];g[0]++;if(x.idle.actor==='host')g[1]++}return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,groups,examples:bad.slice(0,2)}),pass:!bad.length}}
return {
 'two-positions-release-host':point('progress','A single with replacement can erase at most one erroneous position. Once two distinct positions are known obstructed, whole-result hasError can supply the still-unknown index, even when they have the same child or cause.',rows.filter(x=>!x.only),x=>x.idle.actor==='host'&&(x.reader==='solo'||x.idle.when.every(v=>v===false))&&(!x.late||!x.before)),
 'two-causes-one-position':point('progress','Two unrelated Errors inside a single top-level position can both disappear. A second healthy position permits clean replacement, so the host must wait.',rows.filter(x=>x.only),x=>!x.idle.actor&&!x.idle.calls),
 'position-specific-causes-and-holes':point('ordering and repair','The selected overwrite drops its displaced causes. Other positions retain precisely their own Errors, including aliased records and flagged holes. Repair reveals a dense slot and the original source capture remains independent.',rows,x=>x.final)
}
}
const groups=[await fixedRange(),await shrinkingWidth(),await twoPositions()]
function combine(name,area,want,keys){
 const records=groups.map((g,i)=>g[keys[i]])
 return {[name]:{area,expected:want,actual:JSON.stringify(records.map(p=>JSON.parse(p.actual))),pass:records.every(p=>p.pass)}}
}
const points={
 ...combine('surviving-source-proves-status','progress','The only host needed for completion runs when a source Error is guaranteed to survive a valid single overwrite: two erroneous positions, a known excluded position, or a position newly excluded by a narrower width.', ['survivor-before-validity','newly-excluded-position','two-positions-release-host']),
 ...combine('sole-reachable-source-remains-conditional','progress','A sole reachable position can be overwritten. Two causes within that one position still permit a clean output. If closing the source instead invalidates the index, its root Error wins.', ['reachable-source-can-be-clean','still-reachable-position','two-causes-one-position']),
 'dense-role-and-source-history':groups[0]['dense-role-and-source-history'],
 'reversal-and-exact-identity':groups[1]['reversal-and-exact-identity'],
 'position-specific-causes-and-holes':groups[2]['position-specific-causes-and-holes']
}
console.log(JSON.stringify({checkout:path.resolve(process.argv[2]),points}))
