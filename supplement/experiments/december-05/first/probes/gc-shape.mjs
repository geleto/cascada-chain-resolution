import {r,context,chain,run,gate,turn,receipt,assert} from './lib.mjs'
async function GC(){for(let i=0;i<5;i++){await turn();global.gc()}await turn()}
async function setup(mode,shape,n,use) {
 const ctx=context('cursor source shape'),t=gate('native'), token=r.externalState({key:'old'})
 const ref=new WeakRef(token), slots=Array.from({length:n},(_,i)=>i)
 const start=chain(shape==='receiver'?slots:[],ctx,mode)
 const args=shape==='receiver'?[t.val]:shape==='single-arg'?[slots,t.val]:[...slots.map(x=>[x]),t.val]
 const a=chain(run(start,'concat',args,ctx),ctx,mode)
 await r.assignPath(a,[0],token,ctx)
 assert.equal(await r.lookupPath(a,[0],ctx),token)
 const fast=use==='none'?null:r.iterate(a,[],ctx,{windowEnd:1})
 const lag=use==='lag'?r.iterate(a,[],ctx,{windowEnd:1}):null
 if(fast){const st=await fast.next();assert.equal(await r.lookupPath(st.value,[],ctx),token);r.assignPath(st.value,[],null,ctx)}
 if(use==='closed')await fast.return()
 r.assignPath(a,[0],'changed',ctx);r.assignPath(a,[],null,ctx);r.assignPath(start,[],null,ctx)
 return {ctx,t,ref,fast,lag}
}
async function checkLag(p){const st=await p.lag.next();assert.equal(await r.lookupPath(st.value,[],p.ctx),p.ref.deref());r.assignPath(st.value,[],null,p.ctx);await p.lag.return()}
await receipt('gc-source-shapes',async(test,out)=>{
 out.rows=[]
 for(const mode of [1,2])for(const shape of ['receiver','single-arg','separate-args'])
 for(const n of [1,2])for(const use of ['none','closed','paused','lag'])
 await test('cursor boundaries',[mode,shape,n,use].join('/'),async()=>{
  const p=await setup(mode,shape,n,use)
  await GC();const before=p.ref.deref()!==undefined
  if(p.lag)await checkLag(p)
  if(p.fast)await p.fast.return()
  await GC();const closed=p.ref.deref()!==undefined
  p.t.resolve([]);await GC();const final=p.ref.deref()!==undefined
  out.rows.push({mode,shape,n,use,before,closed,final})
  if(use==='lag')assert(before,'historical holder must keep exact token')
  if(use==='none'||use==='closed')assert.equal(before,false,'no live cursor requires token')
  assert.equal(closed,false,'all cursor closures while tail stays open')
 })
})
