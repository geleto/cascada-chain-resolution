import path from 'node:path';import{pathToFileURL}from'node:url';import{readFileSync}from'node:fs';
const checkout=path.resolve(process.argv[2]),plain=process.argv[3]==='plain',u=f=>pathToFileURL(path.join(checkout,f));
let phase='setup',counts={};globalThis.ancestryWork=k=>{const p=counts[phase]??={};p[k]=(p[k]??0)+1};
const text=readFileSync(path.join(checkout,'src/array-flat-stream.js'),'utf8');
const hit=k=>`globalThis.ancestryWork('${k}');`;
const edits=[['while (path && key) {','while (path && key) {'+hit('ancestorHop')],['function sameAncestry(left, right) {','function sameAncestry(left, right) {'+hit('compare')],['function captureFlatInput(array, ctx, inspect) {','function captureFlatInput(array, ctx, inspect) {'+hit('capture')],['function build(record, budget, spent, ancestry, key) {','function build(record, budget, spent, ancestry, key) {'+hit('build')]];
if(text.includes('for (const domain of sharedDomains)'))edits.push(['for (const domain of sharedDomains)',"for (const domain of sharedDomains) {"+hit('domain')],['if (activeAncestors(left, domain) !== activeAncestors(right, domain)) return false','if (activeAncestors(left, domain) !== activeAncestors(right, domain)) return false;}']);
else edits.push(['function comparePaths(left, right, key = 0, bit = 1) {','function comparePaths(left, right, key = 0, bit = 1) {'+hit('pathVisit')]);
const {instrumentRuntime}=await import(u('test/runtime-transform.js'));const calibrated=plain?undefined:instrumentRuntime([['array-flat-stream.js',edits]],true,u('src/'));
const r=await import(u('src/index.js')),{OrderedThenable}=await import(u('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),rows=[];
for(const mode of[1,2])for(const delivery of['native','ordered'])for(const order of['oldest','newest'])for(const readers of[0,1,3])for(const variant of['dual-infinite','single-infinite','dual-finite'])for(const n of[32,64,128]){
 const ctx={execution:new r.Execution(),errorContext:'flat active ancestry work'},wrap=v=>new r.Chain(v,ctx,mode),leaf=['L'],holders=[],gates=[],items=[],answers=[];
 phase='setup';
 for(let i=0;i<n;i++){
  const a=wrap([leaf,i]),old=r.capturePath(a,[],ctx,mode);holders.push(a,old);items.push(r.lookupPath(old,[],ctx));
  if(variant!=='single-infinite'){const gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();gates.push(gate);r.enter(a,[1],ctx,true,()=>gate.promise??gate)}
  items.push(r.lookupPath(a,[],ctx));
 }
 const root=wrap(items);counts={};phase='issue';const out=wrap(r.run(root,[],'flat',[variant==='dual-finite'?10:Infinity],ctx,{}));
 for(let i=0;i<readers;i++)answers.push(r.lookupPath(out,[0],ctx));
 const queue=order==='oldest'?gates:gates.toReversed();phase='refine';for(const gate of queue.slice(0,n/2))gate.resolve();await tick();await tick();
 phase='settle';for(const gate of queue.slice(n/2))gate.resolve();await tick();await tick();
 phase='observe';const value=await r.export(out,[],ctx),actualAnswers=await Promise.all(answers),expected=Array.from({length:n},(_,i)=>['L',i,'L',i]).flat();
 phase='release';for(const h of[...holders,root,out])r.assignPath(h,[],null,ctx);await tick();
 rows.push({mode,delivery,order,readers,variant,n,counts,correct:JSON.stringify(value)===JSON.stringify(expected)&&actualAnswers.every(x=>x==='L'),output:value.length});
}
calibrated?.('active ancestry work exact hooks');
const series=[];
for(const mode of[1,2])for(const delivery of['native','ordered'])for(const order of['oldest','newest'])for(const readers of[0,1,3])for(const variant of['dual-infinite','single-infinite','dual-finite'])for(const stage of['issue','refine','settle','observe','release']){
 const group=rows.filter(x=>x.mode===mode&&x.delivery===delivery&&x.order===order&&x.readers===readers&&x.variant===variant);
 const visits=group.map(x=>{const p=x.counts[stage]??{};return (p.domain??0)+(p.pathVisit??0)+(p.ancestorHop??0)});
 series.push({mode,delivery,order,readers,variant,stage,visits,pass:plain||visits.slice(1).every((v,i)=>v<=3.1*visits[i]+64)});
}
const failing=series.filter(x=>!x.pass),controls=series.filter(x=>x.variant!=='dual-infinite');
console.log(JSON.stringify({checkout,points:{
 'flat-ancestry-path-work':{area:'work',expected:'At most 3.1x+64 ancestry traversal work per doubling of linear input/output, in every separate phase',actual:JSON.stringify({programs:rows.length,series:series.length,failures:failing}),pass:!failing.length},
 'finite-and-single-source-opposite':{area:'work',expected:'Finite-depth and single-physical-alias controls remain bounded, with captured output linear in n',actual:JSON.stringify({series:controls.length,failures:controls.filter(x=>!x.pass)}),pass:controls.every(x=>x.pass)&&rows.every(x=>x.output===4*x.n)},
 'ancestry-scaling-values':{area:'ordering and repair',expected:'All outputs and zero/one/three captured prefix readers match issuance order',actual:JSON.stringify({programs:rows.length,failures:rows.filter(x=>!x.correct)}),pass:rows.every(x=>x.correct)},
 'ancestry-phase-receipt':{area:'work',expected:plain?'Uninstrumented semantic control':'All source anchors load; capture/ancestry execution positive; zero phases retained explicitly',actual:JSON.stringify(rows),pass:plain||rows.some(x=>x.counts.issue?.capture>0&&x.counts.issue?.compare>0)}
}}));
