import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};
globalThis.managedReviewCount=k=>{const c=counts[phase]??={};c[k]=(c[k]??0)+1};
const calibration=instrumentRuntime([
 ['managed-capture.js',[
  ['    constructor(owner, kind, collect) {','    constructor(owner, kind, collect) { globalThis.managedReviewCount("capture-allocation");'],
  ['    walkValue(value, receive) {','    walkValue(value, receive) { globalThis.managedReviewCount("capture-visit");'],
  ['    resolve() {','    resolve() { globalThis.managedReviewCount("resolve");'],
  ['    for (const node of capture.identities.values()) {','    for (const node of capture.identities.values()) { globalThis.managedReviewCount("assembly-node");',2],
 ]],
 ['captured-identity.js',[
  ['function identityRoot(identity) {','function identityRoot(identity) { globalThis.managedReviewCount("identity-root");'],
  ['while (root.state === FORWARD) root = root.into','while (root.state === FORWARD) { globalThis.managedReviewCount("identity-forward"); root = root.into }'],
  ['function groupCapturedIdentities(nodes) {','function groupCapturedIdentities(nodes) { globalThis.managedReviewCount("identity-group");'],
 ]],
 ['array-sequence-layout.js',[
  ['        const [part, source] = stack.pop()','        const [part, source] = stack.pop(); globalThis.managedReviewCount((read?"read-":"graph-")+(retain?"retain":"release"));'],
 ]],
]);
const r=await import(from('src/index.js'));
const turn=()=>new Promise(setImmediate),flush=async()=>{for(let i=0;i<3;i++)await turn()};
const watch=v=>{const o={state:'pending'};Promise.resolve(v).then(value=>Object.assign(o,{state:'done',value}));return o};
function inspect(arg){return [this.pair[0]===this.pair[1],this.pair[0][2].tag,arg[2].tag]}
const rows=[],failures=[];
for(const mode of [1,2])for(const mutation of [false,true])for(const writes of [false,true])for(const readers of ['none','final','every'])for(const order of ['oldest','newest'])for(const n of [32,64,128]){
 const config={mode,mutation,writes,readers,order,n},ctx={execution:new r.Execution(),errorContext:'fixed managed receiver history'},w=v=>new r.Chain(v,ctx,mode);
 const a=w(r.import([,,{tag:'old'}],ctx)),old=r.capturePath(a,[],ctx),controls=[],answers=[];
 counts={};phase='issue';
 for(let i=0;i<n;i++){
  const p=Promise.withResolvers();controls.push(p);
  const direct=w(r.run(a,[],'copyWithin',[0,1,p.promise],ctx,{mutationScopeDepth:0}));r.assignPath(direct,[],null,ctx);
  r.deletePath(a,[0],ctx);r.deletePath(a,[1],ctx);
  if(readers==='every'||readers==='final'&&i===n-1){
   const box=w({pair:[r.lookupPath(old,[],ctx),r.lookupPath(a,[],ctx)],inspect});
   const result=w(r.run(box,[],'inspect',[r.lookupPath(a,[],ctx)],ctx,mutation?{mutationScopeDepth:0}:{}));
   answers.push(watch(r.export(result,[],ctx)));r.assignPath(result,[],null,ctx);r.assignPath(box,[],null,ctx);
  }
 }
 phase='intermediate';await flush();
 if(answers.some(a=>a.state!=='pending'))failures.push({config,stage:'required wait'});
 phase='settle';for(const p of order==='oldest'?controls:controls.toReversed())p.resolve(writes?3:2);await flush();
 phase='observe';
 const final=await r.export(a,[],ctx);
 if(!eq(final,[,,{tag:'old'}]))failures.push({config,stage:'final source'});
 for(const answer of answers)if(answer.state!=='done'||!eq(answer.value,[!writes,'old','old']))failures.push({config,stage:'result',actual:answer});
 phase='release';r.assignPath(a,[],null,ctx);r.assignPath(old,[],null,ctx);answers.length=0;await flush();
 rows.push({config,counts});
}
calibration('managed native capture history');
const series=[];
for(let i=0;i<rows.length;i+=3){const group=rows.slice(i,i+3);
 for(const ph of new Set(group.flatMap(x=>Object.keys(x.counts))))for(const key of new Set(group.flatMap(x=>Object.keys(x.counts[ph]??{})))){
  const visits=group.map(x=>x.counts[ph]?.[key]??0);
  series.push({config:group[0].config,phase:ph,key,visits,pass:visits[1]<=3*visits[0]+16&&visits[2]<=3*visits[1]+16});
 }
}
const bad=series.filter(x=>!x.pass),nonzero=rows.every(x=>x.counts.issue?.['graph-retain']>0&&(x.config.readers==='none'||x.counts.issue?.['capture-allocation']>0&&x.counts.settle?.['assembly-node']>0));
console.log(JSON.stringify({checkout,points:{
 'managed-fixed-output-work':{area:'work',expected:'All independently counted phases stay below 3x+16 on doubling fixed-three-slot histories',actual:JSON.stringify({histories:rows.length,series:series.length,failures:bad}),pass:!bad.length},
 'managed-work-nonzero-opposite':{area:'work',expected:'Zero-reader histories do graph work; native readers reach capture and assembly counters',actual:JSON.stringify({histories:rows.length,nonzero}),pass:nonzero},
 'managed-history-values':{area:'representation and identity',expected:'All native results and sparse source values preserve no-op/effective identity decisions',actual:JSON.stringify({histories:rows.length,failures}),pass:!failures.length},
 'managed-phase-counts':{area:'work',expected:'Retain measured phase/counter series for baseline and trial comparison',actual:JSON.stringify(series),pass:true},
}}));
