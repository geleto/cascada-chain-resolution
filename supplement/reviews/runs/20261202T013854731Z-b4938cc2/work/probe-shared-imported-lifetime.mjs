import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]);
const from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js'));
const {OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
if(!global.gc)throw Error('Requires --expose-gc');
const tick=()=>new Promise(setImmediate),flush=async()=>{await tick();await tick()};
async function gc(){for(let i=0;i<16;i++){await tick();global.gc()}}
const observe=v=>{const o={done:false};Promise.resolve(v).then(value=>Object.assign(o,{done:true,value}),error=>Object.assign(o,{done:true,error}));return o};
const leaves=x=>x instanceof r.CompoundPoisonError?x.errors.flatMap(leaves):[x];
const bad=[];
function check(x,key,pass,actual){if(!pass)bad.push({config:x.c,key,actual})}
function issue(c){
 const ctx={execution:new r.Execution(),errorContext:'shared finite flat lifetime'},wrap=(v,m=0)=>new r.Chain(v,ctx,m);
 const E1=r.validationError('outer discovery',ctx,r.ERROR_KIND.OperationInputFailed),E2=r.validationError('shared discovery',ctx,r.ERROR_KIND.OperationInputFailed);
 const gates=[0,1].map(()=>c.delivery==='ordered'?new OrderedThenable():Promise.withResolvers());
 const values=[c.late==='error'?E2:c.late==='array'?[[{tail:'late'}]]:'scalar',c.failed?E1:'end'];
 const inputs=values.map((x,i)=>c.delivery==='ready'?x:c.delivery==='sync'?ready(x):gates[i].promise??gates[i]);
 const leaf=function sharedLifetimeLeaf(){},alias=wrap(r.import({tag:'old',leaf},ctx)),history=c.keep?r.capturePath(alias,[],ctx,c.receiver):undefined;
 const shared=wrap([r.lookupPath(alias,[],ctx),inputs[0]]),value=r.lookupPath(shared,[],ctx);
 const root=wrap([...(c.reverse?[[value],value]:[value,[value]]),inputs[1]]);
 const output=wrap(r.run(root,[],'flat',[c.depth],ctx,{}),c.receiver);
 const errors=observe(r.getErrors(output,[],ctx)),data=observe(r.export(output,[],ctx));
 r.assignPath(root,[],null,ctx);r.assignPath(shared,[],null,ctx);
 return {c,ctx,E1,E2,gates,values,alias,history,output,errors,data,ref:new WeakRef(leaf)};
}
const clear=(x,c)=>r.assignPath(c,[],null,x.ctx);
const deferred=x=>['native','ordered'].includes(x.c.delivery);
const isFailed=x=>x.c.failed||x.c.late==='error';
const knownFailure=x=>!deferred(x)?isFailed(x):x.c.order===1?x.c.failed:x.c.late==='error';
const cases=[];
for(const receiver of[0,1,2])for(const depth of[3,4])for(const reverse of[false,true])for(const failed of[false,true])
for(const late of['scalar','array','error'])for(const keep of[false])for(const delivery of['ready','sync','native','ordered'])for(const order of[0,1])
 cases.push(issue({receiver,depth,reverse,failed,late,keep,delivery,order}));
await flush();
for(const x of cases)if(deferred(x))x.gates[x.c.order].resolve(x.values[x.c.order]);
await flush();
for(const x of cases){
 if(deferred(x))check(x,'still-required',!x.errors.done&&!x.data.done,{errors:x.errors.done,data:x.data.done});
 r.assignPath(x.alias,['tag'],'later',x.ctx);r.deletePath(x.alias,['leaf'],x.ctx);clear(x,x.alias);x.alias=undefined;
}
await gc();
for(const x of cases){
 const expected=x.c.keep||!knownFailure(x),alive=!!x.ref.deref();
 check(x,x.c.keep?'history-live':knownFailure(x)?'discarded-output-release':'healthy-output-live',alive===expected,{alive,knownFailure:knownFailure(x)});
 if(x.history){
  check(x,'history-cow',r.lookupPath(x.history,['tag'],x.ctx)==='old'&&r.lookupPath(x.history,['leaf'],x.ctx)===x.ref.deref(),{tag:r.lookupPath(x.history,['tag'],x.ctx)});
  clear(x,x.history);x.history=undefined;
 }
}
await gc();
for(const x of cases)check(x,knownFailure(x)?'last-holder-release':'needed-output-opposite',!!x.ref.deref()===!knownFailure(x),{alive:!!x.ref.deref()});
for(const x of cases)if(deferred(x))x.gates[1-x.c.order].resolve(x.values[1-x.c.order]);
await flush();
for(const x of cases){
 const expected=[...(x.c.failed?[x.E1]:[]),...(x.c.late==='error'?[x.E2]:[])];
 const correct=v=>eq(new Set(leaves(v)),new Set(expected));
 const kids=!isFailed(x)&&x.data.value?.filter(v=>v?.tag==='old');
 check(x,'final-causes-values',x.errors.done&&x.data.done&&!x.errors.error&&!x.data.error&&(isFailed(x)?correct(x.errors.value)&&correct(x.data.value):x.errors.value===null&&kids?.length===2&&kids[0]===kids[1]&&kids[0].leaf===x.ref.deref()),{errors:leaves(x.errors.value).map(v=>v?.message),kids:kids?.length,same:kids&&kids[0]===kids[1]});
 clear(x,x.output);x.errors.value=x.data.value=undefined;x.gates=x.values=undefined;
}
await gc();
for(const x of cases)check(x,'final-release',!x.ref.deref(),{alive:!!x.ref.deref()});
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:cases.length,failureCount:failures.length,failures:failures.slice(0,16)}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'shared-failure-last-use':point('ownership','After a certain Complete discovery failure and the last historical holder close, successful child Functions collect while another required root remains held',['discarded-output-release','last-holder-release']),
 'shared-healthy-opposite':point('ownership','A healthy pending result preserves its exact child Function after every source and historical holder closes',['healthy-output-live','needed-output-opposite']),
 'shared-history-opposite':point('ownership','A live historical child preserves old tag and exact Function through alias writes until explicitly retired',['history-live','history-cow']),
 'shared-finished-release':point('ownership','All successful child Functions collect after final holders, observations and host delivery records close',['final-release']),
 'shared-lifetime-required-discovery':point('progress','Exact Error collection and export remain pending after only one of two required roots arrives',['still-required']),
 'shared-alias-final-outcome':point('representation and identity','Ready, synchronous, native and ordered inputs preserve exact errors or two aliased old children at different depths',['final-causes-values'])
}}));
