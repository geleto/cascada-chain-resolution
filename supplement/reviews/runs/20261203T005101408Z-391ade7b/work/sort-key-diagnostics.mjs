import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js')))
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['sort','toSorted','mutation'])for(const armed of [true,false])for(const reverse of [true,false]){
 const ctx={execution:new r.Execution(),errorContext:'captured key inspection'},w=v=>new r.Chain(v,ctx,mode)
 const rawErrors=[new Error('left'),new Error('right')],late=r.validationError('additional operand',ctx,r.ERROR_KIND.OperationInputFailed)
 const tail=Promise.withResolvers()
 let enabled=false
 const refs=rawErrors.map((err,i)=>r.lookupPath(w(new Proxy([i?'z':'a'],{getOwnPropertyDescriptor(obj,key){
   if(enabled&&key==='0')throw err
   return Reflect.getOwnPropertyDescriptor(obj,key)
 }})),[],ctx))
 const order=reverse?[1,0,1,0]:[0,1,0,1],src=w([...order.map(i=>refs[i]),tail.promise])
 enabled=armed
 const mutation=method==='mutation',result=r.run(src,[],mutation?'sort':method,[],ctx,mutation?{mutationScopeDepth:0}:{})
 tail.resolve(armed?late:'m')
 const val=await result
 let detail,ok
 if(armed){
   const leaf=val.errors??[val],causes=leaf.filter(e=>e!==late)
   detail=leaf.map(e=>[e.kind,e===late?'supplied':rawErrors.indexOf(e.cause)])
   ok=leaf.includes(late)&&causes.length===2&&causes.every(e=>e.kind===r.ERROR_KIND.ScalarConversionFailed)&&rawErrors.every(err=>causes.some(e=>e.cause===err))
 }else{
   const out=mutation?src:w(val),slots=await Promise.all([0,1,2,3,4].map(i=>r.lookupPath(out,[i],ctx)))
   detail=slots.map(v=>v==='m'?'m':refs.indexOf(v))
   ok=detail.join(',')==='0,0,m,1,1'
 }
 rows.push({mode,method,armed,reverse,ok,detail})
}
function p(expected,armed){const xs=rows.filter(x=>x.armed===armed),bad=xs.filter(x=>!x.ok);return {area:'ordering and repair',expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,examples:bad.slice(0,2),sample:xs.at(-1).detail}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'independent-reflection-causes':p('Repeated captured Array roots preserve each distinct stable descriptor failure, the native cause object and the independent late Error.',true),
 'healthy-reflection-preserves-order':p('The unarmed versions keep their four alias placements in the stable result around m.',false)
}}))
