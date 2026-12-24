import assert from 'node:assert/strict'
import {K,world,control,watch,tick} from './public.mjs'
const [style='native',readers='both',edit='write',reader='includes',modeName='Unordered',settledTail='empty',bounds='unbounded']=process.argv.slice(2)
const mode=K.CHAIN_MODE[modeName], w=world(mode)
const tail=control(style,settledTail==='match'?[1]:[])
const joined=w.chain(w.call(w.chain([0,0]),'concat',[tail.input]))
const source=w.chain(w.call(joined,'toReversed'))
if(edit==='write')K.assignPath(source,[1],7,w.op('point'))
if(edit==='delete')K.deletePath(source,[1],w.op('point'))
function observe(){
  if(reader==='includes')return w.call(source,'includes',[1])
  const c=K.iterate(source,[],w.op('cursor'),{metadata:['index0'],...(bounds==='bounded'?{windowEnd:1}:{})})
  return (async()=>{
    const items=[]
    for(;;){
      const step=await c.next()
      if(step.done)return items.sort((a,b)=>a[0]-b[0])
      const index=await step.metadata.index0
      items.push([index,await w.read(step.value)])
      if(bounds==='bounded')c.setWindow(items.length,items.length+1)
    }
  })()
}
const early=readers==='fresh'?undefined:watch(observe())
if(readers==='queries'){
  const extra=[w.exp(source),K.hasError(source,[],w.op('query')),K.getErrors(source,[],w.op('exact'))]
  for(const result of extra)Promise.resolve(result).catch(console.error)
}
const dependent=Promise.withResolvers(),calls=[]
const sink=new K.ContextChain({log:K.externalState({record(value){calls.push(value);dependent.resolve('from callback')}})},w.op('host'),{log:{}})
if(early)K.run(sink,['log'],'record',[early.done],w.op('record'),{mutationScopeDepth:1})
const dependentRead=early?watch(w.read(w.chain(dependent.promise))):undefined
await tick()
const before=early?.status
tail.release()
await tick()
const fresh=readers==='both'||readers==='fresh'?watch(observe()):undefined
await tick()
const checkpoint={style,readers,edit,reader,modeName,settledTail,bounds,before,early:early?.status,earlyValue:early?.value,fresh:fresh?.status,freshValue:fresh?.value,calls:[...calls],dependent:dependentRead?.status}
if(early && dependentRead.status==='waiting'){
  dependent.resolve('manual rescue')
  await dependentRead.done
  checkpoint.rescue=dependentRead.value
}
console.log(JSON.stringify(checkpoint))
if(process.env.DRAIN==='1'&&early) {
  process.once('beforeExit',()=>console.log('event loop empty; issued reader:',early.status))
  await early.done
}
