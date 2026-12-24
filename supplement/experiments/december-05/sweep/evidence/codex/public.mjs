import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const root = process.env.ARRAY_REVIEW_CHECKOUT || process.cwd()
export const K = await import(pathToFileURL(resolve(root,'src/index.js')))
export const {ready, rejected, OrderedThenable} = await import(pathToFileURL(resolve(root,'test/ordered-thenable.js')))
export const tick = () => new Promise(setImmediate)
export const mutate = Object.freeze({mutationScopeDepth:0})
export function world(mode) {
  const execution = new K.Execution()
  const op = errorContext => Object.freeze({execution,errorContext})
  const chain = (x,m=mode) => new K.Chain(x,op('receive'),m)
  const call = (a,k,args=[],write=false) => K.run(a,[],k,args,op(k),write?mutate:{})
  const read = (a,...path) => K.lookupPath(a,path,op('lookup'))
  const exp = (a,...path) => K.export(a,path,op('export'))
  return {op,chain,call,read,exp}
}
export function control(style,v) {
  if(style==='ready'||style==='sync') return {input:style==='ready'?v:ready(v), release(){}}
  const t=style==='ordered'?new OrderedThenable():Promise.withResolvers()
  return {input:t.promise??t, release:()=>t.resolve(v)}
}
export function watch(input) {
  const row={status:'waiting'}
  const set=v=>{row.status='value';row.value=v;return v}
  if (input instanceof Promise) row.done=input.then(set,e=>{row.status='rejected';row.value=e;return e})
  else {set(input);row.done=Promise.resolve(input)}
  return row
}