import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const r=await import(pathToFileURL(path.resolve(process.argv[2],'src/index.js')))
const M={mutationScopeDepth:0}
let observations=0
for(const close of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'bounded skip'},e=r.createPoisonError('missing',ctx)
 const a=new r.Chain([],ctx), sink=new r.Chain([],ctx), seen=[]
 r.appendMissingOutput(a,e,ctx);r.run(a,[],'push',['V'],ctx,M)
 let cursor=r.iterate(a,[],ctx,{windowEnd:1,metadata:['index0'],onSkip(from,to,cause,count,markers){
   seen.push([from,to,count]);r.appendMissingOutput(sink,cause,ctx,markers);cursor.setWindow(0,2)
 }})
 const step=await cursor.next()
 assert.deepEqual(seen,[[0,1,1]]);assert.equal(await step.metadata.index0,1)
 assert.equal(await r.lookupPath(step.value,[],ctx),'V');assert.equal(await r.getErrors(sink,[0],ctx),e)
 if(close) assert.equal((await cursor.return()).done,true)
 else await assert.rejects(cursor.next(),cause=>cause===e)
 assert.equal((await cursor.next()).done,true);observations++
}
for(const method of ['sort','toSorted'])for(const mode of Object.values(r.CHAIN_MODE)){
 const ctx={execution:new r.Execution(),errorContext:'host copied at admission'}, base=[2,,1], counts={lists:0,access:0}
 Object.defineProperty(base,1,{enumerable:true,get(){counts.access++;throw Error('accessor data is absent')}})
 Object.freeze(base)
 const a=new r.ContextChain(new Proxy(base,{ownKeys(x){counts.lists++;return Reflect.ownKeys(x)}}),ctx,undefined,mode)
 const before=r.capturePath(a,[],ctx), result=new r.Chain(r.run(a,[],method,[(a,b)=>a-b],ctx,method==='sort'?M:{}),ctx)
 assert.deepEqual(await r.export(result,[],ctx),method==='sort'?[1,2,,]:[1,2,undefined])
 assert.deepEqual(await r.export(before,[],ctx),[2,,1]);assert.equal(base[0],2);assert.equal(base[2],1)
 assert.equal(counts.access,0);observations++
}
console.log({observations})
