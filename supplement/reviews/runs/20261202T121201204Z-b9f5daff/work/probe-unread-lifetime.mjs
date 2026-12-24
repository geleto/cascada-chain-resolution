import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),u=f=>pathToFileURL(path.join(checkout,f)),r=await import(u('src/index.js')),{OrderedThenable}=await import(u('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),flush=async()=>{await tick();await tick()},rows=[],bad=[],check=(c,key,pass,actual)=>{if(!pass)bad.push({c,key,actual})};
function issue(c){
 const ctx={execution:new r.Execution(),errorContext:'unread input lifetime'},wrap=(v,m=2)=>new r.Chain(v,ctx,m),clear=a=>r.assignPath(a,[],null,ctx),leaf=function originalLeaf(){},ref=new WeakRef(leaf),storage=[],shared=['s',storage];storage.push(shared,7,leaf);
 const alias=wrap(c.imported?r.import(storage,ctx):storage),source=wrap(r.lookupPath(alias,[],ctx)),history=c.keep?r.capturePath(alias,[],ctx):undefined;
 const gate=c.delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),signal=gate.promise??gate;
 const entry=r.enter(source,[1],ctx,true,ch=>signal.then(()=>{if(c.write)r.assignPath(ch,[],8,ctx)}));
 const outer=r.validationError('outside',ctx,r.ERROR_KIND.OperationInputFailed),root=wrap([r.lookupPath(source,[],ctx),c.failed?outer:'end'],0),output=wrap(r.run(root,[],'flat',[Infinity],ctx,{}),0);
 clear(source);clear(root);r.assignPath(alias,[2],null,ctx);clear(alias);
 return {c,ctx,wrap,clear,ref,history,gate,entry,output,outer};
}
for(const failed of[false,true])for(const write of[false,true])for(const keep of[false,true])for(const imported of[false,true])for(const delivery of['native','ordered'])rows.push(issue({failed,write,keep,imported,delivery}));
await flush();for(let i=0;i<10;i++){await tick();global.gc()}
for(const x of rows)if(x.c.keep)check(x.c,'live-history',!!x.ref.deref(),'live capture retains Function');
for(const x of rows)x.gate.resolve();await flush();
async function finish(x){await x.entry;const error=await r.getErrors(x.output,[],x.ctx);check(x.c,'diagnostic-completion',r.isPoisonError(error),'cycle error retained');x.clear(x.output);x.output=x.gate=x.entry=undefined;}
for(const x of rows)await finish(x);await flush();for(let i=0;i<12;i++){await tick();global.gc()}
for(const x of rows){check(x.c,'paired-last-use',!!x.ref.deref()===x.c.keep,{retained:!!x.ref.deref(),keep:x.c.keep});if(x.history){check(x.c,'historical-value',r.lookupPath(x.history,[2],x.ctx)===x.ref.deref(),'exact Function survives alias overwrite');x.clear(x.history);x.history=undefined}}
await flush();for(let i=0;i<12;i++){await tick();global.gc()}
for(const x of rows)check(x.c,'final-release',!x.ref.deref(),{retained:!!x.ref.deref()});
const pt=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:rows.length,failures}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'unread-last-use':pt('ownership','Consumed unread inputs release their Function after output closes; final historical release collects all',['paired-last-use','final-release']),
 'unread-live-history-opposite':pt('ownership','A live historical owner retains its exact Function across alias overwrite',['live-history','historical-value']),
 'unread-completed-causes':pt('ordering and repair','No-op and effective identity completion preserve the required cycle failure',['diagnostic-completion'])
}}));
