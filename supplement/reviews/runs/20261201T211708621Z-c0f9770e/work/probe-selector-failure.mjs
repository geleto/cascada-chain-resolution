import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const turn=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate)};
function watch(v){const o={state:'pending'};Promise.resolve(v).then(value=>Object.assign(o,{state:'done',value}));return o}
async function program(config,delivery){
 const {mode,present,endValue,early}=config,ctx={execution:new r.Execution(),errorContext:'failed selector and delete'},w=v=>new r.Chain(v,ctx,mode);
 const p=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),resolve=v=>delivery==='ordered'?p.resolve(v):p.resolve(v),promise=delivery==='ordered'?p:p.promise;
 const cause=r.validationError('selector cause',ctx,r.ERROR_KIND.OperationInputFailed),value=endValue==='error'?cause:endValue;
 const input=delivery==='ready'?value:delivery==='sync'?ready(value):promise;
 const child={tag:'old'},alias=w(child),a=w(r.import(present?[undefined,undefined,child]:[,,child],ctx)),old=r.capturePath(a,[],ctx);
 const direct=w(r.run(a,[],'copyWithin',[0,1,input],ctx,{mutationScopeDepth:0}));
 if(early&&(delivery==='native'||delivery==='ordered')){resolve(value);await turn()}
 r.deletePath(a,[0],ctx);r.deletePath(a,[1],ctx);
 const current=r.capturePath(a,[],ctx),observations={old:watch(r.export(old,[],ctx)),direct:watch(r.export(direct,[],ctx)),current:watch(r.export(current,[],ctx)),cause:watch(r.getErrors(current,[],ctx)),point:watch(r.lookupPath(current,[2,'tag'],ctx))};
 const shape=v=>r.isPoisonError(v)?(v===cause?'E':'unexpected-Error'):Array.isArray(v)?{length:v.length,keys:Object.keys(v),data:Object.keys(v).map(k=>[k,v[k]?.tag??v[k]??null])}:v;
 const effects=[],host=new r.ContextChain({log:r.externalState({record(label,x,y){effects.push({label,same:x===y,x:shape(x),y:shape(y)});return label}})},ctx,{log:{}});
 const first=watch(r.run(host,['log'],'record',['before',r.lookupPath(old,[],ctx),r.lookupPath(current,[],ctx)],ctx,{mutationScopeDepth:1}));
 r.repairPath(a,[],ctx);r.assignPath(a,[0],'Z',ctx);
 r.repairPath(host,['log'],ctx);
 const after=watch(r.run(host,['log'],'record',['after',r.lookupPath(old,[],ctx),r.lookupPath(a,[],ctx)],ctx,{mutationScopeDepth:1}));
 r.assignPath(alias,['tag'],'later',ctx);
 await turn();
 const initial={current:observations.current.state,point:observations.point.state,before:first.state,after:after.state};
 if(!early&&(delivery==='native'||delivery==='ordered')){resolve(value);await turn()}
 await turn();
 const trace={observations:Object.fromEntries(Object.entries(observations).map(([k,o])=>[k,{state:o.state,value:shape(o.value)}])),first:{state:first.state,value:shape(first.value)},after:{state:after.state,value:shape(after.value)},effects,final:shape(await r.export(a,[],ctx)),alias:r.lookupPath(alias,['tag'],ctx),fatal:ctx.execution.fatalError?.message??null};
 for(const h of [a,old,direct,current,alias,host])r.assignPath(h,[],null,ctx);
 return {initial,trace};
}
const rows=[],failures=[],waits=[];
for(const mode of [0,1,2])for(const present of [false,true])for(const endValue of [1,2,3,'error'])for(const early of [false,true]){
 const config={mode,present,endValue,early},reference=await program(config,'ready');
 for(const delivery of ['sync','native','ordered']){
  const actual=await program(config,delivery);
  if(!eq(actual.trace,reference.trace))failures.push({config,delivery,reference:reference.trace,actual:actual.trace});
  if(!early&&delivery!=='sync'){
   const expected=mode===0?'pending':'done';
   if(actual.initial.current!==expected||actual.initial.point!==expected)waits.push({config,delivery,expected,actual:actual.initial});
  }
  rows.push({config,delivery});
 }
}
console.log(JSON.stringify({checkout,points:{
 'failed-selector-ready-equivalence':{area:'ordering and repair',expected:'Ready, synchronous and deferred selector outcomes preserve captured exact causes, deletion, root repair, later writes and native effect order',actual:JSON.stringify({readyPrograms:48,comparisons:rows.length,failureCount:failures.length,failures:failures.slice(0,8)}),pass:failures.length===0},
 'masked-selection-and-complete-opposite':{area:'progress',expected:'Streaming deleted destinations expose ready data independently of selector; Complete mode retains its captured whole-Array gate',actual:JSON.stringify({comparisons:rows.length,failureCount:waits.length,failures:waits.slice(0,8)}),pass:waits.length===0},
}}));
