import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js')))
const tick=()=>new Promise(setImmediate),rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const n of [8,32,128])for(const location of ['front','back','one'])
for(const reader of [true,false]){
 const ctx={execution:new r.Execution(),errorContext:'first membership answer'},w=v=>new r.Chain(v,ctx,mode)
 const e=r.validationError('member',ctx,r.ERROR_KIND.OperationInputFailed),p=Promise.withResolvers()
 const pos=location==='back'?n-2:0, data=Array.from({length:n},(_,i)=>i===pos||location!=='one'&&i===pos+1?{a:e}:i)
 const phases={};let phase
 function count(k,n=1){if(phase){const m=phases[phase]??={};m[k]=(m[k]??0)+n}}
 const proxy=new Proxy(data,{ownKeys(obj){const keys=Reflect.ownKeys(obj);count('listed',keys.length);return keys},
   getOwnPropertyDescriptor(obj,key){if(typeof key==='string'&&/^[0-9]+$/.test(key))count('positions');return Reflect.getOwnPropertyDescriptor(obj,key)}})
 const src=w(proxy),old=r.capturePath(src,[],ctx);phase='issue'
 const raw=r.run(src,[],'with',[p.promise,'changed'],ctx,{}),out=w(raw)
 let observed
 phase='query';if(reader)Promise.resolve(r.hasError(out,[],ctx)).then(v=>observed=v)
 await tick();const early=observed??null
 phase='settle';p.resolve(pos);await raw;await tick();phase=undefined
 const exact=await r.getErrors(out,[],ctx),status=await r.hasError(out,[],ctx),want=location!=='one'
 const ok=status===want&&(!reader||observed===want)&&exact===(want?e:null)&&await r.lookupPath(out,[pos],ctx)==='changed'&&await r.lookupPath(old,[pos,'a'],ctx)===e
 rows.push({mode,n,location,reader,early,phases,ok})
}
const bad=rows.filter(x=>!x.ok||(!x.reader&&x.phases.query?.positions))
console.log(JSON.stringify({checkout,points:{
 'measured-source-inspections':{area:'work',expected:'Measure numeric descriptor reads and listed keys separately at issue, Boolean query and final release. An unobserved sort-free copy does no query work; the late index determines the original position and surviving Error.',actual:JSON.stringify({cases:rows.length,failures:bad.length,examples:bad.slice(0,2),counts:rows.filter(x=>x.mode===0&&x.reader).map(({n,location,early,phases})=>({n,location,early,query:phases.query}))}),pass:!bad.length}
}}))
