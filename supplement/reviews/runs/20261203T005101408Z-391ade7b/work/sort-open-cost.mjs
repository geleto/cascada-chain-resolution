import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=file=>import(pathToFileURL(path.join(checkout,file)))
const {instrumentRuntime}=await load('test/runtime-transform.js')
let counts,phase
globalThis.billSort=(key)=>{if(counts){const c=counts[phase]??={};c[key]=(c[key]??0)+1}}
const hooks=(line,id)=>[line,line+'\n globalThis.billSort('+JSON.stringify(id)+');']
const end=instrumentRuntime([['array-methods.js',[hooks('function knownSortPoison(p) {','classifications'),hooks('    function classify(p, n) {','openClassifications')]],['language-conversion.js',[hooks('function joinArrayText(array, separator, ancestry, operation) {','keys')]]])
const r=await load('src/index.js'),tick=()=>new Promise(setImmediate),rows=[]
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const method of ['sort','toSorted'])
for(const n of [8,32,128])for(const timing of ['open','ready'])for(const observer of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'one open source prefix'},w=v=>new r.Chain(v,ctx,mode)
 const tail=Promise.withResolvers(),prefix=Array.from({length:n},()=>['b'])
 const array=w(r.run(w(prefix),[],'concat',[timing==='open'?tail.promise:[]],ctx,{}))
 counts={};phase='issue'
 const sort=r.run(array,[],method,[],ctx,{}),out=w(sort)
 let final=false;Promise.resolve(sort).then(()=>{final=true})
 await tick();phase='observe'
 let status
 if(observer)Promise.resolve(r.hasError(out,[],ctx)).then(v=>{status=v})
 await tick();const premature=final!==(timing==='ready')||observer&&(timing==='ready'?status!==false:status!==undefined)
 phase='settle';tail.resolve([]);await sort;await tick()
 const visits=counts;counts=undefined
 const selected=await r.lookupPath(out,[0,0],ctx),length=await r.lookupPath(out,['length'],ctx)
 rows.push({mode,method,n,timing,observer,visits,ok:!premature&&final&&(!observer||status===false)&&length===n&&selected==='b'})
}
end('open copying-sort proof cost')
const bad=rows.filter(x=>!x.ok)
console.log(JSON.stringify({checkout,points:{
 'open-proof-work':{area:'work',expected:'Count producer, Boolean-reader and settlement work at 8/32/128 top-level Array keys. An open successful sequence cannot publish its order or clean deep status before the tail. Its first selected scalar remains b.',actual:JSON.stringify({cases:rows.length,failures:bad.length,examples:bad.slice(0,2),cost:rows.filter(x=>x.mode===r.CHAIN_MODE.Sequential&&x.method==='sort'&&!x.observer).map(({n,timing,visits})=>({n,timing,visits}))}),pass:bad.length===0}
}}))
