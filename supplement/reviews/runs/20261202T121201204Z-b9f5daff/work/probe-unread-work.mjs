import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),plain=process.argv[3]==='plain',u=f=>pathToFileURL(path.join(checkout,f));let phase='setup',counts={};globalThis.leaseWork=k=>{const p=counts[phase]??={};p[k]=(p[k]??0)+1};
const {instrumentRuntime}=await import(u('test/runtime-transform.js'));const calibrated=plain?undefined:instrumentRuntime([
 ['ownership.js', [['function createLeaseLedger(operationContext) {',"function createLeaseLedger(operationContext) {globalThis.leaseWork('ledger');"]]],
 ['meta.js', [['function incrementReadLease(value, operationContext) {',"function incrementReadLease(value, operationContext) {globalThis.leaseWork('acquire');"],['function decrementReadLease(value, operationContext) {',"function decrementReadLease(value, operationContext) {globalThis.leaseWork('release');"]]],
 ['array-flat-stream.js', [['if (record.input) array = undefined',"if(pending&&!record.input)globalThis.leaseWork('unread');if (record.input) array = undefined"]]],
],true,u('src/'));
const r=await import(u('src/index.js')),{OrderedThenable}=await import(u('test/ordered-thenable.js')),tick=()=>new Promise(setImmediate),rows=[];
for(const mode of[0,1,2])for(const n of[32,64,128])for(const readers of[0,1,3])for(const order of[0,1]){
 const ctx={execution:new r.Execution(),errorContext:'unread ledger work'},wrap=(v,m=2)=>new r.Chain(v,ctx,m),storage=[],shared=['s',storage];storage.push(shared,7);phase='setup';
 const source=wrap(storage),gate=new OrderedThenable(),other=new OrderedThenable(),entry=r.enter(source,[1],ctx,true,()=>gate),captured=r.capturePath(source,[],ctx,2),v=r.lookupPath(captured,[],ctx),root=wrap([...Array(n).fill(v),other],mode);
 counts={};for(const p of['issue','refine','settle','observe','release'])counts[p]={ledger:0,acquire:0,release:0,unread:0};phase='issue';const out=wrap(r.run(root,[],'flat',[Infinity],ctx,{}),mode),answers=[];for(let i=0;i<readers;i++)answers.push(r.hasError(out,[],ctx));
 phase='refine';(order?other:gate).resolve(order?[]:undefined);await tick();await tick();
 phase='settle';(order?gate:other).resolve(order?undefined:[]);await entry;await tick();await tick();
 phase='observe';const error=await r.getErrors(out,[],ctx),statuses=await Promise.all(answers),correct=r.isPoisonError(error)&&statuses.every(Boolean);
 phase='release';for(const ch of[source,captured,root,out])r.assignPath(ch,[],null,ctx);await tick();
 rows.push({mode,n,readers,order,correct,counts});counts={};phase='setup';
}
calibrated?.('unread ownership hooks');const series=[];
for(const mode of[0,1,2])for(const readers of[0,1,3])for(const order of[0,1])for(const p of['issue','refine','settle','observe','release'])for(const key of['ledger','acquire','release','unread']){
 const visits=rows.filter(x=>x.mode===mode&&x.readers===readers&&x.order===order).map(x=>x.counts[p][key]);series.push({mode,readers,order,phase:p,key,visits,pass:visits.slice(1).every((v,i)=>v<=3.1*visits[i]+64)})}
console.log(JSON.stringify({checkout,points:{
 'unread-linear-work':{area:'work',expected:'Ownership work remains bounded for 32/64/128 repeated occurrences at one fixed alias domain in every phase',actual:JSON.stringify({programs:rows.length,series:series.length,failures:series.filter(x=>!x.pass),rows}),pass:series.every(x=>x.pass)},
 'unread-work-values':{area:'ordering and repair',expected:'All captured status readers and final causes agree after both input orders',actual:JSON.stringify({programs:rows.length,failures:rows.filter(x=>!x.correct)}),pass:rows.every(x=>x.correct)},
 'unread-work-control':{area:'work',expected:plain?'Uninstrumented semantic control':'Pending uncaptured sources and actual lease operations execute; zero counters are explicit',actual:JSON.stringify({totals:Object.fromEntries(['ledger','acquire','release','unread'].map(k=>[k,rows.reduce((a,x)=>a+Object.values(x.counts).reduce((b,c)=>b+(c[k]??0),0),0)]))}),pass:plain||rows.some(x=>x.counts.issue.unread>0&&x.counts.issue.acquire>0)}
}}));

