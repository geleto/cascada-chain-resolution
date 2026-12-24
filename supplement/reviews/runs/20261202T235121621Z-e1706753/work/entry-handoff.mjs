import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable,ready}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const watch=x=>{const s={done:false};Promise.resolve(x).then(value=>Object.assign(s,{done:true,value}));return s}
const gate=kind=>{const d=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {input:d.promise??d,resolve:v=>d.resolve(v)}}
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const receiving of Object.values(r.CHAIN_MODE))
for(const kind of ['ready','sync','native','ordered'])for(const lateWrite of [false,true]){
    const ctx={execution:new r.Execution(),errorContext:'open entry identity'}
    const wrap=(x,m=mode)=>new r.Chain(x,ctx,m), child=wrap({tag:'old'})
    const v=r.lookupPath(child,[],ctx), raw=[v,,v], delivery=gate(kind), close=gate(kind)
    const root=wrap(kind==='ready'?raw:kind==='sync'?ready(raw):delivery.input)
    const before=r.capturePath(root,[],ctx,receiving)
    let inner,privateAfter,privateCount
    const opened=r.enter(root,[],ctx,{maximumCount:1,mayPoisonScope:false},ref=>{
        inner=ref
        privateCount=watch(r.run(ref,[],'push',[r.lookupPath(child,[],ctx)],ctx,{mutationScopeDepth:0}))
        privateAfter=r.capturePath(ref,[],ctx,receiving)
        return close.input
    })
    const publicAfter=r.capturePath(root,[],ctx,receiving)
    const length=watch(r.lookupPath(publicAfter,['length'],ctx))
    const parentCount=watch(r.run(root,[],'push',['P'],ctx,{mutationScopeDepth:0}))
    const parent=r.capturePath(root,[],ctx,receiving),effects=[]
    const sink=new r.ContextChain({h:r.externalState({inspect(b,i,a,l){
        const sameChild=b[0], sparse=x=>!Object.hasOwn(x,1)&&x[0]===sameChild&&x[2]===sameChild&&x[0].tag==='old'
        effects.push({lengths:[b.length,i.length,a.length,l.length],sameRoot:i===a,otherRoots:b!==i&&b!==a&&b!==l&&l!==i&&l!==a,
            holesAndChildren:[b,i,a,l].every(sparse)&&[i,a,l].every(x=>x[3]===sameChild),parentLast:l[4]})
        return 'observed'
    }})},ctx,{h:{}})
    const args=[before,privateAfter,publicAfter,parent].map(x=>r.lookupPath(x,[],ctx))
    const host=watch(r.run(sink,['h'],'inspect',args,ctx,{mutationScopeDepth:1}))
    if(kind==='native'||kind==='ordered')delivery.resolve(raw)
    await tick()
    const at={privateCount:privateCount.value,length:length.value??null,effects:effects.length}
    r.assignPath(child,['tag'],'later',ctx)
    if(lateWrite)r.run(inner,[],'push',[],ctx,{mutationScopeDepth:0})
    close.resolve();await opened;await tick()
    const expected={lengths:[3,4,4,5],sameRoot:!lateWrite,otherRoots:true,holesAndChildren:true,parentLast:'P'}
    const ok=equal(effects,[expected])&&host.value==='observed'&&length.value===4&&parentCount.value===5&&
        (await r.lookupPath(child,['tag'],ctx))==='later'
    rows.push({mode,receiving,kind,lateWrite,at,actual:effects[0],ok})
}
function point(area,expected,check){
    const bad=rows.filter(x=>!check(x)),timing={}
    for(const x of rows){const k=x.kind+'/'+x.at.length;timing[k]=(timing[k]??0)+1}
    return {area,expected,actual:JSON.stringify({cases:rows.length,failures:bad.length,lengthBeforeClose:timing,examples:bad.slice(0,4)}),pass:!bad.length}
}
console.log(JSON.stringify({checkout,points:{
 'identity-decision-still-outstanding':point('progress','A positive push has spent the only slot. The later optional zero-argument push can still separate the public and private identities. The host that compares them must wait.',x=>x.at.privateCount===4&&x.at.effects===0),
 'historical-root-partition-and-parent':point('representation and identity','A single native call observes the old and new root partitions, sparse membership, shared child, ordered parent append and captured old tag across all nine handoffs.',x=>x.ok)
}}))
