import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const turn=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate)};
const smoke=process.argv[3]==='smoke';
function deferred(kind){if(kind==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
function watch(v){const o={state:'pending'};Promise.resolve(v).then(value=>Object.assign(o,{state:'done',value}),error=>Object.assign(o,{state:'rejected',error}));return o}
const rows=[],bad=[];
for(const mode of [0,1,2])for(const receiving of smoke?[mode]:[0,1,2])for(const indexed of smoke?[false]:[false,true])for(const endValue of [1,2,3])for(const errorCount of [0,1,2])for(const delivery of smoke?['native']:['ready','sync','native','ordered'])for(const order of ['cause-first','end-first']){
 const config={mode,receiving,indexed,endValue,errorCount,delivery,order};
 const ctx={execution:new r.Execution(),errorContext:'sparse native identity partition'},w=(v,m=mode)=>new r.Chain(v,ctx,m);
 const child={tag:'old'},alias=w(child),a=w(r.import([,,child],ctx));
 if(indexed)r.hasError(a,[],ctx);
 const old=r.capturePath(a,[],ctx,receiving),end=deferred(delivery),one=deferred(delivery),two=deferred(delivery);
 const e1=r.validationError('first argument',ctx,r.ERROR_KIND.OperationInputFailed),e2=r.validationError('second argument',ctx,r.ERROR_KIND.OperationInputFailed);
 const value=(v,p)=>delivery==='ready'?v:delivery==='sync'?ready(v):p.promise;
 const direct=w(r.run(a,[],'copyWithin',[0,1,value(endValue,end)],ctx,{mutationScopeDepth:0}));
 r.assignPath(direct,[],null,ctx);
 r.deletePath(a,[0],ctx);r.deletePath(a,[1],ctx);
 const current=r.capturePath(a,[],ctx,receiving),data=watch(r.export(current,[],ctx));
 const effects=[];
 const host=new r.ContextChain({log:r.externalState({
  record(x,y,z,p,q){effects.push({same:x===y,alias:x[2]===y[2]&&y[2]===z,tags:[x[2].tag,y[2].tag,z.tag],keys:[Object.keys(x),Object.keys(y)],lengths:[x.length,y.length],p,q});y[2].tag='native';return x===y},
  note(v){effects.push({note:v});return v},
 })},ctx,{log:{}});
 const firstValue=errorCount?e1:7,secondValue=errorCount===2?e2:8;
 const raw=r.run(host,['log'],'record',[r.lookupPath(old,[],ctx),r.lookupPath(current,[],ctx),r.lookupPath(alias,[],ctx),value(firstValue,one),value(secondValue,two)],ctx,{mutationScopeDepth:1});
 const call=watch(raw),sync=!r.isPending(raw,ctx);
 const repair=watch(r.repairPath(host,['log'],ctx));
 const later=watch(r.run(host,['log'],'note',['after'],ctx,{mutationScopeDepth:1}));
 r.assignPath(alias,['tag'],'later',ctx);
 const add=(point,pass,actual)=>{if(!pass)bad.push({config,point,actual})};
 await turn();
 const stage=()=>({call:call.state,data:data.state,effects:[...effects],repair:repair.state,later:later.state});
 if(delivery==='native'||delivery==='ordered'){
  add('real-input-waits',call.state==='pending'&&effects.length===0,stage());
  // Only streaming producers have no whole-Array validation left here.
  add('data-before-identity',mode===0?data.state==='pending':data.state==='done',stage());
  if(order==='end-first'){end.resolve(endValue);await turn();add('real-input-waits',call.state==='pending'&&effects.length===0,stage())}
  one.resolve(firstValue);await turn();
  add('complete-error-frontier',call.state==='pending'&&effects.length===0,stage());
  two.resolve(secondValue);await turn();
  if(order==='cause-first'){
   if(errorCount&&mode!==0)add('failed-skips-identity',call.state==='done'&&effects.every(x=>x.note==='after'),stage());
   else add('required-alias-wait',call.state==='pending'&&effects.length===0,stage());
   end.resolve(endValue);await turn();
  }
 }else add('ready-sync-direct',sync,{sync});
 await turn();
 add('final-error-and-effects',call.state==='done'&&repair.state==='done'&&later.state==='done'&&later.value==='after',stage());
 if(errorCount){
  const leaves=call.value?.errors??[call.value];
  add('final-error-and-effects',leaves.length===errorCount&&leaves.includes(e1)&&(errorCount===1||leaves.includes(e2))&&eq(effects,[{note:'after'}]),{leaves:leaves.map(e=>e?.message),effects});
 }else{
  const want={same:endValue<3,alias:true,tags:['old','old','old'],keys:[['2'],['2']],lengths:[3,3],p:7,q:8};
  add(endValue<3?'no-op-alias-merge':'effective-write-opposite',call.value===(endValue<3)&&eq(effects,[want,{note:'after'}]),{value:call.value,effects});
 }
 const before=await r.export(old,[],ctx),now=await r.export(current,[],ctx);
 add('captured-child-and-detachment',eq(before,[,,{tag:'old'}])&&eq(now,[,,{tag:'old'}])&&r.lookupPath(alias,['tag'],ctx)==='later',{before,now,alias:r.lookupPath(alias,['tag'],ctx)});
 add('final-error-and-effects',ctx.execution.fatalError===null,{fatal:ctx.execution.fatalError?.message});
 for(const h of [a,old,current,alias,host])r.assignPath(h,[],null,ctx);
 rows.push(config);
}
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.point));return {area,expected,actual:JSON.stringify({cases:rows.length,failures:failures.slice(0,15),failureCount:failures.length}),pass:failures.length===0}};
console.log(JSON.stringify({checkout,points:{
 'failure-skips-alias-only-wait':point('progress','Streaming failed native preparation completes after all required Error arguments without waiting for conditional Array identity',['failed-skips-identity']),
 'healthy-and-complete-opposite':point('progress','Healthy alias assembly and Complete whole-Array validation retain their required waits; masked streaming values are independently ready',['required-alias-wait','real-input-waits','data-before-identity']),
 'complete-error-collection':point('ordering and repair','Every independent Error leaf is collected before completion, native record is suppressed, and later repaired native effect runs in order',['complete-error-frontier','final-error-and-effects']),
 'deferred-no-op-alias-merge':point('representation and identity','Pending no-op copies and absent deletes merge old/new Array aliases at native assembly, including shared managed child arguments',['no-op-alias-merge']),
 'effective-write-alias-opposite':point('representation and identity','Effective copy/deletion keeps old/new generations distinct even though their final sparse contents match',['effective-write-opposite']),
 'native-detachment-and-history':point('ownership','Historical child values survive alias writes and native mutations of detached joint arguments',['captured-child-and-detachment']),
 'ready-synchronous-native-boundary':point('method and cursor surface','Ready and synchronous thenable native calls complete directly with the same outcome',['ready-sync-direct']),
}}));
