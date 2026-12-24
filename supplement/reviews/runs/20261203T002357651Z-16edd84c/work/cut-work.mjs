import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const {instrumentRuntime}=await load('test/runtime-transform.js')
let phase='setup',counts
globalThis.countCut=k=>{const c=counts[phase]??={};c[k]=(c[k]??0)+1}
const at=(anchor,key)=>[anchor,anchor+'\n globalThis.countCut('+JSON.stringify(key)+');']
const verify=instrumentRuntime([
 ['array-view.js',[at('    static captureAfterPrefix(owner, first, ctx) {','cuts')]],
 ['property-versions.js',[at('    for (const [sourceKey, version] of ownPlacementVersionEntries(source, operationContext)) {','listed'),at('        const targetKey = String(index + destinationOffset)','copied')]]])
const r=await load('src/index.js'),tick=()=>new Promise(setImmediate),rows=[]
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
for(const overlay of ['none','ready','pending'])for(const route of ['return','consume'])for(const n of [8,32,128]){
 phase='setup';counts={}
 const ctx={execution:new r.Execution(),errorContext:'cost at cut'},w=v=>new r.Chain(v,ctx,mode)
 const gate=Promise.withResolvers(),payload=Promise.withResolvers()
 const parent=w(['P']),tail=Array.from({length:n},(_,i)=>i)
 const source=w(r.run(parent,[],'concat',[tail,gate.promise],ctx,{}))
 if(overlay!=='none')for(let i=1;i<=n;i++)r.assignPath(source,[i],overlay==='ready'?'edit':payload.promise,ctx)
 const options=mode===r.CHAIN_MODE.Unordered?{windowEnd:1,onSkip(){throw Error('unexpected skip')},metadata:['index0']}:{metadata:['index0']}
 const c=r.iterate(source,[],ctx,options)
 phase='first'
 const first=await c.next()
 let exact=!(first.done)&&await r.lookupPath(first.value,[],ctx)==='P'&&await first.metadata.index0===0
 r.assignPath(first.value,[],null,ctx)
 phase='after'
 if(route==='return')exact&&=(await c.return()).done
 else{
   if(mode===r.CHAIN_MODE.Unordered)c.setWindow(1,2)
   const second=await c.next()
   exact&&=(!second.done&&await second.metadata.index0===1)
   payload.resolve('edit')
   exact&&=await r.lookupPath(second.value,[],ctx)===(overlay==='none'?0:'edit')
   exact&&=(await c.return()).done
 }
 phase='settle'
 payload.resolve('edit');gate.resolve(['T']);await tick()
 exact&&=(await c.next()).done&&await r.lookupPath(source,[n+1],ctx)==='T'
 rows.push({mode,overlay,route,n,exact,counts})
}
verify('cut measurement')
const check=(area,expected,selected,f)=>({area,expected,actual:JSON.stringify(selected),pass:selected.every(f)})
console.log(JSON.stringify({checkout,points:{
 'cut-phases':check('work','For each size, count calls to form a suffix, own-version entries visited and suffix versions copied at setup, first handoff, next demand or return, and settlement.',rows,x=>x.exact&&x.n>0),
 'first-and-second-values':check('method and cursor surface','Across direct return or a second credit the prefix is P, the second item carries its captured edit when requested, and the original tail remains readable.',rows.map(({mode,overlay,route,n,exact})=>({mode,overlay,route,n,exact})),x=>x.exact)
}}))
