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
async function settle(){await tick();await tick();await tick()}
async function collect(){for(let i=0;i<14;i++){await tick();global.gc()}}
function hostFor(ctx,effects){return new r.ContextChain({api:r.externalState({inspect(value){
 const record={tag:value[0].tag,leaf:typeof value[0].leaf,tail:value.slice(1)};
 effects.push(record);return record;
}})},ctx,{api:{}})}
const deferred=x=>x.config.delivery==='native'||x.config.delivery==='ordered';
const makeGate=kind=>kind==='ordered'?new OrderedThenable():Promise.withResolvers();
const inputOf=g=>g.promise??g;
function issue(config){
 const {receiver,depth,failed,keep,delivery}=config;
 const ctx={execution:new r.Execution(),errorContext:'Complete flat late successful discovery'};
 const wrap=(v,m=0)=>new r.Chain(v,ctx,m);
 const E1=r.validationError('first discovery',ctx,r.ERROR_KIND.OperationInputFailed);
 const E2=r.validationError('second discovery',ctx,r.ERROR_KIND.OperationInputFailed);
 const values=failed?[E1,E2]:['A','B'];
 const gates=values.map(()=>makeGate(delivery));
 let childGate=makeGate(delivery);
 const leaf=function lateSuccessfulChild(){};
 const alias=wrap({tag:'old',leaf});
 const history=keep?r.capturePath(alias,[],ctx,receiver):undefined;
 const childInput=delivery==='ready'?r.lookupPath(alias,[],ctx):delivery==='sync'?ready(r.lookupPath(alias,[],ctx)):inputOf(childGate);
 const inputs=values.map((v,i)=>delivery==='ready'?v:delivery==='sync'?ready(v):inputOf(gates[i]));
 if(delivery==='ready'||delivery==='sync')childGate=undefined;
 const source=wrap([childInput,...inputs]);
 const result=wrap(r.run(source,[],'flat',[depth],ctx,{}),receiver);
 const errors=observe(r.getErrors(result,[],ctx)),data=observe(r.export(result,[],ctx));
 const effects=[],host=hostFor(ctx,effects);
 const boundary=observe(r.run(host,['api'],'inspect',[r.lookupPath(result,[],ctx)],ctx,{mutationScopeDepth:1}));
 r.assignPath(source,[],null,ctx);
 return{config,ctx,values,gates,childGate,alias,history,result,host,errors,data,boundary,effects,E1,E2,ref:new WeakRef(leaf)};
}
function deliverChild(x){
 x.childGate.resolve(r.lookupPath(x.alias,[],x.ctx));
 // A resolved host Promise/ordered source itself strongly owns its outcome.
 // Drop every test-side route to it before judging the kernel's ownership.
 x.childGate=undefined;
}
function deliverCause(x,index){x.gates[index].resolve(x.values[index]);x.gates[index]=undefined}
const cases=[];
for(const receiver of[0,1,2])for(const depth of[1,Infinity])for(const failed of[false,true])for(const keep of[false,true])
for(const delivery of['ready','sync','native','ordered'])for(const order of[0,1])for(const late of[false,true])
 cases.push(issue({receiver,depth,failed,keep,delivery,order,late}));
const failures=[],check=(x,key,pass,actual)=>{if(!pass)failures.push({config:{...x.config,depth:String(x.config.depth)},key,actual})};
const pending=x=>!x.errors.done&&!x.data.done&&!x.boundary.done&&x.effects.length===0;
const waits=x=>({errors:x.errors.done,data:x.data.done,boundary:x.boundary.done,effects:x.effects.length});
await settle();
for(const x of cases)if(deferred(x)){
 check(x,'initial-required-inputs',pending(x),waits(x));
 if(!x.config.late)deliverChild(x);
}
await settle();
for(const x of cases)if(deferred(x))deliverCause(x,x.config.order);
await settle();
for(const x of cases)if(deferred(x)){
 check(x,'known-first-cause-waits',pending(x),waits(x));
 if(x.config.late)deliverChild(x);
}
await settle();
for(const x of cases){
 if(deferred(x))check(x,'late-child-still-owes-second-cause',pending(x),waits(x));
 r.assignPath(x.alias,['tag'],'later',x.ctx);r.deletePath(x.alias,['leaf'],x.ctx);
 r.assignPath(x.alias,[],null,x.ctx);x.alias=undefined;
}
await collect();
for(const x of cases){
 const expected=x.config.keep||!x.config.failed;
 check(x,x.config.keep?'history-alive':x.config.failed?'failed-late-leaf-release':'healthy-leaf-live',!!x.ref.deref()===expected,{alive:!!x.ref.deref()});
 if(x.history){
  check(x,'historical-old-child',r.lookupPath(x.history,['tag'],x.ctx)==='old'&&r.lookupPath(x.history,['leaf'],x.ctx)===x.ref.deref(),{tag:r.lookupPath(x.history,['tag'],x.ctx),sameLeaf:r.lookupPath(x.history,['leaf'],x.ctx)===x.ref.deref()});
  r.assignPath(x.history,[],null,x.ctx);x.history=undefined;
 }
}
await collect();
for(const x of cases)check(x,x.config.failed?'failed-final-owner-release':'healthy-output-keeps-leaf',!!x.ref.deref()===!x.config.failed,{alive:!!x.ref.deref()});
for(const x of cases)if(deferred(x))deliverCause(x,1-x.config.order);
await settle();
const errorLeaves=value=>value instanceof r.CompoundPoisonError?value.errors.flatMap(errorLeaves):[value];
const exact=(x,value)=>{const leaves=errorLeaves(value);return leaves.length===2&&leaves.includes(x.E1)&&leaves.includes(x.E2)};
for(const x of cases){
 const done=x.errors.done&&x.data.done&&x.boundary.done&&!x.errors.error&&!x.data.error&&!x.boundary.error;
 const effect={tag:'old',leaf:'function',tail:['A','B']};
 const correct=x.config.failed?exact(x,x.errors.value)&&exact(x,x.data.value)&&exact(x,x.boundary.value)&&x.effects.length===0:
  x.errors.value===null&&x.data.value?.[0]?.tag==='old'&&x.data.value?.[0]?.leaf===x.ref.deref()&&eq(x.data.value?.slice(1),['A','B'])&&eq(x.boundary.value,effect)&&eq(x.effects,[effect]);
 check(x,'final-order-and-causes',done&&correct,{done,correct,failed:x.config.failed,errors:r.isPoisonError(x.errors.value)?errorLeaves(x.errors.value).map(e=>e.message):x.errors.value,effects:x.effects,tag:x.data.value?.[0]?.tag});
 r.assignPath(x.result,[],null,x.ctx);r.assignPath(x.host,[],null,x.ctx);
 x.data.value=x.errors.value=x.boundary.value=undefined;
}
await collect();
for(const x of cases)check(x,'finished-release',!x.ref.deref(),{alive:!!x.ref.deref()});
const point=(area,expected,keys)=>{const bad=failures.filter(f=>keys.includes(f.key));return{area,expected,actual:JSON.stringify({programs:cases.length,failures:bad.slice(0,24),failureCount:bad.length}),pass:!bad.length}};
console.log(JSON.stringify({checkout,points:{
 'late-success-discard':point('ownership','A successful managed child arriving after known failure releases before the second required cause once independent owners end',['failed-late-leaf-release','failed-final-owner-release']),
 'late-history-opposite':point('ownership','A separately captured child preserves old tag and exact Function identity across its later discovery and alias mutation',['history-alive','historical-old-child']),
 'late-healthy-opposite':point('ownership','A still-healthy Complete output keeps the originally delivered child while required discovery remains pending',['healthy-leaf-live','healthy-output-keeps-leaf']),
 'late-required-discovery':point('progress','No exact Error/export/native result completes before all required child and cause inputs; callbacks stay suppressed during pending discovery',['initial-required-inputs','known-first-cause-waits','late-child-still-owes-second-cause']),
 'late-final-order-and-effects':point('ordering and repair','Both delivery orders and early/late child preserve exact causes, original child state and host effects against ready/synchronous execution',['final-order-and-causes']),
 'late-finite-unlimited-handoff':point('method and cursor surface','Finite and unlimited Complete flat preserve discovery and native handoff through all three receiving modes',['final-order-and-causes']),
 'late-finished-release':point('ownership','All child Functions release after outputs and test-side host sources are retired',['finished-release'])
}}));
