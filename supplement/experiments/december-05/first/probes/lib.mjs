import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
export const home = fileURLToPath(new URL('../', import.meta.url))
export const source = process.env.ARRAY_REVIEW_SOURCE ?? path.join(home, 'source')
export const r = await import(pathToFileURL(path.join(source, 'src/index.js')))
export const {ready, rejected, OrderedThenable} = await import(pathToFileURL(path.join(source,'test/ordered-thenable.js')))
export const modes = Object.entries(r.CHAIN_MODE)
export const context = name => Object.freeze({execution:new r.Execution(),errorContext:name})
export const chain = (value,ctx,mode) => new r.Chain(value,ctx,mode)
export const run = (a,name,args,ctx,mutates=false) => r.run(a,[],name,args,ctx,mutates ? {mutationScopeDepth:0} : {})
export const turn = () => new Promise(resolve=>setImmediate(resolve))
export function gate(kind) {
  if (kind==='ordered') { const s=new OrderedThenable(); return {val:s,resolve:v=>s.resolve(v),reject:e=>s.reject(e)} }
  const s=Promise.withResolvers(); return {val:s.promise,resolve:s.resolve,reject:s.reject}
}
export function watch(value) {
  const rec={state:'pending'}
  rec.done=Promise.resolve(value).then(v=>{rec.state='fulfilled';rec.value=v},e=>{rec.state='rejected';rec.value=e})
  return rec
}
export async function receipt(id,body) {
  const data={id,checked:0,passed:0,failed:0,groups:Object.create(null),failures:[]}
  const test=async(group,name,fn)=>{
    data.checked++
    const row=data.groups[group]??={passed:0,failed:0}
    try { await fn(); data.passed++;row.passed++ }
    catch(e){data.failed++;row.failed++; if(data.failures.length<35)data.failures.push({group,name,message:e.message,at:String(e.stack).split('\n').slice(1,5)})}
  }
  await body(test,data)
  fs.writeFileSync(path.join(home,'receipts',id+'.json'),JSON.stringify(data,null,2))
  console.log(JSON.stringify({id,checked:data.checked,passed:data.passed,failed:data.failed,first:data.failures[0]}))
  if(data.failed)process.exitCode=1
}
export {assert,fs,path}
