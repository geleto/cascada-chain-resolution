import {r,context,chain,run,gate,turn,receipt,assert} from './lib.mjs'
assert.equal(typeof global.gc,'function','run with --expose-gc')
async function GC(){for(let i=0;i<9;i++){await turn();global.gc()}await turn()}
async function stage(mode,lagging){
 const ctx=context('lifetime'),tail=gate('native')
 const token=r.externalState({tag:'original'}), ref=new WeakRef(token)
 const base=chain(['placeholder'],ctx,mode)
 const a=chain(run(base,'concat',[tail.val],ctx),ctx,mode)
 r.assignPath(a,[0],token,ctx)
 const fast=r.iterate(a,[],ctx,{windowEnd:1}),slow=lagging?r.iterate(a,[],ctx,{windowEnd:1}):null
 const step=await fast.next()
 assert.equal(await r.lookupPath(step.value,[],ctx),token)
 r.assignPath(step.value,[],null,ctx)
 r.assignPath(a,[0],'replacement',ctx)
 r.assignPath(base,[],null,ctx);r.assignPath(a,[],null,ctx)
 return {ctx,tail,ref,fast,slow}
}
async function confirmOwed(state){
 const step=await state.slow.next();assert.equal(await r.lookupPath(step.value,[],state.ctx),state.ref.deref())
 r.assignPath(step.value,[],null,state.ctx);await state.slow.return()
}
await receipt('gc-controls',async(test,data)=>{
 data.measurements=[]
 for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const lagging of [false,true]){
  await test('paused cursor, owed external identity',mode+'/'+lagging,async()=>{
    const state=await stage(mode,lagging)
    await GC()
    const retained=state.ref.deref()!==undefined
    data.measurements.push({mode,lagging,retained})
    assert.equal(retained,lagging,'retention at pause with open tail')
    if(lagging)await confirmOwed(state)
    await state.fast.return();await GC()
    assert.equal(state.ref.deref(),undefined,'after both cursors release while tail stays open')
    state.tail.resolve([])
  })
 }
})
