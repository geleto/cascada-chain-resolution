import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
const root=process.env.ARRAY_REVIEW_SOURCE??fileURLToPath(new URL('../source/',import.meta.url))
const {instrumentRuntime}=await import(pathToFileURL(path.join(root,'test/runtime-transform.js')))
const observed=process.argv[2]!=='plain',state={phase:'setup',table:{}}
globalThis.arraySweepHit=key=>{
 const counters=state.table[state.phase]??={};counters[key]=(counters[key]??0)+1
}
const hooks=new Map()
function count(file,signature,key){
 const list=hooks.get(file)??[];list.push([signature,signature+'\n    globalThis.arraySweepHit("'+key+'");']);hooks.set(file,list)
}
count('property-versions.js','function capturePlacement(owner, key, operationContext, capturedVersion, storage, readOpenPoint) {','capture')
count('property-versions.js','function getPlacementVersion(owner, key, operationContext, readOpenPoint) {','placement')
count('array-layout.js','function layoutAt(node, index) {','layout')
count('array-sequence.js','function captureSequencePoint(sequence, index, back, ctx) {','rank')
count('array-interval.js','function intervalDecision(selection, source, ctx) {','decision')
const loaded=observed?instrumentRuntime(hooks):null
const {r,context,chain,run,modes,receipt,assert}=await import('./lib.mjs')
await receipt(observed?'work-counts':'work-ordinary',async(test,data)=>{
 data.rows=[]
 for(const [mn,mode] of modes)for(const n of [8,16,32])for(const forward of [true,false])
  await test('fixed Array, held interval history',mn+'/'+n+'/'+forward,async()=>{
   state.table={};state.phase='setup'
   const ctx=context(mn),a=chain([7,8,9],ctx,mode), signals=Array.from({length:n},()=>Promise.withResolvers())
   const old=r.capturePath(a,[],ctx,mode)
   state.phase='issue';const results=signals.map(g=>run(a,'copyWithin',[1,g.promise,2],ctx,true))
   state.phase='first';const po=run(a,'at',[1],ctx)
   state.phase='settle'
   for(const g of forward?signals:[...signals].reverse())g.resolve(1)
   await Promise.all(results)
   assert.equal(await po,8)
   state.phase='drain'; assert.deepEqual(await r.export(a,[],ctx),[7,8,9])
   assert.deepEqual(await r.export(old,[],ctx),[7,8,9])
   state.phase='release';r.assignPath(a,[],null,ctx);r.assignPath(old,[],null,ctx)
   data.rows.push({mn,n,forward,phases:state.table})
   if(observed)assert(Object.values(state.table.issue??{}).reduce((a,b)=>a+b,0)>0)
  })
 if(observed){
  state.phase='calibration';const c=context('calibration'),a=chain([3,1],c,1)
  const p=Promise.withResolvers(),v=chain(run(a,'toSpliced',[p.promise,1,2],c),c,1), q=run(v,'at',[-1],c)
  p.resolve(1);assert.equal(await q,2)
  const tail=Promise.withResolvers(),start=Promise.withResolvers()
  const open=chain(run(a,'concat',[tail.promise],c),c,1)
  const filled=chain(run(open,'fill',['X',start.promise],c),c,1)
  const result=r.export(filled,[],c)
  tail.resolve([4]);start.resolve(1)
  assert.deepEqual(await result,[3,'X','X'])
  loaded('Array history sweep')
  data.calibration=state.table.calibration
  for(const key of ['placement','capture','rank','layout','decision'])
    assert(data.calibration[key]>0,'positive calibration for '+key)
 }
})
