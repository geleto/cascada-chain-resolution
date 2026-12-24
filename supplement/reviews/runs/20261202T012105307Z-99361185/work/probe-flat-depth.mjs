import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]);
const r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href);
const tick=()=>new Promise(setImmediate);
const rows=[];
async function program(mode,kind,n,pending){
 const ctx={execution:new r.Execution(),errorContext:'flat history compaction'};
 const wrap=x=>new r.Chain(x,ctx,mode),clear=x=>r.assignPath(x,[],null,ctx);
 const cut=Promise.withResolvers();
 const data=['H',,'A',];data.length=4;
 let current=wrap(data),stage='source',issued=0;
 try{
  r.run(current,[],'copyWithin',[1,2,pending?cut.promise:3],ctx,{mutationScopeDepth:0});
  stage='issue';
  for(let i=0;i<n;i++){
   let next=wrap(r.run(current,[],'flat',[0],ctx,{}));clear(current);current=next;
   if(kind!=='flat'){
    next=wrap(r.run(current,[],kind,kind==='slice'?[0]:[0,0],ctx,{}));clear(current);current=next;
   }
   issued++;
  }
  await tick();
  stage='settle';cut.resolve(3);await tick();await tick();
  stage='export';const final=await r.export(current,[],ctx);
  stage='release';clear(current);await tick();
  return {mode,kind,n,pending,issued,pass:eq(final,['H','A','A']),final};
 }catch(error){
  return {mode,kind,n,pending,issued,stage,pass:false,error:{name:error.name,message:error.message,stack:error.stack?.split('\n').slice(0,9)}};
 }
}
for(const mode of[0,1,2])for(const kind of['flat','slice','toSpliced'])for(const pending of[false,true])
 rows.push(await program(mode,kind,5000,pending));
const bad=rows.filter(x=>!x.pass);
console.log(JSON.stringify({checkout,points:{
 'deep-flat-pending-history':{area:'work',expected:'Every 5,000-command pending flat history issues, settles, exports [H,A,A] and releases without a history-depth stack failure, including slice and toSpliced interleaving in all three modes',actual:JSON.stringify({rows:rows.filter(x=>x.pending),failures:bad.filter(x=>x.pending)}),pass:!bad.some(x=>x.pending)},
 'deep-flat-ready-opposite':{area:'work',expected:'All-ready histories execute the same 5,000 commands and export [H,A,A] without stack failure',actual:JSON.stringify({rows:rows.filter(x=>!x.pending),failures:bad.filter(x=>!x.pending)}),pass:!bad.some(x=>!x.pending)}
}}));
