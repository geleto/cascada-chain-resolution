import {r,modes,context,chain,run,gate,watch,turn,receipt,assert} from './lib.mjs'
await receipt('cycles-and-sort',async(test)=>{
 for(const [mn,mode]of modes)for(const depth of [0,1,3,Infinity])for(const cyclic of [false,true]){
   await test('flat repeated or recursive edges',[mn,depth,cyclic].join('/'),async()=>{
    const ctx=context(mn),child=['x'];if(cyclic)child.push(child)
    const raw=['A',child,child,'B'],source=chain(r.import(raw,ctx),ctx,mode),d=gate('ordered')
    const copy=chain(run(source,'flat',[d.val],ctx),ctx,mode);d.resolve(depth)
    if(!cyclic||depth!==Infinity){
      assert.deepEqual(await r.export(copy,[],ctx),raw.flat(depth))
    }else{
      const error=await r.getErrors(copy,[],ctx);assert(r.isPoisonError(error))
      const leaves=error.errors??[error];assert(leaves.every(x=>x.kind===r.ERROR_KIND.InvalidArrayOperation))
      if(mode===r.CHAIN_MODE.Complete){assert.equal(await r.isPoisoned(copy,[],ctx),true)}
      else{
       assert.equal(await r.isPoisoned(copy,[],ctx),false)
       assert.equal(await r.lookupPath(copy,['length'],ctx),6)
       for(const [i,w]of [[0,'A'],[1,'x'],[3,'x'],[5,'B']]){
        if(mode===r.CHAIN_MODE.Sequential && i>2){
         assert.equal((await r.lookupPath(copy,[i],ctx)).kind,r.ERROR_KIND.InvalidArrayOperation)
         await r.repairPath(copy,[i],ctx)
        }
        assert.equal(await r.lookupPath(copy,[i],ctx),w)
       }
       for(const i of [2,4])assert.equal((await r.lookupPath(copy,[i],ctx)).kind,r.ERROR_KIND.InvalidArrayOperation)
      }
    }
    assert.equal(await run(source,'toString',[],ctx),raw.toString())
   })
 }
 for(const [mn,mode]of modes)for(const method of ['sort','toSorted'])for(const needed of [false,true]){
   await test('comparator demand and detached arguments',[mn,method,needed].join('/'),async()=>{
    const ctx=context(mn),signal=gate('native'),raw=needed?[{i:2},{i:1},,undefined]:[{i:2},,undefined]
    const a=chain(r.import(raw,ctx),ctx,mode),former=r.capturePath(a,[],ctx,mode),calls=[]
    const result=watch(r.export(chain(run(a,method,[signal.val],ctx,method==='sort'),ctx,mode),[],ctx))
    await turn();const early=result.state
    signal.resolve((x,y)=>{calls.push([x.i,y.i]);x.local=true;y.local=true;return x.i-y.i})
    await result.done
    assert.equal(early,needed?'pending':'fulfilled')
    assert.equal(calls.length>0,needed)
    const expected=structuredClone(raw);expected.sort((x,y)=>x.i-y.i)
    assert.deepEqual(result.value,method==='sort'?expected:Array.from(expected))
    assert.deepEqual(await r.export(former,[],ctx),raw)
    assert(raw.filter(Boolean).every(x=>!Object.hasOwn(x,'local')))
   })
 }
})
