import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
function watch(x){const s={done:false};Promise.resolve(x).then(value=>Object.assign(s,{done:true,value}));return s}
function gate(kind){const g=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {input:g.promise??g,resolve:x=>g.resolve(x)}}
const rows=[]
for(const producer of Object.values(r.CHAIN_MODE)) for(const consumer of Object.values(r.CHAIN_MODE))
for(const kind of ['ready','sync','native','ordered']) for(const room of [false,true])
for(const add of room?[false,true]:[false]) for(const observe of ['early','fresh']) {
    const ctx={execution:new r.Execution(),errorContext:'received Array entry'}
    const input=gate(kind), hold=gate(kind), original=['A'], wrap=(x,m=producer)=>new r.Chain(x,ctx,m)
    const source=wrap(kind==='ready'?original:kind==='sync'?ready(original):input.input)
    const old=r.capturePath(source,[],ctx,consumer)
    const calls=[], seen={}
    let child,privateSize,priv
    const enter=watch(r.enter(source,[],ctx,{maximumCount:room?2:1,mayPoisonScope:false},inner=>{
        child=inner
        priv=watch(r.run(inner,[],'push',['X'],ctx,{mutationScopeDepth:0}))
        privateSize=watch(r.lookupPath(inner,['length'],ctx))
        return hold.input
    }))
    const target=r.capturePath(source,[],ctx,consumer)
    const sink=new r.ContextChain({h:r.externalState({note(x){
        calls.push(x)
        if(!room)hold.resolve()
        return x
    }})},ctx,{h:{}})
    function read() {
        const n=r.lookupPath(target,['length'],ctx)
        seen.size=watch(n)
        seen.effect=watch(r.run(sink,['h'],'note',[n],ctx,{mutationScopeDepth:1}))
        seen.out=watch(r.export(target,[],ctx))
    }
    if(observe==='early')read()
    if(kind==='native'||kind==='ordered')input.resolve(original)
    rows.push({ctx,target,room,add,observe,producer,consumer,kind,read,child:()=>child,push:()=>priv,privateSize:()=>privateSize,
        seen,calls,hold,old,enter})
}
await new Promise(resolve=>setImmediate(resolve))
for(const p of rows)if(p.observe==='fresh')p.read()
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const p of rows){
    p.before={private:p.privateSize()?.value,returned:p.push()?.value, outside:p.seen.size.value, exported:p.seen.out.done,
        closed:p.enter.done,calls:p.calls.slice()}
    if(p.add)r.run(p.child(),[],'push',['Y'],p.ctx,{mutationScopeDepth:0})
    if(!p.enter.done)p.hold.resolve()
}
await new Promise(resolve=>setImmediate(resolve))
for(const p of rows){
    const expected=p.add?['A','X','Y']:['A','X']
    p.final=p.enter.done&&p.seen.size.value===expected.length&&p.seen.effect.value===expected.length&&
        equal(p.seen.out.value,expected)&&equal(p.calls,[expected.length])&&equal(await r.export(p.old,[],p.ctx),['A'])
}
function point(area,expected,sample,check){
    const bad=sample.filter(x=>!check(x))
    const counts={}
    for(const p of sample){
        const k=p.kind+'/'+p.producer, c=counts[k]??={total:0,selfCompleted:0,privateCommitted:0}
        c.total++;c.selfCompleted+=Number(p.before.closed);c.privateCommitted+=Number(p.before.private===2&&p.before.returned===2)
    }
    return {area,expected,actual:JSON.stringify({cases:sample.length,failures:bad.length,counts,examples:bad.slice(0,4).map(({kind,producer,consumer,observe,before})=>({kind,producer,consumer,observe,before}))}),pass:!bad.length}
}
console.log(JSON.stringify({checkout,points:{
    'received-array-exhausted-allowance':point('progress','The private push has committed. With its only slot spent, the outside length must authorize the host that closes the entry, including when the Array arrived after issuance.',rows.filter(p=>!p.room),p=>p.before.private===2&&p.before.returned===2&&p.before.closed&&p.before.outside===2&&p.before.exported&&equal(p.before.calls,[2])),
    'additional-slot-still-open':point('progress','The same public reader must wait when the body can still push or omit a second item, even though the private receiver already contains two.',rows.filter(p=>p.room),p=>p.before.private===2&&p.before.returned===2&&!p.before.closed&&p.before.outside===undefined&&!p.before.exported&&!p.before.calls.length),
    'original-and-final-values':point('ordering and repair','Every independent close preserves the earlier capture, ordered output and one host call.',rows,p=>p.final)
}}))
