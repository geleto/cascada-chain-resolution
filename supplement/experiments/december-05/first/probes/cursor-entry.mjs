import {r,modes,context,chain,run,gate,turn,watch,receipt,assert} from './lib.mjs'
const data=(step,ctx)=>r.lookupPath(step.value,[],ctx)
await receipt('cursor-and-entry',async(test)=>{
 for(const [label,mode] of modes)for(const form of ['native','ordered'])for(const idle of [false,true]){
  await test('two cursors, held item and close',label+'/'+form+'/'+idle,async()=>{
   const ctx=context(label),held=gate(form), a=chain([held.val,'B'],ctx,mode)
   const facts={metadata:['index0','index','first','last','length','revindex0'],windowEnd:1}
   const fast=r.iterate(a,[],ctx,facts), slow=r.iterate(a,[],ctx,facts)
   const first=await fast.next()
   assert.equal(first.done,false);assert.equal(await first.metadata.first,true)
   assert.equal(await first.metadata.last,false);assert.equal(await first.metadata.length,2)
   const waiting=watch(data(first,ctx)), owed=watch(fast.next())
   const close=await fast.return()
   assert(close.done)
   r.assignPath(a,[0],'replacement',ctx)
   let older
   if(idle)assert((await slow.return()).done)
   else {const item=await slow.next();older=watch(data(item,ctx));assert.equal(await item.metadata.index0,0)}
   await turn()
   assert.equal(waiting.state,'pending')
   assert.equal(owed.state,mode===r.CHAIN_MODE.Unordered?'pending':'fulfilled','only Unordered has kernel-paced admission')
   fast.setWindow(1,2)
   await owed.done
   assert.equal(await data(owed.value,ctx),'B');assert.equal(await owed.value.metadata.last,true)
   assert.equal(await owed.value.metadata.index,2);assert.equal(await owed.value.metadata.revindex0,0)
   assert((await fast.next()).done)
   held.resolve('original');await waiting.done;assert.equal(waiting.value,'original')
   if(older){await older.done;assert.equal(older.value,'original');await slow.return()}
   assert.deepEqual(await r.export(a,[],ctx),['replacement','B'])
  })
 }
 for(const [label,mode] of modes)for(const form of ['native','ordered']){
  await test('permanent marker, skip or stop',label+'/'+form,async()=>{
   const ctx=context(label),g=gate(form),src=chain([],ctx,r.CHAIN_MODE.Unordered)
   const error=r.validationError('marker',ctx,r.ERROR_KIND.OperationInputFailed)
   r.appendMissingOutput(src,g.val,ctx);run(src,'push',['body'],ctx,true)
   const input=r.capturePath(src,[],ctx,mode)
   let cursor,credit=0
   cursor=r.iterate(input,[],ctx,{windowEnd:1,metadata:['index0'],onSkip(_a,_b,_e,n){credit+=n;cursor.setWindow(0,1+credit)}})
   const first=watch(cursor.next());await turn()
   let terminal
   if(mode===r.CHAIN_MODE.Unordered){
    assert.equal(credit,1);assert.equal(first.state,'fulfilled')
    assert.equal(await data(first.value,ctx),'body');assert.equal(await first.value.metadata.index0,1)
    terminal=watch(cursor.next());await turn();assert.equal(terminal.state,'pending')
   }else{assert.equal(credit,0);assert.equal(first.state,'pending');terminal=first}
   g.resolve(error);await terminal.done;assert.equal(terminal.state,'rejected');assert.equal(terminal.value,error)
   assert((await cursor.next()).done)
  })
 }
 for(const [label,mode] of modes)for(const extra of [false,true])for(const form of ['native','ordered']){
  await test('open append, private view, later parent',label+'/'+form+'/'+extra,async()=>{
   const ctx=context(label),select=gate(form),hold=gate(form),parent=chain({a:['A'],tag:0},ctx,mode)
   const older=r.capturePath(parent,['a'],ctx,mode), before=watch(r.export(older,[],ctx))
   const entry=r.enter(parent,['a'],ctx,{maximumCount:extra?2:1,mayPoisonScope:false},inside=>{
    run(inside,'push',[select.val],ctx,true);return hold.val
   })
   const snapshot=r.capturePath(parent,['a'],ctx,mode)
   const calls=[],svc=new r.ContextChain({sink:r.externalState({release(n){calls.push(n);hold.resolve()}})},ctx,{sink:{}})
   const notify=r.run(svc,['sink'],'release',[r.lookupPath(snapshot,['length'],ctx)],ctx,{mutationScopeDepth:1})
   r.run(parent,['a'],'push',['P'],ctx,{mutationScopeDepth:1})
   r.assignPath(parent,['tag'],1,ctx)
   await turn();const early=[...calls]
   assert.equal(await r.lookupPath(parent,['tag'],ctx),1)
   if(extra)hold.resolve()
   select.resolve('child')
   await Promise.all([entry,notify,before.done])
   assert.deepEqual(early,extra?[]:[2])
   assert.deepEqual(calls,[2]);assert.deepEqual(before.value,['A'])
   assert.deepEqual(await r.export(snapshot,[],ctx),['A','child'])
   assert.deepEqual(await r.export(parent,['a'],ctx),['A','child','P'])
  })
 }
})
