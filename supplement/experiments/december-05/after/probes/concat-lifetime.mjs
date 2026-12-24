import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const r=await import(pathToFileURL(path.resolve(process.argv[2],'src/index.js')))
function issue(keep){
 const ctx={execution:new r.Execution(), errorContext:'failed Complete concat'}
 const child={n:1}, pending=Promise.withResolvers(), fail=Promise.withResolvers(), e=r.validationError('failed part',ctx,r.ERROR_KIND.OperationInputFailed)
 const a=new r.Chain([],ctx,r.CHAIN_MODE.Complete), holder=keep && new r.Chain(child,ctx)
 const result=r.run(a,[],'concat',[[child],fail.promise,pending.promise],ctx,{})
 fail.resolve(e)
 return {ctx,ref:new WeakRef(child),holder,result,pending,e}
}
const cases=[issue(false),issue(true)]
for(let i=0;i<8;i++){await new Promise(setImmediate);global.gc()}
for(const {ctx,ref,holder,result,pending,e} of cases){
 console.log({held:!!holder,live:!!ref.deref()})
 assert.equal(Boolean(ref.deref()),Boolean(holder))
 if(holder)assert.equal(await r.lookupPath(holder,['n'],ctx),1)
 pending.resolve([]);assert.equal(await result,e)
}
