import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual}from'node:util';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),{ready,OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js'))),tick=()=>new Promise(setImmediate),bad=[],stats={programs:0,invalidEarly:0,healthyWait:0};
const watch=v=>{const s={value:'pending'};if(v?.then)v.then(x=>s.value=x,e=>s.value={rejected:e});else s.value=v;return s;};
function norm(v,E,seen=new Map()){if(v===E)return'E';if(r.isPoisonError(v))return{error:v.kind,causes:v.errors?.map(x=>norm(x,E)).sort()};if(v===undefined)return'undefined';if(!v||typeof v!=='object')return v;if(seen.has(v))return{ref:seen.get(v)};const id=seen.size;seen.set(v,id);return Array.isArray(v)?{id,array:Array.from({length:v.length},(_,i)=>i in v?norm(v[i],E,seen):'hole')}:{id,record:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,norm(x,E,seen)]))};}
async function program(s){
 const{mode,receive,history,variant,aliased,invalid,delivery,order}=s,ctx={execution:new r.Execution(),errorContext:'sparse history'},E=r.validationError('unused nested snapshot',ctx,r.ERROR_KIND.OperationInputFailed),data=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),cmp=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),pending=delivery==='native'||delivery==='ordered';
 const dataInput=delivery==='ready'?7:delivery==='sync'?ready(7):data.promise??data,logs=[];
 const comparator=(a,b)=>{logs.push({same:a===b,tags:[a.tag,b.tag],nested:[a.nested,b.nested],before:['touch'in a,'touch'in b]});a.touch='private';return a.key-b.key;};
 const cmpValue=invalid?E:comparator,cmpInput=delivery==='ready'?cmpValue:delivery==='sync'?ready(cmpValue):cmp.promise??cmp;
 const left=new r.Chain(r.import({key:2,tag:'old',nested:dataInput},ctx),ctx,mode),right=aliased?left:new r.Chain(r.import({key:2,tag:'old',nested:dataInput},ctx),ctx,mode),l=r.lookupPath(left,[],ctx),rr=r.lookupPath(right,[],ctx),holders=[];
 const W=v=>{const c=new r.Chain(v,ctx,mode);holders.push(c);return c;},call=(c,m,a,mut=false)=>r.run(c,[],m,a,ctx,mut?{mutationScopeDepth:0}:{});let source;
 if(history==='literal')source=W([l,rr,undefined,,]);
 else if(history==='fill'){source=W([l,null,undefined,,]);call(source,'fill',[rr,1,2],true);}
 else if(history==='copy'){source=W([l,rr,undefined,,]);call(source,'copyWithin',[1,1,2],true);call(source,'copyWithin',[3,2,3],true);r.deletePath(source,[3],ctx);}
 else if(history==='concat')source=W(call(W([l]),'concat',[[rr,undefined],new Array(1)]));
 else if(history==='reverse')source=W(call(W([,undefined,rr,l]),'reverse',[]));
 else source=W(call(W(['front',l,rr,undefined,,'rear']),'slice',[1,5]));
 const before=r.capturePath(source,[],ctx),direct=call(source,variant==='dense'?'toSorted':'sort',[cmpInput],variant==='mutate'),out=new r.Chain(direct,ctx,receive),first=watch(r.lookupPath(out,[0,'tag'],ctx)),exact=watch(r.getErrors(out,[],ctx));
 const cursor=r.iterate(out,[],ctx,{bindingMode:(receive+1)%3,...(receive===2?{windowEnd:1,onSkip(_a,b){cursor.setWindow(b,b+1)}}:{})}),step=watch(cursor.next().then(x=>x.done?'done':r.export(x.value,[],ctx),e=>e)),closed=await cursor.return();
 // Later writers on this same delivered signal run after kernel subscribers.
 const change=()=>{r.assignPath(left,['tag'],'later',ctx);if(right!==left)r.assignPath(right,['tag'],'later',ctx);};
 if(pending){(data.promise??data).then(change);for(const k of order){if(k==='data')data.resolve(7);else cmp.resolve(cmpValue);await tick();await tick();if(k==='cmp'&&order[0]==='cmp'){
   if(invalid){stats.invalidEarly++;if(first.value!==E||exact.value!==E)bad.push({stage:'progress',...s,expected:'exact comparator Error without nested data',actual:[norm(first.value,E),norm(exact.value,E)]});}
   else{stats.healthyWait++;if(first.value!=='pending'||logs.length)bad.push({stage:'opposite',...s,expected:'healthy comparator export waits for nested data',actual:[norm(first.value,E),logs]});}
  }}}else change();await tick();await tick();
 const full=await r.export(out,[],ctx),finalErrors=await r.getErrors(out,[],ctx),historic=await r.export(before,[],ctx),afterClose=await cursor.next();
 if(variant==='mutate')r.repairPath(source,[],ctx);const restored=await r.export(source,[],ctx);
 const nativeChild={key:2,tag:'old',nested:7},nativeRight=aliased?nativeChild:{...nativeChild},expectedSource=[nativeChild,nativeRight,undefined,,],expectedOutput=variant==='dense'?expectedSource.toSorted((a,b)=>a.key-b.key):expectedSource.slice().sort((a,b)=>a.key-b.key);
 if(!isDeepStrictEqual(norm(historic,E),norm(expectedSource,E))||!isDeepStrictEqual(norm(restored,E),norm(expectedSource,E))||!isDeepStrictEqual(norm(full,E),invalid?'E':norm(expectedOutput,E)))bad.push({stage:'native',...s,expected:norm(expectedOutput,E),actual:norm(full,E),historic:norm(historic,E),restored:norm(restored,E)});
 if(invalid?logs.length!==0:logs.length!==1||logs[0].same!==aliased||logs[0].tags.some(t=>t!=='old')||logs[0].nested.some(n=>n!==7)||logs[0].before.some(Boolean))bad.push({stage:'snapshot',...s,logs});
 const rootSame=invalid?null:await r.run(W([r.lookupPath(before,[],ctx)]),[],'includes',[r.lookupPath(out,[],ctx)],ctx,{});
 if(!invalid&&rootSame!==false)bad.push({stage:'identity',...s,actual:rootSame});
 if(closed.done!==true||afterClose.done!==true)bad.push({stage:'cursor',...s});
 const result={full:norm(full,E),errors:norm(finalErrors,E),historic:norm(historic,E),restored:norm(restored,E),first:norm(first.value,E),step:norm(step.value,E),logs,rootSame,closed,afterClose,alias:r.lookupPath(left,['tag'],ctx)};
 for(const h of new Set([...holders,before,out,left,right]))r.assignPath(h,[],null,ctx);stats.programs++;return result;
}
for(const mode of[0,1,2])for(const receive of[mode,(mode+1)%3])for(const history of['literal','fill','copy','concat','reverse','slice'])for(const variant of['observe','mutate','dense'])for(const aliased of[false,true])for(const invalid of[false,true]){
 const s={mode,receive,history,variant,aliased,invalid},reference=await program({...s,delivery:'ready',order:['cmp','data']});
 for(const delivery of['sync','native','ordered'])for(const order of delivery==='sync'?[['cmp','data']]:[['cmp','data'],['data','cmp']]){const current=await program({...s,delivery,order});if(!isDeepStrictEqual(current,reference))bad.push({stage:'equivalence',...s,delivery,order,expected:reference,actual:current});}
}
const points={};for(const[name,area,stages,expected]of[
 ['failed-sort-skips-nested-export','progress',['progress'],'Required invalid comparator failure does not wait for callback-only nested data'],
 ['healthy-sort-export-opposite','progress',['opposite'],'A selected healthy comparator waits for its canonical complete argument snapshot'],
 ['sort-history-equivalence','ordering and repair',['equivalence'],'Six equivalent sparse histories preserve captured values, exact errors, repair and FIFO alias isolation in every delivery'],
 ['sort-native-alias-partition','representation and identity',['native','snapshot','identity'],'Native sparse/dense layouts, logical root generations and detached comparator alias grouping agree across histories'],
 ['sort-history-cursor-handoff','method and cursor surface',['cursor'],'Mixed-mode cursor early return preserves issued old items or exact failures and closes later pulls']]){const failures=bad.filter(x=>stages.includes(x.stage));points[name]={area,expected,actual:JSON.stringify({...stats,failures:failures.length,samples:failures.slice(0,7)}),pass:!failures.length};}console.log(JSON.stringify({checkout,points}));
