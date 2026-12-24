import {r,modes,context,chain,run,gate,turn,watch,receipt,assert} from './lib.mjs'
const M=0xffffffff
await receipt('capacity',async(test)=>{
 for(const [label,mode] of modes)for(const grow of [false,true])for(const form of ['native','ordered']){
  await test('open concat at native size',label+'/'+grow+'/'+form,async()=>{
    const ctx=context(label),g=gate(form),raw=new Array(M-1)
    raw[0]='head';raw[M-2]='anchor'
    const a=chain(r.import(raw,ctx),ctx,mode), out=chain(run(a,'concat',[g.val,'end'],ctx),ctx,mode)
    const first=watch(r.lookupPath(out,[0],ctx))
    const end=watch(run(out,'at',[-1],ctx)), near=watch(r.lookupPath(out,[M-2],ctx))
    await turn();const before=[first.state,first.value,near.state,near.value,end.state]
    g.resolve(grow?['append']:[])
    await Promise.all([first.done,end.done,near.done])
    if(mode===r.CHAIN_MODE.Complete){
      assert.equal(before[0],'pending');assert.equal(before[2],'pending')
      if(grow){assert.equal(first.value.kind,r.ERROR_KIND.InvalidArrayLength);assert.equal(end.value,first.value);assert.equal(near.value,first.value)}
      else{assert.equal(first.value,'head');assert.equal(near.value,'anchor');assert.equal(end.value,'end')}
    }else{
      assert.deepEqual(before,['fulfilled','head','fulfilled','anchor','pending'])
      assert.equal(first.value,'head');assert.equal(near.value,'anchor')
      if(grow)assert.equal(end.value?.kind,r.ERROR_KIND.InvalidArrayLength)
      else assert.equal(end.value,'end')
      assert.equal(await r.lookupPath(out,['length'],ctx),grow?M+1:M)
    }
    assert.equal(await r.lookupPath(a,['length'],ctx),M-1)
    assert.equal(raw.length,M-1);assert.equal(Object.keys(raw).length,2)
  })
 }
})
