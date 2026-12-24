import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js')));
const {ready,OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')));
const tick=()=>new Promise(setImmediate), points={}, failures=[], rows=[];
const watch=v=>{const s={state:'pending'};if(v?.then)v.then(value=>Object.assign(s,{state:'fulfilled',value}),error=>Object.assign(s,{state:'rejected',value:error}));else Object.assign(s,{state:'fulfilled',value:v});return s;};
const state=(s,E)=>s.state==='pending'?'pending':r.isPoisonError(s.value)?s.value===E?'E':'other-Error':s.state==='rejected'?{rejected:String(s.value)}:s.value;
function graph(v,E,seen=new Map()) {if(v===E)return 'E';if(r.isPoisonError(v))return {error:v.kind,causes:(v.errors??[]).map(x=>x===E?'E':x.kind)};if(!v||typeof v!=='object')return v;if(seen.has(v))return {ref:seen.get(v)};const id=seen.size;seen.set(v,id);return Array.isArray(v)?{id,array:Array.from({length:v.length},(_,i)=>i in v?graph(v[i],E,seen):'<hole>')}:{id,record:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,graph(x,E,seen)]))};}
async function program(spec){
 const {mode,depth,before,failed,delivery,observer}=spec,ctx={execution:new r.Execution(),errorContext:'finite cyclic prefix'};
 const E=r.validationError('late discovery',ctx,r.ERROR_KIND.OperationInputFailed),gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const pending=delivery==='native'||delivery==='ordered',value=failed?E:[];
 const input=delivery==='ready'?value:delivery==='sync'?ready(value):gate.promise??gate;
 const a=['A'];if(before)a.push(input,a);else a.push(a,input);
 const source=new r.Chain(r.import([a],ctx),ctx,mode),saved=r.capturePath(source,[],ctx),alias=r.capturePath(source,[0],ctx);
 const out=new r.Chain(r.run(source,[],'flat',[depth],ctx,{}),ctx,mode),effects=[];
 const host=new r.ContextChain({log:r.externalState({note(x){effects.push(x);return x}})},ctx,{log:{}});
 const observed=[],cursors=[];
 function observe(){
  let answer;
  if(observer==='crop'||observer==='search'||observer==='cursor'){
   const crop=new r.Chain(r.run(out,[],'slice',[1,2],ctx,{}),ctx,mode);
   if(observer==='crop')answer=r.export(crop,[],ctx);
   else if(observer==='search')answer=r.run(crop,[],'includes',['A'],ctx,{});
   else {
    let cursor;cursor=r.iterate(crop,[],ctx,{bindingMode:(mode+1)%3,...(mode===2?{windowEnd:1,onSkip(_start,end){cursor.setWindow(end,end+1)}}:{})});
    const next=cursor.next();answer=next.then(s=>s.done?'done':r.lookupPath(s.value,[],ctx),error=>error);
    cursors.push({cursor,close:watch(cursor.return()),closedNext:watch(cursor.next())});
   }
  } else answer=r.lookupPath(out,[1],ctx);
  const received=watch(answer);observed.push(received);
  if(observer==='effect')observed.push(watch(r.run(host,['log'],'note',[answer],ctx,{mutationScopeDepth:1})));
 }
 if(observer!=='fresh')observe();await tick();if(observer==='fresh'||observer==='paired')observe();await tick();
 const during=observed.map(s=>state(s,E)),duringEffects=[...effects];
 // A later write through a separate captured owner must not change old flat output.
 r.assignPath(alias,[0],'later',ctx);r.assignPath(source,[],['replaced'],ctx);
 if(pending)gate.resolve(value);
 for(let n=0;n<4;n++)await tick();
 const after=observed.map(s=>state(s,E)),full=watch(r.export(out,[],ctx)),errors=watch(r.getErrors(out,[],ctx));await tick();
 const historical=watch(r.export(saved,[],ctx));await tick();
 const nativeA=['A'];if(before)nativeA.push([],nativeA);else nativeA.push(nativeA,[]);
 const expected=failed?'E':graph([nativeA].flat(depth),E),expectedHistory=failed?'E':graph([nativeA],E);
 const result={during,duringEffects,after,effects:[...effects],full:full.state==='pending'?'pending':graph(full.value,E),errors:state(errors,E),alias:r.lookupPath(alias,[0],ctx),live:r.lookupPath(source,[0],ctx),historical:historical.state==='pending'?'pending':graph(historical.value,E),closed:cursors.map(({close,closedNext})=>[state(close,E),state(closedNext,E)]),fatal:ctx.execution.fatalError!==null};
 result.nativeMatches=isDeepStrictEqual(result.full,expected)&&isDeepStrictEqual(result.historical,expectedHistory)&&result.errors===(failed?'E':null);
 for(const h of [source,saved,alias,out])r.assignPath(h,[],null,ctx);
 return result;
}
let comparisons=0,held=0,required=0;
for(const mode of [0,1,2])for(const depth of [3,4,8])for(const before of [false,true])for(const failed of [false,true])for(const observer of ['early','fresh','paired','crop','search','cursor','effect']){
 const spec={mode,depth,before,failed,observer},reference=await program({...spec,delivery:'ready'});
 for(const delivery of ['sync','native','ordered']){
  const current=await program({...spec,delivery});comparisons++;const key={...spec,delivery};
  const final=x=>{const {during,duringEffects,...v}=x;return v};
  if(!isDeepStrictEqual(final(current),final(reference)))failures.push({stage:'final',...key,expected:final(reference),actual:final(current)});
  if(delivery!=='sync'){
   if(mode!==0&&!before){required++;const answer=observer==='crop'?['A']:observer==='search'?true:'A',expected=current.during.map(()=>answer);
    if(!isDeepStrictEqual(current.during,expected)||observer==='effect'&&!isDeepStrictEqual(current.duringEffects,['A']))failures.push({stage:'prefix',...key,expected,actual:current.during,effects:current.duringEffects});
   }else if(observer!=='cursor'||mode!==2){held++;if(!current.during.every(x=>x==='pending')||current.duringEffects.length)failures.push({stage:'opposite',...key,expected:'pending, no effect',actual:current.during,effects:current.duringEffects});}
  }
  if(current.alias!=='later'||current.live!=='replaced'||!current.nativeMatches)failures.push({stage:'cow',...key,actual:current});
  if(!current.closed.every(([a,b])=>a?.done===true&&b?.done===true))failures.push({stage:'close',...key,actual:current.closed});
  if(current.fatal)failures.push({stage:'fatal',...key});
  rows.push({key,during:current.during,after:current.after,effects:current.effects});
 }
}
for(const [name,area,stages,expected]of[
 ['finite-cycle-prefix','progress',['prefix'],'A proved repeated prefix and its one-slot crop/search/cursor/native consumer complete before the later discovery input'],
 ['finite-cycle-required-wait','progress',['opposite'],'Complete validity and a discovery input before the requested prefix retain their required waits'],
 ['finite-cycle-final-equivalence','ordering and repair',['final','fatal'],'Ready/sync/native/ordered executions preserve exact causes, callback effects and final historical values'],
 ['finite-cycle-cow','representation and identity',['cow'],'Later source replacement and independent alias mutation preserve the captured cyclic value'],
 ['finite-cycle-issued-close','method and cursor surface',['close'],'Early return and post-close next finish, while an issued item retains its earlier value']]){
 const bad=failures.filter(f=>stages.includes(f.stage));points[name]={area,expected,actual:JSON.stringify({comparisons,required,held,failures:bad.length,samples:bad.slice(0,12)}),pass:bad.length===0};
}
console.log(JSON.stringify({checkout,points}));
