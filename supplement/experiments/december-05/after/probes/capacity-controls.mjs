import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const r=await import(pathToFileURL(path.resolve(process.argv[2],'src/index.js')))
const max=0xffffffff,M={mutationScopeDepth:0}
let count=0
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const dense of [false,true])for(const write of [false,true])for(const delayed of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'concat'},wrap=v=>new r.Chain(v,ctx,mode)
 const gate=Promise.withResolvers(), sparse=new Array(max);sparse[0]='head';sparse[17]='payload'
 const live=wrap(r.run(wrap(sparse),[],'concat',[delayed?gate.promise:['v']],ctx,{}))
 function reverse(a,name){return r.run(a,[],'reverse',[],{...ctx,errorContext:name},M)}
 const old=r.capturePath(live,[],ctx)
 const first=reverse(live,'first')
 const second=dense?wrap(r.run(live,[],'toReversed',[],ctx,{})):wrap(r.run(live,[],'reverse',[],ctx,{}))
 const candidate=r.capturePath(second,[],ctx)
 if(write)r.assignPath(second,[0],'replace',ctx)
 const third=reverse(second,'third')
 const slot=(a,i)=>r.lookupPath(a,[i],ctx)
 const check=r.export(wrap(r.run(candidate,[],'slice',[16,18],ctx,{})),[],ctx)
 if(delayed)gate.resolve(['v'])
 const error=await first
 assert.equal(error.kind,r.ERROR_KIND.InvalidArrayLength);assert.equal(error.errorContext,'first')
 assert.deepEqual(await check,dense?[undefined,'payload']:[,'payload'])
 assert.equal((await slot(candidate,0)),error);assert.equal((await slot(old,0)),'head')
 const end=await slot(second,max)
 if(write){assert.equal(await third,end);assert.equal(end.errorContext,'third')}
 else {assert.equal(r.isPoisonError(await third),false);assert.equal(end,error)}
 assert.equal(ctx.execution.fatalError,null);count++
}
console.log({count})
