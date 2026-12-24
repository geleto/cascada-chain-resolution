import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),plain=process.argv[3]==='plain',u=f=>pathToFileURL(path.join(checkout,f));
const counts={};globalThis.lateHit=k=>counts[k]=(counts[k]??0)+1;
const {instrumentRuntime}=await import(u('test/runtime-transform.js'));
const hooks=[['function sourceRecord(array) {','record'],['function project(record, budget, spent, ancestry) {','project'],['function captureFlatInput(array, ctx, inspect) {','capture'],['if (pending) requireDepth(ancestry, Infinity)',"if (pending) {globalThis.lateHit('pendingIdentity');requireDepth(ancestry, Infinity)}"],['else sharedDomains.add(domain)',"else {globalThis.lateHit('sharedDomain');sharedDomains.add(domain)}"]];
const edits=hooks.map(([s,k])=>k.includes('globalThis')?[s,k]:[s,s+`globalThis.lateHit('${k}');`]);
const calibrated=plain?undefined:instrumentRuntime([['array-flat-stream.js',edits]],true,u('src/'));
const r=await import(u('src/index.js')),{OrderedThenable,ready}=await import(u('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),flush=async()=>{await tick();await tick()},observe=v=>{const s={state:'pending'};Promise.resolve(v).then(value=>Object.assign(s,{state:'value',value}),error=>Object.assign(s,{state:'error',error}));return s};
const bad=[],rows=[],ck=(c,k,pass,actual)=>{if(!pass)bad.push({c,key:k,actual})};
async function run(c){
 const ctx={execution:new r.Execution(),errorContext:'late ancestry capture'},wrap=(v,m=c.mode)=>new r.Chain(v,ctx,m),clear=a=>r.assignPath(a,[],null,ctx),gate=Promise.withResolvers(),late=c.delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),tail=Promise.withResolvers(),failure=new Error('old descriptor');
 let armed=false,failedReads=0;const storage=[],original=new Proxy(storage,{getOwnPropertyDescriptor(t,k){if(armed&&k==='0'){failedReads++;throw failure}return Reflect.getOwnPropertyDescriptor(t,k)}}),shared=['s',original];storage.push(shared,7);
 const source=wrap(original),snapshot=r.capturePath(source,[],ctx,c.mode),entry=r.enter(source,[1],ctx,true,ch=>gate.promise.then(()=>{if(c.write)r.assignPath(ch,[],8,ctx)})),successor=r.capturePath(source,[],ctx,c.mode);
 const delivered=['ready','sync'].includes(c.delivery),value=delivered?r.lookupPath(successor,[],ctx):late.promise??late,input=c.delivery==='sync'?ready(value):value;
 const inputs=c.warm?(c.reverse?[input,r.lookupPath(snapshot,[0],ctx)]:[r.lookupPath(snapshot,[0],ctx),input]):[input];
 const root=wrap([...inputs,tail.promise]);armed=true;
 const output=wrap(r.run(root,[],'flat',[c.depth],ctx,{}),c.receiver),point=c.warm&&!c.reverse?4:1;
 const early=c.observer!=='fresh'?observe(r.lookupPath(output,[point],ctx)):undefined;
 let cursor,step,closed;
 if(c.observer==='both'){cursor=r.iterate(output,[],ctx,c.receiver===2?{windowEnd:1,onSkip(_a,b){cursor.setWindow(b,b+1)}}:{});step=observe(cursor.next());closed=observe(cursor.return())}
 await flush();
 ck(c,'initial-dependency',!early||delivered&&c.depth!==Infinity?(!early||early.state==='value'&&early.value.cause===failure):early.state==='pending',{early:early?.state});
 const deliver=()=>{late.resolve(r.lookupPath(successor,[],ctx));};
 if(c.order===0){if(!delivered)deliver()}else gate.resolve();
 await flush();
 const fresh=c.observer!=='early'?observe(r.lookupPath(output,[point],ctx)):undefined;await flush();
 const available=delivered?c.order===1||c.depth!==Infinity:c.order===0&&c.depth!==Infinity;
 for(const [name,s]of[['early',early],['fresh',fresh]])if(s)ck(c,'first-refinement',available?s.state==='value':s.state==='pending',{name,state:s.state,available});
 if(c.order===0)gate.resolve();else if(!delivered)deliver();await entry;await flush();
 const selected=early??fresh;
 ck(c,'tail-independent-point',selected.state==='value',{state:selected.state});
 const before=selected.value;
 const expectCycle=c.depth===Infinity&&!c.write;
 if(c.mode===1&&c.warm&&!c.reverse&&expectCycle)ck(c,'prior-positional-flag',before?.cause===failure,{kind:before?.kind,cause:before?.cause?.message});
 await r.repairPath(output,[point],ctx);
 const repaired=observe(r.lookupPath(output,[point],ctx));await flush();
 ck(c,'exact-repaired-point',repaired.state==='value'&&(expectCycle?repaired.value?.kind===r.ERROR_KIND.InvalidArrayOperation:repaired.value?.cause===failure),{state:repaired.state,kind:repaired.value?.kind,cause:repaired.value?.cause?.message});
 const full=observe(r.export(output,[],ctx));await flush();ck(c,'required-tail-opposite',full.state==='pending',full.state);
 tail.resolve([]);await flush();const length=await r.lookupPath(output,['length'],ctx),want=c.warm?(expectCycle?6:7):expectCycle?3:4;
 ck(c,'final-layout',length===want,{length,want});
 if(step){ck(c,'issued-cursor',step.state==='value'&&!step.value.done&&r.lookupPath(step.value.value,[],ctx)==='s'&&closed.state==='value',{step:step.state,closed:closed.state});if(step.value?.value)clear(step.value.value);ck(c,'closed-cursor',(await cursor.next()).done===true,true)}
 for(const holder of[source,snapshot,successor,root,output])clear(holder);
 rows.push({...c,failedReads});
}
for(const mode of[1,2])for(const receiver of[0,1,2])for(const depth of[9,Infinity])for(const warm of[false,true])for(const reverse of warm?[false,true]:[false])for(const write of[false,true])for(const delivery of['ready','sync','native','ordered'])for(const order of[0,1])for(const observer of['early','fresh','both'])await run({mode,receiver,depth,warm,reverse,write,delivery,order,observer});
calibrated?.('late ancestry exact hooks');
const pt=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:rows.length,failureCount:failures.length,failures:failures.slice(0,12)}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'late-domain-refinement':pt('progress','Early and fresh points follow late source delivery and identity decisions; finite depth can proceed before identity',['initial-dependency','first-refinement','tail-independent-point']),
 'late-tail-required-opposite':pt('progress','Full consumption retains the unrelated tail discovery while selected points are available',['required-tail-opposite']),
 'late-domain-exact-repair':pt('ordering and repair','Cycle takes precedence after a no-op; physical descriptor failure remains after a write or finite descent; positional flags repair exactly',['prior-positional-flag','exact-repaired-point','final-layout']),
 'late-domain-cursor':pt('method and cursor surface','Issued prefix step survives early return through all receiving modes; later next ends',['issued-cursor','closed-cursor']),
 'late-domain-counter-control':{area:'work',expected:plain?'Uninstrumented semantics':'Late shared domains and pending identity comparisons execute alongside source capture',actual:JSON.stringify(counts),pass:plain||counts.sharedDomain>0&&counts.pendingIdentity>0&&counts.capture>0}
}}));
