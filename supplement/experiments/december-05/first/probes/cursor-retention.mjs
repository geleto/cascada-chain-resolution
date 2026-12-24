import {r,context,chain,run,gate,turn,receipt,assert} from './lib.mjs'
assert.equal(typeof global.gc,'function','node --expose-gc')
async function collect(){for(let i=0;i<6;i++){await turn();global.gc()}await turn()}
function countLive(refs){return refs.filter(ref=>ref.deref()!==undefined).length}
async function discardItem(cursor,index,ctx,expected){
 cursor.setWindow(index,index+1)
 const st=await cursor.next()
 assert.equal(await st.metadata.index0,index);assert.equal(await r.lookupPath(st.value,[],ctx),expected)
 r.assignPath(st.value,[],null,ctx)
}
async function setup(mode,shape,n,lagging){
 const ctx=context('cursor handoff'), tail=gate('native'), slots=Array(n).fill('old')
 const base=chain(shape==='receiver'?slots:[],ctx,mode)
 const args=shape==='receiver'?[tail.val]:[slots,tail.val]
 const a=chain(run(base,'concat',args,ctx),ctx,mode), refs=[]
 for(let i=0;i<n;i++){const token=r.externalState({i});refs.push(new WeakRef(token));r.assignPath(a,[i],token,ctx)}
 const facts={metadata:['index0'],windowEnd:1}
 const fast=r.iterate(a,[],ctx,facts),lag=lagging?r.iterate(a,[],ctx,facts):null
 for(let i=0;i<n;i++)await discardItem(fast,i,ctx,refs[i].deref())
 r.assignPath(a,[],null,ctx);r.assignPath(base,[],null,ctx)
 return {ctx,tail,fast,lag,refs}
}
async function drainLag(st,n){for(let i=0;i<n;i++)await discardItem(st.lag,i,st.ctx,st.refs[i].deref());await st.lag.return()}
const suffix=process.argv[2]??'snapshot'
await receipt('cursor-retention-'+suffix,async(test,report)=>{
 report.rows=[]
 for(const mode of [1,2])for(const n of [1,8,32])for(const lagging of [false,true])for(const shape of ['receiver','argument']){
  await test(shape+(lagging?'/owed':'/spent'),mode+'/'+n,async()=>{
    const st=await setup(mode,shape,n,lagging);await collect()
    const paused=countLive(st.refs)
    if(lagging)await drainLag(st,n)
    st.fast.setWindow(n,n+1)
    const pending=st.fast.next()
    st.tail.resolve(['last']);const tail=await pending
    assert.equal(await r.lookupPath(tail.value,[],st.ctx),'last');assert.equal(await tail.metadata.index0,n)
    assert((await st.fast.next()).done)
    await collect();const finished=countLive(st.refs)
    report.rows.push({mode,n,lagging,shape,paused,finished})
    assert.equal(finished,0,'spent after natural exhaustion')
    assert.equal(paused,lagging?n:0,'spent vs owed after last known item and source clearance')
  })
 }
})
