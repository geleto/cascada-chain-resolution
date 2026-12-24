import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { registerHooks } from 'node:module'
let visits=0, projections=0
globalThis.overflowHistoryCount = tag => { if(tag) projections++; else visits++ }
if(process.argv[4] !== 'ordinary') registerHooks({load(url,context,next) {
  const result=next(url,context)
  const token=url.endsWith('/src/array-sequence.js')?'if (count >= part.maximum) {':
    url.endsWith('/src/array-sequence-layout.js')?'function deriveSequenceLayout(output, left, right, project, ctx, prerequisite) {':undefined
  if(!token) return result
  const source=String(result.source);assert.equal(source.split(token).length,2,token)
  return {...result,source:source.replace(token,token.startsWith('if')?'globalThis.overflowHistoryCount(0); '+token: token+' globalThis.overflowHistoryCount(1);')}
}})
const r=await import(pathToFileURL(path.resolve(process.argv[2],'src/index.js')))
const max=0xffffffff, sizes=(process.argv[3]||'8,16,32').split(',').map(Number)
for(const oversized of [false,true]) for(const n of sizes) {
  const ctx={execution:new r.Execution(),errorContext:'concat'}, c=v=>new r.Chain(v,ctx,r.CHAIN_MODE.Unordered), gate=Promise.withResolvers()
  const a=c(r.run(c(['a','b']),[],'concat',[gate.promise],ctx,{})), results=[]
  visits=projections=0
  for(let i=0;i<n;i++) results.push(r.run(a,[],'reverse',[],{...ctx,errorContext:'reverse '+i},{mutationScopeDepth:0}))
  const issue=[visits,projections]; visits=projections=0
  gate.resolve(oversized?new Array(max):['end']);await new Promise(setImmediate)
  const delivery=[visits,projections];visits=projections=0
  const direct=await Promise.all(results), length=await r.lookupPath(a,['length'],ctx), first=await r.lookupPath(a,[0],ctx)
  assert.equal(length,oversized?max+2:3)
  assert.deepEqual(direct.map(x=>r.isPoisonError(x)),direct.map((_,i)=>oversized && i===0))
  if (oversized) assert.equal(first.errorContext, n%2?'concat':'reverse 0')
  else assert.equal(first,n%2?'end':'a')
  assert.equal(ctx.execution.fatalError,null)
  console.log(JSON.stringify({oversized,n,issue,delivery,read:[visits,projections]}))
}
