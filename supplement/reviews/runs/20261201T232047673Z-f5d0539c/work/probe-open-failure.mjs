import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),observe=value=>{const s={done:false};Promise.resolve(value).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
async function trace(config,delivery,order){
 const {mode,receiver,failed,scope,pad}=config,ctx={execution:new r.Execution(),errorContext:'open splice failure'},w=(v,m=mode)=>new r.Chain(v,ctx,m),call=(a,path,m,args=[],depth)=>r.run(a,path,m,args,ctx,depth===undefined?{}:{mutationScopeDepth:depth});
 const errors={start:r.validationError('start',ctx,r.ERROR_KIND.OperationInputFailed),count:r.validationError('count',ctx,r.ERROR_KIND.OperationInputFailed)};
 const start=failed==='start'||failed==='both'?errors.start:2,count=failed==='count'||failed==='both'?errors.count:1;
 const make=v=>{const c=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();return{v:delivery==='ready'?v:delivery==='sync'?ready(v):c.promise??c,done:()=>c.resolve(v)}};
 const a=make(start),b=make(count),close=Promise.withResolvers(),source=w({scope:{items:['A',,'C'],tag:0},side:0}),old=r.capturePath(source,[],ctx),effects=[];
 const host=new r.ContextChain({api:r.externalState({log(value){effects.push(value)}})},ctx,{api:{}});
 const change=observe(call(source,['scope','items'],'splice',[a.v,b.v],scope));
 if(pad)r.assignPath(source,['scope','items',2],'T',ctx);
 const entry=observe(r.enter(source,['scope','items'],ctx,{mayPoisonScope:false,maximumCount:1},()=>close.promise));
 const cap=r.capturePath(source,['scope','items'],ctx,receiver),positive=call(cap,[],'includes',['A']),effect=observe(call(host,['api'],'log',[positive],1));
 const cur=r.iterate(cap,[],ctx,{windowEnd:1,onSkip(){}}),step=observe(cur.next());cur.return();
 const first=observe(r.lookupPath(cap,[0],ctx)),status=observe(r.hasError(cap,[],ctx));
 r.assignPath(source,['scope','tag'],9,ctx);r.assignPath(source,['side'],7,ctx);
 const repair=observe(r.repairPath(source,scope===0?[]:scope===1?['scope']:['scope','items'],ctx));
 const later=observe(r.assignPath(source,['scope','items'],['L'],ctx));
 const duringSide=observe(r.lookupPath(source,['side'],ctx));await tick();
 const controls=order==='start-first'?[a,b]:[b,a];controls[0].done();await tick();controls[1].done();close.resolve();await tick();await tick();
 const outputs=[r.export(cap,[],ctx),r.export(source,[],ctx),r.export(old,[],ctx)].map(observe);await tick();
 function normalize(v){if(v===errors.start)return'E:start';if(v===errors.count)return'E:count';if(r.isPoisonError(v)){const es=v.errors??[v];return{error:es.map(e=>e===errors.start?'start':e===errors.count?'count':e.kind??e.message).sort()}}if(Array.isArray(v))return{length:v.length,slots:Array.from({length:v.length},(_,i)=>i in v?normalize(v[i]):'hole')};if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,normalize(x)]));return v}
 const read=s=>!s.done?'pending':s.error?{rejected:normalize(s.error)}:normalize(s.value);
 const stepValue=!step.done?'pending':step.error?{rejected:normalize(step.error)}:step.value.done?'end':normalize(await r.lookupPath(step.value.value,[],ctx));
 return {change:read(change),entry:read(entry),first:read(first),status:read(status),step:stepValue,effect:read(effect),effects:normalize(effects),repair:read(repair),later:read(later),outputs:outputs.map(read),side:read(duringSide)};
}
const rows=[],failures=[];
for(const mode of[0,1,2])for(const receiver of[0,1,2])for(const failed of['none','start','count','both'])for(const scope of[0,1,2])for(const pad of[false,true]){
 const config={mode,receiver,failed,scope,pad},expected=await trace(config,'ready','start-first');
 for(const delivery of['sync','native','ordered'])for(const order of['start-first','count-first']){
  const actual=await trace(config,delivery,order);rows.push({config,delivery,order});if(!eq(actual,expected))failures.push({config,delivery,order,expected,actual});
 }
}
console.log(JSON.stringify({checkout,points:{
 'splice-failure-order':{area:'ordering and repair',expected:'All ready/synchronous/deferred outcomes, exact causes, repair, historical values and actual native log effects agree',actual:JSON.stringify({programs:rows.length,failures:failures.slice(0,24),failureCount:failures.length}),pass:!failures.length},
 'failure-matrix-active':{area:'method and cursor surface',expected:'1296 comparisons cover three producing/receiving modes, three scope depths, four failure forms, padding and both selector orders',actual:`${rows.length} comparisons`,pass:rows.length===1296}
}}));
