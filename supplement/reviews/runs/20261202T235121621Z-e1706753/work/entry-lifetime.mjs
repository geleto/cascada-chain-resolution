import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]), load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
async function issue(mode,n,kind,keep){
    const ctx={execution:new r.Execution(),errorContext:'retired append layouts'}
    const make=()=>kind==='native'?Promise.withResolvers():new OrderedThenable()
    const first=make(), entries=[], gates=[]
    const earlier={name:'A',token:()=>1}, later={name:'B',token:()=>2}
    const refs=[new WeakRef(earlier.token),new WeakRef(later.token)]
    const root=new r.Chain([earlier],ctx,mode)
    const earlierAlias=new r.Chain(earlier,ctx,mode),laterAlias=new r.Chain(later,ctx,mode)
    const access={maximumCount:1,mayPoisonScope:false}
    entries.push(r.enter(root,[],ctx,access,()=>first.promise??first))
    let entered=root
    for(let depth=0;depth<n;depth++) {
        const g=make();gates.push(g)
        entries.push(r.enter(entered,[],ctx,access,x=>{entered=x;return g.promise??g}))
    }
    const length=r.lookupPath(root,['length'],ctx)
    r.run(entered,[],'push',[r.lookupPath(laterAlias,[],ctx)],ctx,{mutationScopeDepth:0})
    const history=keep?r.capturePath(root,[],ctx):undefined
    for (const g of gates.toReversed()) {g.resolve();await tick()}
    first.resolve()
    await Promise.all(entries)
    const size=await length
    r.assignPath(root,[],null,ctx)
    for(const alias of [earlierAlias,laterAlias]){
        r.assignPath(alias,['name'],'later',ctx)
        r.assignPath(alias,[],null,ctx)
    }
    return {ctx,mode,n,kind,keep,refs,size,history}
}
const cases=[]
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
for(const n of [4,16])for(const kind of ['native','ordered'])for(const keep of [false,true])
    cases.push(await issue(mode,n,kind,keep))
for(let round=0;round<12;round++){await tick();global.gc()}
const rows=[]
for(const c of cases){
 const alive=c.refs.map(x=>!!x.deref()), labels=c.keep?[await r.lookupPath(c.history,[0,'name'],c.ctx),await r.lookupPath(c.history,[1,'name'],c.ctx)]:[]
 rows.push({n:c.n,mode:c.mode,kind:c.kind,keep:c.keep,alive,labels,size:c.size})
 if(c.keep)r.assignPath(c.history,[],null,c.ctx)
}
function point(expected,group,check){const bad=group.filter(x=>!check(x));return {area:'ownership',expected,actual:JSON.stringify({cases:group.length,failures:bad.length,bothAlive:group.filter(x=>x.alive.every(Boolean)).length,examples:bad.slice(0,2)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'sealed-entries-retire':point('After all issuers close and all data holders clear, the returned numeric length is 2 and both old child tokens can collect.',rows.filter(x=>!x.keep),x=>x.size===2&&x.alive.every(v=>!v)),
 'saved-history-retains-both':point('An independent snapshot keeps both original child tokens and their old names after writes through aliases.',rows.filter(x=>x.keep),x=>x.size===2&&x.alive.every(Boolean)&&x.labels.join(',')==='A,B')
}}))
