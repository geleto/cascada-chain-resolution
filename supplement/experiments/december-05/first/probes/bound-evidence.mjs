import {r,modes,context,chain,run,gate,watch,receipt,assert} from './lib.mjs'
import {methods, numericFixture} from './numeric-fixtures.mjs'

function quiescent(f) {
  return new Promise(resolve=>{
    process.once('beforeExit',()=>{f();resolve()})
    setImmediate(()=>{})
  })
}
await receipt('bound-evidence',async(test,report)=>{
  report.traces=[]
  const selected=process.argv[2]?[process.argv[2]]:methods
  for(const method of selected) for(const [mn,mode] of modes) for(const form of ['native','ordered'])
  for(const scenario of ['required-known','conditional-good','conditional-bad','unused'])
  for(const arrange of ['early','fresh','both']) {
    const name=[method,mn,form,scenario,arrange].join('/')
    await test(method+'/'+scenario,name,async()=>{
      const ctx=context(name), tail=gate(form), head=gate(form), calls=[]
      const first=r.validationError('first',ctx,r.ERROR_KIND.OperationInputFailed)
      const last=r.validationError('last',ctx,r.ERROR_KIND.OperationInputFailed)
      const known=scenario==='required-known'||scenario==='unused'
      const lastValue=scenario==='conditional-good'?0:last
      const {base,args:argv}=numericFixture(method,[head.val,tail.val],scenario==='unused')
      const input=chain(base,ctx,mode)
      const result=chain(run(input,method,argv,ctx),ctx,mode)
      const exact=watch(r.getErrors(result,[],ctx)), observations=[]
      const host=new r.ContextChain({sink:r.externalState({publish(proved){calls.push(proved);tail.resolve(lastValue)} })},ctx,{sink:{}})
      const add=()=>{
        const b=r.hasError(result,[],ctx)
        observations.push(watch(r.run(host,['sink'],'publish',[b],ctx,{mutationScopeDepth:1})))
      }
      if(arrange!=='fresh')add()
      head.resolve(known?first:1)
      if(arrange!=='early'){await new Promise(resolve=>setImmediate(resolve));add()}
      let before,exactBefore
      await quiescent(()=>{
        before=[...calls]; exactBefore=exact.state
        if(!before.length)tail.resolve(lastValue)
      })
      await Promise.all([exact.done,...observations.map(o=>o.done)])
      const finalValue=await r.export(result,[],ctx)
      const wantEarly=scenario==='required-known'||scenario==='unused'
      const finalError=scenario==='required-known'||scenario==='conditional-bad'
      const summaries=exact.value?.errors??(exact.value?[exact.value]:[])
      report.traces.push({method,mn,form,scenario,arrange,before,exactBefore,finalCalls:calls,finalValue:r.isPoisonError(finalValue)?'poison':finalValue,causes:summaries.map(e=>e===first?'first':e===last?'last':'other')})
      assert(observations.every(o=>o.state==='fulfilled'));assert.equal(ctx.execution.fatalError,null)
      assert.deepEqual(calls,observations.map(()=>finalError),'final proof delivered to host')
      if(scenario==='required-known')assert.deepEqual(new Set(summaries),new Set([first,last]),'exact causes')
      if(scenario==='conditional-bad')assert.equal(exact.value,last)
      if(!finalError)assert.equal(exact.value,null)
      assert.deepEqual(before,wantEarly?observations.map(()=>finalError):[],'host calls at event-loop quiescence before manual release')
    })
  }
})
