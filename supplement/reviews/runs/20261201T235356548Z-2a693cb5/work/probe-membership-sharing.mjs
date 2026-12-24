import path from 'node:path';import {pathToFileURL} from 'node:url';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',stats={},ids=new WeakMap(),nextId=0,registrations=new Map();
globalThis.auditCount=k=>{const c=stats[phase]??={};c[k]=(c[k]??0)+1};
globalThis.auditFollow=part=>{globalThis.auditCount('follow');let id=ids.get(part);if(!id)ids.set(part,id=++nextId);const key=phase+':'+id;registrations.set(key,(registrations.get(key)??0)+1)};
const plain=process.argv[3]==='values',calibrate=plain?()=>{}:instrumentRuntime([
 ['array-width.js',[
  ['function notifyReader(reader, active) {','function notifyReader(reader, active) { globalThis.auditCount("notifyAttempt");'],
  ['    reader.low = low\n    reader.high = high','    globalThis.auditCount("notifyEffective");\n    reader.low = low\n    reader.high = high']]],
 ['array-region.js',[
  ['        const follow = (part, update, selection) => {','        const follow = (part, update, selection) => { globalThis.auditFollow(part);'],
  ['                // Before selection, tighter bounds may expose a known edge.','                globalThis.auditCount("membershipResume");\n                // Before selection, tighter bounds may expose a known edge.'],
  ['                const [part, first, end] = todo.pop()','                const [part, first, end] = todo.pop(); globalThis.auditCount("scanVisit");']]]]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),observe=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s},rows=[];
for(const mode of [1,2])for(const reader of ['none','final','every','duplicate','answered'])for(const order of ['oldest','newest'])for(const n of [32,64,128]){
 const ctx={execution:new r.Execution(),errorContext:'shared membership'},w=v=>new r.Chain(v,ctx,mode),clear=c=>r.assignPath(c,[],null,ctx),E=r.validationError('E',ctx,r.ERROR_KIND.OperationInputFailed),controls=[],answers=[];
 let a=w(['A','B','C','D']);stats={};registrations=new Map();ids=new WeakMap();nextId=0;phase='issue';
 for(let i=0;i<n;i++){
  const start=Promise.withResolvers(),count=Promise.withResolvers();controls.push({start,count});
  const prior=a;a=w(r.run(prior,[],'toSpliced',[start.promise,count.promise],ctx,{}));clear(prior);
  r.assignPath(a,[3],reader==='answered'?E:'D',ctx);
  if(reader==='every'||reader==='answered'||reader==='final'&&i===n-1)answers.push(observe(r.hasError(a,[],ctx)));
 }
 if(reader==='duplicate')for(let i=0;i<n;i++)answers.push(observe(r.hasError(a,[],ctx)));
 await tick();const initial=answers.filter(s=>s.done).length;
 phase='start';for(const c of order==='oldest'?controls:controls.toReversed())c.start.resolve(3);await tick();
 const intermediate=answers.filter(s=>s.done).length;
 const shared=[...registrations].filter(([key])=>key.startsWith('start:')).map(([,v])=>v);
 phase='count';for(const c of order==='oldest'?controls:controls.toReversed())c.count.resolve(0);await tick();
 phase='read';const out=await r.export(a,[],ctx);phase='release';clear(a);await tick();
 rows.push({mode,reader,order,n,initial,intermediate,stats,sharedOwners:shared.length,maxObservers:Math.max(0,...shared),totalSubscriptions:shared.reduce((a,b)=>a+b,0),value:reader==='answered'?out===E:JSON.stringify(out)==='["A","B","C","D"]',answers:answers.every(s=>s.done&&s.value===(reader==='answered'))});
}
calibrate('shared membership counts');
const series=[];
for(const mode of [1,2])for(const reader of ['none','final','every','duplicate','answered'])for(const order of ['oldest','newest']){
 const rs=rows.filter(x=>x.mode===mode&&x.reader===reader&&x.order===order);
 const keys=['notifyEffective','membershipResume','scanVisit'];
 series.push({mode,reader,order,counts:Object.fromEntries(keys.map(key=>[key,rs.map(x=>x.stats.start?.[key]??0)])),sharedOwners:rs.map(x=>x.sharedOwners),maxObservers:rs.map(x=>x.maxObservers)});
}
const bounded=xs=>xs.slice(1).every((v,i)=>v<3*xs[i]+16),multiple=series.filter(x=>['every','duplicate'].includes(x.reader)&&x.order==='newest'),single=series.filter(x=>x.reader==='final');
const valueFailures=rows.filter(x=>!x.value||!x.answers),progressFailures=rows.filter(x=>x.reader==='answered'?x.initial!==x.n:x.initial!==0||x.intermediate!==(['every','duplicate'].includes(x.reader)?x.n:x.reader==='final'?1:0));
const points={
 'shared-query-work-bound':{area:'work',expected:'Each doubled fixed four-slot history with N pending Booleans, either one per version or all on the identical final capture, takes less than 3x effective width and membership scan work, allowing 16 fixed overhead visits',actual:JSON.stringify(multiple),pass:multiple.every(x=>Object.values(x.counts).every(bounded))},
 'sole-query-bound':{area:'work',expected:'A single final query has nonzero work and bounded growth in both settlement directions',actual:JSON.stringify(single),pass:single.every(x=>Object.values(x.counts).every(bounded)&&x.counts.scanVisit[0]>0)},
 'answered-query-detaches':{area:'ownership',expected:'Already-answered Error queries receive no later membership or width notifications',actual:JSON.stringify(series.filter(x=>x.reader==='answered')),pass:rows.filter(x=>x.reader==='answered').every(x=>!(x.stats.start?.membershipResume||x.stats.start?.notifyEffective))},
 'retained-query-progress':{area:'progress',expected:'All pending Boolean queries answer false after start=3 while every deletion count remains held; known Error answers at issue',actual:JSON.stringify({histories:rows.length,failures:progressFailures}),pass:!progressFailures.length},
 'four-slot-values':{area:'representation and identity',expected:'All 60 histories retain the four ordered scalar values or the exact known Error, and every Boolean answer is correct',actual:JSON.stringify({histories:rows.length,failures:valueFailures}),pass:rows.length===60&&!valueFailures.length}
};
if(plain)for(const key of['shared-query-work-bound','sole-query-bound','answered-query-detaches'])delete points[key];
console.log(JSON.stringify({checkout,points}));
