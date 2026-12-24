import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};
globalThis.elementWork=k=>{const p=counts[phase]??={};p[k]=(p[k]??0)+1};
const calibrated=instrumentRuntime([
 ['property-versions.js',[
  ['function resolveVisiblePlacement(placement, operationContext, onReady) {','function resolveVisiblePlacement(placement, operationContext, onReady) { globalThis.elementWork("projection");'],
  ['function observePlacement(placement, operationContext, onValue, operation, onBlocked, terminal = true) {','function observePlacement(placement, operationContext, onValue, operation, onBlocked, terminal = true) { globalThis.elementWork("projection");'],
  ['function consumePlacementTransition(placement, ctx, consume, owner, stopAt) {','function consumePlacementTransition(placement, ctx, consume, owner, stopAt) { globalThis.elementWork("transition");'],
  ['function retainPlacement(placement, operationContext, retentionParent) {','function retainPlacement(placement, operationContext, retentionParent) { globalThis.elementWork("capture");']
 ]],
 ['array-sequence-layout.js',[
  ['        const [part, source] = stack.pop()','        const [part, source] = stack.pop(); globalThis.elementWork((read?"read-":"graph-")+(retain?"retain":"release"));']
 ]]
]);
const r=await import(from('src/index.js'));
const turn=()=>new Promise(setImmediate),rows=[],errors=[];
for(const mode of [1,2])for(const index of [0,-1])for(const readers of ['none','last','each'])for(const order of ['oldest','newest'])for(const n of [32,64,128]){
 const config={mode,index,readers,order,n},ctx={execution:new r.Execution(),errorContext:'fixed one-slot scalar result work'},a=new r.Chain([{tag:'old'}],ctx,mode);
 const error=r.validationError('held status',ctx,r.ERROR_KIND.OperationInputFailed),controls=[],holders=[],answers=[];
 counts={};phase='issue';
 for(let i=0;i<n;i++){
  const p=Promise.withResolvers();controls.push(p);
  r.poisonPath(a,[0],p.promise,ctx);
  const result=r.run(a,[],'at',[index],ctx,{});
  if(readers==='each'||readers==='last'&&i===n-1){const h=new r.Chain(result,ctx,mode);holders.push(h);answers.push(Promise.resolve(r.hasError(h,[],ctx)))}
  r.repairPath(a,[0],ctx);
 }
 phase='intermediate';await turn();
 phase='settle';for(const p of order==='oldest'?controls:controls.toReversed())p.resolve(error);await turn();await turn();
 phase='observe';
 if(!(await Promise.all(answers)).every(x=>x===true)||r.lookupPath(a,[0,'tag'],ctx)!=='old')errors.push(config);
 for(const h of holders)if(await r.lookupPath(h,[],ctx)!==error)errors.push(config);
 phase='release';for(const h of [...holders,a])r.assignPath(h,[],null,ctx);await turn();
 rows.push({config,counts});
}
calibrated('fixed scalar-result history work');
const scaling=[];
for(let i=0;i<rows.length;i+=3){const group=rows.slice(i,i+3),phases=new Set(group.flatMap(x=>Object.keys(x.counts)));
 for(const ph of phases)for(const key of new Set(group.flatMap(x=>Object.keys(x.counts[ph]??{})))){
  const visits=group.map(x=>x.counts[ph]?.[key]??0);
  scaling.push({config:group[0].config,phase:ph,key,visits,pass:visits[1]<=3*visits[0]+16&&visits[2]<=3*visits[1]+16});
 }
}
console.log(JSON.stringify({checkout,points:{
 'element-fixed-output-work':{area:'work',expected:'Each phase stays below 3x plus 16 counted visits per doubled one-slot history, across zero/one/every result reader and both cause orders',actual:JSON.stringify({histories:rows.length,series:scaling.length,failures:scaling.filter(x=>!x.pass),max:Math.max(...scaling.flatMap(x=>x.visits))}),pass:scaling.every(x=>x.pass)},
 'element-work-nonzero-control':{area:'work',expected:'Every history reaches real projection work',actual:JSON.stringify({histories:rows.length,issueProjection:rows.map(x=>({config:x.config,count:x.counts.issue?.projection??0}))}),pass:rows.every(x=>x.counts.issue?.projection>0)},
 'element-history-results':{area:'ordering and repair',expected:'All final results retain exact cause and current child remains old after repeated own-status repair',actual:JSON.stringify({histories:rows.length,failures:errors}),pass:!errors.length}
}}));
