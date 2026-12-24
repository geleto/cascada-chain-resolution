import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual}from'node:util';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),{ready,OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')));
const tick=()=>new Promise(setImmediate),bad=[],counts={programs:0,holeProgress:0,presentWait:0};
const watch=v=>{const s={value:'pending'};if(v?.then)v.then(value=>s.value=value,error=>s.value={rejected:error});else s.value=v;return s;};
function norm(v,E,seen=new Map()){if(v===E)return 'E';if(r.isPoisonError(v))return {error:v.kind,causes:v.errors?.map(x=>x===E?'E':x.kind)};if(v===undefined)return 'undefined';if(!v||typeof v!=='object')return v;if(seen.has(v))return {ref:seen.get(v)};const id=seen.size;seen.set(v,id);return Array.isArray(v)?{id,array:Array.from({length:v.length},(_,i)=>i in v?norm(v[i],E,seen):'hole')}:{id,record:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,norm(x,E,seen)]))};}
async function program(s){
 const {mode,depth,shared,present,end,order,observer,delivery}=s,ctx={execution:new r.Execution(),errorContext:'sparse depth'},E=r.validationError('own cause',ctx,r.ERROR_KIND.OperationInputFailed),gates={};
 const pending=delivery==='native'||delivery==='ordered',values={end,depth:depth+Number(shared),cause:E};
 for(const k of Object.keys(values))gates[k]=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const input=k=>delivery==='ready'?values[k]:delivery==='sync'?ready(values[k]):gates[k].promise??gates[k];
 const raw=[[{tag:'old'},'I'],,'Z'];if(present)raw[1]=undefined;
 const base=new r.Chain(r.import(raw,ctx),ctx,mode),prior=r.capturePath(base,[],ctx),alias=r.capturePath(base,[0,0],ctx);
 r.poisonPath(base,[1],input('cause'),ctx);r.run(base,[],'copyWithin',[0,1,input('end')],ctx,{mutationScopeDepth:0});
 const source=shared?new r.Chain([r.lookupPath(base,[],ctx),r.lookupPath(base,[],ctx)],ctx,mode):base;
 const out=new r.Chain(r.run(source,[],'flat',[input('depth')],ctx,{}),ctx,mode);let cursor;
 let answer;if(observer==='point')answer=r.lookupPath(out,[0],ctx);else if(observer==='boolean')answer=r.hasError(out,[],ctx);else{
  cursor=r.iterate(out,[],ctx,{bindingMode:(mode+1)%3,...(mode===2?{windowEnd:1,onSkip(_first,end){cursor.setWindow(end,end+1)}}:{})});
  answer=cursor.next().then(x=>x.done?'done':r.export(x.value,[],ctx),e=>e);cursor.return();
 }
 const observed=watch(answer),phases=[];await tick();
 if(pending){const settled=new Set();for(const k of order){gates[k].resolve(values[k]);settled.add(k);await tick();await tick();
  if(settled.has('end')&&settled.has('depth')&&!settled.has('cause')){
   const actual=norm(observed.value,E),want=observer==='boolean'?false:end===2?'Z':observer==='point'?norm(depth?{tag:'old'}:[{tag:'old'},'I'],E):norm(depth?{tag:'old'}:[{tag:'old'},'I'],E);
   if(!present){counts.holeProgress++;if(!isDeepStrictEqual(actual,want))bad.push({stage:'holes',...s,expected:want,actual});}
   if(present&&observer==='point'&&end===2){counts.presentWait++;if(actual!=='pending')bad.push({stage:'opposite',...s,expected:'pending cause or discovery',actual});}
  }phases.push({k,value:norm(observed.value,E)});
 }}
 await tick();const final=norm(observed.value,E),full=norm(await r.export(out,[],ctx),E),errors=norm(await r.getErrors(out,[],ctx),E);
 r.repairPath(base,[0],ctx);r.repairPath(base,[1],ctx);r.assignPath(alias,['tag'],'later',ctx);
 const repaired=norm(await r.export(base,[],ctx),E),history=norm(await r.export(prior,[],ctx),E),captured=norm(await r.getErrors(out,[],ctx),E);
 const native=raw.map(x=>x);native.copyWithin(0,1,end);
 // raw imported storage is unchanged; detached export must retain old alias data.
 const expectedRepaired=norm(native,E),expectedOld=norm(raw,E);
 const effects=[];const host=new r.ContextChain({log:r.externalState({note(v){effects.push(v);return v}})},ctx,{log:{}});
 const nativeResult=norm(await r.run(host,['log'],'note',[r.run(out,[],'slice',[0,1],ctx,{})],ctx,{mutationScopeDepth:1}),E);
 const result={final,full,errors,repaired,history,captured,nativeResult,effects:norm(effects,E),alias:r.lookupPath(alias,['tag'],ctx),closed:cursor?await cursor.next():null};
 if(!isDeepStrictEqual(repaired,expectedRepaired)||!isDeepStrictEqual(history,expectedOld))bad.push({stage:'native',...s,expected:{expectedRepaired,expectedOld},actual:{repaired,history}});
 for(const h of new Set([base,source,out,prior,alias]))r.assignPath(h,[],null,ctx);
 counts.programs++;return result;
}
for(const mode of [0,1,2])for(const depth of [0,1])for(const shared of [false,true])for(const present of [false,true])for(const end of [1,2])for(const observer of ['point','boolean','cursor']){
 const s={mode,depth,shared,present,end,observer},reference=await program({...s,delivery:'ready',order:['end','depth','cause']});
 for(const delivery of ['sync','native','ordered'])for(const order of delivery==='sync'?[['end','depth','cause']]:[['end','depth','cause'],['depth','end','cause'],['cause','end','depth']]){
  const result=await program({...s,delivery,order});if(!isDeepStrictEqual(result,reference))bad.push({stage:'equivalence',...s,delivery,order,expected:reference,actual:result});
 }
}
const points={};for(const [name,area,stages,expected]of[
 ['sparse-selected-hole-progress','progress',['holes'],'After end and depth select holes, flat omits their unresolved status and releases the first surviving item or false Boolean'],
 ['sparse-present-status-opposite','progress',['opposite'],'Present undefined with a pending own cause remains obstructed'],
 ['sparse-depth-order-repair','ordering and repair',['equivalence'],'Every delivery order matches ready execution for final values, exact causes, repairs, captured status, native effects and cursor close'],
 ['sparse-native-presence-cow','representation and identity',['native'],'Repaired sources and historical sparse captures match native copyWithin and preserve old managed child values']]){const failures=bad.filter(f=>stages.includes(f.stage));points[name]={area,expected,actual:JSON.stringify({...counts,failures:failures.length,samples:failures.slice(0,8)}),pass:!failures.length};}
console.log(JSON.stringify({checkout,points}));
