import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),u=f=>pathToFileURL(path.join(checkout,f)),r=await import(u('src/index.js')),{OrderedThenable}=await import(u('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),flush=async()=>{await tick();await tick()},bad=[],rows=[];
const ck=(c,key,pass,actual)=>{if(!pass)bad.push({c,key,actual})};
function issue(c){
 const ctx={execution:new r.Execution(),errorContext:'flat FIFO lifetime'},wrap=v=>new r.Chain(v,ctx,c.mode),clear=v=>r.assignPath(v,[],null,ctx),leaf=function capturedLeaf(){},ref=new WeakRef(leaf),alias=wrap({tag:'old',leaf});
 const history=c.keep?r.capturePath(alias,[],ctx,c.mode):undefined;
 const gates=[0,1].map(()=>c.delivery==='ordered'?new OrderedThenable():Promise.withResolvers()),signals=gates.map(g=>g.promise??g),shared=[signals[0],signals[1]],source=wrap([shared,[shared]]),out=wrap(r.run(source,[],'flat',[c.depth],ctx,{}));
 const cursor=r.iterate(out,[],ctx,{windowEnd:1}),step=cursor.next();cursor.return();
 const writer=signals[0].then(()=>{r.assignPath(alias,['tag'],'later',ctx);r.deletePath(alias,['leaf'],ctx);clear(alias)});
 clear(source);
 return{c,ctx,wrap,clear,ref,alias,history,gates,out,cursor,step,writer};
}
for(const mode of[0,1,2])for(const depth of[3,Infinity])for(const delivery of['native','ordered'])for(const order of[0,1])for(const keep of[false,true])rows.push(issue({mode,depth,delivery,order,keep}));
function deliver(x,i){x.gates[i].resolve(i===0?r.lookupPath(x.alias,[],x.ctx):[['Q']])}
for(const x of rows)deliver(x,x.c.order);await flush();
for(let n=0;n<8;n++){await tick();global.gc()}
for(const x of rows)ck(x.c,'live-required',!!x.ref.deref(),'Function required by output/history/undelivered alias');
for(const x of rows)deliver(x,1-x.c.order);await flush();
async function finish(x){
 const data=await r.export(x.out,[],x.ctx),first=data[0],second=data.find((v,i)=>i>0&&v?.tag==='old');
 ck(x.c,'fifo-values',first?.tag==='old'&&first?.leaf===x.ref.deref()&&first===second,{tags:data.map(v=>v?.tag??v),same:first===second});
 const item=await x.step;ck(x.c,'issued-capture',!item.done&&r.lookupPath(item.value,['tag'],x.ctx)==='old'&&r.lookupPath(item.value,['leaf'],x.ctx)===x.ref.deref(),'issued pull owns old Function');
 x.clear(item.value);await x.writer;x.clear(x.out);await x.cursor.return();
 x.out=x.alias=x.gates=x.step=x.writer=x.cursor=undefined;
}
for(const x of rows)await finish(x);
await flush();for(let n=0;n<12;n++){await tick();global.gc()}
for(const x of rows){ck(x.c,'paired-release',!!x.ref.deref()===x.c.keep,{retained:!!x.ref.deref(),history:x.c.keep});if(x.history){ck(x.c,'history-values',r.lookupPath(x.history,['tag'],x.ctx)==='old'&&r.lookupPath(x.history,['leaf'],x.ctx)===x.ref.deref(),'old historical child');x.clear(x.history);x.history=undefined}}
await flush();for(let n=0;n<12;n++){await tick();global.gc()}
for(const x of rows)ck(x.c,'last-release',!x.ref.deref(),{retained:!!x.ref.deref()});
function pt(area,expected,keys){const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:rows.length,failures}),pass:!failures.length}}
console.log(JSON.stringify({checkout,points:{
 'fifo-alias-write-order':pt('ordering and repair','Later writer registered on the same input cannot alter earlier flat values or their alias grouping',['fifo-values','history-values']),
 'fifo-issued-step':pt('method and cursor surface','A one-credit step issued before close owns its exact old child',['issued-capture']),
 'flat-cache-live-owner-opposite':pt('ownership','Live output, required input and historical holders retain the exact Function',['live-required']),
 'flat-cache-last-owner-release':pt('ownership','Discarded outputs collect while retained histories preserve values; final history release collects all Functions',['paired-release','last-release'])
}}));
