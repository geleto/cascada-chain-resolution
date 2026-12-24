import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
const [revision, holding='current', rawN='450']=process.argv.slice(2)
const n=Number(rawN), regions=[]
globalThis.handoffRecordRegion = region => regions.push(new WeakRef(region))
registerHooks({load(url,context,next){
    const mod=next(url,context)
    if(!url.endsWith('/src/array-region.js'))return mod
    const src=String(mod.source), anchor='super(span(0))'
    assert.equal(src.split(anchor).length,2)
    return {...mod,source:src.replace(anchor,anchor+'\n        globalThis.handoffRecordRegion(this)')}
}})
const r=await import(new URL('../'+revision+'/src/index.js',import.meta.url))
const ctx={execution:new r.Execution(),errorContext:'region obligations'},mut={mutationScopeDepth:0}
const bind=x=>new r.Chain(x,ctx), tick=()=>new Promise(setImmediate)
const cut=Promise.withResolvers(),inputs=[],lengths=[],views=[],points=[]
const target=bind(['A','B','C'])
r.run(target,[],'splice',[1,cut.promise],ctx,mut)
regions.length=0
for(let i=0;i<n;i++){
    const input=Promise.withResolvers();inputs.push(input)
    const length=r.run(target,[],'push',[input.promise],ctx,mut)
    if(holding==='lengths')lengths.push(length)
    if(holding==='views')views.push(bind(r.lookupPath(target,[],ctx)))
    if(holding==='points' && (i+1)%10===0)points.push({value:r.lookupPath(target,[i+2],ctx),expected:i})
}
async function observe(){
    await tick();global.gc();await tick();global.gc()
    const counts={live:0,owners:0,noOwnersOrSelections:0,gates:0,readers:0,indexes:0,shape:0,sequence:0,settlement:0,unwatch:0}
    const baseParts=new Set()
    for(const ref of regions){
        const x=ref.deref()
        if(!x)continue
        counts.live++
        const owners=x.producers?.backing.owners.size??0
        if(owners)counts.owners++
        if(x.gates?.size)counts.gates++
        if(x.readers?.size)counts.readers++
        if(x.indexed?.size)counts.indexes++
        if(!owners&&!x.gates?.size&&!x.readers?.size&&!x.indexed?.size)counts.noOwnersOrSelections++
        if(x.shape)counts.shape++
        if(x.sequence){counts.sequence++;if(x.sequence.parts)baseParts.add(x.sequence.parts[0])}
        if(x.settlement)counts.settlement++
        if(x.unwatch)counts.unwatch++
    }
    return {...counts,distinctLeftParts:baseParts.size}
}
const before=await observe()
for(let i=n-1;i>=0;i--)inputs[i].resolve(i)
inputs.length=0
const payloads=await observe()
cut.resolve(1);const settled=await observe()
for(let i=0;i<lengths.length;i++)assert.equal(await lengths[i],i+3)
for(const x of points)assert.equal(await x.value,x.expected)
for(let i=0;i<views.length;i++)assert.equal(await r.lookupPath(views[i],['length'],ctx),i+3)
assert.equal((await r.export(target,[],ctx)).length,n+2)
for(const view of views)r.assignPath(view,[],undefined,ctx)
views.length=points.length=lengths.length=0;r.assignPath(target,[],undefined,ctx)
const released=await observe()
console.log(JSON.stringify({revision,holding,n,before,payloads,settled,released}))
