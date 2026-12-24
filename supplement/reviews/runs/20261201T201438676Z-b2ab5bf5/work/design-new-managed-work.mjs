import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as eq } from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};
globalThis.managedPointCount=key=>{const p=counts[phase]??={};p[key]=(p[key]??0)+1};
const loaded=instrumentRuntime([
 ['array-sequence.js',[['        while (value instanceof PointReference) {','        while (value instanceof PointReference) { globalThis.managedPointCount("point-links");']]],
 ['array-interval.js',[['        const point = (index, back) => {','        const point = (index, back) => { globalThis.managedPointCount("interval-point");']]],
 ['array-sequence-layout.js',[['        const [part, source] = stack.pop()','        const [part, source] = stack.pop(); globalThis.managedPointCount((read?"read-":"graph-")+(retain?"retain":"release"));']]]
]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),rows=[];
function issue(mode,pattern,n){
 const ctx={execution:new r.Execution(),errorContext:'managed point receipt lifetime and work'},wrap=v=>new r.Chain(v,ctx,mode);
 const childA={tag:'A-old'},childB={tag:'B-old'},a=wrap(r.import([childA,childB,'C','D'],ctx));
 const aliasA=wrap(childA),aliasB=wrap(childB),controls=[],fronts=[],rears=[];let frontReady=true,rearPending=true;
 counts={};phase='issue';
 for(let i=0;i<n;i++){
  const p=Promise.withResolvers();controls.push(p);r.run(a,[],'copyWithin',[p.promise,0,2],ctx,{mutationScopeDepth:0});
  if(pattern!=='none'){
   const front=wrap(r.lookupPath(a,[0],ctx));fronts.push(front);frontReady&&=r.lookupPath(front,['tag'],ctx)==='A-old';
   if(pattern==='both'){
    const value=r.lookupPath(a,[3],ctx);rearPending&&=value instanceof Promise;rears.push(wrap(value));
   }
  }
 }
 phase='drop';for(const holder of fronts)r.assignPath(holder,[],null,ctx);fronts.length=0;
 r.assignPath(aliasA,['tag'],'A-later',ctx);r.assignPath(aliasB,['tag'],'B-later',ctx);
 const aliases=r.lookupPath(aliasA,['tag'],ctx)==='A-later'&&r.lookupPath(aliasB,['tag'],ctx)==='B-later';
 r.assignPath(aliasA,[],null,ctx);r.assignPath(aliasB,[],null,ctx);
 return {ctx,a,controls,rears,frontReady,rearPending,aliases};
}
for(const mode of [1,2])for(const pattern of ['none','front','both'])for(const order of ['oldest','newest'])for(const n of [32,64,128]){
 const issued=issue(mode,pattern,n),{ctx,a,controls,rears}=issued;
 for(let i=0;i<4;i++){await tick();global.gc();}
 phase='reentry';
 const freshFront=new r.Chain(r.lookupPath(a,[0],ctx),ctx,mode),freshValue=r.lookupPath(a,[3],ctx),freshRear=new r.Chain(freshValue,ctx,mode);
 const reentry=r.lookupPath(freshFront,['tag'],ctx)==='A-old'&&freshValue instanceof Promise;
 r.assignPath(freshFront,[],null,ctx);
 phase='settle';for(const p of order==='oldest'?controls:controls.toReversed())p.resolve(2);
 await tick();await tick();phase='read';
 const value=await r.export(a,[],ctx),tags=await Promise.all(rears.map(h=>r.lookupPath(h,['tag'],ctx))),fresh=await r.lookupPath(freshRear,['tag'],ctx);
 const final=eq(value.map(v=>v.tag),['A-old','B-old','A-old','B-old'])&&value[0]===value[2]&&value[1]===value[3]&&fresh==='B-old'&&tags.every(t=>t==='B-old');
 phase='release';for(const holder of [a,freshRear,...rears])r.assignPath(holder,[],null,ctx);await tick();
 rows.push({mode,pattern,order,n,frontReady:issued.frontReady,rearPending:issued.rearPending,aliases:issued.aliases,reentry,final,counts});
}
const growth=[];
for(const mode of [1,2])for(const pattern of ['none','front','both'])for(const order of ['oldest','newest'])for(const stage of ['issue','drop','reentry','settle','read','release']){
 const group=rows.filter(x=>x.mode===mode&&x.pattern===pattern&&x.order===order),keys=new Set(group.flatMap(x=>Object.keys(x.counts[stage]??{})));
 for(const key of keys){const visits=group.map(x=>x.counts[stage]?.[key]??0);growth.push({mode,pattern,order,stage,key,visits,pass:visits.slice(1).every((v,i)=>v<3*visits[i]+16)});}
}
const bad=growth.filter(x=>!x.pass),noReader=growth.filter(x=>x.pattern==='none');loaded('managed point work after collection');
console.log(JSON.stringify({checkout,points:{
 'managed-point-order-and-aliases':{area:'ordering and repair',expected:'all 36 histories retain old A/B tags and repeated-child identities despite independent alias writes',actual:JSON.stringify({cases:rows.length,failures:rows.filter(x=>!x.final||!x.aliases)}),pass:rows.length===36&&rows.every(x=>x.final&&x.aliases)},
 'managed-point-reentry-progress':{area:'progress',expected:'front points are ready before and after collection; ambiguous rear points remain pending until targets arrive',actual:JSON.stringify({cases:rows.length,failures:rows.filter(x=>!x.frontReady||!x.rearPending||!x.reentry)}),pass:rows.length===36&&rows.every(x=>x.frontReady&&x.rearPending&&x.reentry)},
 'managed-point-phased-work':{area:'work',expected:'point links, interval selectors and graph/read traversal each grow less than 3x plus16 per doubled fixed-output history in each phase',actual:JSON.stringify({series:growth.length,failures:bad}),pass:!bad.length},
 'managed-no-reader-opposite':{area:'work',expected:'nonzero graph issuance and bounded zero historical-reader control including collection/re-entry',actual:JSON.stringify(noReader),pass:noReader.some(x=>x.stage==='issue'&&x.key==='graph-retain'&&x.visits[0]>0)&&noReader.every(x=>x.pass)},
 'managed-work-phase-receipt':{area:'work',expected:'36 separate issue/drop/reentry/settle/read/release recordings',actual:JSON.stringify(rows),pass:rows.length===36}
}}));
