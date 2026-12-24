import path from 'node:path';import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],from=rel=>pathToFileURL(path.join(checkout,rel)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup';globalThis.auditWidth={};globalThis.auditWidthCall=key=>{const c=globalThis.auditWidth[phase]??={};c[key]=(c[key]??0)+1};
const installed=instrumentRuntime([['array-width.js',[
 ['function notifyReader(reader, active) {','function notifyReader(reader, active) {\n    globalThis.auditWidthCall("notifications");'],
 ['function attachReader(reader) {','function attachReader(reader) {\n    globalThis.auditWidthCall("attachments");'],
 ['root() {','root() {\n        globalThis.auditWidthCall("roots");'],
 ['const [update, lo, hi] = pending[i]','const [update, lo, hi] = pending[i]; globalThis.auditWidthCall("delivered");'],
]]]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),rows=[],points={};
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const early of [false,true])for(const order of ['oldest','newest'])for(const n of [32,64,128,256]) {
 const ctx={execution:new r.Execution(),errorContext:'membership observer handoff'},a=new r.Chain(['A','B','C','D'],ctx,mode),controls=[];
 globalThis.auditWidth={};phase='issue';
 for(let i=0;i<n;i++){const p=Promise.withResolvers();controls.push(p);r.run(a,[],'splice',[2,p.promise],ctx,{mutationScopeDepth:0})}
 if(early)r.hasError(a,[],ctx);phase='settle';
 const scheduled=order==='oldest'?controls:[...controls].reverse();
 for(let i=0;i<n;i++){scheduled[i].resolve(0);if(i%8===0)await tick()}
 await tick();phase='read';
 const error=await r.hasError(a,[],ctx),out=await r.export(a,[],ctx);phase='release';r.assignPath(a,[],undefined,ctx);await tick();
 rows.push({mode,early,order,n,counts:globalThis.auditWidth,error,out});
}
installed('splice query width counts');
function series(mode,early,order){return rows.filter(x=>x.mode===mode&&x.early===early&&x.order===order)}
const measures=[];let bound=true,opposite=true,values=true;
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const early of [false,true])for(const order of ['oldest','newest']) {
 const group=series(mode,early,order),visits=group.map(x=>Object.values(x.counts.settle??{}).reduce((a,b)=>a+b,0));
 const ratios=visits.slice(1).map((x,i)=>x/visits[i]);
 measures.push({mode,early,order,visits,ratios,notifications:group.map(x=>x.counts.settle?.notifications??0)});
 if(early&&order==='newest')bound&&=ratios.every(v=>v<3);
 if(!early)opposite&&=visits[0]>0&&ratios.every(v=>v<3);
}
values=rows.every(x=>x.error===false&&JSON.stringify(x.out)==='["A","B","C","D"]');
points['early-query-settlement-bound']={area:'work',expected:'less than 3x measured width work per doubled fixed-size history for the early query',actual:JSON.stringify(measures.filter(x=>x.early&&x.order==='newest')),pass:bound};
points['late-query-linear-control']={area:'work',expected:'nonzero width work and less than 3x per doubling without an early query',actual:JSON.stringify(measures.filter(x=>!x.early)),pass:opposite};
points['same-values-all-orders']={area:'ordering and repair',expected:'all 32 histories end at [A,B,C,D] and hasError false',actual:values?'all 32 histories end at [A,B,C,D] and hasError false':JSON.stringify(rows),pass:values};
points['phase-measurements']={area:'work',expected:'recorded issue, settle, read and release counters',actual:JSON.stringify(rows.map(({out,error,...rest})=>rest)),pass:rows.every(x=>Object.values(x.counts.issue??{}).some(v=>v>0))};
console.log(JSON.stringify({checkout,points}));
