import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};globalThis.historyCount=key=>{const p=counts[phase]??={};p[key]=(p[key]??0)+1};
const instrument=key=>anchor=>[anchor,anchor+`\n globalThis.historyCount(${JSON.stringify(key)});`];
const loaded=instrumentRuntime([
 ['array-sequence-layout.js',[
  instrument('selections')('    select(operands, ctx) {'),
  instrument('operands')('        const [part, source] = stack.pop()'),
  instrument('choices')('            const part = stack.pop()')]],
 ['array-interval.js',[instrument('points')('        const point = (index, back) => {')]],
 ['array-sequence.js',[instrument('projections')('function projectEdge(source, count, back, take, ctx, fold = false) {'),instrument('pointLinks')('    while (value instanceof PointReference) {')]],
 ['array-width.js',[instrument('notifications')('function notifyReader(reader, active) {'),instrument('width')('    root() {')]]
]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),rows=[];
for(const mode of [1])for(const method of ['fill','copyWithin'])for(const readers of [0,2])for(const order of ['newest'])for(const n of [16,32,64]){
 const ctx={execution:new r.Execution(),errorContext:'fixed interval history'},a=new r.Chain(['A','B','C','D'],ctx,mode),gates=[],answers=[],expectedAnswers=[];let model=['A','B','C','D'];counts={};phase='issue';
 for(let i=0;i<n;i++){
  const p=Promise.withResolvers();gates.push(p);
  r.run(a,[],method,method==='fill'?[i,p.promise,2]:[p.promise,0,2],ctx,{mutationScopeDepth:0});
  if(method==='fill')model.fill(i,0,2);else model.copyWithin(2,0,2);
  if(i%4===3){await tick();global.gc()}if(readers===2){answers.push(r.lookupPath(a,[0],ctx),r.lookupPath(a,[3],ctx));expectedAnswers.push(model[0],model[3])}
 }
 if(readers===1){answers.push(r.lookupPath(a,[0],ctx));expectedAnswers.push(model[0])}
 phase='settle';for(const p of order==='oldest'?gates:gates.toReversed())p.resolve(method==='fill'?0:2);await tick();await tick();
 phase='read';counts.read={};const value=await r.export(a,[],ctx),answer=await Promise.all(answers);
 phase='release';counts.release={};r.assignPath(a,[],undefined,ctx);await tick();
 rows.push({mode,method,readers,order,n,values:eq(value,model)&&eq(answer,expectedAnswers),counts});
}
loaded('fixed interval history');const growth=[];
for(const mode of [1])for(const method of ['fill','copyWithin'])for(const readers of [0,2])for(const order of ['newest'])for(const stage of ['issue','settle','read','release']){
 const group=rows.filter(x=>x.mode===mode&&x.method===method&&x.readers===readers&&x.order===order),keys=new Set(group.flatMap(x=>Object.keys(x.counts[stage]??{})));
 for(const key of keys){const visits=group.map(x=>x.counts[stage]?.[key]??0);growth.push({mode,method,readers,order,stage,key,visits,pass:visits.slice(1).every((v,i)=>v<3*visits[i]+16)})}
}
const bad=growth.filter(x=>!x.pass),opposite=growth.filter(x=>x.readers===0);
console.log(JSON.stringify({checkout,points:{
 'fixed-output-interval-history':{area:'work',expected:'each counted issue/settle/read/release series grows less than 3x plus 16 per doubled four-item history',actual:JSON.stringify(bad.length?bad:growth),pass:!bad.length},
 'no-reader-work-control':{area:'work',expected:'nonzero issue work and bounded no-reader histories',actual:JSON.stringify(opposite),pass:opposite.some(x=>x.stage==='issue'&&x.visits[0]>0)&&opposite.every(x=>x.pass)},
 'history-values-and-reads':{area:'ordering and repair',expected:'12/12 four-item outcomes and captured scalar reads match issuance order',actual:`${rows.filter(x=>x.values).length}/12 histories`,pass:rows.length===12&&rows.every(x=>x.values)},
 'phase-counts':{area:'work',expected:'separate phase counters for all12 histories',actual:JSON.stringify(rows),pass:rows.length===12}
}}));
