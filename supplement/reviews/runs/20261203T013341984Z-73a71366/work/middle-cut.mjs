import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js')))
const rows=[],tick=()=>new Promise(setImmediate)
for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['toSpliced','splice'])
for(const n of [8,128,2048])for(const delayed of [false,true])for(const mutating of [false,true]){
 if(mutating&&method!=='splice')continue
 const ctx={execution:new r.Execution(),errorContext:'interior cut'},w=v=>new r.Chain(v,ctx,mode)
 const data=Array.from({length:n+2},(_,i)=>i),counter={listings:0,keys:0,descriptors:0,removed:0}
 let active=false
 const proxy=new Proxy(data,{ownKeys(o){const keys=Reflect.ownKeys(o);if(active){counter.listings++;counter.keys+=keys.length}return keys},
  getOwnPropertyDescriptor(o,k){if(active&&typeof k==='string'&&/^[0-9]+$/.test(k)){counter.descriptors++;if(+k>0&&+k<=n)counter.removed++}return Reflect.getOwnPropertyDescriptor(o,k)}})
 const source=w(proxy),old=r.capturePath(source,[],ctx),gate=Promise.withResolvers()
 active=true
 const val=r.run(source,[],method,[1,delayed?gate.promise:n,'X'],ctx,mutating?{mutationScopeDepth:0}:{})
 await tick();const before={...counter}
 gate.resolve(n);await val;active=false
 const result=await r.export(mutating?source:w(val),[],ctx)
 const removed=mutating?await r.export(w(val),[],ctx):null
 const ok=result.length===3&&result[0]===0&&result[1]==='X'&&result[2]===n+1&&
 (!mutating||removed.length===n&&removed.every((v,i)=>v===i+1))&&await r.lookupPath(old,[1],ctx)===1
 rows.push({mode,method,n,delayed,mutating,before,counter,ok})
}
function p(area,expected,xs,accept){const bad=xs.filter(x=>!accept(x));return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,examples:bad.slice(0,2),counts:xs.filter(x=>x.mode===0&&!x.delayed).map(({n,method,counter})=>({n,method,counter}))}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'determined-cut-bounded-work':p('work','With three output values and a known interior cut, reading the two retained positions requires bounded backing inspections at all cut sizes.',rows.filter(x=>!x.mutating&&!x.delayed),x=>x.ok&&x.counter.keys<=8&&x.counter.removed===0&&x.counter.descriptors<=8),
 'removed-result-reads-interior':p('ordering and repair','Mutating splice owes the whole removed range. Its saved direct result and original source preserve every interior value.',rows.filter(x=>x.mutating),x=>x.ok&&x.counter.removed>=x.n),
 'deferred-cut-final-values':p('representation and identity','Once a late cut is supplied, both copying methods retain exactly the two endpoints and the replacement. The previous source remains readable.',rows.filter(x=>!x.mutating&&x.delayed),x=>x.ok)
}}))
