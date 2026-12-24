import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual}from'node:util';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),{ready,OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')));
const tick=()=>new Promise(setImmediate),bad=[],stats={programs:0,progress:0,waits:0,repair:0};
const watch=v=>{const s={value:'pending'};if(v?.then)v.then(x=>s.value=x,e=>s.value={rejected:e});else s.value=v;return s;};
function norm(v,errors){if(errors.includes(v))return['Eflag','Ecmp'][errors.indexOf(v)];if(r.isPoisonError(v))return{error:v.kind,causes:v.errors?.map(x=>norm(x,errors)).sort()};if(v===undefined)return'undefined';if(Array.isArray(v))return Array.from({length:v.length},(_,i)=>i in v?norm(v[i],errors):'hole');if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,norm(x,errors)]));return v;}
async function program(s){
 const{mode,variant,end,flag,comparator,delivery,order,observer}=s,ctx={execution:new r.Execution(),errorContext:'sort demand'},Eflag=r.validationError('flag',ctx,r.ERROR_KIND.OperationInputFailed),Ecmp=r.validationError('comparator',ctx,r.ERROR_KIND.OperationInputFailed),errors=[Eflag,Ecmp],gates={};
 let calls=0;const fn=(a,b)=>{calls++;return a-b;},values={end,cause:Eflag,cmp:comparator==='invalid'?Ecmp:comparator==='default'?undefined:fn};
 for(const k of Object.keys(values))gates[k]=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const pending=delivery==='native'||delivery==='ordered',input=k=>delivery==='ready'?values[k]:delivery==='sync'?ready(values[k]):gates[k].promise??gates[k];
 const raw=[9,,1],base=new r.Chain(r.import(raw,ctx),ctx,mode),old=r.capturePath(base,[],ctx);if(flag)r.poisonPath(base,[1],input('cause'),ctx);
 r.run(base,[],'copyWithin',[2,1,input('end')],ctx,{mutationScopeDepth:0});
 const selected=r.capturePath(base,[],ctx),out=new r.Chain(r.run(base,[],variant==='dense'?'toSorted':'sort',[input('cmp')],ctx,variant==='mutate'?{mutationScopeDepth:0}:{}),ctx,mode);
 const holds=[],observed=[];function observe(){const h=r.capturePath(out,[],ctx,(mode+1)%3);holds.push(h);observed.push(watch(r.lookupPath(h,[0],ctx)));}
 if(observer!=='fresh')observe();await tick();if(observer==='fresh'||observer==='paired')observe();await tick();
 const settled=new Set();if(pending)for(const k of order){gates[k].resolve(values[k]);settled.add(k);await tick();await tick();if(settled.has('end')&&!settled.has('cmp')){
  if(end===2){stats.progress++;if(observed.some(x=>x.value!==9))bad.push({stage:'progress',...s,actual:observed.map(x=>norm(x.value,errors))});if(calls)bad.push({stage:'calls',...s,actual:calls});}
  else {stats.waits++;if(observed.some(x=>x.value!=='pending'))bad.push({stage:'wait',...s,actual:observed.map(x=>norm(x.value,errors))});}
 }}
 await tick();const item=observed.map(x=>norm(x.value,errors)),has=await r.hasError(out,[],ctx),exact=norm(await r.getErrors(out,[],ctx),errors),full=norm(await r.export(out,[],ctx),errors);
 const cursor=r.iterate(out,[],ctx,{bindingMode:(mode+2)%3,...(mode===2?{windowEnd:1,onSkip(_first,last){cursor.setWindow(last,last+1)}}:{})});
 const step=watch(cursor.next().then(x=>x.done?'done':r.export(x.value,[],ctx),e=>e));await cursor.return();await tick();const closed=await cursor.next();
 const expectedFailure=end===1&&comparator==='invalid';
 if(expectedFailure?exact!=='Ecmp':exact!==(flag?'Eflag':null))bad.push({stage:'causes',...s,actual:exact});
 if(comparator!=='function'||end===2){if(calls!==0)bad.push({stage:'calls',...s,actual:calls});}else if(!calls)bad.push({stage:'calls',...s,actual:calls});
 // Repair only current owner status; earlier direct/captured outputs stay historical.
 if(variant==='mutate')r.repairPath(base,[],ctx);for(const i of[0,1,2])r.repairPath(base,[i],ctx);
 const repaired=norm(await r.export(base,[],ctx),errors),historical=norm(await r.export(old,[],ctx),errors);
 const wanted=raw.slice();wanted.copyWithin(2,1,end);if(variant==='mutate'&&!expectedFailure)wanted.sort((a,b)=>comparator==='function'?a-b:String(a).localeCompare(String(b)));
 if(!isDeepStrictEqual(repaired,norm(wanted,errors))||!isDeepStrictEqual(historical,[9,'hole',1]))bad.push({stage:'native',...s,expected:norm(wanted,errors),actual:repaired,historical});else stats.repair++;
 const effects=[],host=new r.ContextChain({log:r.externalState({note(x){effects.push(x);return x}})},ctx,{log:{}});
 const effect=norm(await r.run(host,['log'],'note',[r.lookupPath(out,[0],ctx)],ctx,{mutationScopeDepth:1}),errors);
 const result={item,has,exact,full,step:norm(step.value,errors),closed,effects,effect,repaired,historical,calls};
 for(const h of[base,old,selected,out,...holds])r.assignPath(h,[],null,ctx);stats.programs++;return result;
}
for(const mode of[0,1,2])for(const variant of['observe','mutate','dense'])for(const end of[1,2])for(const flag of[false,true])for(const comparator of['invalid','default','function'])for(const observer of['early','fresh','paired']){
 const s={mode,variant,end,flag,comparator,observer},reference=await program({...s,delivery:'ready',order:['end','cmp','cause']});
 for(const delivery of['sync','native','ordered'])for(const order of delivery==='sync'?[['end','cmp','cause']]:[['end','cmp','cause'],['cmp','cause','end'],['cause','end','cmp']]){
  const actual=await program({...s,delivery,order});if(!isDeepStrictEqual(actual,reference))bad.push({stage:'equivalence',...s,delivery,order,expected:reference,actual});
 }
}
const points={};for(const[name,area,stages,expected]of[
 ['selected-singleton-progress','progress',['progress'],'Removing the second sortable occurrence releases the first item before a still-pending comparator'],
 ['two-occurrence-demand-opposite','progress',['wait'],'Two sortable occurrences retain comparator selection and whole-sort publication waits'],
 ['sort-demand-order-repair','ordering and repair',['equivalence','causes','calls'],'All deliveries preserve exact causes, comparator demand, native effects, repairs and captured cursor values'],
 ['sort-sparse-native-oracle','representation and identity',['native'],'Repaired receiver and historical sparse source match native copyWithin/sort and keep hole presence'],
 ['sort-mixed-mode-close','method and cursor surface',['equivalence'],'Cross-mode captures and cursor bindings preserve status, early close and post-close next']]){const failures=bad.filter(x=>stages.includes(x.stage));points[name]={area,expected,actual:JSON.stringify({...stats,failures:failures.length,samples:failures.slice(0,8)}),pass:!failures.length};}
console.log(JSON.stringify({checkout,points}));
