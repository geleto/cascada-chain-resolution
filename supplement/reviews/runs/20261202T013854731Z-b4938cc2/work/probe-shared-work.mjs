import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),measured=process.argv[3]!=='plain';
const from=f=>pathToFileURL(path.join(checkout,f)).href;
globalThis.__flatWork={};
const hit=k=>`globalThis.__flatWork.${k}=(globalThis.__flatWork.${k}??0)+1;`;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
const edits=new Map([
 ['array-flat-stream.js',[
  ['function project(record, budget, spent, ancestry) {',`function project(record, budget, spent, ancestry) {${hit('project')}`],
  ['function build(record, budget, spent, ancestry, key) {',`function build(record, budget, spent, ancestry, key) {${hit('build')}`],
  ['function select(p, budget, spent, ancestry) {',`function select(p, budget, spent, ancestry) {${hit('select')}`],
  ['const open = () => resume(build)',`const open = () => {${hit('open')}return resume(build)}`],
  ['function captureFlatInput(array, ctx, inspect) {',`function captureFlatInput(array, ctx, inspect) {${hit('capture')}`],
 ]],
 ['array-sequence-layout.js',[
  ['const [part, source] = stack.pop()',`if(read){${hit('operandRead')}}else{${hit('operandGraph')}}const [part, source] = stack.pop()`],
  ['    build(initial) {',`    build(initial) {${hit('selectedBuild')}`],
  ['const part = stack[stack.length - 1], left = part.left, right = part.right',`${hit('layoutVisit')}const part = stack[stack.length - 1], left = part.left, right = part.right`],
 ]],
 ['array-width.js',[
  ['function notifyReader(reader, active) {',`function notifyReader(reader, active) {${hit('widthAttempt')}`],
  ['    reader.low = low\n    reader.high = high',`    ${hit('widthEffective')}reader.low = low\n    reader.high = high`],
 ]],
]);
const calibrate=measured?instrumentRuntime(edits,true,pathToFileURL(path.join(checkout,'src/'))):undefined;
const r=await import(from('src/index.js')),{OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const counters=['project','build','select','open','capture','operandRead','operandGraph','selectedBuild','layoutVisit','widthAttempt','widthEffective'];
const snap=()=>Object.fromEntries(counters.map(k=>[k,globalThis.__flatWork[k]??0]));
const diff=(a,b)=>Object.fromEntries(counters.map(k=>[k,b[k]-a[k]]));
const tick=()=>new Promise(setImmediate),flush=async()=>{await tick();await tick()};
const observed=v=>{const o={done:false};Promise.resolve(v).then(value=>Object.assign(o,{done:true,value}),error=>Object.assign(o,{done:true,error}));return o};
const rows=[];
async function run(c,n){
 const ctx={execution:new r.Execution(),errorContext:'shared flat observer scaling'},wrap=v=>new r.Chain(v,ctx,r.CHAIN_MODE.Complete),clear=v=>r.assignPath(v,[],null,ctx);
 const E=r.validationError('outer',ctx,r.ERROR_KIND.OperationInputFailed),values=['late',c.failed?E:'end'];
 const gates=[0,1].map(()=>c.delivery==='ordered'?new OrderedThenable():Promise.withResolvers());
 const inputs=values.map((v,i)=>c.delivery==='ready'?v:c.delivery==='sync'?ready(v):gates[i].promise??gates[i]);
 const shared=wrap([{tag:'old'},inputs[0]]),value=r.lookupPath(shared,[],ctx),source=wrap([value,[value],inputs[1]]);
 const outputs=[],queries=[];let before=snap();
 for(let i=0;i<n;i++){
  const output=wrap(r.run(source,[],'flat',[3],ctx,{}));outputs.push(output);
  for(let j=0;j<c.readers;j++)queries.push(observed(r.getErrors(output,[],ctx)));
 }
 await flush();let now=snap();const counts={issue:diff(before,now)};before=now;
 const deferred=['native','ordered'].includes(c.delivery);
 if(deferred)gates[c.order].resolve(values[c.order]);
 await flush();now=snap();counts.partial=diff(before,now);before=now;
 const waited=!deferred||queries.every(q=>!q.done);
 if(deferred)gates[1-c.order].resolve(values[1-c.order]);
 await flush();now=snap();counts.settle=diff(before,now);before=now;
 const results=outputs.map(output=>r.export(output,[],ctx));
 await flush();now=snap();counts.read=diff(before,now);before=now;
 const correct=results.every(v=>c.failed?v===E:eq(v,[{tag:'old'},'late',{tag:'old'},'late','end']))&&queries.every(q=>q.done&&!q.error&&q.value===(c.failed?E:null));
 clear(source);clear(shared);for(const output of outputs)clear(output);
 await flush();counts.release=diff(before,snap());
 return {config:c,n,correct,waited,counts};
}
for(const delivery of['ready','sync','native','ordered'])for(const failed of[false,true])for(const order of[0,1])for(const readers of[0,1,3])for(const n of[32,64,128])rows.push(await run({delivery,failed,order,readers},n));
calibrate?.('shared flat independent-observer phase counters');
const bad=[],series=[];
if(measured)for(let i=0;i<rows.length;i+=3)for(const phase of['issue','partial','settle','read','release'])for(const counter of counters){
 const values=rows.slice(i,i+3).map(row=>row.counts[phase][counter]);const item={config:rows[i].config,phase,counter,values};series.push(item);
 if(values[1]>3.1*values[0]+64||values[2]>3.1*values[1]+64)bad.push(item);
}
const failed=rows.filter(row=>!row.correct||!row.waited),totals=snap();
console.log(JSON.stringify({checkout,points:{
 'shared-observer-values':{area:'ordering and repair',expected:'144 independent-observer programs at N=32/64/128 preserve constant five-slot results, exact failure, and required waits with zero/one/three queries per output',actual:JSON.stringify({programs:rows.length,failures:failed}),pass:rows.length===144&&!failed.length},
 ...(measured?{
 'shared-observer-phases':{area:'work',expected:'All 2,640 phase/counter series grow by no more than 3.1x+64 for each doubling of independent captured outputs on one fixed source',actual:JSON.stringify({series:series.length,bad,rows}),pass:series.length===2640&&!bad.length},
 'shared-observer-calibration':{area:'work',expected:'All eleven exact anchors load; project/build/select/capture counters fire; zero paths and deferred opens are recorded without claiming work savings',actual:JSON.stringify(totals),pass:totals.project>0&&totals.build>0&&totals.select>0&&totals.capture>0}
 }:{}),
}}));
