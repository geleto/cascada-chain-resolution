import {r,context,chain,run,gate,watch,turn,modes,receipt,assert} from './lib.mjs'
await receipt('cursor-host-order',async(test,record)=>{
  record.rows=[]
  for(const [mn,mode] of modes)for(const independent of [false,true])for(const start of [0,1]){
    await test('cursor items drive ordered external writes',[mn,independent,start].join('/'),async()=>{
      const ctx=context(mn),cut=gate('ordered'), firstInput=gate('native'),calls=[]
      const base=chain(['A','B','C'],ctx,mode)
      const output=chain(run(base,'toSpliced',[cut.val,1,'X'],ctx),ctx,mode)
      const cursor=r.iterate(output,[],ctx,{windowEnd:2,metadata:['index0']})
      const first=watch(cursor.next())
      const expected=['A','B','C'].toSpliced(start,1,'X')
      cut.resolve(start)
      await first.done
      const second=await cursor.next()
      assert(!first.value.done && !second.done)
      const indexes=await Promise.all([first.value.metadata.index0,second.metadata.index0])
      assert.deepEqual([...indexes].sort((a,b)=>a-b),[0,1])
      const values=await Promise.all([r.lookupPath(first.value.value,[],ctx),r.lookupPath(second.value,[],ctx)])
      assert.deepEqual(values,indexes.map(i=>expected[i]))
      const resource=location=>r.externalState({write(label,value){calls.push([location,label,value])}})
      const host=new r.ContextChain({left:resource('left'),right:resource('right')},ctx,{left:{},right:{}})
      const invoke=(location,args)=>r.run(host,[location],'write',args,ctx,{mutationScopeDepth:1})
      const earlier=invoke('left',[firstInput.val,values[0]])
      const other=independent?'right':'left',later=invoke(other,['second',values[1]])
      await turn()
      const before=[...calls], secondEvent=[other,'second',values[1]], firstEvent=['left','first',values[0]]
      firstInput.resolve('first')
      await Promise.all([earlier,later])
      assert.deepEqual(before,independent?[secondEvent]:[])
      assert.deepEqual(calls,independent?[secondEvent,firstEvent]:[firstEvent,secondEvent])
      cursor.setWindow(2,3)
      const third=await cursor.next()
      assert.equal(await third.metadata.index0,2)
      assert.equal(await r.lookupPath(third.value,[],ctx),'C')
      assert((await cursor.next()).done)
      record.rows.push({mn,independent,start,indexes,values,before,calls})
    })
  }
})
