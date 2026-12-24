import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),u=f=>pathToFileURL(path.join(checkout,f));
const counts={};globalThis.unreadHit=k=>counts[k]=(counts[k]??0)+1;
const{instrumentRuntime}=await import(u('test/runtime-transform.js'));
const calibrated=instrumentRuntime([['array-flat-stream.js',[
 ['if (record.input) array = undefined',"if(pending && !record.input) globalThis.unreadHit('unreadNeeded');if (record.input) array = undefined"],
 ['const marker = error => {',"const marker = error => {globalThis.unreadHit('marker');"],
 ['leases.release()\n            work.preparationFailed()',"leases.release()\n            globalThis.unreadHit('discardedOutput');work.preparationFailed()"],
]]],true,u('src/'));
const {metaOf}=await import(u('src/meta.js'));const {visitParentPlacements}=await import(u('src/parent-placements.js'));const r=await import(u('src/index.js')),{OrderedThenable}=await import(u('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),flush=async()=>{await tick();await tick()},observe=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
const leaves=e=>e instanceof r.CompoundPoisonError?e.errors.flatMap(leaves):[e],rows=[];
for(const failed of[false,true])for(const write of[false,true])for(const keep of[false,true])for(const imported of[false,true])for(const delivery of['native','ordered']){
 const ctx={execution:new r.Execution(),errorContext:'unread source disposal'},wrap=(v,m=2)=>new r.Chain(v,ctx,m),gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),signal=gate.promise??gate;
 const outer=r.validationError('outer failure',ctx,r.ERROR_KIND.OperationInputFailed),later=r.validationError('later alias poison',ctx,r.ERROR_KIND.OperationInputFailed);
 const storage=[],shared=['s',storage];storage.push(shared,7);
 const alias=wrap(imported?r.import(storage,ctx):storage),source=wrap(r.lookupPath(alias,[],ctx)),history=keep?r.capturePath(alias,[],ctx):undefined;
 const entry=r.enter(source,[1],ctx,true,ch=>signal.then(()=>{if(write)r.assignPath(ch,[],8,ctx)}));
 const root=wrap([r.lookupPath(source,[],ctx),failed?outer:'end'],0),out=wrap(r.run(root,[],'flat',[Infinity],ctx,{}),0),result=observe(r.getErrors(out,[],ctx));
 for(const ch of[source,root])r.assignPath(ch,[],null,ctx);await flush();
 const pending=!result.done;
 const m=metaOf(storage,ctx);let parentCount=0;visitParentPlacements(storage,ctx,()=>{parentCount++;return true});const ownerFacts={imported:!!m?.imported,readLeases:m?.readLeaseCount??0,retention:!!m?.retentionParents,parentCount};r.assignPath(alias,[0],later,ctx);r.assignPath(alias,[],null,ctx);
 gate.resolve();await entry;await flush();
 const actual=leaves(result.value),good=result.done&&!result.error&&actual.some(e=>e?.kind===r.ERROR_KIND.InvalidArrayOperation)&&!actual.includes(later)&&actual.includes(outer)===failed;
 rows.push({failed,write,keep,imported,delivery,pending,good,ownerFacts,done:result.done,causes:actual.map(e=>({kind:e?.kind,isOuter:e===outer,isLater:e===later,message:e?.message}))});
 if(history)r.assignPath(history,[],null,ctx);r.assignPath(out,[],null,ctx);
}
calibrated('unread pending-source paths');
const point=(area,expected,predicate,test)=>{const group=rows.filter(predicate),failures=group.filter(x=>!test(x));return{area,expected,actual:JSON.stringify({programs:group.length,failures,rows:group}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'discarded-output-preserves-unread-cause':point('ordering and repair','A later alias poison cannot enter a prior failed flat result while its required source identity waits',x=>x.failed&&!x.keep&&!x.imported,x=>x.good),
 'live-source-history-opposite':point('ordering and repair','Healthy-pending source ownership, imported protection and saved histories preserve the old diagnostic frontier',x=>!x.failed||x.keep||x.imported,x=>x.good),
 'unread-required-progress':point('progress','Exact causes retain the required pending identity until entry completion',()=>true,x=>x.pending),
 'unread-branch-control':{area:'work',expected:'Both pending uncaptured sources and output disposal execute',actual:JSON.stringify(counts),pass:counts.unreadNeeded>0&&counts.discardedOutput>0}
}}));
