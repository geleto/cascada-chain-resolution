import {r,modes,context,chain,run,gate,ready,receipt,assert} from './lib.mjs'

const cases={
  at:[[-1],[1],[Infinity],[NaN]], concat:[[[,'x'],7],[[],['z']]],
  copyWithin:[[-3,0,2],[2,2,4],[0,-3]], fill:[[undefined,-3,-1],[true,0,0]],
  flat:[[0],[1],[2],[Infinity]], includes:[[undefined],[NaN,-3],[2,1]],
  indexOf:[[undefined],[2,-3],[NaN]], lastIndexOf:[[undefined],[undefined,undefined],[2,-2]],
  join:[[],['|'],[undefined]], toString:[[]],
  pop:[[]],push:[[],['tail',undefined]],reverse:[[]],shift:[[]],unshift:[[],['head']],
  slice:[[-3,-1],[1,1],[]],toReversed:[[]],splice:[[-3,1,'new'],[1],[1,0]],
  toSpliced:[[-3,1,'new'],[1],[1,0]], sort:[[]],toSorted:[[]],
  with:[[0,undefined],[-1,'last']]
}
const mutating=new Set(['copyWithin','fill','pop','push','reverse','shift','sort','splice','unshift'])
const shapes=[Array(5),[,2,undefined,-0,2,NaN],[[,'b'],['a',[,'c']],undefined,,'z'],[undefined]]
await receipt('method-surface',async(test,data)=>{
  data.methods=Object.keys(cases)
  for(const [method,variants] of Object.entries(cases)) for(const [mi,mode] of modes)
  for(const [shapeIndex,shape] of shapes.entries()) for(const [variant,argv] of variants.entries())
  for(const marked of mutating.has(method)?[false,true]:[false])
  for(const form of ['fixed','slice-backed']) {
    const ordinal=shapeIndex+variant+mode+Number(marked)+(form==='fixed'?0:1)
    const clock=['ready','sync','native','ordered'][ordinal%4]
    const name=[mi,shapeIndex,variant,marked,form,clock].join('/')
    await test(method,name,async()=>{
      const ctx=context(name), host=structuredClone(shape), control=gate(clock)
      const expectedBefore=structuredClone(shape), wantedSource=structuredClone(shape)
      const nativeReturn=wantedSource[method](...structuredClone(argv))
      const wantResult=mutating.has(method)&&!marked?wantedSource:nativeReturn
      const root=chain(r.import(host,ctx),ctx,mode)
      const a=form==='fixed'?root:chain(run(root,'slice',[],ctx),ctx,mode)
      const previous=r.capturePath(a,[],ctx,mode)
      const args=structuredClone(argv)
      const argument=args.length?ordinal%args.length:-1
      if(argument!==-1 && clock!=='ready')args[argument]=clock==='sync'?ready(argv[argument]):control.val
      const result=chain(run(a,method,args,ctx,marked),ctx,(mode+1)%3)
      const oldRead=r.export(previous,[],ctx), receiverRead=r.export(a,[],ctx), resultRead=r.export(result,[],ctx)
      control.resolve(argv[argument])
      const [old,receiver,output]=await Promise.all([oldRead,receiverRead,resultRead])
      assert.deepEqual(old,expectedBefore,'captured predecessor')
      assert.deepEqual(receiver,marked?wantedSource:expectedBefore,'receiver')
      assert.deepEqual(output,wantResult,'method result, including holes')
      assert.deepEqual(host,expectedBefore,'imported host data')
      assert.equal(ctx.execution.fatalError,null)
    })
  }
})
