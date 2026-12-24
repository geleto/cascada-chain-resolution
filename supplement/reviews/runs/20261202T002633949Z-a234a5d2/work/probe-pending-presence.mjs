import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),obs=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
function norm(v){if(v===undefined)return'undefined';if(Array.isArray(v))return{length:v.length,slots:Array.from({length:v.length},(_,i)=>i in v?norm(v[i]):'hole')};if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,norm(x)]));return v}
const methods=['slice','reverse','toReversed','with','toSpliced'];
async function trace(config,delivery){
 const {mode,receiver,method,end}=config,ctx={execution:new r.Execution(),errorContext:'pending presence copy'},w=(v,m=mode)=>new r.Chain(v,ctx,m),clear=a=>r.assignPath(a,[],null,ctx);
 const gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),input=delivery==='ready'?end:delivery==='sync'?ready(end):gate.promise??gate;
 const initial=[{n:0},,'Z'],source=w(r.import(initial,ctx)),old=r.capturePath(source,[],ctx),alias=w(r.lookupPath(source,[0],ctx));
 r.run(source,[],'copyWithin',[0,1,input],ctx,{mutationScopeDepth:0});
 const selected=r.capturePath(source,[],ctx);
 const args=method==='slice'?[0,3]:method==='with'?[2,'Z']:method==='toSpliced'?[3,0]:[];
 const copy=w(r.run(source,[],method,args,ctx,{}),receiver),before=r.capturePath(copy,[],ctx),effects=[];
 const host=new r.ContextChain({api:r.externalState({inspect(a,b,c,d){
  const ci=method==='reverse'||method==='toReversed'?2:0;
  const answer={sameRoot:a===b,sameChild:a[0]===d,copyChild:end===1?c[ci]===d:null,keys:[Object.keys(a),Object.keys(b),Object.keys(c)],values:[norm(a),norm(b),norm(c),norm(d)]};
  effects.push(answer);if(c[ci]&&typeof c[ci]==='object')c[ci].n=7;return answer;
 }})},ctx,{api:{}});
 const boundary=obs(r.run(host,['api'],'inspect',[r.lookupPath(old,[],ctx),r.lookupPath(selected,[],ctx),r.lookupPath(before,[],ctx),r.lookupPath(alias,[],ctx)],ctx,{mutationScopeDepth:1}));
 r.assignPath(source,[0],'later',ctx);r.assignPath(alias,['n'],9,ctx);r.assignPath(copy,[2],'copy-later',ctx);
 const outputs=[source,old,copy,alias].map(c=>obs(r.export(c,[],ctx)));
 await tick();const during={done:boundary.done,effects:effects.length};gate.resolve(end);await tick();await tick();
 const expectedInitial=[{n:0},,'Z'],expectedSelected=expectedInitial.slice();expectedSelected.copyWithin(0,1,end);
 const expectedCopy=expectedSelected.slice()[method](...args),expectedEffects={sameRoot:end===1,sameChild:true,copyChild:end===1?true:null,keys:[Object.keys(expectedInitial),Object.keys(expectedSelected),Object.keys(expectedCopy)],values:[norm(expectedInitial),norm(expectedSelected),norm(expectedCopy),{n:0}]};
 const expectedFinalSource=expectedSelected.slice();expectedFinalSource[0]='later';const expectedFinalCopy=expectedCopy.slice();expectedFinalCopy[2]='copy-later';
 const read=s=>!s.done?'pending':s.error?{rejected:String(s.error)}:norm(s.value);
 const actual={boundary:read(boundary),effects:norm(effects),outputs:outputs.map(read)},expected={boundary:norm(expectedEffects),effects:norm([expectedEffects]),outputs:[norm(expectedFinalSource),norm(expectedInitial),norm(expectedFinalCopy),{n:9}]};
 for(const c of[source,old,alias,selected,copy,before])clear(c);
 return{actual,expected,during};
}
const failures=[],schedules=[],held=[],all=[];
for(const mode of[0,1,2])for(const receiver of[0,1,2])for(const method of methods)for(const end of[1,2,3]){
 const config={mode,receiver,method,end},reference=await trace(config,'ready');
 for(const delivery of['ready','sync','native','ordered']){
  const row=delivery==='ready'?reference:await trace(config,delivery);all.push({config,delivery});
  if(!eq(row.actual,row.expected))failures.push({config,delivery,expected:row.expected,actual:row.actual});
  if(!eq(row.actual,reference.actual))schedules.push({config,delivery,expected:reference.actual,actual:row.actual});
  if(delivery==='native'||delivery==='ordered')held.push(!row.during.done&&row.during.effects===0);
 }
}
const info=xs=>JSON.stringify({programs:all.length,count:xs.length,failures:xs.slice(0,8)});
console.log(JSON.stringify({checkout,points:{
 'selected-presence-and-identity':{area:'representation and identity',expected:'All 540 programs preserve dense versus sparse selected holes, effective mutation identity, historical child aliases and detached native arguments',actual:info(failures),pass:all.length===540&&!failures.length},
 'ready-presence-opposite':{area:'representation and identity',expected:'Ready and synchronous selectors preserve sparse/dense holes and aliases through all five methods',actual:info(failures.filter(x=>['ready','sync'].includes(x.delivery))),pass:!failures.some(x=>['ready','sync'].includes(x.delivery))},
 'pending-presence-order':{area:'ordering and repair',expected:'All deferred and synchronous results and native effects agree with all-ready issuance order, including later source/copy/alias writes',actual:info(schedules),pass:!schedules.length},
 'unresolved-choice-opposite':{area:'progress',expected:'The native call waits while end can select the old child or an absent slot; no premature native effect',actual:JSON.stringify({cases:held.length,passed:held.filter(Boolean).length}),pass:held.length===270&&held.every(Boolean)},
 'five-method-presence-handoff':{area:'method and cursor surface',expected:'Five method boundaries cover all producer/receiver modes and three possible copyWithin end choices',actual:`${all.length} programs`,pass:all.length===540}
}}));
