import assert from 'node:assert/strict'
const [rev,distribution,holding,size='128']=process.argv.slice(2)
const n=Number(size), imp=f=>import(new URL('../'+rev+'/src/'+f,import.meta.url))
const r=await imp('index.js'), {getParentPlacements}=await imp('parent-placements.js')
const ctx={execution:new r.Execution(),errorContext:'managed child histories'}, mut={mutationScopeDepth:0}
const chain=x=>new r.Chain(x,ctx), tick=()=>new Promise(setImmediate), heap=()=>{global.gc();return process.memoryUsage().heapUsed}
const identities=Array.from({length:distribution==='shared'?1:n},(_,i)=>chain(r.import({v:i},ctx)))
const ids=identities.map(c=>r.lookupPath(c,[],ctx)), target=chain(['A','B','C']),cut=Promise.withResolvers()
r.run(target,[],'splice',[1,cut.promise],ctx,mut)
await tick();const start=heap(), holders=[], deliveries=[]
for(let i=0;i<n;i++){
    const d=Promise.withResolvers()
    deliveries.push(()=>d.resolve(ids[i%ids.length]))
    r.run(target,[],'push',[d.promise],ctx,mut)
    if(holding==='all')holders.push(chain(r.lookupPath(target,[],ctx)))
}
await tick();const pending=heap()-start
for(let i=n-1;i>=0;i--)deliveries[i]();deliveries.length=0;await tick()
cut.resolve(1);await tick();await tick()
const settled=heap()-start
const roots=new Set([target._state.value,...holders.map(c=>c._state.value)])
let parentKeys=0
for(const id of ids)parentKeys+=getParentPlacements(id,ctx).filter(p=>roots.has(p.parent)).length
const expectedKeys=holding==='all'?n*(n+1)/2:n
assert.equal(parentKeys,expectedKeys)
const copy=await r.export(target,[],ctx)
assert.equal(copy.length,n+2);assert.equal(copy[2]===copy.at(-1),distribution==='shared')
if(holding==='all')assert.equal((await r.export(holders[0],[],ctx)).length,3)
await r.assignPath(target,[2,'v'],77,ctx)
if(holding==='all')assert.equal(await r.lookupPath(holders[0],[2,'v'],ctx),0)
assert.equal(await r.lookupPath(identities[0],['v'],ctx),0)
console.log(JSON.stringify({rev,distribution,holding,n,pending,settled,parentKeys}))
