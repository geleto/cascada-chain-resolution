import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const {instrumentRuntime}=await load('test/runtime-transform.js')
let phase,counts,views,sourceId
const ids=new WeakMap()
globalThis.cutCalls=(name,owner)=>{
 const row=counts[phase]??={};row[name]=(row[name]??0)+1
 if(owner){
   if(!ids.has(owner))ids.set(owner,++sourceId)
   ;(views[phase]??=new Set()).add(ids.get(owner))
 }
}
const at=(key,name,owner)=>[key,key+'\n globalThis.cutCalls('+JSON.stringify(name)+(owner?', '+owner:'')+');']
const measuring=process.argv[3]!=='plain'
const counted=measuring&&instrumentRuntime([
 ['array-view.js',[at('    static captureAfterPrefix(owner, first, ctx) {','requests','owner')]],
 ['property-versions.js',[at('    for (const [sourceKey, version] of ownPlacementVersionEntries(source, operationContext)) {','visits'),at('        const targetKey = String(index + destinationOffset)','copies')]]])
const r=await load('src/index.js'),tick=()=>new Promise(setImmediate)
const rows=[]
async function run(n,readers,when,kind){
 phase='setup';counts={};views={};sourceId=0
 const ctx={execution:new r.Execution(),errorContext:'paced siblings'},mode=r.CHAIN_MODE.Unordered
 const w=v=>new r.Chain(v,ctx,mode),open=Promise.withResolvers(),payload=Promise.withResolvers()
 const src=w(r.run(w(['P']),[],'concat',[Array.from({length:n},(_,i)=>i),open.promise],ctx,{}))
 for(let i=1;i<=n;i++)r.assignPath(src,[i],kind==='pending'?payload.promise:'original',ctx)
 const opts=()=>({windowEnd:1,onSkip(){throw Error('unanticipated skip')},metadata:['index0']})
 const old=Array.from({length:readers},()=>r.iterate(src,[],ctx,opts()))
 let ok=true
 const takeHead=async c=>{
  const p=await c.next();ok&&=!p.done&&await p.metadata.index0===0&&await r.lookupPath(p.value,[],ctx)==='P'
  r.assignPath(p.value,[],null,ctx)
 }
 for(const c of old)await takeHead(c)
 // All readers now own the same generation, have received P, and have no outstanding credit.
 const edit=()=>r.assignPath(src,[1],'new',ctx)
 if(when==='before')edit()
 phase='suspend'
 function demand(c){
   const o={done:false}
   c.next().then(v=>Object.assign(o,{done:true,v}),e=>Object.assign(o,{done:true,e}))
   return o
 }
 const waiting=old.map(demand)
 await tick();const blocked=waiting.every(x=>!x.done)
 phase='edit'
 if(when==='after')edit()
 const fresh=r.iterate(src,[],ctx,opts());await takeHead(fresh)
 phase='fresh';const newRequest=demand(fresh);await tick();ok&&=!newRequest.done
 phase='release'
 for(const c of old)c.setWindow(1,2)
 fresh.setWindow(1,2)
 await tick()
 const early=[...waiting,newRequest].every(s=>s.done&&!s.v?.done&&s.v?.index===1)
 const oldAnswers=waiting.map(s=>s.v?r.lookupPath(s.v.value,[],ctx):undefined)
 const newAnswer=newRequest.v?r.lookupPath(newRequest.v.value,[],ctx):undefined
 for(const c of [...old,fresh])ok&&=(await c.return()).done
 phase='settle'
 payload.resolve('original');open.resolve(['end']);await tick()
 const values=await Promise.all(oldAnswers)
 ok&&=values.every(v=>v==='original')&&await newAnswer===(when==='unchanged'?'original':'new')&&await r.lookupPath(src,[n+1],ctx)==='end'
 rows.push({n,readers,when,kind,blocked,early,ok,counts,views:Object.fromEntries(Object.entries(views).map(([k,s])=>[k,[...s]]))})
}
for(const n of [8,32,128])for(const readers of [1,4,8])for(const when of ['before','after','unchanged'])for(const kind of ['ready','pending'])await run(n,readers,when,kind)
if(measuring)counted('shared suffix')
function point(area,expected,xs,f){
 const bad=xs.filter(x=>!f(x))
 return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,examples:xs.filter(x=>x.kind==='pending'&&x.when==='after').map(x=>({n:x.n,r:x.readers,counts:x.counts,views:x.views})),bad:bad.slice(0,2)}),pass:!bad.length}
}
console.log(JSON.stringify({checkout,points:{
 ...(measuring?{'shared-suffix-work':point('work','For simultaneous readers of one continuously protected Array and cut, form at most one copy of each unchanged suffix version while every request waits for credit.',rows.filter(x=>x.readers>1),x=>x.counts.suspend?.requests===x.readers&&x.views.suspend.length===1&&x.counts.suspend.copies<=x.n),
 'single-reader-owns-copy':point('work','One reader traverses all edited suffix versions once. This is a positive control for both counters and every tested size.',rows.filter(x=>x.readers===1),x=>x.counts.suspend?.requests===1&&x.counts.suspend.visits===x.n&&x.counts.suspend.copies===x.n)}:{}),
 'capture-before-and-after-write':point('ordering and repair','Every blocked request stays pending until credit, delivers index 1 before the unresolved payload, and uses its captured version. A fresh cursor after an edit sees new.',rows,x=>x.blocked&&x.early&&x.ok)
}}))
