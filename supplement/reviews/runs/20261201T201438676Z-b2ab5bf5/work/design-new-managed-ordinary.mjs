import path from 'node:path';
import { pathToFileURL } from 'node:url';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),cases=[];
function setup(mode,delivery,mutate){
 const ctx={execution:new r.Execution(),errorContext:'ordinary managed copy points'},wrap=v=>new r.Chain(v,ctx,mode);
 const childA={tag:'A-old'},childB={tag:'B-old'},aliasA=wrap(childA),aliasB=wrap(childB);
 let current=wrap(r.import([childA,childB,'C','D'],ctx));const controls=[],fronts=[],rears=[];
 let frontReady=true,rearTiming=true;
 for(let i=0;i<8;i++){
  const control=delivery==='native'?Promise.withResolvers():delivery==='ordered'?new OrderedThenable():undefined;
  const input=delivery==='native'?control.promise:delivery==='ordered'?control:delivery==='sync'?ready(2):2;
  if(control)controls.push(control);
  const value=r.run(current,[],'copyWithin',[input,0,2],ctx,mutate?{mutationScopeDepth:0}:{});
  if(!mutate){const old=current;current=wrap(value);r.assignPath(old,[],null,ctx);}
  const front=wrap(r.lookupPath(current,[0],ctx)),rearValue=r.lookupPath(current,[3],ctx),rear=wrap(rearValue);
  fronts.push(front);rears.push(rear);frontReady&&=r.lookupPath(front,['tag'],ctx)==='A-old';
  rearTiming&&=(delivery==='native'||delivery==='ordered')?rearValue instanceof Promise:!(rearValue instanceof Promise);
 }
 r.assignPath(current,[],null,ctx);
 r.assignPath(aliasA,['tag'],'A-later',ctx);r.assignPath(aliasB,['tag'],'B-later',ctx);
 const aliases=r.lookupPath(aliasA,['tag'],ctx)==='A-later'&&r.lookupPath(aliasB,['tag'],ctx)==='B-later';
 r.assignPath(aliasA,[],null,ctx);r.assignPath(aliasB,[],null,ctx);
 return {mode,delivery,mutate,ctx,controls,fronts,rears,frontReady,rearTiming,aliases,weak:[new WeakRef(childA),new WeakRef(childB)]};
}
for(const mode of [1,2])for(const delivery of ['ready','sync','native','ordered'])for(const mutate of [false,true])cases.push(setup(mode,delivery,mutate));
for(let i=0;i<8;i++){await tick();global.gc();}
const held=cases.map(c=>({mode:c.mode,delivery:c.delivery,mutate:c.mutate,retained:c.weak.every(w=>Boolean(w.deref()))}));
for(const c of cases)for(const p of c.controls.toReversed())p.resolve(2);
await tick();await tick();
const values=[];
for(const c of cases){
 const frontTags=await Promise.all(c.fronts.map(h=>r.lookupPath(h,['tag'],c.ctx))),rearTags=await Promise.all(c.rears.map(h=>r.lookupPath(h,['tag'],c.ctx)));
 values.push({mode:c.mode,delivery:c.delivery,mutate:c.mutate,frontTags,rearTags,pass:frontTags.every(t=>t==='A-old')&&rearTags.every(t=>t==='B-old')&&c.aliases});
 for(const h of [...c.fronts,...c.rears])r.assignPath(h,[],null,c.ctx);
}
for(let i=0;i<12;i++){await tick();global.gc();}
const retired=cases.map(c=>({mode:c.mode,delivery:c.delivery,mutate:c.mutate,alive:c.weak.map(w=>Boolean(w.deref()))}));
console.log(JSON.stringify({checkout,points:{
 'ordinary-copy-points-keep-old-values':{area:'ordering and repair',expected:'16 eight-copy programs preserve all128 front and128 rear old child tags after source release and alias writes',actual:JSON.stringify({cases:values.length,failures:values.filter(x=>!x.pass)}),pass:values.length===16&&values.every(x=>x.pass)},
 'ordinary-copy-required-point-timing':{area:'progress',expected:'front is synchronous in every delivery form; rear waits exactly for native/ordered control delivery',actual:JSON.stringify(cases.map(c=>({mode:c.mode,delivery:c.delivery,mutate:c.mutate,frontReady:c.frontReady,rearTiming:c.rearTiming}))),pass:cases.every(c=>c.frontReady&&c.rearTiming)},
 'ordinary-copy-live-point-opposite':{area:'ownership',expected:'front and rear holders protect both possible child graphs after full source and alias owners retire',actual:JSON.stringify(held),pass:held.every(x=>x.retained)},
 'ordinary-copy-point-last-use':{area:'ownership',expected:'both original child graphs collect once all point holders retire after target settlement',actual:JSON.stringify(retired),pass:retired.every(x=>x.alive.every(v=>!v))}
}}));
