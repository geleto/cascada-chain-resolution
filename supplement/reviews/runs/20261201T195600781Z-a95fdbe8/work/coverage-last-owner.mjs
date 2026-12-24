import path from'node:path';import{pathToFileURL}from'node:url';
import fs from'node:fs';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
globalThis.leaseAudit={deferred:0,placements:0};
const installed=instrumentRuntime([
 ...(fs.readFileSync(path.join(checkout,'src/array-sequence-layout.js'),'utf8').includes('export function deferCoveredCrop')?[['array-sequence-layout.js', [['export function deferCoveredCrop(sequence, full, extent, empty, ctx) {','export function deferCoveredCrop(sequence, full, extent, empty, ctx) { globalThis.leaseAudit.deferred++;']]]]:[]),
 ['property-versions.js', [['function retainPlacement(placement, operationContext, retentionParent) {','function retainPlacement(placement, operationContext, retentionParent) { globalThis.leaseAudit.placements++;']]]
]);
let observed='passed';
try{await import(from('test/fixtures/array-excluded-point.mjs'))}catch(error){if(error.code!=='ERR_ASSERTION')throw error;observed=error.message}
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate);let preserved=true;
for(const mode of [1,2]){
 const ctx={execution:new r.Execution()},wrap=v=>new r.Chain(v,ctx,mode),p=Promise.withResolvers(),child={tag:'old'},alias=wrap(child),source=wrap(r.import(['A',child,'B','C'],ctx));
 const full=wrap(r.run(source,[],'toSpliced',[1,p.promise],ctx,{})),old=r.capturePath(full,[],ctx),crop=wrap(r.run(full,[],'slice',[2],ctx,{}));
 const value=r.export(crop,[],ctx);for(const h of [source,full,crop])r.assignPath(h,[],undefined,ctx);r.assignPath(alias,['tag'],'later',ctx);p.resolve(0);await tick();
 preserved&&=JSON.stringify(await value)==='["B","C"]'&&await r.lookupPath(old,[1,'tag'],ctx)==='old';
}
installed('crop lease trial');
console.log(JSON.stringify({checkout,points:{
 'excluded-candidate-and-last-owner':{area:'ownership',expected:'passed',actual:observed,pass:observed==='passed'},
 'historical-owner-preserves-old-child':{area:'ownership',expected:'true',actual:String(preserved),pass:preserved},
 'subscription-calibration':{area:'work',expected:'nonzero placement visits; record removed deferred-lease calls',actual:JSON.stringify(globalThis.leaseAudit),pass:globalThis.leaseAudit.placements>0}
}}));
