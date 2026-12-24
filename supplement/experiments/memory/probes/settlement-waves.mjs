import assert from 'node:assert/strict'
const [rev,order,holds,size='450']=process.argv.slice(2)
const r=await import(new URL('../'+rev+'/src/index.js',import.meta.url))
const n=Number(size),ctx={execution:new r.Execution(),errorContext:'separate delivery waves'}
const mut={mutationScopeDepth:0}, tick=()=>new Promise(setImmediate), gc=()=>{global.gc();return process.memoryUsage().heapUsed}
const bind=x=>new r.Chain(x,ctx), cut=Promise.withResolvers(), target=bind(['A','B','C'])
r.run(target,[],'splice',[1,cut.promise],ctx,mut)
await tick();const initial=gc()
const deliveries=[], views=[], lengths=[]
for(let i=0;i<n;i++){
    const d=Promise.withResolvers();deliveries.push(()=>d.resolve(i))
    const length=r.run(target,[],'push',[d.promise],ctx,mut)
    if(holds==='views')views.push(bind(r.lookupPath(target,[],ctx)))
    if(holds==='lengths')lengths.push(length)
}
await tick();const pending=gc()-initial
function payloads(){for(let i=n-1;i>=0;i--){deliveries[i]();deliveries[i]=undefined}}
if(order==='width-first')cut.resolve(1);else payloads()
await tick();await tick();const first=gc()-initial
if(order==='width-first')payloads();else cut.resolve(1)
await tick();await tick();const settled=gc()-initial
for(let i=0;i<views.length;i++){
    const expected=['A','C',...Array.from({length:i+1},(_,k)=>k)]
    assert.deepEqual(await r.export(views[i],[],ctx),expected)
}
for(let i=0;i<lengths.length;i++)assert.equal(await lengths[i],3+i)
assert.equal((await r.export(target,[],ctx)).length,n+2)
console.log(JSON.stringify({rev,order,holds,n,pending,first,settled}))
