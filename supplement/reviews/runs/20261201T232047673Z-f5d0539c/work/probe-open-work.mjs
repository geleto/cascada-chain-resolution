import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,{instrumentRuntime}=await import(from('test/runtime-transform.js'));
let counts={},phase='setup';globalThis.openWork=k=>{const c=counts[phase]??={};c[k]=(c[k]??0)+1};
const calibration=instrumentRuntime([
 ['array-append.js',[
  ['    constructor(source, bound, ctx) {','    constructor(source, bound, ctx) { globalThis.openWork("issuer");'],
  ['    observe(current) {','    observe(current) { globalThis.openWork("issuer-observe");'],
  ['        const update = (_lo, _hi, pending) => {','        const update = (_lo, _hi, pending) => { globalThis.openWork("issuer-update");'],
 ]],
 ['array-sequence.js',[
  ['        while (value instanceof PointReference) {','        while (value instanceof PointReference) { globalThis.openWork("point-forward");'],
  ['    changed() { for (const decide of this.pending ?? []) decide() }','    changed() { for (const decide of this.pending ?? []) { globalThis.openWork("selection-notify"); decide() } }'],
 ]],
 ['array-sequence-layout.js',[
  ['        const [part, source] = stack.pop()','        const [part, source] = stack.pop(); globalThis.openWork((read?"reader-":"graph-")+(retain?"retain":"release"));'],
  ['    build(initial) {','    build(initial) { globalThis.openWork("layout-build");'],
  ['    suspend() { this.forward.points','    suspend() { globalThis.openWork("layout-suspend"); this.forward.points'],
 ]],
 ['array-width.js',[
  ['function notifyReader(reader, active) {','function notifyReader(reader, active) { globalThis.openWork("width-notify");'],
 ]]
]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),obs=v=>{let s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s};
const rows=[],bad=[];
for(const mode of[1,2])for(const reader of['none','final'])for(const direction of['oldest','newest'])for(const n of[16,32,64]){
 const config={mode,reader,direction,n},ctx={execution:new r.Execution(),errorContext:'open splice fixed history'},w=v=>new r.Chain(v,ctx,mode),clear=c=>r.assignPath(c,[],null,ctx),controls=[],answers=[];
 let a=w(['A','B','C','D']);counts={};phase='issue';
 for(let i=0;i<n;i++){
  const start=Promise.withResolvers(),count=Promise.withResolvers();controls.push({start,count});
  const prior=a;a=w(r.run(prior,[],'toSpliced',[start.promise,count.promise],ctx,{}));clear(prior);
  r.assignPath(a,[3],'D',ctx);r.enter(a,[],ctx,{mayPoisonScope:false,maximumCount:1},()=>undefined);
  if(reader==='every'||reader==='final'&&i===n-1)answers.push(obs(r.hasError(a,[],ctx)));
 }
 phase='intermediate';const ordered=direction==='oldest'?controls:controls.toReversed();for(const c of ordered)c.start.resolve(3);await tick();
 phase='settle';for(const c of ordered)c.count.resolve(0);await tick();
 phase='observe';const output=await r.export(a,[],ctx);await tick();if(!eq(output,['A','B','C','D'])||answers.some(s=>!s.done||s.value!==false))bad.push(config);
 phase='release';clear(a);answers.length=0;await tick();rows.push({config,counts});
}
calibration('open splice work');const series=[];
for(let i=0;i<rows.length;i+=3){const g=rows.slice(i,i+3);for(const ph of new Set(g.flatMap(x=>Object.keys(x.counts))))for(const key of new Set(g.flatMap(x=>Object.keys(x.counts[ph]??{})))){const visits=g.map(x=>x.counts[ph]?.[key]??0);series.push({config:g[0].config,phase:ph,key,visits,pass:visits[1]<=3*visits[0]+16&&visits[2]<=3*visits[1]+16})}}
const failed=series.filter(x=>!x.pass),active=rows.every(x=>x.counts.issue.issuer===x.config.n&&(x.config.reader==='none'||x.counts.intermediate?.['width-notify']>0)&&x.counts.settle?.['layout-build']>0);
console.log(JSON.stringify({checkout,points:{
 'open-history-work':{area:'work',expected:'Fixed four-slot histories with zero or one reader grow below 3x+16 measured visits on doubling in every phase',actual:JSON.stringify({histories:rows.length,series:series.length,failures:failed}),pass:!failed.length},
 'open-work-active-opposite':{area:'work',expected:'All histories enter issuer/layout selection code; observed histories perform actual width refinement',actual:JSON.stringify({histories:rows.length,active}),pass:active},
 'open-history-values':{area:'representation and identity',expected:'Each history and Boolean reader preserves the four input values and healthy result',actual:JSON.stringify({histories:rows.length,failures:bad}),pass:!bad.length},
 'open-phase-counts':{area:'work',expected:'Retain calibrated per-phase counter series',actual:JSON.stringify(series),pass:true}
}}));
