import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};
globalThis.identityWork=k=>{const c=counts[phase]??={};c[k]=(c[k]??0)+1};
const calibration=instrumentRuntime([
 ['captured-identity.js',[
  ['function identityRoot(identity) {','function identityRoot(identity) { globalThis.identityWork("roots");'],
  ['while (root.state === FORWARD) root = root.into','while (root.state === FORWARD) { globalThis.identityWork("forward"); root = root.into }'],
  ['for (const query of moving ?? []) {','for (const query of moving ?? []) { globalThis.identityWork("moved-query");'],
  ['        resume() {','        resume() { globalThis.identityWork("resume-query");'],
  ['function groupCapturedIdentities(nodes) {','function groupCapturedIdentities(nodes) { globalThis.identityWork("group");'],
  ['            for (const capture of current.captures) {','            for (const capture of current.captures) { globalThis.identityWork("publication");'],
 ]],
 ['array-sequence-layout.js',[
  ['        const [part, source] = stack.pop()','        const [part, source] = stack.pop(); globalThis.identityWork((read?"read-":"graph-")+(retain?"retain":"release"));'],
 ]],
 ['property-versions.js',[
  ['function consumePlacementTransition(placement, ctx, consume, owner, stopAt) {','function consumePlacementTransition(placement, ctx, consume, owner, stopAt) { globalThis.identityWork("placement-transition");'],
 ]],
]);
const r=await import(from('src/index.js'));
const turn=()=>new Promise(setImmediate),rows=[],failures=[];
function watch(v){const o={state:'pending'};Promise.resolve(v).then(value=>Object.assign(o,{state:'done',value}));return o}
for(const mode of [1,2])for(const writes of [false,true])for(const readers of ['none','last','each','twice'])for(const order of ['oldest','newest'])for(const n of [32,64,128]){
 const config={mode,writes,readers,order,n},ctx={execution:new r.Execution(),errorContext:'fixed sparse identity history'},w=v=>new r.Chain(v,ctx,mode);
 const a=w(r.import([,,'B'],ctx)),old=r.capturePath(a,[],ctx),controls=[],answers=[];
 counts={};phase='issue';
 for(let i=0;i<n;i++){
  const p=Promise.withResolvers();controls.push(p);
  // Direct receiver-return handoff is immediately retained, then retired.
  const direct=w(r.run(a,[],'copyWithin',[0,1,p.promise],ctx,{mutationScopeDepth:0}));
  r.assignPath(direct,[],null,ctx);
  r.deletePath(a,[0],ctx);r.deletePath(a,[1],ctx);
  if(readers==='each'||readers==='twice'||readers==='last'&&i===n-1)for(let j=0;j<(readers==='twice'?2:1);j++){
   const pair=w([r.lookupPath(old,[],ctx),r.lookupPath(a,[],ctx)]);
   answers.push(watch(r.export(pair,[],ctx)));r.assignPath(pair,[],null,ctx);
  }
 }
 phase='intermediate';await turn();
 if(answers.some(x=>x.state!=='pending'))failures.push({config,stage:'required identity wait'});
 phase='settle';for(const p of order==='oldest'?controls:controls.toReversed())p.resolve(writes?3:2);
 await turn();await turn();
 phase='observe';
 const final=await r.export(a,[],ctx);
 if(final.length!==3||Object.keys(final).join()!=='2'||final[2]!=='B')failures.push({config,stage:'final data'});
 for(const answer of answers){const x=answer.value;if(answer.state!=='done'||(x[0]===x[1])!==!writes||x.some(v=>v.length!==3||Object.keys(v).join()!=='2'||v[2]!=='B'))failures.push({config,stage:'partition',state:answer.state})}
 phase='release';r.assignPath(a,[],null,ctx);r.assignPath(old,[],null,ctx);answers.length=0;await turn();
 rows.push({config,counts});
}
calibration('fixed sparse identity history');
const series=[];
for(let i=0;i<rows.length;i+=3){const group=rows.slice(i,i+3);
 for(const ph of new Set(group.flatMap(x=>Object.keys(x.counts))))for(const key of new Set(group.flatMap(x=>Object.keys(x.counts[ph]??{})))){
  const visits=group.map(x=>x.counts[ph]?.[key]??0);
  series.push({config:group[0].config,phase:ph,key,visits,pass:visits[1]<=3*visits[0]+16&&visits[2]<=3*visits[1]+16});
 }
}
const bad=series.filter(x=>!x.pass),nonzero=rows.every(x=>x.counts.settle?.publication>0&&x.counts.issue?.['graph-retain']>0);
console.log(JSON.stringify({checkout,points:{
 'fixed-sparse-identity-work':{area:'work',expected:'Fixed three-slot histories have less than 3x+16 counted work on doubling in each separate phase',actual:JSON.stringify({histories:rows.length,series:series.length,failures:bad}),pass:bad.length===0},
 'identity-work-nonzero-opposite':{area:'work',expected:'Every history reaches real publication and graph work, including zero readers',actual:JSON.stringify({histories:rows.length,nonzero,settlementPublication:rows.map(x=>x.counts.settle?.publication??0)}),pass:nonzero},
 'history-alias-partition':{area:'representation and identity',expected:'No-op copies/deletes retain aliases; effective copies/deletes split generations despite identical sparse final contents',actual:JSON.stringify({histories:rows.length,failures}),pass:failures.length===0},
}}));
