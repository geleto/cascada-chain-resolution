import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),{OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js'))),tick=()=>new Promise(setImmediate),rows=[],bad=[];
const watch=v=>{const s={value:'pending'};if(v?.then)v.then(x=>s.value=x,e=>s.value=e);else s.value=v;return s;};
for(const mode of[0,1,2])for(const delivery of['native','ordered'])for(const depth of[3,4,8]){
 const ctx={execution:new r.Execution(),errorContext:'finite acyclic control'},gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),p=gate.promise??gate;
 let tail=['terminal'];for(let n=0;n<depth;n++)tail=['A',tail,p];
 const source=new r.Chain([tail],ctx,mode),out=new r.Chain(r.run(source,[],'flat',[depth],ctx,{}),ctx,mode),item=watch(r.lookupPath(out,[1],ctx));await tick();
 const during=item.value,expected=mode===0?'pending':'A';if(during!==expected)bad.push({stage:'acyclic',mode,delivery,depth,expected,actual:during});
 gate.resolve([]);await tick();await tick();if(item.value!=='A')bad.push({stage:'final',mode,delivery,depth,actual:item.value});
 for(const h of[source,out])r.assignPath(h,[],null,ctx);rows.push({mode,delivery,depth,during});
}
for(const mode of[1,2])for(const delivery of['native','ordered'])for(const depth of[0,1,Infinity]){
 const ctx={execution:new r.Execution(),errorContext:'prior partial capture control'},p=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),q=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const source=new r.Chain(r.run(new r.Chain(['A'],ctx,mode),[],'concat',[p.promise??p,['B'],q.promise??q],ctx,{}),ctx,mode),out=new r.Chain(r.run(source,[],'flat',[depth],ctx,{}),ctx,mode),item=watch(r.lookupPath(out,[1],ctx));p.resolve([]);await tick();await tick();
 if(item.value!=='B')bad.push({stage:'oldmechanism',mode,delivery,depth,expected:'B',actual:item.value});q.resolve(['C']);await tick();for(const h of[source,out])r.assignPath(h,[],null,ctx);
}
const points={};for(const[name,stages,expected]of[
 ['finite-acyclic-prefix-opposite',['acyclic','final'],'An acyclic unfolding with the same held suffixes exposes its second A in streaming modes; Complete waits'],
 ['prior-flat-contribution-control',['oldmechanism'],'The original partial-sequence flat wakeup witness exposes B while its unrelated later concat remains pending']]){const failures=bad.filter(x=>stages.includes(x.stage));points[name]={area:'progress',expected,actual:JSON.stringify({acyclicPrograms:rows.length,partialPrograms:12,failures,rows}),pass:!failures.length};}
console.log(JSON.stringify({checkout,points}));
