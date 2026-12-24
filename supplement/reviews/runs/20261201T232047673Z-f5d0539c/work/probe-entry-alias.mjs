import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),obs=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s},rows=[],failures=[];
for(const mode of[1,2])for(const pad of[false,true])for(const delivery of['ready','sync','native','ordered'])for(const order of['count-first','close-first'])for(const nested of[false,true]){
 const config={mode,pad,delivery,order,nested},ctx={execution:new r.Execution(),errorContext:'live entry alias'},w=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[],mut=false)=>r.run(a,[],m,args,ctx,mut?{mutationScopeDepth:0}:{}),clear=c=>r.assignPath(c,[],null,ctx);
 const a=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),b=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),body=Promise.withResolvers();
 const arg=(c,v)=>delivery==='ready'?v:delivery==='sync'?ready(v):c.promise??c;
 const source=w(r.import([{tag:0},'B','C'],ctx)),alias=w(r.lookupPath(source,[0],ctx)),edited=w(call(source,'toSpliced',[arg(a,2),arg(b,1)]));clear(source);if(pad)r.assignPath(edited,[2],'T',ctx);
 let inner;const entry=obs(r.enter(edited,[],ctx,{mayPoisonScope:false,maximumCount:1},e=>{inner=e;return body.promise})),cap=r.capturePath(edited,[],ctx);
 clear(edited);r.assignPath(alias,['tag'],9,ctx);a.resolve(2);await tick();
 const oldTag=await r.lookupPath(cap,[0,'tag'],ctx),newChild=r.lookupPath(alias,[],ctx);
 if(nested)r.enter(inner,[],ctx,{mayPoisonScope:false,maximumCount:1},e=>{call(e,'push',[newChild],true)});else call(inner,'push',[newChild],true);
 clear(alias);
 if(order==='count-first'){b.resolve(1);await tick();body.resolve()}else{body.resolve();await tick();b.resolve(1)}await tick();await tick();
 const output=await r.export(cap,[],ctx),expected=pad?[{tag:0},'B','T',{tag:9}]:[{tag:0},'B',{tag:9}];
 if(!entry.done||oldTag!==0||!eq(output,expected)||output[0]===output.at(-1))failures.push({config,entry:entry.done,oldTag,output});rows.push(config);
}
console.log(JSON.stringify({checkout,points:{'live-entry-alias-ownership':{area:'ownership',expected:'64 sole-output captures preserve prefix COW and later appended child identity after source retirement, with direct/nested entries and both close/count orders',actual:JSON.stringify({programs:rows.length,failures}),pass:rows.length===64&&!failures.length}}}));
