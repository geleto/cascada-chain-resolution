import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]);
const from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js'));
const {OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),flush=async()=>{await tick();await tick()};
const observe=v=>{const o={done:false};Promise.resolve(v).then(value=>Object.assign(o,{done:true,value}),error=>Object.assign(o,{done:true,error}));return o};
const leaves=v=>v instanceof r.CompoundPoisonError?v.errors.flatMap(leaves):[v];
const failures=[],rows=[];
function record(c,key,pass,actual){if(!pass)failures.push({config:c,key,actual})}
function issue(c){
 const ctx={execution:new r.Execution(),errorContext:'same-turn shared discovery handoff'},wrap=(v,m=c.mode)=>new r.Chain(v,ctx,m);
 const clear=x=>r.assignPath(x,[],null,ctx);
 const E1=r.validationError('outer failure',ctx,r.ERROR_KIND.OperationInputFailed),E2=r.validationError('late nested failure',ctx,r.ERROR_KIND.OperationInputFailed);
 const child={tag:'old'},late=wrap([c.innerError?E2:'inner',child]);
 if(c.indexed)r.hasError(late,[],ctx);
 const history=c.keep?r.capturePath(late,[],ctx,c.mode):undefined;
 const gates=[0,1,2].map(()=>c.delivery==='ordered'?new OrderedThenable():Promise.withResolvers());
 const values=[r.lookupPath(late,[],ctx),c.outerError?E1:'outer','tail'];
 // Keep the late Array alive in its explicitly captured Chain until handoff.
 const held=wrap(values[0]);values[0]=undefined;
 const raw=i=>i===0?r.lookupPath(held,[],ctx):values[i];
 const inputs=[0,1,2].map(i=>c.delivery==='ready'?raw(i):c.delivery==='sync'?ready(raw(i)):gates[i].promise??gates[i]);
 const shared=wrap(['head',inputs[0],inputs[2]]),value=r.lookupPath(shared,[],ctx);
 const root=wrap([...(c.reverse?[[value],value]:[value,[value]]),inputs[1]]);
 const output=wrap(r.run(root,[],'flat',[c.depth],ctx,{})),errors=observe(r.getErrors(output,[],ctx)),data=observe(r.export(output,[],ctx));
 const cursor=r.iterate(output,[],ctx),step=observe(cursor.next());
 clear(root);clear(shared);
 const x={c,ctx,clear,E1,E2,late,held,history,gates,values,output,errors,data,cursor,step};
 if(['native','ordered'].includes(c.delivery)) (gates[0].promise??gates[0]).then(()=>mutateAfterReception(x));
 return x;
}
function handoff(x){
 if(['native','ordered'].includes(x.c.delivery))x.gates[0].resolve(r.lookupPath(x.held,[],x.ctx));
 else mutateAfterReception(x);
}
function mutateAfterReception(x){
 x.clear(x.held);x.held=undefined;
 // The explicit source result was handed off; these later writes must not
 // change any required late discovery or earlier terminal capture.
 r.assignPath(x.late,[0],'new',x.ctx);
 r.assignPath(x.late,[1,'tag'],'later',x.ctx);
 r.run(x.late,[],'push',['extra'],x.ctx,{mutationScopeDepth:0});
 x.clear(x.late);x.late=undefined;
}
const cases=[];
for(const mode of[0,1,2])for(const depth of[2,3,4])for(const reverse of[false,true])for(const outerError of[false,true])for(const innerError of[false,true])
for(const keep of[false,true])for(const indexed of[false,true])for(const delivery of['ready','sync','native','ordered'])for(const order of[0,1])
 cases.push(issue({mode,depth,reverse,outerError,innerError,keep,indexed,delivery,order}));
const deferred=x=>['native','ordered'].includes(x.c.delivery);
await flush();
for(const x of cases){
 if(deferred(x)&&x.c.mode===0)record(x.c,'complete-waits',!x.data.done&&!x.errors.done&&!x.step.done,{data:x.data.done,errors:x.errors.done,step:x.step.done});
 if(!deferred(x))handoff(x);
 else if(x.c.order===0)handoff(x);
 else x.gates[1].resolve(x.values[1]);
}
await flush();
for(const x of cases)if(deferred(x)){
 if(x.c.order===1)handoff(x);else x.gates[1].resolve(x.values[1]);
}
await flush();
for(const x of cases){
 if(deferred(x))record(x.c,'last-discovery-required',!x.data.done&&!x.errors.done,{data:x.data.done,errors:x.errors.done});
 if(x.history){
  record(x.c,'historical-old-values',r.lookupPath(x.history,[0],x.ctx)===(x.c.innerError?x.E2:'inner')&&r.lookupPath(x.history,[1,'tag'],x.ctx)==='old'&&r.lookupPath(x.history,['length'],x.ctx)===2,{tag:r.lookupPath(x.history,[1,'tag'],x.ctx),length:r.lookupPath(x.history,['length'],x.ctx)});
  x.clear(x.history);x.history=undefined;
 }
 if(deferred(x))x.gates[2].resolve('tail');
}
await flush();
const label=(x,e)=>e===x.E1?'E1':e===x.E2?'E2':e?.kind??String(e);
const clean=(x,v)=>r.isPoisonError(v)?{errors:[...new Set(leaves(v).map(e=>label(x,e)))].sort()}:Array.isArray(v)?v.map(v=>clean(x,v)):v;
for(const x of cases){
 const needsInner=x.c.innerError&&!(x.c.mode===0&&x.c.outerError&&x.c.depth===2);
 // In Sequential output, a prior discovery failure flags every later
 // coordinate whose intended position was lost; that own status hides E1.
 const needsOuter=x.c.outerError&&!(x.c.mode===1&&x.c.innerError&&x.c.depth>=3);
 const exact=[...(needsOuter?['E1']:[]),...(needsInner?['E2']:[])].sort();
 const errorActual=x.errors.value===null?[]:[...new Set(leaves(x.errors.value).map(e=>label(x,e)))].sort();
 record(x.c,'exact-causes',x.errors.done&&!x.errors.error&&eq(errorActual,exact),{done:x.errors.done,expected:exact,actual:errorActual});
 record(x.c,'final-completion',x.data.done&&!x.data.error,{done:x.data.done,error:String(x.data.error)});
 const signature={data:clean(x,x.data.value),errors:errorActual,step:x.step.done?(x.step.error?{error:clean(x,x.step.error)}:{done:x.step.value.done,value:clean(x,r.export(x.step.value.value,[],x.ctx))}):'pending'};
 rows.push({c:x.c,signature});
 if(x.step.value?.value)x.clear(x.step.value.value);
 x.cursor.return();x.clear(x.output);
}
const bases=new Map();
const key=c=>JSON.stringify({...c,delivery:undefined,order:undefined});
for(const row of rows)if(row.c.delivery==='ready'&&row.c.order===0)bases.set(key(row.c),row.signature);
for(const row of rows)record(row.c,'ready-equivalence',eq(row.signature,bases.get(key(row.c))),{expected:bases.get(key(row.c)),actual:row.signature});
const point=(area,expected,keys)=>{const bad=failures.filter(f=>keys.includes(f.key));return{area,expected,actual:JSON.stringify({programs:cases.length,failures:bad.slice(0,12),failureCount:bad.length}),pass:!bad.length}};
console.log(JSON.stringify({checkout,points:{
 'late-array-before-replay':point('ordering and repair','Immediate later writes after the late Array handoff preserve every ready-reference outcome, exact causes and cursor item',['ready-equivalence','exact-causes','final-completion']),
 'late-array-held-sibling':point('progress','Complete first pull and all full diagnostics/export retain their required discovery waits',['complete-waits','last-discovery-required']),
 'late-array-historical-opposite':point('representation and identity','Independent historical late Array retains its original Error/value, old child and length after same-turn alias mutation',['historical-old-values'])
}}));
