import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
const [rev,method='unshift',ordering='payload-first']=process.argv.slice(2)
const url=f=>new URL('../'+rev+'/src/'+f,import.meta.url)
const r=await import(url('index.js'))
const {getParentPlacements}=await import(url('parent-placements.js'))
const ctx={execution:new r.Execution(),errorContext:'parent probe'}, mut={mutationScopeDepth:0}
const native={v:1}
const child=new r.Chain(r.import(native,ctx),ctx)
const list=new r.Chain(['A','B','C'],ctx)
const count=Promise.withResolvers(), payload=Promise.withResolvers()
r.run(list,[],'splice',[1,count.promise],ctx,mut)
const identity=r.lookupPath(child,[],ctx)
const view=method==='toSpliced'?new r.Chain(r.run(list,[],method,[0,0,payload.promise,identity],ctx,{}),ctx):list
if(method==='splice')r.run(list,[],method,[0,0,payload.promise,identity],ctx,mut)
if(method==='unshift')r.run(list,[],method,[payload.promise,identity],ctx,mut)
const parentKeys=()=>getParentPlacements(identity,ctx).filter(p=>p.parent===view._state.value).map(p=>p.key).sort()
const before=parentKeys()
const captured=new r.Chain(r.lookupPath(view,[],ctx),ctx)
let priorIndex0=r.lookupPath(captured,[0],ctx)
let knownSibling=r.lookupPath(captured,[1,'v'],ctx)
assert.equal(knownSibling,1)
const afterSiblingRead=parentKeys()
if(ordering==='payload-first'){payload.resolve(identity);await new Promise(setImmediate)}else {count.resolve(1);await new Promise(setImmediate)}
const partial=parentKeys()
if(ordering==='payload-first')count.resolve(1);else payload.resolve(identity)
await new Promise(setImmediate)
assert.equal(await priorIndex0,identity)
const settled=parentKeys()
const beforeMutation=await r.export(captured,[],ctx)
assert.equal(beforeMutation[0],beforeMutation[1])
r.assignPath(view,[1,'v'],9,ctx)
assert.equal(await r.lookupPath(captured,[1,'v'],ctx),1)
assert.equal(await r.lookupPath(view,[1,'v'],ctx),9)
assert.equal(native.v,1)
console.log(JSON.stringify({rev,method,ordering,before,afterSiblingRead,partial,settled}))

