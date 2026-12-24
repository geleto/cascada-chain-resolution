import path from 'node:path';import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],from=p=>pathToFileURL(path.join(checkout,p)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};globalThis.captureAudit=key=>{const p=counts[phase]??={};p[key]=(p[key]??0)+1};
const installed=instrumentRuntime([['property-versions.js',[
 ['function capturePlacementFromVersion(version) {','function capturePlacementFromVersion(version) { globalThis.captureAudit("capture");'],
 ['function consumePlacementTransition(placement, ctx, consume, owner, stopAt) {','function consumePlacementTransition(placement, ctx, consume, owner, stopAt) { globalThis.captureAudit("consume");'],
 ['function completePlacementGate(gate, placement, operationContext) {','function completePlacementGate(gate, placement, operationContext) { globalThis.captureAudit("publish");'],
]]]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),rows=[];
for(const mode of Object.values(r.CHAIN_MODE))for(const closeEarly of [false,true])for(const n of [32,64,128]){
 const ctx={execution:new r.Execution(),errorContext:'capture close history'},source=new r.Chain({a:['A','B'],side:0},ctx,mode),p=Promise.withResolvers();
 r.enter(source,['a'],ctx,true,()=>p.promise);counts={};phase='issue';
 let previous=r.capturePath(source,['a'],ctx,mode);const cursors=[],requests=[];let delivered=0;
 for(let i=0;i<n;i++){
  const next=i%2?r.capturePath(previous,[],ctx,mode):r.capturePath(source,['a'],ctx,mode);previous=next;
  const cursor=r.iterate(next,[],ctx);cursors.push(cursor);
  requests.push(cursor.next().then(s=>{delivered++;return s.done?'done':r.lookupPath(s.value,[],ctx)}));
  if(closeEarly)await cursor.return();
 }
 await tick();const before=delivered;phase='settle';p.resolve();await tick();await tick();
 phase='read';counts.read={};const values=await Promise.all(requests);r.assignPath(source,['a',0],'later',ctx);
 const retained=await r.export(previous,[],ctx);phase='release';counts.release={};
 for(const cursor of cursors)await cursor.return();r.assignPath(previous,[],null,ctx);r.assignPath(source,[],null,ctx);await tick();
 rows.push({mode,closeEarly,n,before,values:values.every(v=>v==='A'),retained:JSON.stringify(retained)==='["A","B"]',counts});
}
installed('capture close work counters');
const measures=[];let linear=true,nonzero=true;
for(const mode of Object.values(r.CHAIN_MODE))for(const closeEarly of [false,true])for(const phase of ['issue','settle']){
 const group=rows.filter(x=>x.mode===mode&&x.closeEarly===closeEarly),visits=group.map(x=>Object.values(x.counts[phase]??{}).reduce((a,b)=>a+b,0));
 const ratios=visits.slice(1).map((v,i)=>v/visits[i]);linear&&=ratios.every(v=>v<3);nonzero&&=visits.every(v=>v>0);measures.push({mode,closeEarly,phase,visits,ratios});
}
console.log(JSON.stringify({checkout,points:{
 'capture-history-linear':{area:'work',expected:'less than 3x issue and settlement visits per doubling on fixed two-item data',actual:JSON.stringify(measures),pass:linear},
 'counter-and-phase-control':{area:'work',expected:'all measured routes have nonzero issue/settlement counts with read/release phases recorded',actual:JSON.stringify(rows.map(({counts,mode,closeEarly,n})=>({mode,closeEarly,n,counts}))),pass:nonzero},
 'pending-step-and-old-data':{area:'ownership',expected:'all requests wait through the entry and deliver A after local close; saved data stays [A,B] after source write',actual:`${rows.filter(x=>x.before===0&&x.values&&x.retained).length}/${rows.length} histories`,pass:rows.every(x=>x.before===0&&x.values&&x.retained)}
}}));
