import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),smoke=process.argv[3]==='smoke';
const r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href);
const {OrderedThenable,ready}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')).href);
const tick=()=>new Promise(setImmediate),flush=async()=>{for(let i=0;i<4;i++)await tick()};
function deferred(kind){if(kind==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
function signature(value,seen=new Map()){
 if(r.isPoisonError(value))return {error:value.kind??value.name};
 if(value===undefined)return '<undefined>';
 if(typeof value==='symbol')return '<symbol>';
 if(value===null||typeof value!=='object')return value;
 if(seen.has(value))return {ref:seen.get(value)};
 const id=seen.size;seen.set(value,id);
 if(Array.isArray(value))return {id,array:Array.from({length:value.length},(_,i)=>i in value?signature(value[i],seen):'<hole>')};
 return {id,object:Object.fromEntries(Object.entries(value).map(([k,v])=>[k,signature(v,seen)]))};
}
function observe(value){let state={status:'pending'};Promise.resolve(value).then(v=>state={status:'fulfilled',value:signature(v)},e=>state={status:'rejected',value:signature(e)});return ()=>state}
async function execute({producer,consumer,history,form,scenario,delivery,order}){
 const ctx={execution:new r.Execution(),errorContext:'nested sort key'},p=deferred(delivery),q=deferred(delivery);
 const signal=(d,v)=>delivery==='ready'?v:delivery==='sync'?ready(v):d.promise;
 const a=[scenario==='failed'||scenario==='single'?Symbol('key'):'B'];if(scenario==='cycle')a.push(a);
 const b=[signal(p,'A')],native=scenario==='single'?[a,undefined,,,]:[a,undefined,b,,a];
 const root=new r.Chain(r.import(native,ctx),ctx,producer);
 if(history==='indexed'){
  const first=r.capturePath(root,[0],ctx);r.assignPath(root,[scenario==='single'?0:4],r.lookupPath(first,[],ctx),ctx);
 }
 if(history==='copy')r.run(root,[],'copyWithin',[scenario==='single'?3:4,scenario==='single'?2:0,signal(q,scenario==='single'?3:1)],ctx,{mutationScopeDepth:0});
 const receiver=r.capturePath(root,[],ctx,consumer),old=r.capturePath(receiver,[],ctx),alias=r.capturePath(receiver,[0],ctx);
 const direct=new r.Chain(r.run(receiver,[],form==='toSorted'?'toSorted':'sort',[],ctx,form==='mutation'?{mutationScopeDepth:0}:{}),ctx,consumer);
 const affected=form==='mutation'?r.capturePath(receiver,[],ctx):r.capturePath(direct,[],ctx);
 const cursor=r.iterate(affected,[],ctx,{windowEnd:1,onSkip(){}});
 let stepError;
 const step=observe(cursor.next().then(item=>item.done?'done':r.export(item.value,[],ctx),error=>{stepError=error;throw error}));
 const closed=observe(cursor.return());
 const status=observe(r.isPoisoned(affected,[],ctx));
 const directResult=observe(r.export(direct,[],ctx));
 const repair=observe(r.repairPath(receiver,[],ctx));
 r.assignPath(receiver,[5],'AFTER',ctx);
 r.assignPath(alias,[0],'LATER',ctx);
 const final=observe(r.export(receiver,[],ctx)),previous=observe(r.export(old,[],ctx));
 await flush();const initial={step:step(),status:status(),repair:repair(),closed:closed()};
 if(delivery!=='ready'&&delivery!=='sync'){
  if(order==='history-first')q.resolve(scenario==='single'?3:1);else p.resolve('A');
  await flush();
 }
 const middle={step:step(),status:status(),repair:repair(),closed:closed()};
 if(delivery!=='ready'&&delivery!=='sync'){
  if(order==='history-first')p.resolve('A');else q.resolve(scenario==='single'?3:1);
  await flush();
 }
 const oldValue=await r.export(old,[],ctx),currentValue=await r.export(receiver,[],ctx),directValue=await r.export(direct,[],ctx);
 const finalTrace={step:step(),status:status(),repair:repair(),closed:closed(),final:final(),old:previous(),direct:directResult()};
 const outputBundle=new r.Chain([r.lookupPath(old,[],ctx),r.lookupPath(receiver,[],ctx),r.lookupPath(direct,[],ctx)],ctx,consumer);
 const graph=signature(await r.export(outputBundle,[],ctx));
 const ordinaryNative=scenario==='single'?[a,undefined,,,]:[a,undefined,['A'],,a];
 const expectedOld=signature(ordinaryNative);
 const oldOkay=eq(signature(oldValue),expectedOld);
 const causeOkay=scenario!=='failed'||(directValue.kind===r.ERROR_KIND.ScalarConversionFailed&&!directValue.errors&&stepError===directValue&&await r.getErrors(affected,[],ctx)===directValue);
 const currentNative=ordinaryNative.slice();
 if(form==='mutation'&&scenario!=='failed')currentNative.sort();
 currentNative[5]='AFTER';
 const property=await r.lookupPath(receiver,[5],ctx);
 const currentOkay=eq(signature(currentValue),signature(currentNative))&&property==='AFTER';
 const nativeCopy=ordinaryNative.slice();let directOkay;
 if(scenario==='failed')directOkay=r.isPoisonError(directValue);
 else {if(form==='toSorted')directOkay=eq(signature(directValue),signature(ordinaryNative.toSorted()));else{nativeCopy.sort();directOkay=eq(signature(directValue),signature(nativeCopy))}}
 return {initial,middle,finalTrace,graph,oracle:{oldOkay,currentOkay,directOkay,causeOkay,property},snapshot:signature(oldValue)};
}
const failures=[],counts={references:0,comparisons:0,waits:0,earlyRepair:0,comparisonFree:0,closed:0};
const modes=smoke?[2]:Object.values(r.CHAIN_MODE),histories=smoke?['raw']:['raw','indexed','copy'];
for(const producer of modes)for(const consumer of modes)for(const history of histories)for(const form of ['mutation','observation','toSorted'])for(const scenario of ['healthy','failed','single','cycle']){
 const key={producer,consumer,history,form,scenario},reference=await execute({...key,delivery:'ready',order:'history-first'});counts.references++;
 const add=(category,ok,actual)=>{if(!ok)failures.push({category,...key,...actual})};
 add('oracle',Object.values(reference.oracle).every(x=>x===true||x==='AFTER'),{reference});
 for(const delivery of ['sync','native','ordered'])for(const order of delivery==='sync'?['history-first']:['history-first','key-first']){
  const actual=await execute({...key,delivery,order});counts.comparisons++;
  add('trace',eq(actual.finalTrace,reference.finalTrace),{delivery,order,reference:reference.finalTrace,actual:actual.finalTrace});
  add('representation',eq(actual.graph,reference.graph)&&eq(actual.snapshot,reference.snapshot)&&Object.values(actual.oracle).every(x=>x===true||x==='AFTER'),{delivery,order,actual,reference});
  add('close',eq(actual.initial.closed,{status:'fulfilled',value:{id:0,object:{done:true}}}),{delivery,order,actual:actual.initial.closed});counts.closed++;
  if(delivery!=='sync'){
   if(scenario==='healthy'||scenario==='cycle'){add('wait',actual.initial.step.status==='pending'&&(form!=='mutation'||actual.initial.repair.status==='pending'),{delivery,order,actual:actual.initial});counts.waits++}
   if(scenario==='failed'&&form==='mutation'&&(history!=='copy'||order==='history-first')){
    const stage=history==='copy'?actual.middle:actual.initial;
    add('known-failure-repair',stage.status.status==='fulfilled'&&stage.status.value===true&&stage.step.status==='pending'&&stage.repair.status==='fulfilled',{delivery,order,stage});counts.earlyRepair++;
   }
   if(scenario==='single'&&(history!=='copy'||order==='history-first')){const stage=history==='copy'?actual.middle:actual.initial;add('comparison-free',stage.step.status==='fulfilled'&&stage.repair.status==='fulfilled',{delivery,order,stage});counts.comparisonFree++}
  }
 }
}
function point(area,expected,categories){const selected=failures.filter(f=>categories.includes(f.category));return {area,expected,actual:JSON.stringify({counts,failures:selected.slice(0,8),failureCount:selected.length}),pass:selected.length===0}}
console.log(JSON.stringify({checkout,points:{
 'nested-key-order':point('ordering and repair','Ready, synchronous and deferred default-key conversion preserves direct result, issued cursor, repair and later index writes',['oracle','trace']),
 'nested-sparse-alias-history':point('representation and identity','Equivalent raw, indexed and pending-copy histories preserve nested aliases, cycles, hole presence, dense toSorted and old captures',['representation']),
 'known-failed-key-repair':point('progress','A known required failed key permits owner repair while the captured diagnostic and cursor still await another key',['known-failure-repair']),
 'required-key-opposite':point('progress','Healthy two-key sorting waits for the unresolved key; the single sortable Symbol needs no conversion',['wait','comparison-free']),
 'issued-step-after-close':point('method and cursor surface','Cursor return finishes locally while the issued step keeps its captured sort outcome',['close'])
}}));
