import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const url = path => pathToFileURL(resolve(process.argv[2] || '.', path)).href
const K = await import(url('src/index.js'))
const { ready, OrderedThenable } = await import(url('test/ordered-thenable.js'))
const tick = () => new Promise(setImmediate)
function model(end) {
  const a = ['A','B']
  if (end > 0) a[1] = a[0]
  const early = a[1]
  a[1] = 'C'
  return {early, late:a[1], count:a.length, first:a[0]}
}
for (const [name, mode] of Object.entries(K.CHAIN_MODE))
for (const timing of ['ready','sync','native','ordered'])
for (const value of [0,1,'fail'])
for (const readers of ['early','late','both']) {
  const ctx = Object.freeze({execution: new K.Execution(), errorContext:'first'})
  const cause = K.validationError('held end',ctx,K.ERROR_KIND.OperationInputFailed)
  const end = value === 'fail' ? cause : value
  const a = new K.Chain(['A','B'],ctx,mode)
  const native = Promise.withResolvers(), ordered = new OrderedThenable()
  const input = {ready:end,sync:ready(end),native:native.promise,ordered}[timing]
  const observed = {}, pending = []
  const translate = result => result === cause ? 'E' : K.isPoisonError(result) ? 'OTHER-'+result.kind : typeof result === 'object' ? 'Array result' : result
  const watch = (key,result) => {
    if (result instanceof Promise) {
      observed[key]='WAIT'
      pending.push(result.then(v => {observed[key]=translate(v)}))
    } else observed[key]=translate(result)
  }
  watch('mutation',K.run(a,[],'copyWithin',[1,0,input],ctx,{mutationScopeDepth:0}))
  if (readers !== 'late') watch('early',K.run(a,[],'at',[1],ctx,{}))
  watch('assign',K.assignPath(a,[1],'C',ctx))
  if (readers !== 'early') watch('late',K.run(a,[],'at',[1],ctx,{}))
  watch('count',K.lookupPath(a,['length'],ctx))
  watch('first',K.lookupPath(a,[0],ctx))
  await tick()
  const before = {...observed}
  if(timing==='native') native.resolve(end)
  if(timing==='ordered') ordered.resolve(end)
  await Promise.all(pending)
  const expectation = value === 'fail' ? {early:'E',late:name==='Complete'?'E':'C',count:name==='Complete'?'E':2,first:name==='Complete'?'E':'A'} : model(end)
  const mismatches = Object.keys(expectation).filter(k=> k in observed && observed[k]!==expectation[k])
  console.log(JSON.stringify({name,timing,value,readers,before,after:observed,mismatches}))
}