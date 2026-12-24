import assert from 'node:assert/strict'
const [rev,method,ordering,action]=process.argv.slice(2)
const get=name=>import(new URL('../'+rev+'/src/'+name,import.meta.url))
const r=await get('index.js'),{getParentPlacements}=await get('parent-placements.js')
const ctx={execution:new r.Execution(),errorContext:'independent sibling'},mut={mutationScopeDepth:0}
const chain=x=>new r.Chain(x,ctx),tick=()=>new Promise(setImmediate)
const native={v:1}, child=chain(r.import(native,ctx)), id=r.lookupPath(child,[],ctx)
const a=Promise.withResolvers(), b=Promise.withResolvers(), cut=Promise.withResolvers()
const source=chain(['A','B','C'])
r.run(source,[],'splice',[1,cut.promise],ctx,mut)
const operands=[a.promise,b.promise,id]
let out=source
if(method==='push'||method==='unshift')r.run(source,[],method,operands,ctx,mut)
else if(method==='splice')r.run(source,[],'splice',[0,0,...operands],ctx,mut)
else if(method==='toSpliced')out=chain(r.run(source,[],'toSpliced',[0,0,...operands],ctx,{}))
else if(method==='concat')out=chain(r.run(chain(operands),[],'concat',[r.lookupPath(source,[],ctx)],ctx,{}))
else throw Error(method)
const history=chain(r.lookupPath(out,[],ctx)), keys=()=>getParentPlacements(id,ctx).filter(p=>p.parent===history._state.value).map(p=>p.key).sort()
const initial=keys()
let first
if(ordering==='payload-first'){b.resolve(id);await tick();first=keys();cut.resolve(1)}
else {cut.resolve(1);await tick();first=keys();b.resolve(id)}
await tick()
const partial=keys()
const off=method==='push'?2:0
const len=r.lookupPath(history,['length'],ctx)
const available=r.lookupPath(history,[off+1,'v'],ctx)
let selected=false,lengthAvailable=false
Promise.resolve(available).then(v=>{assert.equal(v,1);selected=true})
Promise.resolve(len).then(v=>{assert.equal(v,5);lengthAvailable=true})
await tick();assert(selected&&lengthAvailable,'selected child and shape must progress with independent sibling pending')
if(action==='replace'){
    await r.assignPath(out,[off+1,'v'],9,ctx)
    assert.equal(await r.lookupPath(history,[off+1,'v'],ctx),1)
}else if(action==='drop')await r.assignPath(out,[],undefined,ctx)
a.resolve(0);await tick()
const expected=method==='push'?['A','C',0,{v:1},{v:1}]:[0,{v:1},{v:1},'A','C']
const output=await r.export(history,[],ctx)
assert.deepEqual(output,expected);assert.equal(output[off+1],output[off+2])
assert.equal(native.v,1);assert.equal(ctx.execution.fatalError,null)
console.log(JSON.stringify({rev,method,ordering,action,initial,first,partial,settled:keys()}))
