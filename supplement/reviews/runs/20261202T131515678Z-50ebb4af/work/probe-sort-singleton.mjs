import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual}from'node:util';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),{ready,OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js'))),tick=()=>new Promise(setImmediate),bad=[],rows=[];
const watch=v=>{const s={state:'pending'};if(v?.then)v.then(value=>Object.assign(s,{state:'fulfilled',value}),error=>Object.assign(s,{state:'rejected',value:error}));else Object.assign(s,{state:'fulfilled',value:v});return s;};
function norm(v,E){if(v===E)return'E';if(r.isPoisonError(v))return{error:v.kind};if(v===undefined)return'undefined';if(Array.isArray(v))return Array.from({length:v.length},(_,i)=>i in v?norm(v[i],E):'hole');return v;}
for(const mode of[0,1,2])for(const variant of['observe','mutate','dense'])for(const delivery of['ready','sync','native','ordered'])for(const two of[false,true])for(const failed of[false,true]){
 const spec={mode,variant,delivery,two,failed},ctx={execution:new r.Execution(),errorContext:'singleton path'},E=r.validationError('root failure',ctx,r.ERROR_KIND.OperationInputFailed),gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),cmp=Promise.withResolvers();
 const pending=delivery==='native'||delivery==='ordered',value=failed?E:3,input=delivery==='ready'?value:delivery==='sync'?ready(value):gate.promise??gate,source=new r.Chain(r.import([input,two?1:undefined,,],ctx),ctx,mode),prior=r.capturePath(source,[],ctx);
 const out=new r.Chain(r.run(source,[],variant==='dense'?'toSorted':'sort',[cmp.promise],ctx,variant==='mutate'?{mutationScopeDepth:0}:{}),ctx,mode);
 const cursor=r.iterate(out,[],ctx,{bindingMode:(mode+1)%3,...(mode===2?{windowEnd:1,onSkip(_a,b){cursor.setWindow(b,b+1)}}:{})}),step=watch(cursor.next()),closed=watch(cursor.return()),afterClose=watch(cursor.next());
 const suffix=watch(r.lookupPath(out,[1],ctx));await tick();await tick();
 if(!two){if(step.state!=='fulfilled'||step.value.done||suffix.value!==undefined)bad.push({stage:'progress',...spec,expected:'issued item binding and undefined suffix available',actual:{step:step.state,suffix:suffix.state}});}
 else if(step.state!=='pending'||suffix.state!=='pending')bad.push({stage:'opposite',...spec,expected:'two-root sort waits for comparator and root demand',actual:{step:step.state,suffix:suffix.state}});
 if(closed.value?.done!==true||afterClose.value?.done!==true)bad.push({stage:'close',...spec});
 if(pending)gate.resolve(value);cmp.resolve((a,b)=>a-b);await tick();await tick();
 const full=norm(await r.export(out,[],ctx),E),old=norm(await r.export(prior,[],ctx),E),expected=failed?'E':variant==='dense'?(two?[1,3,undefined]:[3,undefined,undefined]):(two?[1,3,,]:[3,undefined,,]);
 if(!isDeepStrictEqual(full,norm(expected,E))||!isDeepStrictEqual(old,failed?'E':[3,two?1:'undefined','hole']))bad.push({stage:'values',...spec,expected:norm(expected,E),actual:full,old});
 if(step.state==='fulfilled'&&!step.value.done)r.assignPath(step.value.value,[],null,ctx);
 for(const h of[source,prior,out])r.assignPath(h,[],null,ctx);rows.push(spec);
}
const points={};for(const[name,area,stages,expected]of[
 ['singleton-pending-transfer','progress',['progress'],'One possible sortable record transfers its pending payload and ready undefined suffix without resolving the unused comparator'],
 ['two-record-wait-opposite','progress',['opposite'],'Two possible sortable records preserve the required comparison and publication wait'],
 ['singleton-final-values','ordering and repair',['values'],'Final sparse/dense values and historical input match the native singleton/two-item permutation'],
 ['singleton-issued-close','method and cursor surface',['close'],'Return and post-close next complete while the issued step retains its selected binding']]){const failures=bad.filter(x=>stages.includes(x.stage));points[name]={area,expected,actual:JSON.stringify({programs:rows.length,failures:failures.length,samples:failures.slice(0,12)}),pass:!failures.length};}
console.log(JSON.stringify({checkout,points}));
