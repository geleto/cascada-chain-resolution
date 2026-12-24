import assert from 'node:assert/strict'
const [rev,method,order,mode,kind='managed',hold='current']=process.argv.slice(2)
const get = file=>import(new URL('../'+rev+'/src/'+file,import.meta.url))
const r=await get('index.js'), {getParentPlacements}=await get('parent-placements.js')
const ctx={execution:new r.Execution(),errorContext:'unobserved prefix'}, mut={mutationScopeDepth:0}
const bind=value=>new r.Chain(value,ctx,r.CHAIN_MODE[mode]), tick=()=>new Promise(setImmediate)
const native={v:1}, child=bind(r.import(native,ctx)), identity=r.lookupPath(child,[],ctx)
const cut=Promise.withResolvers(), pending=Promise.withResolvers(), cause=new Error('pending prefix')
const list=bind(['A','B','C'])
r.run(list,[],'splice',[1,cut.promise],ctx,mut)
let view=list
const args=method==='unshift'?[pending.promise,identity]:[0,0,pending.promise,identity]
if(method==='toSpliced')view=bind(r.run(list,[],method,args,ctx,{}))
else r.run(list,[],method,args,ctx,mut)
const keys=()=>getParentPlacements(identity,ctx).filter(p=>p.parent===view._state.value).map(p=>p.key).sort()
const before=keys()
const held=hold==='held'?bind(r.lookupPath(view,[],ctx)):undefined
const payload=()=>kind==='managed'?pending.resolve(identity):pending.reject(cause)
if(order==='payload-first')payload();else cut.resolve(1)
await tick()
const partial=keys()
if(order==='payload-first')cut.resolve(1);else payload()
await tick()
const settled=keys()
if(kind==='managed'){
    const initial=await r.export(view,[],ctx)
    assert.deepEqual(initial,[{v:1},{v:1},'A','C']);assert.equal(initial[0],initial[1])
}else{
    const failure=await r.getErrors(view,[],ctx)
    assert.equal(failure.cause,cause)
    await r.assignPath(view,[0],0,ctx)
    assert.deepEqual(await r.export(view,[],ctx),[0,{v:1},'A','C'])
}
await r.assignPath(view,[1,'v'],9,ctx)
assert.equal(await r.lookupPath(view,[1,'v'],ctx),9)
if(held)assert.equal(await r.lookupPath(held,[1,'v'],ctx),1)
assert.equal(native.v,1)
assert.equal(ctx.execution.fatalError,null)
console.log(JSON.stringify({rev,method,order,mode,kind,hold,before,partial,settled}))
