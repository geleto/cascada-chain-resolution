import {r,context,chain,run,receipt,assert} from './lib.mjs'
import {methods,numericFixture} from './numeric-fixtures.mjs'
// The only normal producer of tail is the consumer of hasError.
// beforeExit records quiescence and then supplies the diagnostic so the same run checks finality.
const suffix=process.argv[2]??'snapshot'
await receipt('coercion-witness-'+suffix, async(test,report)=>{
 report.rows=[]
 for(const method of methods)for(const experiment of ['known','possible','unused','all-ready']){
  const ctx=context(method),e=r.validationError('known',ctx,r.ERROR_KIND.OperationInputFailed)
  const f=r.validationError('late',ctx,r.ERROR_KIND.PropertyValidation)
  const tail=Promise.withResolvers(), calls=[]
  const inx=[experiment==='possible'?0:e,experiment==='all-ready'?f:tail.promise]
  const {base,args}=numericFixture(method,inx,experiment==='unused')
  const receiver=chain(base,ctx,1)
  const out=chain(run(receiver,method,args,ctx),ctx,1)
  const host=new r.ContextChain({sink:r.externalState({signal(x){calls.push(x);tail.resolve(f)}})},ctx,{sink:{}})
  const sent=r.run(host,['sink'],'signal',[r.hasError(out,[],ctx)],ctx,{mutationScopeDepth:1})
  await test(method,experiment,async()=>{
    const before=await new Promise(resolve=>{
      process.once('beforeExit',()=>{resolve([...calls]);tail.resolve(f)});setImmediate(()=>{})
    })
    await sent
    const final=await r.getErrors(out,[],ctx)
    const causes=final?.errors??(final?[final]:[])
    const actual=causes.map(c=>c===e?'known':c===f?'late':'unexpected').sort()
    report.rows.push({method,experiment,callsAtQuiescence:before,finalCalls:calls,exact:actual})
    assert.deepEqual(actual,experiment==='unused'?[]:experiment==='possible'?['late']:['known','late'])
    assert.deepEqual(before,experiment==='possible'?[]:[experiment!=='unused'])
  })
 }
})
