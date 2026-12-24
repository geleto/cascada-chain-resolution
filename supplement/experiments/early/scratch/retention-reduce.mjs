import {r,context,flush,assert} from './probe-lib.mjs';
import v8 from 'node:v8';
const flags=new Set(process.argv.slice(2));
function issue(){
 const ctx=context('excluded-cursor'),tail=Promise.withResolvers(),count=Promise.withResolvers();
 const wrap=v=>new r.Chain(v,ctx,r.CHAIN_MODE.Unordered);
 const x={id:'UNIQUE_EXCLUDED_CHILD'},raw=flags.has('--direct')?['A',x,'B']:['A',x];
 const a=wrap(flags.has('--import')?r.import(raw,ctx):raw),old=flags.has('--live')?r.capturePath(a,[],ctx):undefined;
 const b=flags.has('--direct')?a:wrap(r.run(a,[],'concat',[tail.promise],ctx,{}));
 const c=wrap(r.run(b,[],'toSpliced',[1,count.promise],ctx,{}));
 const d=wrap(r.run(c,[],'slice',[2,3],ctx,{}));
 let pending,cursor;
 if(flags.has('--point'))pending=r.lookupPath(c,[2],ctx);
 else if(flags.has('--export'))pending=r.export(d,[],ctx);
 else {cursor=r.iterate(d,[],ctx);pending=cursor.next();cursor.return();}
 for(const h of [a,b,c,d])r.assignPath(h,[],undefined,ctx);
 return {ctx,tail,count,old,cursor,pending,weak:new WeakRef(x),raw:new WeakRef(raw)};
}
const test=issue();
for(let i=0;i<16;i++){await flush();global.gc();}
console.log({child:!!test.weak.deref(),raw:!!test.raw.deref()});
if(flags.has('--heap')){await flush();console.log(v8.writeHeapSnapshot(new URL('./cursor.heapsnapshot',import.meta.url).pathname.slice(1)));}
test.tail.resolve(['B']);test.count.resolve(0);await flush();
const result=await test.pending;
console.log(flags.has('--point')?result:flags.has('--export')?result:r.export(result.value,[],test.ctx));
