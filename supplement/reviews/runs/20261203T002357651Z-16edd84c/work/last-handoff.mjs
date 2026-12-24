import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
async function setup(representation,pacing,mode,route,n){
    const ctx={execution:new r.Execution(),errorContext:'last known item'}
    const sourceMode=r.CHAIN_MODE.Unordered, wrap=v=>new r.Chain(v,ctx,sourceMode)
    const tokens=Array.from({length:n},(_,i)=>({tag:i,token:()=>i}))
    const refs=tokens.map(x=>new WeakRef(x.token))
    const from=wrap(tokens), source=representation==='direct'?from:wrap(r.run(from,[],'concat',[[]],ctx,{}))
    const history=route==='history'?r.capturePath(source,[],ctx):undefined
    const facts=()=>({bindingMode:mode,metadata:['index0','last'],...(pacing==='single'?{windowEnd:1,onSkip(){throw Error('unexpected skip')}}:{})})
    const reader=r.iterate(source,[],ctx,facts())
    const other=route==='lagging'?r.iterate(source,[],ctx,facts()):undefined
    const count=route==='short'?n-1:n,order=[]
    async function consume(cursor,n){
        for(let i=0;i<n;i++){
            if(pacing==='single')cursor.setWindow(i,i+1)
            const step=await cursor.next(),j=await step.metadata.index0
            const tag=await r.lookupPath(step.value,['tag'],ctx)
            order.push([j,tag,await step.metadata.last])
            r.assignPath(step.value,[],null,ctx)
        }
    }
    await consume(reader,count)
    if(other)await consume(other,n-1)
    for(const x of [source,from])r.assignPath(x,[],null,ctx)
    return {representation,pacing,mode,route,n,ctx,refs,reader,other,history,order}
}
const cases=[]
for(const repr of ['direct','concat'])for(const pace of ['single','all'])for(const mode of Object.values(r.CHAIN_MODE))
for(const route of ['finished','short','history','lagging'])for(const n of [1,4])cases.push(await setup(repr,pace,mode,route,n))
for(let i=0;i<12;i++){await tick();global.gc()}
const rows=[]
for(const c of cases){
    const {n,route,refs,ctx}=c,alive=refs.map(x=>!!x.deref())
    let exact=c.order.every(([index,tag,last])=>index===tag&&last===(index===n-1))
    if(c.history) exact&&=refs.every((ref,i)=>ref.deref()===r.lookupPath(c.history,[i,'token'],ctx))
    if(route==='short'||route==='lagging'){
        const cursor=c.other??c.reader
        if(c.pacing==='single')cursor.setWindow(n-1,n)
        const next=await cursor.next()
        exact&&=(await r.lookupPath(next.value,['token'],ctx))===refs[n-1].deref()&&await next.metadata.last
    }
    if(c.pacing==='single')c.reader.setWindow(n,n+1)
    exact&&=(await c.reader.next()).done&&(await c.reader.return()).done&&(await c.reader.next()).done
    if(c.other)await c.other.return()
    rows.push({repr:c.representation,pacing:c.pacing,mode:c.mode,route,n,alive,exact})
}
function report(expected,items,f){
    const bad=items.filter(x=>!f(x))
    return {area:'ownership',expected,actual:JSON.stringify({cases:items.length,failures:bad.length,held:items.reduce((n,x)=>n+x.alive.filter(Boolean).length,0),examples:bad.slice(0,4)}),pass:!bad.length}
}
console.log(JSON.stringify({checkout,points:{
 'last-item-handoff':report('All data transferred from a fully enumerated ready source can collect before the consumer asks for terminal done.',rows.filter(x=>x.route==='finished'),x=>x.alive.every(v=>!v)&&x.exact),
 'one-item-still-owed':report('A cursor one item short, a lagging reader and a saved Array still return the exact owed function. The fully exhausted cursor next reports done.',rows.filter(x=>x.route!=='finished'),x=>x.exact&&(x.route==='history'?x.alive.every(Boolean):x.alive.at(-1)))
}}))
