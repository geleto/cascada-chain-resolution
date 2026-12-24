import {r,modes,context,chain,run,turn,gate,ready,watch,receipt,assert} from './lib.mjs'
await receipt('point-model',async(test)=>{
  for (const [producerName,producer] of modes) for(const [readerName,reader] of modes)
  for (const timing of ['ready','sync','native','ordered']) for(const start of [1,2])
  for(const arrangement of ['early','fresh','both']) for(const dependent of [false,true]) {
    const name=[producerName,readerName,timing,start,arrangement,dependent].join('/')
    await test('point after two transforms',name,async()=>{
      const ctx=context(name), key=gate(timing), payload=gate(timing)
      const late=timing==='native'||timing==='ordered'
      const p=late ? key.val : timing==='sync' ? ready(start) : start
      const v=late ? payload.val : timing==='sync' ? ready('P') : 'P'
      const src=chain([v,'red','blue','tail'],ctx,producer)
      const selected=chain(run(src,'toSpliced',[p,1,'gold'],ctx),ctx,producer)
      const result=chain(run(selected,'toReversed',[],ctx),ctx,reader)
      const native=['P','red','blue','tail'].toSpliced(start,1,'gold').toReversed()
      const index=dependent?3:1
      const expected=native[index], observers=[]
      let callbackCount=0
      function read() {
        const w=watch(run(result,'at',[index],ctx))
        w.done.then(()=>{if(w.state==='fulfilled' && w.value===expected){callbackCount++;if(!dependent)payload.resolve('P')}})
        observers.push(w)
      }
      if(arrangement!=='fresh')read()
      if(late) {
        await turn()
        if(arrangement!=='fresh')assert.equal(observers[0].state,'pending','before selecting start')
        key.resolve(start)
        await turn()
      }
      if(arrangement!=='early')read()
      await turn()
      const beforeRelease=observers.map(w=>[w.state,w.value])
      const callbacksBeforeRelease=callbackCount
      payload.resolve('P')
      await Promise.all(observers.map(w=>w.done))
      assert.deepEqual(await r.export(result,[],ctx),native,'final structure')
      assert.deepEqual(await r.export(src,[],ctx),['P','red','blue','tail'])
      assert.deepEqual(observers.map(w=>w.value),observers.map(()=>expected))
      if(late && dependent) assert.deepEqual(beforeRelease,observers.map(()=>['pending',undefined]),'selected held input')
      else {
        assert.deepEqual(beforeRelease,observers.map(()=>['fulfilled',expected]),'independent selected point')
        assert.equal(callbacksBeforeRelease,observers.length,'sole producer callback')
      }
      assert.equal(ctx.execution.fatalError,null)
    })
  }
})
