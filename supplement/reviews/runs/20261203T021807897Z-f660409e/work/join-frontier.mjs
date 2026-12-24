import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),tick=()=>new Promise(setImmediate)
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const n of [8,32,128])for(const scenario of ['front','back','healthy'])for(const observe of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'join first observable work'},w=v=>new r.Chain(v,ctx,mode)
 const E=r.validationError('part',ctx,r.ERROR_KIND.OperationInputFailed),S=r.validationError('separator',ctx,r.ERROR_KIND.OperationInputFailed)
 const data=Array.from({length:n},(_,i)=>(scenario==='front'&&i===0||scenario==='back'&&i===n-1)?E:{ignored:E})
 const phases={};let phase
 function add(key,count=1){if(phase){const record=phases[phase]??={};record[key]=(record[key]??0)+count}}
 const proxy=new Proxy(data,{ownKeys(v){const k=Reflect.ownKeys(v);add('listed',k.length);return k},getOwnPropertyDescriptor(v,k){if(typeof k==='string'&&/^[0-9]+$/.test(k))add('descriptors');return Reflect.getOwnPropertyDescriptor(v,k)}})
 const src=w(proxy),sep=Promise.withResolvers(),history=r.capturePath(src,[],ctx)
 phase='issue';const raw=r.run(src,[],'join',[sep.promise],ctx,{}),out=w(raw)
 let status=null
 phase='query';if(observe)Promise.resolve(r.hasError(out,[],ctx)).then(v=>status=v)
 await tick();const early=status
 phase='settle';sep.resolve(S);const result=await raw;await tick()
 phase=undefined
 const final=result===S&&await r.getErrors(out,[],ctx)===S&&(!observe||status===true)&&await r.lookupPath(history,['length'],ctx)===n
 rows.push({mode,n,scenario,observe,early,phases,final})
}
const bad=rows.filter(x=>!x.final||x.scenario==='healthy'&&x.early!==null||!x.observe&&Object.keys(x.phases.query??{}).length)
const sample=rows.filter(x=>x.mode===Object.values(r.CHAIN_MODE)[0]&&x.observe).map(({n,scenario,early,phases})=>({n,scenario,early,...phases.query}))
console.log(JSON.stringify({checkout,points:{'source-inspections-to-first-answer':{area:'work',expected:'Measure numeric descriptor reads and listed physical keys during issue, Boolean query and final settlement independently. A query on healthy records never invents a failure. An unobserved result incurs zero query-phase inspections.',actual:JSON.stringify({cases:rows.length,failed:bad.length,sample,examples:bad.slice(0,2)}),pass:!bad.length}}}))
