import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),tick=()=>new Promise(setImmediate)
function make(mode,position,history,observe){
 const ctx={execution:new r.Execution(),errorContext:'discarded join data'},w=v=>new r.Chain(v,ctx,mode)
 const token=function retained(){},weak=new WeakRef(token),held=Promise.withResolvers(),first=Promise.withResolvers()
 const E=r.validationError('first',ctx,r.ERROR_KIND.OperationInputFailed),F=r.validationError('last',ctx,r.ERROR_KIND.OperationInputFailed)
 const sibling=[{token}],source=w(position==='separator'?[sibling,'unused']:[sibling,sibling,first.promise,held.promise])
 const saved=history?r.capturePath(source,[],ctx):undefined
 const raw=r.run(source,[],'join',position==='separator'?[[first.promise,held.promise]]:['|'],ctx,{})
 const out=w(raw),flag=observe?r.hasError(out,[],ctx):undefined
 r.assignPath(source,[],null,ctx)
 return {mode,position,history,observe,ctx,weak,saved,raw,flag,first,E,F,held}
}
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const p of ['separator','elements'])for(const h of [false,true])for(const b of [false,true])rows.push(make(mode,p,h,b))
for(const x of rows)x.first.resolve(x.E)
for(let i=0;i<12;i++){await tick();global.gc()}
for(const x of rows){x.alive=!!x.weak.deref();x.oldOK=!x.history||await r.lookupPath(x.saved,[0,0,'token'],x.ctx)===x.weak.deref();x.held.resolve(x.F)}
for(const x of rows){const v=await x.raw;x.exact=v.errors?.length===2&&v.errors.includes(x.E)&&v.errors.includes(x.F)&&(!x.observe||await x.flag===true)}
function point(expected,selected,test){const xs=rows.filter(selected),bad=xs.filter(x=>!test(x));return {area:'ownership',expected,actual:JSON.stringify({cases:xs.length,held:xs.filter(x=>x.alive).length,failures:bad.length,examples:bad.slice(0,3).map(({mode,position,history,observe,alive,oldOK,exact})=>({mode,position,history,observe,alive,oldOK,exact}))}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'unused-receiver-and-converted-child-collect':point('After the first required failure, discarded receiver inputs and converted nested records collect while a second diagnostic stays pending. Query and no-query cases still deliver both original leaves.',x=>!x.history,x=>!x.alive&&x.exact),
 'saved-child-remains-readable':point('A saved source still exposes the original function while exact diagnostics remain pending.',x=>x.history,x=>x.alive&&x.oldOK&&x.exact)
}}))
