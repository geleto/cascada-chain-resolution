import assert from 'node:assert/strict'
import { K, world, control, tick } from './public.mjs'
const mutators = new Set(['push','pop','unshift','shift','reverse','splice','copyWithin','fill','sort'])
const methods = ['at','push','pop','shift','unshift','concat','slice','splice','toSpliced','reverse','toReversed','with','fill','copyWithin','includes','indexOf','lastIndexOf','join','toString','sort','toSorted','flat']
const factory = (name,empty) => {
  const source=empty ? [] : [3,,undefined,1,3]
  let args
  switch(name) {
    case 'at': args=[empty?0:-2];break
    case 'push': case 'unshift': args=empty?[]:[0,3];break
    case 'concat': args=empty?[[]]:[[,3],9];break
    case 'slice': args=empty?[]:[1,-1];break
    case 'splice': case 'toSpliced': args=empty?[0,0]:[-3,2,7];break
    case 'with': if(empty)source.push(5);args=[-1,empty?5:7];break
    case 'fill': args=empty?[8,1,0]:[3,-2];break
    case 'copyWithin': args=empty?[0,0,8]:[-2,0,3];break
    case 'includes': case 'indexOf': case 'lastIndexOf': args=empty?[0]:[3,name==='lastIndexOf'?-1:1];break
    case 'join': args=['|'];break
    case 'sort': case 'toSorted': args=[(a,b)=>a-b];break
    case 'flat': if(!empty)source.splice(0,source.length,[1,,[2]],3,[1,,[2]]);args=[2];break
    default: args=[]
  }
  return {source,args}
}
const totals=Object.create(null)
for(const [modeName,mode] of Object.entries(K.CHAIN_MODE))
for(const name of methods)
for(const empty of [false,true])
for(const write of mutators.has(name)?[false,true]:[false])
for(const schedule of ['ready','sync','native','ordered']){
  const {chain,call,exp,op,read}=world(mode)
  const {source,args}=factory(name,empty)
  const original=structuredClone(source), native=structuredClone(source)
  const returned=Reflect.apply(Array.prototype[name],native,args)
  const expectedResult=mutators.has(name)&&!write?native:returned
  const expectedReceiver=write?native:original
  const holder=chain(K.import(source,op('import')))
  const old=K.capturePath(holder,[],op('old'),mode)
  const controls=args.map(v=>control(schedule,v))
  const result=chain(call(holder,name,controls.map(c=>c.input),write),(mode+1)%3)
  const exported=exp(result), live=exp(holder), past=exp(old)
  const followed=Array.isArray(expectedResult)?call(result,'at',[-1]):read(result)
  const a=Promise.resolve(followed)
  for(const c of controls.toReversed()) c.release()
  try {
    assert.deepEqual(await exported,expectedResult)
    assert.deepEqual(await live,expectedReceiver)
    assert.deepEqual(await past,original)
    const followResult=await a
    if (Array.isArray(expectedResult?.at?.(-1))&&Array.isArray(expectedResult))
      assert.deepEqual(await exp(chain(followResult)),expectedResult.at(-1))
    else assert.deepEqual(followResult,Array.isArray(expectedResult)?expectedResult.at(-1):expectedResult)
    assert.deepEqual(source,original)
  } catch(error) {
    console.error({modeName,name,empty,write,schedule,expectedResult,expectedReceiver})
    throw error
  }
  totals[name]=(totals[name]||0)+1
}
console.log(JSON.stringify(totals))