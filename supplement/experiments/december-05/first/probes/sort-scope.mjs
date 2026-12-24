import {r,context,gate,watch,turn,modes,receipt,assert} from './lib.mjs'
await receipt('sort-scope',async(test,report)=>{
  report.rows=[]
  for(const [mn,mode] of modes)for(const form of ['native','ordered'])for(const success of [true,false]){
    await test('ancestor-scoped sort, disjoint branch',[mn,form,success].join('/'),async()=>{
      const ctx=context(mn), held=gate(form), original={g:{a:[2,1],tag:0},other:0}
      const root=new r.ContextChain(original,ctx,undefined,mode)
      const old=r.capturePath(root,['g'],ctx,mode)
      const fail=r.validationError('comparator unavailable',ctx,r.ERROR_KIND.OperationInputFailed)
      const sorted=watch(r.run(root,['g','a'],'sort',[held.val],ctx,{mutationScopeDepth:1}))
      const cursor=r.iterate(root,['g','a'],ctx,{windowEnd:1,metadata:['index0']})
      const step=watch(cursor.next())
      const sibling=watch(r.assignPath(root,['g','tag'],1,ctx))
      r.assignPath(root,['other'],1,ctx)
      const tag=watch(r.lookupPath(root,['g','tag'],ctx))
      const disjoint=watch(r.lookupPath(root,['other'],ctx))
      const preceding=watch(r.export(old,[],ctx))
      const calls=[]
      await turn()
      const early=[step.state,tag.state,disjoint.value,preceding.value]
      if(success)held.resolve((x,y)=>{calls.push([x,y]);return x-y})
      else held.resolve(fail)
      await Promise.all([sorted.done,step.done,sibling.done,tag.done,disjoint.done,preceding.done])
      const widerFailure=mode===r.CHAIN_MODE.Complete
      assert.deepEqual(early,['pending',widerFailure?'pending':'fulfilled',1,{a:[2,1],tag:0}])
      if(success){
        assert.equal(step.state,'fulfilled');assert.equal(await r.lookupPath(step.value.value,[],ctx),1)
        assert.equal(await step.value.metadata.index0,0);assert.equal(tag.value,1)
        assert.deepEqual(await r.export(root,['g'],ctx),{a:[1,2],tag:1})
      }else{
        assert.equal(step.state,'rejected');assert.equal(step.value,fail)
        assert.equal(sorted.value,fail);assert.equal(tag.value,widerFailure?fail:1)
        assert.equal(await r.getErrors(root,['g'],ctx),fail)
        await r.repairPath(root,['g'],ctx)
        if(!widerFailure){
          assert.equal(await r.getErrors(root,['g','a'],ctx),fail)
          await r.repairPath(root,['g','a'],ctx)
        }
        assert.deepEqual(await r.export(root,['g'],ctx),{a:[2,1],tag:widerFailure?0:1})
      }
      assert.equal(calls.length,success?1:0)
      assert.equal(original.other,0)
      report.rows.push({mn,form,success,early,calls})
      await cursor.return()
    })
  }
})
