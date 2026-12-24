import path from'node:path';import{pathToFileURL}from'node:url';
import fs from'node:fs';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,{instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};globalThis.cropWork=key=>{const c=counts[phase]??={};c[key]=(c[key]??0)+1};
const installed=instrumentRuntime([
 ['array-sequence-layout.js',[
 ['    select(operands, ctx) {','    select(operands, ctx) { globalThis.cropWork("selection");'],
 ['    build(initial) {','    build(initial) { globalThis.cropWork("build");'],
 ['    activate(initial = true) {','    activate(initial = true) { globalThis.cropWork("activate");'],
 ...(fs.readFileSync(path.join(checkout,'src/array-sequence-layout.js'),'utf8').includes('export function deferCoveredCrop')?[['export function deferCoveredCrop(sequence, full, extent, empty, ctx) {','export function deferCoveredCrop(sequence, full, extent, empty, ctx) { globalThis.cropWork("defer");']]:[])]],
 ['property-versions.js',[['function retainPlacement(placement, operationContext, retentionParent) {','function retainPlacement(placement, operationContext, retentionParent) { globalThis.cropWork("placement");']]]
]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),rows=[];
for(const mode of [1,2])for(const order of ['oldest','newest'])for(const keepFull of [false,true])for(const reader of [false,true])for(const n of [32,64,128]){
 const ctx={execution:new r.Execution()},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{}),gates=[];let current=wrap(['A','B','C','D']),crop;counts={};phase='issue';
 for(let i=0;i<n;i++){const p=Promise.withResolvers();gates.push(p);const next=wrap(call(current,'toSpliced',[1,p.promise]));const intermediate=wrap(call(next,'slice',[-2]));const nextCrop=wrap(call(intermediate,'slice',[1]));r.assignPath(intermediate,[],undefined,ctx);r.assignPath(current,[],undefined,ctx);if(crop)r.assignPath(crop,[],undefined,ctx);current=next;crop=nextCrop}
 if(!keepFull)r.assignPath(current,[],undefined,ctx);
 let early,delivered=false;if(reader){early=r.export(crop,[],ctx);Promise.resolve(early).then(()=>delivered=true)}await tick();const before=delivered;
 phase='settle';for(const gate of order==='oldest'?gates:gates.toReversed())gate.resolve(0);await tick();await tick();
 phase='read';counts.read={};const values=await r.export(crop,[],ctx);if(reader)await early;
 phase='release';counts.release={};r.assignPath(crop,[],undefined,ctx);r.assignPath(current,[],undefined,ctx);await tick();
 rows.push({mode,order,keepFull,reader,n,before,values:JSON.stringify(values)==='["D"]',counts});
}
installed('drop-history phases');const measures=[];let bound=true,nonzero=true;
for(const mode of [1,2])for(const order of ['oldest','newest'])for(const keepFull of [false,true])for(const reader of [false,true])for(const phase of ['issue','settle']){const group=rows.filter(x=>x.mode===mode&&x.order===order&&x.keepFull===keepFull&&x.reader===reader),visits=group.map(x=>Object.values(x.counts[phase]??{}).reduce((a,b)=>a+b,0)),ratios=visits.slice(1).map((v,i)=>v/visits[i]);bound&&=ratios.every(x=>x<3);nonzero&&=visits.every(x=>x>0);measures.push({mode,order,keepFull,reader,phase,visits,ratios})}
console.log(JSON.stringify({checkout,points:{
 'fixed-output-history-work':{area:'work',expected:'less than 3x issue/settlement visits per doubling at fixed one-item output',actual:JSON.stringify(measures),pass:bound&&rows.length===48},
 'phase-and-counter-control':{area:'work',expected:'nonzero issue/settlement and separate read/release phases',actual:JSON.stringify(rows),pass:nonzero},
 'crop-output-and-held-reader':{area:'method and cursor surface',expected:'48/48 correct one-item outputs; all early whole readers wait before selection',actual:`${rows.filter(x=>x.values&&!x.before).length}/48 histories`,pass:rows.length===48&&rows.every(x=>x.values&&!x.before)}
}}));
