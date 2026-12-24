import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
const [rev, name, size = '96'] = process.argv.slice(2)
const n=Number(size), refs={view:[],region:[]}, tick=()=>new Promise(setImmediate)
globalThis.studyTrack=(name,value)=>refs[name].push(new WeakRef(value))
registerHooks({load(url, context, next) {
    const mod=next(url,context)
    let anchor, kind
    if(url.endsWith('/src/array-view.js')) { anchor='constructor(source, operationContext, start = 0, end, prefix) {';kind='view' }
    if(url.endsWith('/src/array-region.js')) { anchor='super(span(0))';kind='region' }
    if(!anchor)return mod
    const src=String(mod.source)
    assert.equal(src.split(anchor).length,2)
    return {...mod,source:src.replace(anchor,anchor+"\n        globalThis.studyTrack('"+kind+"',this)")}
}})
const r=await import(new URL('../'+rev+'/src/index.js',import.meta.url))
const ctx={execution:new r.Execution(),errorContext:'view lifetime'}, mut={mutationScopeDepth:0}
let target=new r.Chain(['A','B','C'],ctx)
const gate=Promise.withResolvers(), releases=[], held=[], lengths=[]
r.run(target,[],'splice',[1,gate.promise],ctx,mut)
refs.view.length=refs.region.length=0
for(let i=0;i<n;i++) {
    const input=Promise.withResolvers()
    releases.push(()=>input.resolve(i))
    const result=r.run(target,[],name.startsWith('unshift')?'unshift':'push',[input.promise],ctx,mut)
    if(name.endsWith('-views'))held.push(new r.Chain(r.lookupPath(target,[],ctx),ctx))
    if(name.endsWith('-lengths'))lengths.push(result)
}
const created=Object.fromEntries(Object.entries(refs).map(([k,v])=>[k,v.length]))
async function live() {
    await tick();global.gc();await tick();global.gc()
    return Object.fromEntries(Object.entries(refs).map(([k,v])=>[k,v.reduce((a,ref)=>a+Number(ref.deref()!==undefined),0)]))
}
const pending=await live()
releases.forEach(f=>f());releases.length=0;gate.resolve(1)
const settled=await live()
const end=await r.export(target,[],ctx)
assert.equal(end.length,n+2)
for(let i=0;i<lengths.length;i++)assert.equal(await lengths[i],3+i)
for(let i=0;i<held.length;i++)assert.equal((await r.export(held[i],[],ctx)).length,i+3)
for(const v of held)r.assignPath(v,[],undefined,ctx)
r.assignPath(target,[],undefined,ctx);target=undefined;held.length=lengths.length=0
const released=await live()
console.log(JSON.stringify({rev,name,n,created,pending,settled,released}))
