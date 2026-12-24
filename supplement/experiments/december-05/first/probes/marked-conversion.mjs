import {r,context,chain,run,gate,modes,receipt,assert} from './lib.mjs'
import {numericFixture} from './numeric-fixtures.mjs'

async function schedule(method,mode,observer,form,tailFailed,allReady) {
  const ctx=context(method),tail=gate(form),calls=[]
  const first=r.validationError('known',ctx,r.ERROR_KIND.OperationInputFailed)
  const late=r.validationError('late',ctx,r.ERROR_KIND.OperationInputFailed)
  const last=tailFailed?late:0
  const {base,args}=numericFixture(method,[first,allReady?last:tail.val])
  const receiver=chain(base,ctx,mode),direct=chain(run(receiver,method,args,ctx,true),ctx,mode)
  const result=observer==='direct'?direct:receiver
  const host=new r.ContextChain({sink:r.externalState({publish(v){calls.push(v);tail.resolve(last)}})},ctx,{sink:{}})
  const sent=r.run(host,['sink'],'publish',[r.hasError(result,[],ctx)],ctx,{mutationScopeDepth:1})
  const before=await new Promise(resolve=>{
    process.once('beforeExit',()=>{resolve([...calls]);tail.resolve(last)})
    setImmediate(()=>{})
  })
  await sent
  const errors=await r.getErrors(result,[],ctx)
  const causes=(errors?.errors??(errors?[errors]:[])).map(k=>k===first?'first':k===late?'late':'other').sort()
  const rootStatus=await r.isPoisoned(receiver,[],ctx)
  await r.repairPath(receiver,[],ctx)
  const repaired=await r.export(receiver,[],ctx)
  const after=r.isPoisonError(repaired)?'Error':repaired
  assert.equal(ctx.execution.fatalError,null)
  return {before,calls,causes,rootStatus,after}
}
await receipt('marked-conversion',async(test,report)=>{
  report.rows=[]
  for(const method of ['splice','copyWithin','fill'])for(const [mn,mode] of modes)
  for(const observer of ['direct','receiver'])for(const form of ['native','ordered'])for(const tailFailed of [false,true]){
    await test(method+'/'+observer,[mn,form,tailFailed].join('/'),async()=>{
      const ready=await schedule(method,mode,observer,form,tailFailed,true)
      const held=await schedule(method,mode,observer,form,tailFailed,false)
      report.rows.push({method,mn,observer,form,tailFailed,ready,held})
      assert.deepEqual(held.calls,ready.calls)
      assert.deepEqual(held.causes,ready.causes)
      assert.equal(held.rootStatus,ready.rootStatus)
      assert.deepEqual(held.after,ready.after)
      assert.deepEqual(ready.calls,[true],'the required bound has failed on the ready schedule')
      assert.deepEqual(held.before,[true],'certain failure of required numeric conversion in '+observer)
    })
  }
})
