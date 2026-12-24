import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual as eq } from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const { instrumentRuntime }=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};
globalThis.designCacheCount=key=>{const p=counts[phase]??={};p[key]=(p[key]??0)+1};
const source=readFileSync(path.join(checkout,'src/array-sequence.js'),'utf8');
const pointEdits=[
 ['        while (value instanceof PointReference) {','        while (value instanceof PointReference) { globalThis.designCacheCount("point-links");'],
 ['                if (waiting) { value = waiting; break }','                if (waiting) { globalThis.designCacheCount(isPending(waiting,ctx)?"pending-hits":"ready-hits"); value = waiting; break }'],
 ['            (layout.points ??= new Map()).set(key, placement)','            (layout.points ??= (globalThis.designCacheCount("selection-map"), new Map())).set(key, placement)']
];
if(source.includes('const waiting = source.waitingPoints ??= new Map()')) pointEdits.push(['    const waiting = source.waitingPoints ??= new Map()','    const waiting = source.waitingPoints ??= (globalThis.designCacheCount("waiting-map"), new Map())']);
const loaded=instrumentRuntime([
 ['array-sequence.js',pointEdits],
 ['array-interval.js',[['        const point = (index, back) => {','        const point = (index, back) => { globalThis.designCacheCount("interval-point");']]],
 ['array-sequence-layout.js',[['        const [part, source] = stack.pop()','        const [part, source] = stack.pop(); globalThis.designCacheCount((read?"read-":"graph-")+(retain?"retain":"release"));']]]
]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),rows=[];
for(const mode of [1,2])for(const pattern of ['none','last','each','repeat'])for(const order of ['oldest','newest'])for(const n of [32,64,128]) {
 const ctx={execution:new r.Execution(),errorContext:'shared point cache history'},a=new r.Chain(['A','B','C','D'],ctx,mode),controls=[],reads=[];
 counts={};phase='issue';let early=true;
 for(let i=0;i<n;i++) {
  const p=Promise.withResolvers();controls.push(p);
  r.run(a,[],'copyWithin',[p.promise,0,2],ctx,{mutationScopeDepth:0});
  if(pattern==='each'||pattern==='repeat') {
   const front=r.lookupPath(a,[0],ctx),rear=r.lookupPath(a,[3],ctx);reads.push(front,rear);
   early&&=front==='A'&&rear instanceof Promise;
   if(pattern==='repeat')for(let j=0;j<3;j++){reads.push(r.lookupPath(a,[0],ctx),r.lookupPath(a,[3],ctx));}
  }
 }
 if(pattern==='last')reads.push(r.lookupPath(a,[0],ctx),r.lookupPath(a,[3],ctx));
 phase='settle';const ordered=order==='oldest'?controls:controls.toReversed();
 for(let i=0;i<ordered.length;i++){ordered[i].resolve(2);if(i===Math.floor(n/2)){await tick();phase='late-settle';}}
 await tick();await tick();phase='observe';
 const value=await r.export(a,[],ctx),answers=await Promise.all(reads);
 phase='release';r.assignPath(a,[],null,ctx);await tick();
 rows.push({mode,pattern,order,n,early,values:eq(value,['A','B','A','B'])&&answers.every((v,i)=>v===(i%2?'B':'A')),counts});
}
const growth=[];
for(const mode of [1,2])for(const pattern of ['none','last','each','repeat'])for(const order of ['oldest','newest'])for(const stage of ['issue','settle','late-settle','observe','release']) {
 const group=rows.filter(x=>x.mode===mode&&x.pattern===pattern&&x.order===order),keys=new Set(group.flatMap(x=>Object.keys(x.counts[stage]??{})));
 for(const key of keys){const visits=group.map(x=>x.counts[stage]?.[key]??0);growth.push({mode,pattern,order,stage,key,visits,pass:visits.slice(1).every((v,i)=>v<3*visits[i]+16)});}
}
const failures=growth.filter(x=>!x.pass),opposite=growth.filter(x=>x.pattern==='none');
loaded('pending and ready point cache');
const result={checkout,points:{
 'shared-points-preserve-order':{area:'ordering and repair',expected:'48 fixed four-item histories and all captured point answers preserve issuance order',actual:{cases:rows.length,failures:rows.filter(x=>!x.values)},pass:rows.length===48&&rows.every(x=>x.values)},
 'unresolved-rear-opposite':{area:'progress',expected:'each ready front read returns A synchronously while genuinely ambiguous rear selection waits',actual:{cases:rows.length,failures:rows.filter(x=>!x.early)},pass:rows.length===48&&rows.every(x=>x.early)},
 'shared-point-work':{area:'work',expected:'all point, map and ownership work phases grow less than 3x plus16 on doubling',actual:{series:growth.length,failures},pass:!failures.length},
 'no-reader-work-opposite':{area:'work',expected:'no-reader history has nonzero graph work and remains bounded',actual:opposite,pass:opposite.some(x=>x.stage==='issue'&&x.visits[0]>0)&&opposite.every(x=>x.pass)},
 'point-cache-calibration':{area:'work',expected:'pending and ready shared point cache paths are exercised; map allocations and phase counts retained',actual:rows,pass:rows.some(x=>Object.values(x.counts).some(p=>p['pending-hits']>0))&&rows.some(x=>Object.values(x.counts).some(p=>p['ready-hits']>0))}
}};
for(const point of Object.values(result.points))if(typeof point.actual==='object')point.actual=JSON.stringify(point.actual);
console.log(JSON.stringify(result));
