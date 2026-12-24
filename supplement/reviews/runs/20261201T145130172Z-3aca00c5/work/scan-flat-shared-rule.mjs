import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href),{ready}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')).href),tick=()=>new Promise(setImmediate),rows=[];
for(const mode of [1,2])for(const sourceKind of ['optional','indexed'])for(const depthKind of ['number','sync','pending']){
 const ctx={execution:new r.Execution()},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{}),width=Promise.withResolvers(),depth=Promise.withResolvers();
 let source;if(sourceKind==='optional')source=wrap(call(wrap(['A']),'concat',[call(wrap(['B','C']),'slice',[0,width.promise]),['Z']]));else{source=wrap(['A','B','Z']);r.enter(source,[0],ctx,true,()=>width.promise)}
 const output=wrap(call(source,'flat',[depthKind==='number'?0:depthKind==='sync'?ready(0):depth.promise]));let at='<pending>',includes='<pending>';
 Promise.resolve(call(output,'at',[-1])).then(x=>at=x);Promise.resolve(call(output,'includes',['Z'])).then(x=>includes=x);depth.resolve(0);await tick();await tick();
 rows.push({mode,sourceKind,depthKind,at,includes});width.resolve(1);await tick();
}console.log(JSON.stringify({checkout,rows},null,2));
