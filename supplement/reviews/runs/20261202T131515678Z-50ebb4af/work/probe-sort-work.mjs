import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),plain=process.argv[3]==='plain',from=f=>pathToFileURL(path.join(checkout,f)),{instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};const keys=['sortLayout','orderEntries','selection','preparation','publication','placementCount','layoutMap','widthNotify','widthRoot'];
globalThis.sortReviewCount=k=>{const x=counts[phase]??={};x[k]=(x[k]??0)+1;};
const mark=(key,anchor)=>[anchor,anchor+'\n globalThis.sortReviewCount('+JSON.stringify(key)+');'];
const verify=plain?()=>{}:instrumentRuntime([
 ['array-methods.js',[
  mark('sortLayout','function sortLayout(node, args, work, length, finish, reportWrites, noteFailure, preparation) {'),
  mark('orderEntries','function orderEntries(args, source, shape, work, reportWrites, finish, node) {'),
  mark('selection','function selectSortComparator(args, source, work, noteFailure) {'),
  mark('preparation','    read(value, save) {'),
  mark('publication','function publishSorted(ordered, undefs, length, sourceHoles, work, finish) {')]],
 ['array-layout.js',[
  mark('placementCount','function placementCounts(node, include, placements = new Map()) {'),
  mark('layoutMap','function mapLayout(node, select, cache = new Map()) {')]],
 ['array-width.js',[
  mark('widthNotify','function notifyReader(reader, active) {'),
  mark('widthRoot','    root() {')]]
]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),rows=[],bad=[],sizes=[32,64,128];
for(const mode of[0,1,2])for(const variant of['observe','mutate','dense'])for(const readers of[0,1,3])for(const order of['oldest','newest'])for(const first of['data','comparators'])for(const n of sizes){
 const s={mode,variant,readers,order,first,n},ctx={execution:new r.Execution(),errorContext:'four-slot sort history'},data=Promise.withResolvers(),gates=[],answers=[],holders=[];let a=new r.Chain([data.promise,1,undefined,,],ctx,mode),calls=0;const comparator=(a,b)=>{calls++;return a-b;};
 counts={};phase='issue';
 for(let i=0;i<n;i++){
  const gate=Promise.withResolvers();gates.push(gate);
  const result=r.run(a,[],variant==='dense'?'toSorted':'sort',[gate.promise],ctx,variant==='mutate'?{mutationScopeDepth:0}:{});
  if(variant!=='mutate'){const prior=a;a=new r.Chain(result,ctx,mode);r.assignPath(prior,[],null,ctx);}
  for(let j=0;j<readers;j++){const h=r.capturePath(a,[0],ctx);holders.push(h);answers.push(r.lookupPath(h,[],ctx));}
 }
 const deliverComparators=()=>{for(const gate of order==='oldest'?gates:gates.toReversed())gate.resolve(comparator);};
 phase='refine';if(first==='data')data.resolve(3);else deliverComparators();await tick();await tick();
 if(calls!==0)bad.push({stage:'progress',...s,actual:calls});
 phase='settle';if(first==='data')deliverComparators();else data.resolve(3);await tick();await tick();
 phase='read';const value=await r.export(a,[],ctx),old=await Promise.all(answers),expected=variant==='dense'?[1,3,undefined,undefined]:[1,3,undefined,,];
 if(!eq(value,expected)||old.some(x=>x!==1)||calls!==n)bad.push({stage:'values',...s,value,old:old.slice(0,4),calls});
 phase='release';for(const h of[a,...holders])r.assignPath(h,[],null,ctx);await tick();
 const recorded=Object.fromEntries(['issue','refine','settle','read','release'].map(p=>[p,Object.fromEntries(keys.map(k=>[k,counts[p]?.[k]??0]))]));rows.push({...s,counts:recorded});
}
verify('sort fixed-output histories');
const series=[];for(const mode of[0,1,2])for(const variant of['observe','mutate','dense'])for(const readers of[0,1,3])for(const order of['oldest','newest'])for(const first of['data','comparators'])for(const stage of['issue','refine','settle','read','release'])for(const key of keys){
 const visits=rows.filter(x=>x.mode===mode&&x.variant===variant&&x.readers===readers&&x.order===order&&x.first===first).map(x=>x.counts[stage][key]);
 series.push({mode,variant,readers,order,first,stage,key,visits,pass:visits.slice(1).every((v,i)=>v<=3*visits[i]+32)});
}
const failed=series.filter(s=>!s.pass),active=plain||rows.some(x=>x.counts.settle.preparation>0)&&rows.some(x=>x.counts.issue.sortLayout>0);
const summary={plain,programs:rows.length,series:series.length,active,failures:bad,failed,samples:series.filter(s=>s.mode===1&&s.variant==='mutate'&&s.readers===1&&s.order==='newest'&&s.first==='comparators')};
console.log(JSON.stringify({checkout,points:{
 'sort-fixed-output-work':{area:'work',expected:'Each calibrated kernel phase counter grows less than 3x plus 32 across 32/64/128 commands at fixed four-slot output, including zero/one/three readers and reversed independent settlement',actual:JSON.stringify(summary),pass:active&&!failed.length},
 'sort-no-reader-work-opposite':{area:'work',expected:'No-reader history still runs required sort preparation and remains bounded',actual:JSON.stringify({plain,series:series.filter(s=>s.readers===0).length,failed:failed.filter(s=>s.readers===0)}),pass:(plain||rows.some(x=>x.readers===0&&x.counts.settle.preparation>0))&&!failed.some(s=>s.readers===0)},
 'sort-history-work-values':{area:'ordering and repair',expected:'324 fixed-four-slot programs preserve sorted sparse/dense values and historical first items with exactly one comparator invocation per command; no callback before both prerequisite groups settle',actual:JSON.stringify({plain,programs:rows.length,failures:bad}),pass:rows.length===324&&!bad.length}
}}));
