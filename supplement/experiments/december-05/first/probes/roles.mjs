import {r,modes,context,chain,run,gate,ready,watch,turn,receipt,assert} from './lib.mjs'
await receipt('roles-and-ownership',async(test)=>{
 for(const [mn,mode] of modes)for(const timing of ['ready','sync','native','ordered'])
 for(const present of [false,true])for(const clear of ['repair','delete','overwrite']){
  const name=[mn,timing,present,clear].join('/')
  await test('slot status and captured repair',name,async()=>{
   const ctx=context(name),g=gate(timing),late=['native','ordered'].includes(timing)
   const cause=r.validationError('status',ctx,r.ERROR_KIND.OperationInputFailed)
   const original=present?[undefined,undefined,'B']:[,undefined,'B']
   const host={xs:original,tag:'old'}, holder=new r.ContextChain(host,ctx,undefined,mode)
   const old=r.capturePath(holder,['xs'],ctx,mode)
   r.poisonPath(holder,['xs',0],late?g.val:timing==='sync'?ready(cause):cause,ctx)
   const bad=r.capturePath(holder,['xs'],ctx,mode)
   const sparse=chain(run(bad,'slice',[],ctx),ctx,mode)
   const dense=chain(run(bad,'toReversed',[],ctx),ctx,mode)
   const flat=chain(run(bad,'flat',[0],ctx),ctx,mode)
   const before=watch(r.getErrors(bad,[],ctx)), shallow=watch(r.isPoisoned(bad,[],ctx)), bool=watch(r.hasError(bad,[],ctx))
   const at=watch(run(bad,'at',[0],ctx)), clearedSource=clear==='repair'?r.repairPath(holder,['xs',0],ctx):
        clear==='delete'?r.deletePath(holder,['xs',0],ctx):r.assignPath(holder,['xs',0],'new',ctx)
   r.assignPath(holder,['tag'],'new',ctx)
   await turn()
   const early=[bool.state,bool.value,shallow.state,shallow.value,before.state]
   assert.equal(await r.lookupPath(holder,['tag'],ctx),'new')
   g.resolve(cause)
   await Promise.all([before.done,shallow.done,bool.done,at.done,clearedSource])
   assert.deepEqual(early.slice(0,4),['fulfilled',true,'fulfilled',false])
   assert.equal(early[4],late?'pending':'fulfilled')
   assert.equal(before.value,cause);assert.equal(at.value,cause)
   assert.equal(await r.export(bad,[],ctx),cause)
   assert.equal(await r.getErrors(flat,[],ctx),present?cause:null)
   if(!present)assert.deepEqual(await r.export(flat,[],ctx),[undefined,'B'])
   assert.equal(await r.getErrors(sparse,[],ctx),cause)
   assert.equal(await r.getErrors(dense,[2],ctx),cause)
   await r.repairPath(sparse,[0],ctx);await r.repairPath(dense,[2],ctx)
   assert.deepEqual(await r.export(sparse,[],ctx),original)
   assert.deepEqual(await r.export(dense,[],ctx),original.toReversed())
   const want=original.slice()
   if(clear==='delete')delete want[0]
   if(clear==='overwrite')want[0]='new'
   assert.deepEqual(await r.export(holder,['xs'],ctx),want)
   assert.deepEqual(await r.export(old,[],ctx),original)
   assert.equal(Object.hasOwn(host.xs,0),present);assert.equal(host.tag,'old')
  })
 }
 for(const [mn,mode] of modes)for(const ascend of [true,false])for(const reverseDelivery of [true,false]){
  const name=[mn,ascend,reverseDelivery].join('/')
  await test('length, holes and payload poison',name,async()=>{
   const ctx=context(name),k=gate('native'),v=gate('ordered')
   const base=[1,,undefined,,8], a=chain(base,ctx,mode), old=r.capturePath(a,[],ctx,mode)
   r.assignPath(a,[k.val],ascend?7:2,ctx)
   r.assignPath(a,[5],v.val,ctx)
   const after=r.capturePath(a,[],ctx,mode)
   r.deletePath(a,[5],ctx)
   const error=Error('payload')
   if(reverseDelivery){v.reject(error);k.resolve('length')}else{k.resolve('length');v.reject(error)}
   const saved=await r.getErrors(after,[5],ctx)
   assert.equal(saved.cause,error)
   assert.equal(await r.isPoisoned(after,[5],ctx),true,'selected payload is poison')
   await r.repairPath(after,[5],ctx)
   assert.equal(await r.getErrors(after,[5],ctx),saved,'status repair preserves stored poison')
   const expected=base.slice();expected.length=ascend?7:2;expected[5]=undefined;delete expected[5]
   assert.deepEqual(await r.export(a,[],ctx),expected)
   assert.deepEqual(await r.export(old,[],ctx),base)
  })
 }
})
