import path from 'node:path';import {pathToFileURL} from 'node:url';import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),obs=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
const methods=['slice','reverse','toReversed','with','toSpliced','copyWithin'],dense=m=>['toReversed','with','toSpliced'].includes(m);
async function trace(config,delivery,order){
 const {mode,receiver,method,view,flagged}=config,ctx={execution:new r.Execution(),errorContext:'hole representation handoff'},w=(v,m=mode)=>new r.Chain(v,ctx,m),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{}),clear=a=>r.assignPath(a,[],null,ctx),effects=[];
 const E=r.validationError('hole status',ctx,r.ERROR_KIND.OperationInputFailed),control=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),cause=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const input=(value,c)=>delivery==='ready'?value:delivery==='sync'?ready(value):c.promise??c;
 const initial=new Array(3);initial[1]={n:0};let source=w(r.import(initial,ctx));
 if(view){const prior=source;source=w(call(w([]),'concat',[r.lookupPath(prior,[],ctx)]));clear(prior)}
 const original=r.capturePath(source,[],ctx),alias=w(r.lookupPath(source,[1],ctx));
 if(flagged)r.poisonPath(source,[0],input(E,cause),ctx);
 const sourceFlagged=r.capturePath(source,[],ctx),bound=method==='with'?2:method==='copyWithin'?1:3;
 const args=method==='slice'?[0,input(bound,control)]:method==='with'?[input(bound,control),undefined]:method==='toSpliced'?[input(bound,control),0]:method==='copyWithin'?[2,0,input(bound,control)]:[];
 const copy=w(call(source,method,args),receiver),before=r.capturePath(copy,[],ctx),flagIndex=['reverse','toReversed'].includes(method)?2:0;
 const item=r.capturePath(copy,[flagIndex],ctx,receiver),itemStatus=obs(r.isPoisoned(item,[],ctx)),beforeErrors=obs(r.getErrors(before,[],ctx));
 const repairIndexes=method==='copyWithin'?[0,2]:[flagIndex];for(const index of repairIndexes)r.repairPath(copy,[index],ctx);
 r.repairPath(source,[0],ctx);r.repairPath(item,[],ctx);
 const restored=r.capturePath(copy,[],ctx),sourceRestored=r.capturePath(source,[],ctx);
 const host=new r.ContextChain({api:r.externalState({inspect(old,current,copied,child){
  const answer={sameRoot:old===current,oldChild:old[1]===current[1],copyChild:copied[1]===current[1],argumentChild:child===current[1],keys:[Object.keys(old),Object.keys(current),Object.keys(copied)],numbers:[old[1].n,current[1].n,copied[1].n,child.n]};effects.push(answer);copied[1].n=7;return answer;
 }})},ctx,{api:{}});
 const boundary=obs(r.run(host,['api'],'inspect',[r.lookupPath(original,[],ctx),r.lookupPath(sourceRestored,[],ctx),r.lookupPath(restored,[],ctx),r.lookupPath(alias,[],ctx)],ctx,{mutationScopeDepth:1}));
 r.assignPath(alias,['n'],9,ctx);r.assignPath(copy,[1,'n'],2,ctx);
 const outputs=[r.export(copy,[],ctx),r.export(source,[],ctx),r.export(original,[],ctx),r.export(alias,[],ctx),r.export(item,[],ctx),r.getErrors(sourceFlagged,[],ctx)].map(obs);
 await tick();const during={boundary:boundary.done,effects:effects.length,exact:beforeErrors.done,itemStatus:itemStatus.done?itemStatus.value:'pending'};
 if(order==='cause-first'){cause.resolve(E);await tick();control.resolve(bound)}else{control.resolve(bound);await tick();cause.resolve(E)}
 await tick();await tick();
 function norm(v){if(v===E)return'E';if(r.isPoisonError(v))return {error:v.kind,causes:v.errors?.map(norm)};if(v===undefined)return'undefined';if(Array.isArray(v))return{length:v.length,slots:Array.from({length:v.length},(_,i)=>i in v?norm(v[i]):'hole')};if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,norm(x)]));return v}
 const read=s=>!s.done?'pending':s.error?{rejected:norm(s.error)}:norm(s.value);
 const expectedCopy=new Array(3);expectedCopy[1]={n:2};if(dense(method)){expectedCopy[0]=undefined;expectedCopy[2]=undefined}
 const expectedSource=new Array(3);expectedSource[1]={n:0};
 const expectedEffects={sameRoot:!flagged,oldChild:true,copyChild:true,argumentChild:true,keys:[['1'],['1'],dense(method)?['0','1','2']:['1']],numbers:[0,0,0,0]};
 const expected={itemStatus:flagged,beforeErrors:flagged?'E':null,boundary:norm(expectedEffects),effects:norm([expectedEffects]),outputs:[norm(expectedCopy),norm(expectedSource),norm(expectedSource),{n:9},'undefined',flagged?'E':null]};
 const after={itemStatus:read(itemStatus),beforeErrors:read(beforeErrors),boundary:read(boundary),effects:norm(effects),outputs:outputs.map(read)};
 for(const a of[copy,source,original,alias,before,item,restored,sourceRestored,sourceFlagged])clear(a);
 return {during,after,expected};
}
const rows=[],valueFailures=[],scheduleFailures=[],held=[],repaired=[];
for(const mode of[0,1,2])for(const receiver of[0,1,2])for(const method of methods)for(const view of[false,true])for(const flagged of[false,true]){
 const config={mode,receiver,method,view,flagged},reference=await trace(config,'ready','cause-first');
 if(!eq(reference.after,reference.expected))valueFailures.push({config,delivery:'ready',expected:reference.expected,actual:reference.after});
 for(const delivery of['sync','native','ordered'])for(const order of['cause-first','bound-first']){
  const actual=await trace(config,delivery,order);rows.push({config,delivery,order});
  if(!eq(actual.after,reference.after))scheduleFailures.push({config,delivery,order,expected:reference.after,actual:actual.after});
  if(!eq(actual.after,actual.expected))valueFailures.push({config,delivery,order,expected:actual.expected,actual:actual.after});
  if(flagged&&delivery!=='sync'){
   held.push(!actual.during.exact);
   if(['reverse','toReversed','toSpliced'].includes(method))repaired.push(actual.during.boundary&&actual.during.effects===1);
  }
 }
}
const failureInfo=xs=>JSON.stringify({comparisons:rows.length,failures:xs.slice(0,10),failureCount:xs.length});
console.log(JSON.stringify({checkout,points:{
 'placement-presence-status-identity':{area:'representation and identity',expected:'All 216 ready references and 1296 comparisons preserve sparse/dense presence, exact captured status, root write identity, child aliases and repaired item undefined',actual:failureInfo(valueFailures),pass:rows.length===1296&&!valueFailures.length},
 'healthy-hole-control':{area:'representation and identity',expected:'Healthy holes retain their sparse or dense presence and child aliases through the same six methods and all handoffs',actual:failureInfo(valueFailures.filter(x=>!x.config.flagged)),pass:rows.length===1296&&!valueFailures.some(x=>!x.config.flagged)},
 'delivery-order-and-effects':{area:'ordering and repair',expected:'All 1296 sync/native/ordered comparisons agree with ready execution including native effects, source repair and later alias/copy writes',actual:failureInfo(scheduleFailures),pass:rows.length===1296&&!scheduleFailures.length},
 'pending-cause-opposite':{area:'progress',expected:'Unrepaired historical getErrors still waits for the exact cause, even when later exact repair releases data consumers',actual:JSON.stringify({cases:held.length,passed:held.filter(Boolean).length}),pass:held.length>0&&held.every(Boolean)},
 'repair-without-cause':{area:'progress',expected:'Repaired reverse/toReversed/zero-delete toSpliced copies release the native consumer without waiting for the historical exact cause',actual:JSON.stringify({cases:repaired.length,passed:repaired.filter(Boolean).length}),pass:repaired.length>0&&repaired.every(Boolean)},
 'six-method-mixed-handoff':{area:'method and cursor surface',expected:'Six copy methods cover all producer/receiver mode pairs, physical/view storage and healthy/flagged holes',actual:`${rows.length} comparisons`,pass:rows.length===1296}
}}));
