import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const turn=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate)};
function deferred(kind){if(kind==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
function observe(v){let out={state:'pending'};Promise.resolve(v).then(value=>out={state:'fulfilled',value},error=>out={state:'rejected',error});return()=>out}
function norm(v){if(r.isPoisonError(v))return 'ERROR';if(v===undefined)return 'UNDEFINED';if(Array.isArray(v))return Array.from({length:v.length},(_,i)=>i in v?norm(v[i]):'HOLE');if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,norm(x)]));return v}
const rows=[],failures=[];
async function program(config){
 const {mode,receiving,indexed,end,delivery,order}=config;
 const ctx={execution:new r.Execution(),errorContext:'sparse presence native boundary'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m);
 const error=r.validationError('held slot status',ctx,r.ERROR_KIND.OperationInputFailed),p=deferred(delivery),cause=deferred(delivery);
 const input=(v,d)=>delivery==='ready'?v:delivery==='sync'?ready(v):d.promise;
 const child={tag:'old'},alias=wrap(child),a=wrap(r.import([child,,'B'],ctx));
 const old=r.capturePath(a,[],ctx,receiving),oldPoint=r.capturePath(a,[0],ctx,receiving);
 if(indexed){const indexedOwner=wrap({a:r.lookupPath(a,[],ctx),error});r.hasError(indexedOwner,[],ctx);r.assignPath(indexedOwner,[],null,ctx)}
 const method=wrap(r.run(a,[],'copyWithin',[0,1,input(end,p)],ctx,{mutationScopeDepth:0}));
 const before=r.capturePath(a,[0],ctx,receiving);
 r.poisonPath(a,[0],input(error,cause),ctx);
 const flagged=r.capturePath(a,[0],ctx,receiving),repaired=r.capturePath(a,[0],ctx,receiving);
 const raw=wrap(r.lookupPath(a,[0],ctx),receiving);
 const certain=observe(r.hasError(flagged,[],ctx)),own=observe(r.isPoisoned(flagged,[],ctx)),exact=observe(r.getErrors(flagged,[],ctx));
 const repairedDone=observe(r.repairPath(repaired,[],ctx)),liveRepair=observe(r.repairPath(a,[0],ctx));
 const clean=r.capturePath(a,[],ctx,receiving),cleanHas=observe(r.hasError(clean,[],ctx));
 const effects=[];
 const host=new r.ContextChain({ok:r.externalState({accept(array,point,prior){
   const result={shape:norm(array),point:norm(point),prior:norm(prior),same:end===1?array[0]===point&&point===prior:point===undefined,detached:array!==child};
   if(point&&typeof point==='object')point.tag='native-only';
   result.detachedMutation=end===1?array[0].tag==='native-only'&&prior.tag==='native-only':true;
   effects.push(result);return result;
 }}),bad:r.externalState({accept(){effects.push('BAD');return 1}})},ctx,{ok:{},bad:{}});
 const args=[r.capturePath(clean,[],ctx),r.capturePath(repaired,[],ctx),r.capturePath(oldPoint,[],ctx)];
 const native=observe(r.run(host,['ok'],'accept',args.map(h=>r.lookupPath(h,[],ctx)),ctx,{mutationScopeDepth:1}));
 const blocked=observe(r.run(host,['bad'],'accept',[r.lookupPath(flagged,[],ctx)],ctx,{mutationScopeDepth:1}));
 for(const h of args)r.assignPath(h,[],null,ctx);
 r.assignPath(alias,['tag'],'alias-later',ctx);
 r.assignPath(a,[0],{tag:'live-later'},ctx);
 const priorExport=observe(r.export(old,[],ctx)),beforeRead=observe(r.export(before,[],ctx)),cleanExport=observe(r.export(clean,[],ctx));
 const flaggedRead=observe(r.lookupPath(flagged,[],ctx)),rawRead=observe(r.lookupPath(raw,[],ctx));
 await turn();
 const snap=()=>({effects:[...effects],certain:certain(),own:own(),exact:exact(),repair:repairedDone(),liveRepair:liveRepair(),native:native(),blocked:blocked(),before:beforeRead(),cleanHas:cleanHas()});
 const initial=snap();
 if(delivery==='native'||delivery==='ordered'){
  (order==='end-first'?p:cause).resolve(order==='end-first'?end:error);await turn();
 }
 const middle=snap();
 if(delivery==='native'||delivery==='ordered'){
  (order==='end-first'?cause:p).resolve(order==='end-first'?error:end);await turn();
 }
 const last=snap(),current=await r.export(a,[],ctx);
 const expected=[{tag:'old'},,'B'];expected.copyWithin(0,1,end);
 const finalExpected=expected.slice();finalExpected[0]={tag:'live-later'};
 const add=(key,ok,actual)=>{if(!ok)failures.push({config,key,actual:norm(actual)})};
 add('final-sparse',eq(cleanExport().value,expected)&&eq(current,finalExpected),{clean:cleanExport(),current,expected});
 add('native-arguments',last.native.state==='fulfilled'&&eq(last.native.value.shape,norm(expected))&&last.native.value.same&&last.native.value.detachedMutation&&last.effects.length===1,{native:last.native,effects:last.effects});
 add('captured-errors',last.exact.value===error&&flaggedRead().value===error&&rawRead().value===error&&last.blocked.value===error,last);
 add('captured-cow',eq(priorExport().value,[{tag:'old'},,'B'])&&eq(beforeRead().value,end===1?{tag:'old'}:undefined)&&r.lookupPath(alias,['tag'],ctx)==='alias-later'&&r.lookupPath(oldPoint,['tag'],ctx)==='old',{old:priorExport(),before:beforeRead()});
 add('repair-final',last.repair.state==='fulfilled'&&last.liveRepair.state==='fulfilled'&&last.cleanHas.value===false,last);
 if(delivery==='native'||delivery==='ordered'){
  add('presence-waits',initial.native.state==='pending'&&initial.before.state==='pending'&&initial.effects.length===0,initial);
  if(mode!==r.CHAIN_MODE.Complete){
   add('known-status',initial.certain.value===true&&initial.own.value===true,initial);
   add('repair-selection-waits',initial.repair.state==='pending'&&initial.liveRepair.state==='pending',initial);
   if(order==='end-first')add('native-after-presence',middle.repair.state==='fulfilled'&&middle.liveRepair.state==='fulfilled'&&middle.native.state==='fulfilled'&&middle.blocked.state==='pending'&&middle.exact.state==='pending',middle);
  }
  if(order==='cause-first')add('presence-opposite',middle.native.state==='pending'&&middle.before.state==='pending',middle);
 }
 for(const h of [a,alias,old,oldPoint,method,before,flagged,repaired,raw,clean,host])r.assignPath(h,[],null,ctx);
 return {config,trace:norm({native:last.native,blocked:last.blocked,current,old:priorExport(),before:beforeRead(),clean:cleanExport(),effects:last.effects}),initial:norm(initial),middle:norm(middle)};
}
const modes=process.argv[3]==='smoke'?[1]:[0,1,2];
for(const mode of modes)for(const receiving of (process.argv[3]==='smoke'?[1]:[0,1,2]))for(const indexed of [false,true])for(const end of [1,2,3]){
 const config={mode,receiving,indexed,end};
 const reference=await program({...config,delivery:'ready',order:'end-first'});rows.push(reference);
 for(const delivery of ['sync','native','ordered'])for(const order of delivery==='sync'?['end-first']:['end-first','cause-first']){
  const row=await program({...config,delivery,order});rows.push(row);
  if(!eq(row.trace,reference.trace))failures.push({config:row.config,key:'ready-equivalence',actual:{expected:reference.trace,actual:row.trace}});
 }
}
const point=(area,expected,keys)=>({area,expected,actual:JSON.stringify({cases:rows.length,failures:failures.filter(f=>keys.includes(f.key))}),pass:!failures.some(f=>keys.includes(f.key))});
console.log(JSON.stringify({checkout,points:{
 'presence-required-waits':point('progress','Native assembly and point reads wait while copy selection can preserve a child or select a hole',['presence-waits','presence-opposite']),
 'status-repair-before-cause':point('progress','Streaming own status is known before selection; repair waits for retained placement selection and then proceeds without the diagnostic cause',['known-status','repair-selection-waits','native-after-presence']),
 'native-order-and-repair':point('ordering and repair','All deferred traces match all-ready issuance; failed arguments suppress invocation and exact Errors retain identity',['native-arguments','captured-errors','repair-final','ready-equivalence']),
 'sparse-native-aliases':point('representation and identity','Sparse presence and argument aliases match native copyWithin and later live replacement',['final-sparse','native-arguments']),
 'old-captures-isolated':point('ownership','Old Array and point captures retain old child values after independent alias and native detached writes',['captured-cow']),
 'copy-native-public-boundary':point('method and cursor surface','copyWithin, capture, poison, repair and native argument assembly preserve their public handoffs',['native-arguments','captured-errors','final-sparse'])
}}));
