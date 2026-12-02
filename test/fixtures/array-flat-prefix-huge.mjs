import assert from 'node:assert/strict'
import * as r from '../../src/index.js'
const tick=()=>new Promise(setImmediate),rows=[],watch=v=>{const s={pending:true};if(v?.then)v.then(value=>Object.assign(s,{pending:false,value}),error=>Object.assign(s,{pending:false,error}));else Object.assign(s,{pending:false,value:v});return s}
for(const mode of [1,2])for(const depth of [2**20,2**54,Number.MAX_VALUE]){
 const ctx={execution:new r.Execution(),errorContext:'partial finite huge'},wrap=v=>new r.Chain(v,ctx,mode),p=Promise.withResolvers(),a=['A'];a.push(a,p.promise)
 const source=wrap([a]),start=performance.now(),out=wrap(r.run(source,[],'flat',[depth],ctx,{})),first=watch(r.lookupPath(out,[1],ctx));await tick()
 assert.equal(first.value,'A');const index=depth===2**20?depth-1:0xfffffffe,last=watch(r.lookupPath(out,[index],ctx));await tick();assert.equal(last.value,'A')
 p.resolve([]);await tick();await tick();assert.equal(ctx.execution.fatalError,null)
 if(depth===2**20)assert.equal(await r.lookupPath(out,['length'],ctx),depth+2)
 rows.push({mode,depth,seconds:(performance.now()-start)/1000})
}
// A late empty side must disappear before a second unresolved side. Retained
// boundary Arrays and low depth bits survive an enormous unary cycle.
for(const mode of [1,2])for(const depth of [2**20,2**54,Number.MAX_VALUE]){
 const ctx={execution:new r.Execution(),errorContext:'partial finite empty exits'},wrap=v=>new r.Chain(v,ctx,mode),p=Promise.withResolvers(),tail=Promise.withResolvers(),a=[];a.push(p.promise,a)
 const source=wrap([a,tail.promise]),out=wrap(r.run(source,[],'flat',[depth],ctx,{})),first=watch(r.lookupPath(out,[0],ctx));await tick();assert(first.pending)
 p.resolve([]);await tick();await tick();assert(!first.pending);assert.equal(await r.lookupPath(out,[0,'length'],ctx),0)
 assert.equal(await r.lookupPath(out,[1,'length'],ctx),2);tail.resolve([]);await tick();assert.equal(await r.lookupPath(out,['length'],ctx),2)
 rows.push({mode,depth,empty:true})
}
for(const leaf of ['empty','nested-empty','cycle'])for(const depth of [2**20,2**54]){
 const ctx={execution:new r.Execution(),errorContext:'partial finite late cycle'},wrap=v=>new r.Chain(v,ctx,2),p=Promise.withResolvers(),tail=Promise.withResolvers(),a=[];a.push(p.promise,a,tail.promise)
 const source=wrap([a]),out=wrap(r.run(source,[],'flat',[depth],ctx,{})),first=watch(r.lookupPath(out,[0],ctx));await tick();assert(first.pending)
 const value=leaf==='nested-empty'?[[]]:[];if(leaf==='cycle')value.push(value)
 p.resolve(value);await tick();await tick();assert(!first.pending,`${leaf}, depth=${depth}`)
 if(leaf==='cycle')assert.equal(await r.lookupPath(out,[0,'length'],ctx),1)
 else assert.equal(await r.lookupPath(out,[0,'length'],ctx),0)
 tail.resolve([]);await tick();assert.equal(ctx.execution.fatalError,null)
 rows.push({leaf,depth})
}
assert.equal(rows.length, 18)
console.log(JSON.stringify({cases:rows.length}))
