import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=process.argv[2];
const r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href);
const {OrderedThenable,ready}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')).href);
const tick=()=>new Promise(setImmediate),points={},cases=[];
if(!global.gc)throw new Error('Use the evidence runner with --expose-gc');
function setup(mode,method,history,delivery,hit) {
 const ctx={execution:new r.Execution(),errorContext:'search last access'};
 const wrap=v=>new r.Chain(v,ctx,mode),clear=a=>r.assignPath(a,[],null,ctx);
 const child={tag:'old'},alias=wrap(child),gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const final=hit?'X':'Z',pending=delivery==='ready'?final:delivery==='sync'?ready(final):gate.promise??gate;
 const values=method==='lastIndexOf'?[pending,child]:[child,pending];
 const source=wrap(r.import(values,ctx)),saved=history?wrap(r.lookupPath(source,[],ctx)):null;
 const result=r.run(source,[],method,['X'],ctx,{});
 const state={kind:'pending'};
 if(result instanceof Promise)result.then(value=>Object.assign(state,{kind:'ready',value}),error=>Object.assign(state,{kind:'reject',error}));
 else Object.assign(state,{kind:'ready',value:result});
 clear(source);r.assignPath(alias,['tag'],'later',ctx);clear(alias);
 return {ctx,mode,method,history,delivery,hit,gate,saved,result,state,child:new WeakRef(child)};
}
for(const mode of [r.CHAIN_MODE.Complete,r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
for(const method of ['includes','indexOf','lastIndexOf'])for(const history of [false,true])
for(const delivery of ['ready','sync','native','ordered'])for(const hit of [false,true])cases.push(setup(mode,method,history,delivery,hit));
for(let i=0;i<16;i++){await tick();global.gc()}
const observations=cases.map(c=>({mode:c.mode,method:c.method,history:c.history,delivery:c.delivery,hit:c.hit,retained:!!c.child.deref(),state:c.state.kind}));
const excluded=observations.filter(c=>!c.history),kept=observations.filter(c=>c.history),pending=observations.filter(c=>['native','ordered'].includes(c.delivery));
points['search-frontier-releases-mismatches']={area:'ownership',expected:'all already-compared children without a historical holder collect before final comparison',actual:{cases:excluded.length,failures:excluded.filter(c=>c.retained)},pass:excluded.every(c=>!c.retained)};
points['search-history-retains-old-child']={area:'ownership',expected:'every historical source retains its child',actual:{cases:kept.length,failures:kept.filter(c=>!c.retained)},pass:kept.every(c=>c.retained)};
points['search-final-candidate-waits']={area:'progress',expected:'every native/ordered query waits for its unresolved candidate',actual:{cases:pending.length,failures:pending.filter(c=>c.state!=='pending')},pass:pending.every(c=>c.state==='pending')};
let values=true,old=true;
for(const c of cases){
 c.gate.resolve(c.hit?'X':'Z');
 const actual=await c.result,expected=c.method==='includes'?c.hit:c.hit?(c.method==='lastIndexOf'?0:1):-1;
 values&&=actual===expected;
 if(c.saved)old&&=await r.lookupPath(c.saved,[c.method==='lastIndexOf'?1:0,'tag'],c.ctx)==='old';
}
points['search-values-and-historical-alias']={area:'ordering and repair',expected:'all final answers match issuance order and historical child tags remain old',actual:{cases:cases.length,values,old},pass:values&&old};
for(const point of Object.values(points))point.actual=JSON.stringify(point.actual);
console.log(JSON.stringify({checkout,points}));
