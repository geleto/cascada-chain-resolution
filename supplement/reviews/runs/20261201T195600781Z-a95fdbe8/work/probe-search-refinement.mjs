import path from 'node:path';
import { pathToFileURL } from 'node:url';
const checkout=process.argv[2], r=await import(pathToFileURL(path.join(checkout,'src/index.js')));
const {ready,OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const watch=value=>{const s={value:'pending'}; if(value&&typeof value.then==='function')value.then(v=>s.value=v,e=>s.value={reject:String(e)});else s.value=value;return s;};
const failures=[], rows=[];
const label=v=>r.isPoisonError(v)?'Error':v;
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
for(const side of ['prefix','suffix'])
for(const representation of ['direct','slice','reverse-twice'])
for(const delivery of ['ready','sync','native','ordered'])
for(const reader of ['early','fresh','both'])
for(const opposite of [false,true])
for(const outcome of ['success','failure'])
for(const needle of ['M','Z',undefined]) {
  const ctx={execution:new r.Execution(),errorContext:{}}, edit=Promise.withResolvers();
  const gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
  const cause=r.validationError('held fill bound',ctx,r.ERROR_KIND.OperationInputFailed);
  let source=new r.Chain(r.import([undefined,,'M','M',,undefined],ctx),ctx,mode);
  const args=side==='prefix'?['F',edit.promise,2]:['F',4,edit.promise];
  const next=new r.Chain(r.run(source,[],'fill',args,ctx,{}),ctx,mode);r.assignPath(source,[],null,ctx);source=next;
  for(const transform of representation==='slice'?['slice']:representation==='reverse-twice'?['reverse','reverse']:[]) {
    const copy=new r.Chain(r.run(source,[],transform,[],ctx,{}),ctx,mode);r.assignPath(source,[],null,ctx);source=copy;
  }
  const method=side==='prefix'?'indexOf':'lastIndexOf';
  const bound=side==='prefix'?(opposite?0:2):(opposite?5:3);
  const input=delivery==='ready'?bound:delivery==='sync'?ready(bound):delivery==='ordered'?gate:gate.promise;
  const queries=[];
  if(reader!=='fresh')queries.push(watch(r.run(source,[],method,[needle,input],ctx,{})));
  if(delivery==='native'||delivery==='ordered')gate.resolve(bound);
  await tick();
  if(reader!=='early')queries.push(watch(r.run(source,[],method,[needle,bound],ctx,{})));
  await tick();
  const expected=opposite?'pending':needle==='Z'?-1:needle==='M'?(side==='prefix'?2:3):(side==='prefix'?5:0);
  const spec={mode,side,representation,delivery,reader,opposite,outcome,needle:needle===undefined?'undefined':needle};
  const observed=queries.map(s=>label(s.value));
  if(!observed.every(v=>Object.is(v,expected)))failures.push({stage:'refinement',...spec,expected,observed});
  const any=watch(r.run(source,[],'includes',['M'],ctx,{}));
  if(any.value!==true)failures.push({stage:'any-match',...spec,expected:true,observed:label(any.value)});
  if(outcome==='success')edit.resolve(side==='prefix'?0:6);else edit.reject(cause);
  await tick();
  const healthy=['F','F','M','M',,undefined];
  const healthySuffix=[undefined,,'M','M','F','F'];
  const wantFinal=opposite&&outcome==='failure'?'Error':(side==='prefix'?healthy:healthySuffix)[method](needle,bound);
  const settled=queries.map(s=>label(s.value));
  if(!settled.every(v=>Object.is(v,wantFinal)))failures.push({stage:'final',...spec,expected:wantFinal,observed:settled});
  rows.push({...spec,expected,observed,settled});
  r.assignPath(source,[],null,ctx);
}
const points={};
for(const [key,area,stages,description]of [
  ['early-and-fresh-refined-range','progress',['refinement'],'Early/fresh/both directional readers gain the excluded region at unchanged width; included uncertain prefix/suffix still waits'],
  ['any-match-opposite','progress',['any-match'],'An independent M match completes includes through every held interval'],
  ['refinement-final-order','ordering and repair',['final'],'Successful fill matches native search and failed included region reports its obstruction']]) {
  const bad=failures.filter(f=>stages.includes(f.stage));points[key]={area,expected:description,actual:JSON.stringify({cases:rows.length,failures:bad.slice(0,36),failureCount:bad.length}),pass:bad.length===0};
}
console.log(JSON.stringify({checkout,points}));
