import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js')),{OrderedThenable}=await import(from('test/ordered-thenable.js'));
const bad=[],rows=[];
for(const mode of [1,2])for(const route of ['lookup','export','method'])for(const kind of ['range','length','payload'])for(const held of [false,true])for(const delivery of ['native','ordered']){
 const config={mode,route,kind,held,delivery},ctx={execution:new r.Execution(),errorContext:'snapshot readiness split'},w=v=>new r.Chain(v,ctx,mode);
 const p=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),input=p.promise??p;
 const a=w(r.import(kind==='payload'?[input,2,3]:[1,2,3],ctx));
 let unused;
 if(kind!=='payload')unused=w(r.run(a,[],kind==='range'?'copyWithin':'splice',kind==='range'?[0,1,input]:[1,input],ctx,{mutationScopeDepth:0}));
 if(unused)r.assignPath(unused,[],null,ctx);
 if(!held){p.resolve(kind==='payload'?1:2);await new Promise(setImmediate)}
 const value=r.lookupPath(a,[],ctx),api=r.externalState({value}),host=new r.ContextChain({api},ctx,{api:{}});
 const raw=route==='lookup'?r.lookupPath(host,['api','value'],ctx):route==='export'?r.export(host,['api','value'],ctx):r.run(host,['api','value'],'slice',[],ctx,{}),result=w(raw);
 const pending=r.isPending(raw,ctx),poison=r.isPoisonError(raw),observation={pending,poison,kind:raw?.kind,message:raw?.message};
 const add=(key,pass,actual)=>{if(!pass)bad.push({config,key,actual})};
 add(held?'unknown-rejected':'ready-accepted',held?!pending&&raw?.kind===r.ERROR_KIND.InvalidExternalSnapshot:!pending&&!poison,observation);
 const overwritten=r.assignPath(host,['api','value'],null,ctx);
 add('reservation',!r.isPending(overwritten,ctx)&&api.value===null,{pending:r.isPending(overwritten,ctx)});
 if(held)p.resolve(kind==='payload'?1:2);
 await new Promise(setImmediate);await new Promise(setImmediate);
 if(!held&&!poison)add('values',eq(await r.export(result,[],ctx),kind==='range'?[2,2,3]:kind==='length'?[1]:[1,2,3]),{got:await r.export(result,[],ctx)});
 add('stable-outcome',!ctx.execution.fatalError&&(!held||!r.isPending(raw,ctx)),{fatal:ctx.execution.fatalError?.message});
 for(const h of [a,host,result])r.assignPath(h,[],null,ctx);
 rows.push(config);
}
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:rows.length,failureCount:failures.length,failures:failures.slice(0,12)}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'ready-range-positive':point('progress','Settled range, length and payload snapshots succeed synchronously',['ready-accepted']),
 'unknown-data-opposite':point('progress','Genuinely unknown range, length and payload data rejects synchronously instead of producing incomplete copies',['unknown-rejected']),
 'snapshot-release-and-finality':point('ordering and repair','Host reservation releases immediately and failed snapshots remain final after data settles',['reservation','stable-outcome']),
 'ready-snapshot-values':point('representation and identity','All supported snapshot routes preserve completed sparse values',['values'])
}}));
