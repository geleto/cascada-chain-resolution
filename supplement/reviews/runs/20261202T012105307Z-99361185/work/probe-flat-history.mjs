import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as eq } from 'node:util';
const checkout = path.resolve(process.argv[2]);
const from = f => pathToFileURL(path.join(checkout, f)).href;
const measured = process.argv[3] !== 'plain';
globalThis.__historyWork = {};
const hit = k => `globalThis.__historyWork.${k}=(globalThis.__historyWork.${k}??0)+1;`;
const { instrumentRuntime } = await import(from('test/runtime-transform.js'));
const edits = new Map([
 ['array-flat-stream.js', [
  ['function select(p, budget, spent, ancestry) {', `function select(p, budget, spent, ancestry) {${hit('select')}`],
  ['function build(record, budget, spent, ancestry, key) {', `function build(record, budget, spent, ancestry, key) {${hit('build')}`],
  ['const step = todo.at(-1), { part } = step', `${hit('projectVisit')}const step = todo.at(-1), { part } = step`],
  ['function captureFlatInput(array, ctx, inspect) {', `function captureFlatInput(array, ctx, inspect) {${hit('capture')}`],
 ]],
 ['array-sequence-layout.js', [
  ['const [part, source] = stack.pop()', `if(read){${hit('operandRead')}}else{${hit('operandGraph')}}const [part, source] = stack.pop()`],
  ['    build(initial) {', `    build(initial) {${hit('selectedBuild')}`],
  ['const part = stack[stack.length - 1], left = part.left, right = part.right', `${hit('layoutVisit')}const part = stack[stack.length - 1], left = part.left, right = part.right`],
 ]],
 ['array-width.js', [
  ['function notifyReader(reader, active) {', `function notifyReader(reader, active) {${hit('widthAttempt')}`],
  ['    reader.low = low\n    reader.high = high', `    ${hit('widthEffective')}reader.low = low\n    reader.high = high`],
 ]],
]);
const calibrated = measured ? instrumentRuntime(edits, true, pathToFileURL(path.join(checkout,'src/'))) : undefined;
const r = await import(from('src/index.js'));
const { ready, OrderedThenable } = await import(from('test/ordered-thenable.js'));
const counters = ['select','build','projectVisit','capture','operandRead','operandGraph','selectedBuild','layoutVisit','widthAttempt','widthEffective'];
const snap = () => Object.fromEntries(counters.map(k => [k,globalThis.__historyWork[k]??0]));
const diff = (a,b) => Object.fromEntries(counters.map(k => [k,b[k]-a[k]]));
const tick = () => new Promise(setImmediate);
const observe = value => {
 const out = {done:false};
 Promise.resolve(value).then(value=>Object.assign(out,{done:true,value}),error=>Object.assign(out,{done:true,error:String(error)}));
 return out;
};
async function program(config,n) {
 const {mode,kind,readers,schedule}=config;
 const ctx={execution:new r.Execution(),errorContext:'fixed sparse flat history'};
 const wrap=x=>new r.Chain(x,ctx,mode), clear=x=>r.assignPath(x,[],null,ctx);
 const call=(x,name,args)=>wrap(r.run(x,[],name,args,ctx,{}));
 const input=['H',,'A',]; input.length=4;
 const expected=input.slice();expected.copyWithin(1,2,3);
 let expectedFinal=expected;
 const gate=schedule==='ordered'?new OrderedThenable():Promise.withResolvers();
 const control=schedule==='ready'?3:schedule==='sync'?ready(3):schedule==='ordered'?gate:gate.promise;
 let current=wrap(input);
 r.run(current,[],'copyWithin',[1,2,control],ctx,{mutationScopeDepth:0});
 const held=[];
 let before=snap();
 for(let i=0;i<n;i++) {
  let next=call(current,'flat',[0]); clear(current);current=next;
  expectedFinal=expectedFinal.flat(0);
  if(kind!=='flat') {
   next=call(current,kind,kind==='slice'?[0]:[0,0]);clear(current);current=next;
   expectedFinal=kind==='slice'?expectedFinal.slice(0):expectedFinal.toSpliced(0,0);
  }
  if(readers>0 && (i===Math.floor(n/2)||readers>1&&(i===0||i===n-1)))
   held.push({chain:wrap(r.lookupPath(current,[],ctx)),expected:expectedFinal});
 }
 await tick();await tick();
 let now=snap();const issue=diff(before,now);before=now;
 const head=observe(r.lookupPath(current,[0],ctx));
 const length=observe(r.lookupPath(current,['length'],ctx));
 await tick();await tick();
 now=snap();const pendingRead=diff(before,now);before=now;
 const initial={head:head.done?head.value:'pending',length:length.done?length.value:'pending'};
 if(schedule==='native'||schedule==='ordered')gate.resolve(3);
 await tick();await tick();
 now=snap();const settle=diff(before,now);before=now;
 const final=await r.export(current,[],ctx);
 const historical=[];
 for(const h of held)historical.push(eq(await r.export(h.chain,[],ctx),h.expected));
 await tick();now=snap();const exportWork=diff(before,now);before=now;
 clear(current);for(const h of held)clear(h.chain);
 await tick();await tick();
 const release=diff(before,snap());
 return {config,n,initial,correct:eq(final,expectedFinal)&&historical.every(Boolean)&&head.done&&head.value==='H'&&length.done&&length.value===3,final,historical,counts:{issue,pendingRead,settle,export:exportWork,release}};
}
const rows=[];
for(const mode of [0,1,2])for(const kind of ['flat','slice','toSpliced'])for(const readers of [0,1,3])
 for(const schedule of ['ready','sync','native','ordered'])for(const n of [32,64,128])
  rows.push(await program({mode,kind,readers,schedule},n));
calibrated?.('fixed-input flat history counter anchors');
const series=[],bad=[];
if(measured)for(let i=0;i<rows.length;i+=3)for(const phase of ['issue','pendingRead','settle','export','release'])for(const counter of counters){
 const values=rows.slice(i,i+3).map(row=>row.counts[phase][counter]);
 const row={config:rows[i].config,phase,counter,values};series.push(row);
 if(values[1]>3.1*values[0]+64||values[2]>3.1*values[1]+64)bad.push(row);
}
const totals=snap();const active=counters.filter(k=>totals[k]>0);
const failures=rows.filter(x=>!x.correct);
console.log(JSON.stringify({checkout,points:{
 'flat-history-values':{area:'ordering and repair',expected:'324 fixed-four-slot histories at N=32/64/128 preserve [H,A,A], including zero/one/three historical readers, three modes, flat/slice/toSpliced, and ready/sync/native/ordered delivery',actual:JSON.stringify({rows:rows.length,failures}),pass:rows.length===324&&!failures.length},
 ...(measured?{
 'flat-history-phase-work':{area:'work',expected:'Every positional/operand/layout/width counter in each of five phases grows by at most 3.1x+64 per doubling of command history with at most four logical slots',actual:JSON.stringify({series:series.length,bad,rows}),pass:!bad.length},
 'flat-history-counter-opposite':{area:'work',expected:'Nine exact-anchored counters fire; primitive-only operands need zero read leases, and no read-lease improvement is claimed',actual:JSON.stringify({active,totals,scope:'operandRead is calibrated but zero: primitive-only input; ownership tested separately'}),pass:active.length===9&&counters.filter(k=>k!=='operandRead').every(k=>totals[k]>0)&&totals.operandRead===0}
 }:{}),
}}));
