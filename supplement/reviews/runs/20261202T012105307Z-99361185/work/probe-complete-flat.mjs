import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]);
const from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js'));
const {OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
if(!global.gc)throw Error('Requires --expose-gc');
const tick=()=>new Promise(setImmediate);
const observe=v=>{const o={done:false};Promise.resolve(v).then(value=>Object.assign(o,{done:true,value}),error=>Object.assign(o,{done:true,error}));return o};
async function collect(){for(let i=0;i<14;i++){await tick();global.gc()}}
function hostFor(ctx,effects){return new r.ContextChain({api:r.externalState({inspect(value){
 const record={tag:value[0].tag,leaf:typeof value[0].leaf,tail:value.slice(1)};
 effects.push(record);return record;
}})},ctx,{api:{}})}
function issue(config){
 const {receiver,depth,failed,keep,delivery,order}=config;
 const ctx={execution:new r.Execution(),errorContext:'Complete flat success output retirement'};
 const wrap=(v,m=0)=>new r.Chain(v,ctx,m),clear=c=>r.assignPath(c,[],null,ctx);
 const E1=r.validationError('first discovery',ctx,r.ERROR_KIND.OperationInputFailed);
 const E2=r.validationError('second discovery',ctx,r.ERROR_KIND.OperationInputFailed);
 const values=failed?[E1,E2]:['A','B'];
 const gates=[0,1].map(()=>delivery==='ordered'?new OrderedThenable():Promise.withResolvers());
 const inputs=values.map((v,i)=>delivery==='ready'?v:delivery==='sync'?ready(v):gates[i].promise??gates[i]);
 const leaf=function completeFlatLeaf(){};
 const child={tag:'old',leaf},alias=wrap(child);
 const history=keep?r.capturePath(alias,[],ctx,receiver):undefined;
 const source=wrap([r.lookupPath(alias,[],ctx),...inputs]);
 const result=wrap(r.run(source,[],'flat',[depth],ctx,{}),receiver);
 const errors=observe(r.getErrors(result,[],ctx));
 const data=observe(r.export(result,[],ctx));
 const effects=[],host=hostFor(ctx,effects);
 const boundary=observe(r.run(host,['api'],'inspect',[r.lookupPath(result,[],ctx)],ctx,{mutationScopeDepth:1}));
 clear(source);
 r.assignPath(alias,['tag'],'later',ctx);r.deletePath(alias,['leaf'],ctx);clear(alias);
 return {config,ctx,gates,values,errors,data,boundary,effects,result,history,host,E1,E2,ref:new WeakRef(leaf)};
}
const cases=[];
for(const receiver of[0,1,2])for(const depth of[1,2,Infinity])for(const failed of[false,true])
for(const keep of[false,true])for(const delivery of['ready','sync','native','ordered'])for(const order of[0,1])
 cases.push(issue({receiver,depth,failed,keep,delivery,order}));
const failures=[],check=(x,key,pass,actual)=>{if(!pass)failures.push({config:{...x.config,depth:String(x.config.depth)},key,actual})};
const deferred=x=>x.config.delivery==='native'||x.config.delivery==='ordered';
const errorLeaves=value=>value instanceof r.CompoundPoisonError?value.errors.flatMap(errorLeaves):[value];
const exact=(x,value)=>{const leaves=errorLeaves(value);return leaves.length===2&&leaves.includes(x.E1)&&leaves.includes(x.E2)};
const summary=x=>({done:x.done,error:!!x.error,value:r.isPoisonError(x.value)?{kind:x.value.kind,leaves:errorLeaves(x.value).map(e=>e.message)}:x.value});
await tick();await tick();
for(const x of cases)if(deferred(x)){
 check(x,'both-causes-required',!x.errors.done&&!x.data.done&&!x.boundary.done&&x.effects.length===0,{errors:x.errors.done,data:x.data.done,boundary:x.boundary.done,effects:x.effects.length});
 x.gates[x.config.order].resolve(x.values[x.config.order]);
}
await tick();await tick();await collect();
for(const x of cases){
 if(deferred(x))check(x,'second-cause-required',!x.errors.done&&!x.data.done&&!x.boundary.done&&x.effects.length===0,{errors:x.errors.done,data:x.data.done,boundary:x.boundary.done,effects:x.effects.length});
 const expected=x.config.keep||!x.config.failed;
 check(x,x.config.keep?'history-live':x.config.failed?'failed-success-release':'healthy-output-live',!!x.ref.deref()===expected,{alive:!!x.ref.deref()});
 if(x.history){
  check(x,'history-cow',r.lookupPath(x.history,['tag'],x.ctx)==='old'&&r.lookupPath(x.history,['leaf'],x.ctx)===x.ref.deref(),{tag:r.lookupPath(x.history,['tag'],x.ctx),sameLeaf:r.lookupPath(x.history,['leaf'],x.ctx)===x.ref.deref()});
  r.assignPath(x.history,[],null,x.ctx);x.history=undefined;
 }
}
await collect();
for(const x of cases)check(x,x.config.failed?'failed-last-holder-release':'healthy-last-holder-opposite',!!x.ref.deref()===!x.config.failed,{alive:!!x.ref.deref()});
for(const x of cases)if(deferred(x))x.gates[1-x.config.order].resolve(x.values[1-x.config.order]);
await tick();await tick();
const signatures=[];
for(const x of cases){
 const done=x.errors.done&&x.data.done&&x.boundary.done&&!x.errors.error&&!x.data.error&&!x.boundary.error;
 const effect={tag:'old',leaf:'function',tail:['A','B']};
 const correct=x.config.failed?exact(x,x.errors.value)&&exact(x,x.data.value)&&exact(x,x.boundary.value)&&x.effects.length===0:
  x.errors.value===null&&x.data.value?.[0]?.tag==='old'&&x.data.value?.[0]?.leaf===x.ref.deref()&&eq(x.data.value?.slice(1),['A','B'])&&eq(x.boundary.value,effect)&&eq(x.effects,[effect]);
 check(x,'settled-outcome-and-effects',done&&correct,{done,failed:x.config.failed,errors:summary(x.errors),boundary:summary(x.boundary),effects:x.effects,data:x.config.failed?summary(x.data):{tag:x.data.value?.[0]?.tag,leaf:typeof x.data.value?.[0]?.leaf,tail:x.data.value?.slice(1)}});
 signatures.push({config:{...x.config,depth:String(x.config.depth)},pass:done&&correct});
 r.assignPath(x.result,[],null,x.ctx);r.assignPath(x.host,[],null,x.ctx);
 x.data.value=x.errors.value=x.boundary.value=undefined;
}
await collect();
for(const x of cases)check(x,'settled-release',!x.ref.deref(),{alive:!!x.ref.deref()});
const point=(area,expected,keys)=>{const bad=failures.filter(f=>keys.includes(f.key));return{area,expected,actual:JSON.stringify({programs:cases.length,failures:bad.slice(0,24),failureCount:bad.length}),pass:!bad.length}};
console.log(JSON.stringify({checkout,points:{
 'failed-output-release':point('ownership','Complete flat discards successful managed output after known discovery failure, even while its second required cause remains pending',['failed-success-release','failed-last-holder-release']),
 'live-history-opposite':point('ownership','An independent historical child preserves old tag and exact Function through alias writes until explicitly retired',['history-live','history-cow']),
 'healthy-output-opposite':point('ownership','A healthy pending Complete flat retains its promised child after the source and last separate historical holder retire',['healthy-output-live','healthy-last-holder-opposite']),
 'exact-causes-remain-required':point('progress','Exact diagnostics, export and native invocation remain pending until both required discovery inputs arrive; no callback runs early',['both-causes-required','second-cause-required']),
 'ordered-final-values-and-effects':point('ordering and repair','Ready, synchronous, native and ordered deliveries in both orders preserve original child values, exact E1/E2 causes and host effect suppression',['settled-outcome-and-effects']),
 'complete-flat-receiving-modes':point('method and cursor surface','Complete flat at depths 1, 2 and Infinity preserves its result and native boundary contract when received by every Chain mode',['settled-outcome-and-effects']),
 'finished-output-release':point('ownership','Closing completed output, native and diagnostic holders releases all successful Function leaves',['settled-release'])
}}));
