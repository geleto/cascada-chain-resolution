import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const{instrumentRuntime}=await import(from('test/runtime-transform.js'));let phase='setup',counts={};
globalThis.snapshotCount=k=>{const c=counts[phase]??={};c[k]=(c[k]??0)+1};
const calibration=instrumentRuntime([
 ['managed-capture.js',[
  ['    constructor(owner, kind, collect) {','    constructor(owner, kind, collect) { globalThis.snapshotCount("capture");'],
  ['    walkValue(value, receive) {','    walkValue(value, receive) { globalThis.snapshotCount("capture-node");'],
  ['    resolve() {','    resolve() { globalThis.snapshotCount("resolve");'],
  ['    for (const node of capture.identities.values()) {','    for (const node of capture.identities.values()) { globalThis.snapshotCount("assemble-node");',2],
 ]],
 ['captured-identity.js',[
  ['function finishIdentity(cell, target, work) {','function finishIdentity(cell, target, work) { globalThis.snapshotCount("identity-publication");'],
  ['function identityRoot(identity) {','function identityRoot(identity) { globalThis.snapshotCount("identity-root");'],
  ['while (root.state === FORWARD) root = root.into','while (root.state === FORWARD) { globalThis.snapshotCount("identity-forward"); root = root.into }'],
  ['function groupCapturedIdentities(nodes) {','function groupCapturedIdentities(nodes) { globalThis.snapshotCount("identity-group");'],
 ]],
 ['array-sequence-layout.js',[
  ['        const [part, source] = stack.pop()','        const [part, source] = stack.pop(); globalThis.snapshotCount((read?"reader-":"graph-")+(retain?"retain":"release"));'],
 ]],
]);
const r=await import(from('src/index.js')),tick=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate)};
const watch=v=>{const o={state:'pending'};Promise.resolve(v).then(value=>Object.assign(o,{state:'done',value}));return o};
function inspect(){return [this.pair[0]===this.pair[1],this.pair[1][2]]}
const rows=[],failures=[];
for(const mode of [1,2])for(const writes of [false,true])for(const readers of ['none','final','every'])for(const order of ['oldest','newest'])for(const n of [16,32,64]){
 const config={mode,writes,readers,order,n},ctx={execution:new r.Execution(),errorContext:'snapshot history'},w=v=>new r.Chain(v,ctx,mode),a=w(r.import([,,7],ctx)),old=r.capturePath(a,[],ctx),controls=[],answers=[];
 counts={};phase='issue';
 for(let i=0;i<n;i++){
  const p=Promise.withResolvers();controls.push(p);
  r.enter(a,[0],ctx,true,inside=>p.promise.then(()=>{if(writes)r.assignPath(inside,[],8,ctx)}));
  const discarded=w(r.run(a,[],'copyWithin',[0,1,2],ctx,{mutationScopeDepth:0}));r.assignPath(discarded,[],null,ctx);
  if(readers==='every'||readers==='final'&&i===n-1){
   const host=new r.ContextChain({api:r.externalState({record:{pair:[r.lookupPath(old,[],ctx),r.lookupPath(a,[],ctx)],inspect}})},ctx,{api:{}});
   const output=w(r.run(host,['api','record'],'inspect',[],ctx,{}));answers.push(watch(r.export(output,[],ctx)));
   r.assignPath(host,['api','record'],null,ctx);r.assignPath(host,[],null,ctx);r.assignPath(output,[],null,ctx);
  }
 }
 phase='intermediate';await tick();if(answers.some(a=>a.state!=='pending'))failures.push({config,stage:'identity wait'});
 phase='settle';for(const p of order==='oldest'?controls:controls.toReversed())p.resolve();await tick();
 phase='observe';const current=await r.export(a,[],ctx);
 if(!eq(current,[,,7])||answers.some(a=>a.state!=='done'||!eq(a.value,[!writes,7])))failures.push({config,stage:'values'});
 phase='release';r.assignPath(a,[],null,ctx);r.assignPath(old,[],null,ctx);answers.length=0;await tick();rows.push({config,counts});
}
calibration('snapshot fixed-output history');
const series=[];for(let i=0;i<rows.length;i+=3){const group=rows.slice(i,i+3);for(const ph of new Set(group.flatMap(x=>Object.keys(x.counts))))for(const key of new Set(group.flatMap(x=>Object.keys(x.counts[ph]??{})))){const visits=group.map(x=>x.counts[ph]?.[key]??0);series.push({config:group[0].config,phase:ph,key,visits,pass:visits[1]<=3*visits[0]+16&&visits[2]<=3*visits[1]+16})}}
const bad=series.filter(x=>!x.pass),nonzero=rows.every(x=>x.counts.settle?.['identity-publication']>0&&(x.config.readers==='none'||x.counts.issue?.capture>0&&x.counts.settle?.['assemble-node']>0));
console.log(JSON.stringify({checkout,points:{
 'snapshot-fixed-output-work':{area:'work',expected:'Each phase of fixed-three-slot histories remains below 3x+16 visits on doubling',actual:JSON.stringify({histories:rows.length,series:series.length,failures:bad}),pass:!bad.length},
 'snapshot-work-active-opposite':{area:'work',expected:'Zero readers incur actual identity publication work and snapshot readers reach capture and native assembly',actual:JSON.stringify({histories:rows.length,nonzero}),pass:nonzero},
 'snapshot-history-values':{area:'representation and identity',expected:'All captured native answers preserve no-op/effective identities and sparse values',actual:JSON.stringify({histories:rows.length,failures}),pass:!failures.length},
 'snapshot-phase-counts':{area:'work',expected:'Retain measured phase/counter series',actual:JSON.stringify(series),pass:true}
}}));
