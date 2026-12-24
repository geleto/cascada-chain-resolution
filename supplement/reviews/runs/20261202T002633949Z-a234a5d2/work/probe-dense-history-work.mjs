import path from 'node:path';import {pathToFileURL} from 'node:url';import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,measured=process.argv[3]!=='plain';
globalThis.__denseWork={};const hit=k=>`globalThis.__denseWork.${k}=(globalThis.__denseWork.${k}??0)+1;`;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
const edits=[['property-versions.js',[
 ['function densePlacement(placement, ctx) {',`function densePlacement(placement, ctx) {${hit('dense')}`],
 ['function projectPlacement(placement, ctx, project) {',`function projectPlacement(placement, ctx, project) {${hit('project')}`],
 ['function resolvePlacementTransition(placement, operationContext, onReady, stopAt) {',`function resolvePlacementTransition(placement, operationContext, onReady, stopAt) {${hit('transition')}`],
 ['function retainPlacement(placement, operationContext, retentionParent) {',`function retainPlacement(placement, operationContext, retentionParent) {${hit('retain')}`]
 ]],['array-layout.js',[
 ['function mapLayout(node, select, cache = new Map()) {',`function mapLayout(node, select, cache = new Map()) {${hit('map')}`]
 ]],['array-sequence-layout.js',[
 ['export function retainOperands(root, ctx, parent) {',`export function retainOperands(root, ctx, parent) {${hit('operands')}`]
 ]]];
const checkLoader=measured?instrumentRuntime(new Map(edits),true,pathToFileURL(path.join(checkout,'src/'))):null;
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),obs=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
const counters=['dense','project','transition','retain','map','operands'];const snapshot=()=>Object.fromEntries(counters.map(k=>[k,globalThis.__denseWork[k]??0]));const diff=(a,b)=>Object.fromEntries(counters.map(k=>[k,b[k]-a[k]]));
async function trace(config,n){
 const {mode,end,deferred,readers}=config,ctx={execution:new r.Execution(),errorContext:'repeated dense copies'},w=v=>new r.Chain(v,ctx,mode),clear=a=>r.assignPath(a,[],null,ctx),gate=Promise.withResolvers();
 const initial=[{n:0},,'Z'];let current=w(r.import(initial,ctx));const alias=w(r.lookupPath(current,[0],ctx)),answers=[];
 let start=snapshot();r.run(current,[],'copyWithin',[0,1,deferred?gate.promise:end],ctx,{mutationScopeDepth:0});
 for(let i=0;i<n;i++){
  const previous=current;current=w(r.run(previous,[],'toSpliced',[3,0],ctx,{}));clear(previous);
  if(readers==='every')answers.push(obs(r.lookupPath(current,[0],ctx)));
 }
 if(readers==='final')answers.push(obs(r.lookupPath(current,[0],ctx)));
 r.assignPath(alias,['n'],9,ctx);await tick();let now=snapshot();const issue=diff(start,now);start=now;
 const held=!deferred||answers.every(a=>!a.done);gate.resolve(end);await tick();await tick();now=snapshot();const settle=diff(start,now);start=now;
 const output=await r.export(current,[],ctx),aliasOut=await r.export(alias,[],ctx);await tick();now=snapshot();const read=diff(start,now);start=now;
 const expected=[{n:0},,'Z'];expected.copyWithin(0,1,end);const expectedDense=expected.toSpliced(3,0),expectedPoint=expectedDense[0];
 const correct=eq(output,expectedDense)&&eq(aliasOut,{n:9})&&answers.every(a=>a.done&&!a.error&&eq(a.value,expectedPoint));
 clear(current);clear(alias);await tick();const release=diff(start,snapshot());
 return {config,n,correct,held,counts:{issue,settle,read,release},actual:correct?undefined:{output,aliasOut,answers}};
}
const rows=[];
for(const mode of[1,2])for(const end of[1,2,3])for(const deferred of[false,true])for(const readers of['none','final','every'])for(const n of[32,64,128])rows.push(await trace({mode,end,deferred,readers},n));
checkLoader?.('Dense history exact counter anchors');
const bad=[],series=[];
if(measured)for(let i=0;i<rows.length;i+=3)for(const phase of['issue','settle','read','release'])for(const counter of counters){
 const values=rows.slice(i,i+3).map(x=>x.counts[phase][counter]),entry={config:rows[i].config,phase,counter,values};series.push(entry);
 if(values[1]>3.1*values[0]+128||values[2]>3.1*values[1]+128)bad.push(entry);
}
const semantic=rows.filter(x=>!x.correct),held=rows.filter(x=>!x.held),nonzero=measured&&series.some(x=>x.counter==='project'&&x.values[2]>=128);
console.log(JSON.stringify({checkout,points:{
 'dense-history-values':{area:'ordering and repair',expected:'108 ready/deferred fixed three-slot histories preserve dense copies, captured managed children and later alias writes',actual:JSON.stringify({programs:rows.length,failures:semantic.slice(0,8),count:semantic.length}),pass:rows.length===108&&!semantic.length},
 'dense-history-held-choice':{area:'progress',expected:'Issued point answers stay pending while copyWithin can choose the old child or a hole',actual:JSON.stringify({programs:rows.length,failures:held.length}),pass:!held.length},
 ...(measured?{'dense-history-work':{area:'work',expected:'Each phase/counter grows by less than 3.1x plus 128 per doubling at sizes 32/64/128, fixed output, zero/final/every readers',actual:JSON.stringify({series:series.length,failures:bad,all:series}),pass:!bad.length},'dense-history-counter-opposite':{area:'work',expected:'Exact loader anchors are exercised and a real projection series reaches at least 128 visits',actual:JSON.stringify({nonzero,totals:snapshot()}),pass:nonzero}}:{})
}}));
