import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]), measured=process.argv[3]!=='plain';
const from=f=>pathToFileURL(path.join(checkout,f)).href;
globalThis.__flatCheck={};
const hit=k=>`globalThis.__flatCheck.${k}=(globalThis.__flatCheck.${k}??0)+1;`;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
const edits=new Map([['array-flat-stream.js',[
 ['function project(record, budget, spent, ancestry) {',`function project(record, budget, spent, ancestry) {${hit('project')}`],
 ['function build(record, budget, spent, ancestry, key) {',`function build(record, budget, spent, ancestry, key) {${hit('build')}`],
 ['function select(p, budget, spent, ancestry) {',`function select(p, budget, spent, ancestry) {${hit('select')}`],
 ['const open = () => resume(build)',`const open = () => {${hit('open')}return resume(build)}`],
 ['function readRecord(record, budget) {',`function readRecord(record, budget) {${hit('readRecord')}`],
 ['function captureFlatInput(array, ctx, inspect) {',`function captureFlatInput(array, ctx, inspect) {${hit('capture')}`],
 ['const marker = error => {',`const marker = error => {${hit('marker')}`],
]]]);
const calibrated=measured?instrumentRuntime(edits,true,pathToFileURL(path.join(checkout,'src/'))):undefined;
const r=await import(from('src/index.js'));
const {OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate), flush=async()=>{await tick();await tick()};
const observe=v=>{const o={done:false};Promise.resolve(v).then(value=>Object.assign(o,{done:true,value}),error=>Object.assign(o,{done:true,error}));return o};
const leaves=x=>x instanceof r.CompoundPoisonError?x.errors.flatMap(leaves):[x];
const bad=[];
function check(c,k,pass,actual){if(!pass)bad.push({config:c,key:k,actual})}
function issue(c){
 const ctx={execution:new r.Execution(),errorContext:'shared finite flat replay'},wrap=(v,m=0)=>new r.Chain(v,ctx,m),clear=v=>r.assignPath(v,[],null,ctx);
 const E1=r.validationError('outer discovery',ctx,r.ERROR_KIND.OperationInputFailed),E2=r.validationError('shared discovery',ctx,r.ERROR_KIND.OperationInputFailed);
 const gates=[0,1].map(()=>c.delivery==='ordered'?new OrderedThenable():Promise.withResolvers());
 const late=c.late==='error'?E2:c.late==='array'?[[{tail:'late'}]]:'scalar';
 const logical=[late,c.failed?E1:'end'];
 const inputs=logical.map((x,i)=>c.delivery==='ready'?x:c.delivery==='sync'?ready(x):gates[i].promise??gates[i]);
 const leaf=function oldSharedLeaf(){},alias=wrap({tag:'old',leaf}),history=c.keep?r.capturePath(alias,[],ctx,c.receiver):undefined;
 const shared=wrap([r.lookupPath(alias,[],ctx),inputs[0]]),value=r.lookupPath(shared,[],ctx);
 const groups=c.reverse?[[value],value]:[value,[value]];
 const root=wrap([...groups,inputs[1]]);
 const output=wrap(r.run(root,[],'flat',[c.depth],ctx,{}),c.receiver);
 const errors=observe(r.getErrors(output,[],ctx)),data=observe(r.export(output,[],ctx));
 const effects=[],host=new r.ContextChain({api:r.externalState({record(x){effects.push(x.map(v=>Array.isArray(v)?'array':v?.tag??v));return effects.length}})},ctx,{api:{}});
 const native=observe(r.run(host,['api'],'record',[r.lookupPath(output,[],ctx)],ctx,{mutationScopeDepth:1}));
 const cursors=[r.iterate(output,[],ctx),r.iterate(output,[],ctx)],steps=cursors.map(cursor=>observe(cursor.next()));
 const closed=observe(cursors[0].return());
 clear(root);clear(shared);
 return {c,ctx,clear,E1,E2,gates,logical,alias,history,output,errors,data,effects,host,native,cursors,steps,closed,ref:new WeakRef(leaf)};
}
function expectedErrors(x){return [...(x.c.failed?[x.E1]:[]),...(x.c.late==='error'?[x.E2]:[])];}
function correctError(x,v){const wanted=expectedErrors(x);return wanted.length?eq(new Set(leaves(v)),new Set(wanted)):v===null;}
function shape(v){if(Array.isArray(v))return v.map(shape);if(v&&typeof v==='object'&&!r.isPoisonError(v))return v.tag?{tag:v.tag,leaf:typeof v.leaf}:v;return v;}
function oracle(c){const child={tag:'old',leaf:'function'},late=c.late==='array'?[[{tail:'late'}]]:'scalar',s=[child,late];return [...(c.reverse?[[s],s]:[s,[s]]),'end'].flat(c.depth);}
const cases=[];
for(const receiver of[0,1,2])for(const depth of[3,4])for(const reverse of[false,true])for(const failed of[false,true])
for(const late of['scalar','array','error'])for(const keep of[false,true])for(const delivery of['ready','sync','native','ordered'])for(const order of[0,1])
 cases.push(issue({receiver,depth,reverse,failed,late,keep,delivery,order}));
const deferred=x=>['native','ordered'].includes(x.c.delivery);
await flush();
for(const x of cases)if(deferred(x)){
 check(x.c,'required-before',!x.errors.done&&!x.data.done&&!x.native.done&&x.steps.every(s=>!s.done)&&x.effects.length===0,{errors:x.errors.done,data:x.data.done,native:x.native.done,steps:x.steps.map(s=>s.done)});
 x.gates[x.c.order].resolve(x.logical[x.c.order]);
}
await flush();
for(const x of cases){
 if(deferred(x))check(x.c,'required-after-first',!x.errors.done&&!x.data.done&&!x.native.done&&x.steps.every(s=>!s.done)&&x.effects.length===0,{errors:x.errors.done,data:x.data.done,native:x.native.done,steps:x.steps.map(s=>s.done)});
 r.assignPath(x.alias,['tag'],'later',x.ctx);r.deletePath(x.alias,['leaf'],x.ctx);x.clear(x.alias);
 if(x.history)check(x.c,'history-cow',r.lookupPath(x.history,['tag'],x.ctx)==='old'&&r.lookupPath(x.history,['leaf'],x.ctx)===x.ref.deref(),{tag:r.lookupPath(x.history,['tag'],x.ctx)});
 if(deferred(x))x.gates[1-x.c.order].resolve(x.logical[1-x.c.order]);
}
await flush();
for(const x of cases){
 const failure=expectedErrors(x).length>0;
 check(x.c,'exact-causes',x.errors.done&&!x.errors.error&&correctError(x,x.errors.value),{done:x.errors.done,errors:leaves(x.errors.value).map(v=>v?.message)});
 const successful=!failure&&eq(shape(x.data.value),oracle(x.c));
 check(x.c,'final-values-effects',x.data.done&&!x.data.error&&x.native.done&&!x.native.error&&(failure?correctError(x,x.data.value)&&correctError(x,x.native.value)&&x.effects.length===0:successful&&x.native.value===1&&x.effects.length===1),{done:x.data.done,data:failure?leaves(x.data.value).map(v=>v?.message):shape(x.data.value),effects:x.effects,native:x.native.value});
 check(x.c,'parallel-issued-pulls',x.closed.done&&x.steps.every(s=>s.done&&(failure?s.error&&correctError(x,s.error):!s.error&&!s.value.done&&r.lookupPath(s.value.value,['tag'],x.ctx)==='old')),{closed:x.closed.done,steps:x.steps.map(s=>({done:s.done,error:s.error?.message,ended:s.value?.done}))});
 for(const s of x.steps)if(s.value?.value)x.clear(s.value.value);
 for(const cursor of x.cursors)cursor.return();
 if(x.history)x.clear(x.history);
 x.clear(x.output);x.clear(x.host);
}
calibrated?.('shared flat replay exact counter anchors');
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:cases.length,failureCount:failures.length,failures:failures.slice(0,12)}),pass:failures.length===0}};
console.log(JSON.stringify({checkout,points:{
 'shared-required-discovery':point('progress','Both discovery inputs remain required before exact diagnostics, Complete result, native effect or either issued pull',['required-before','required-after-first']),
 'shared-depth-values-and-causes':point('ordering and repair','Every occurrence preserves its own depth; all delivery orders retain exact E1/E2 and suppress failed native effects',['exact-causes','final-values-effects']),
 'shared-captured-history':point('representation and identity','Saved historical child retains its old state and exact Function',['history-cow']),
 'shared-cursor-handoff':point('method and cursor surface','Two issued cursor steps retain Complete prerequisites through one early return and cross-mode receipt',['parallel-issued-pulls']),
 'shared-replay-calibration':{area:'work',expected:measured?'All seven hooks load; shared projection and capture paths execute; deferred opens are reported separately':'Uninstrumented execution',actual:measured?JSON.stringify(globalThis.__flatCheck):'plain',pass:!measured||globalThis.__flatCheck.project>globalThis.__flatCheck.capture&&globalThis.__flatCheck.build>0}
}}));
