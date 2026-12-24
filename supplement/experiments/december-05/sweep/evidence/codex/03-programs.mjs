import {K,world,control} from './public.mjs'
import assert from 'node:assert/strict'
const start=Number(process.argv[2]??1), end=Number(process.argv[3]??200)
const wanted=process.argv[4]
const modes=Object.values(K.CHAIN_MODE)
function recipe(seed){
  let state=seed>>>0
  const roll=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state>>>8)%n}
  const array=new Array(3+roll(4))
  for(let i=0;i<array.length;i++)if(roll(3))array[i]=roll(4)
  const names=['splice','fill','copyWithin','slice','reverse','toReversed','toSpliced','concat','shift','pop','push','unshift','sort','toSorted']
  const bound=()=>roll(9)-4, steps=[]
  for(let i=0;i<5;i++){
    const name=i===0?['splice','copyWithin','fill','slice'][roll(4)]:names[roll(names.length)]
    const args= name==='splice'||name==='toSpliced'?[bound(),roll(3),roll(5)]:name==='fill'?[roll(4),bound(),bound()]:name==='copyWithin'?[bound(),bound(),bound()]:name==='slice'?[bound(),bound()]:name==='concat'?[[,roll(3)]]:name==='push'||name==='unshift'?[roll(4)]:[]
    const write=['splice','copyWithin','fill','reverse','shift','pop','push','unshift','sort'].includes(name)&&!!roll(2)
    steps.push({name,args,write,mode:roll(3),held:args.map(()=>!!roll(2))})
  }
  return {array,steps}
}
async function run(seed,timing,reverse,extra) {
  const {array,steps}=recipe(seed),w=world(seed%3), release=[], checks=[]
  let a=w.chain(structuredClone(array)),model=structuredClone(array)
  const old=K.capturePath(a,[],w.op('old'),(seed+1)%3)
  function check(label,v,expected) {checks.push({label,v:Promise.resolve(v),expected:structuredClone(expected)})}
  for(let i=0;i<steps.length;i++){
    const {name,args,write,mode,held}=steps[i],ref=model.slice()
    const ret=Reflect.apply(Array.prototype[name],ref,args)
    const mutating=['splice','copyWithin','fill','reverse','shift','pop','push','unshift','sort'].includes(name)
    const out=write||!mutating?ret:ref
    const nextArgs=args.map((v,j)=>{if(!held[j])return v;const t=control(timing,v);release.push(t);return t.input})
    const result=w.chain(w.call(a,name,nextArgs,write),mode)
    if(extra||i===4)check(i+' direct',w.exp(result),out)
    if(write)model=ref
    if(extra)check(i+' receiver',w.exp(a),model)
    if(!write){a=result;model=out}
    else a=K.capturePath(a,[],w.op('handoff'),mode)
    if(extra){
      check(i+' rear',w.call(a,'at',[-1]),model.at(-1))
      check(i+' search',w.call(a,'lastIndexOf',[2,-1]),model.lastIndexOf(2,-1))
    }
  }
  check('old',w.exp(old),array)
  check('final',w.exp(a),model)
  const slice=w.chain(w.call(a,'slice',[0,3]))
  check('bounded',w.exp(slice),model.slice(0,3))
  check('join',w.call(a,'join',[':']),model.join(':'))
  for(const t of reverse?release.toReversed():release){t.release(); if(timing==='native'||timing==='ordered')await Promise.resolve()}
  for(const {label,v,expected} of checks){const actual=await v;assert.deepEqual(actual,expected,label)}
}
let ok=0,bad=0
for(let seed=start;seed<=end;seed++)for(const timing of wanted?[wanted]:['ready','sync','native','ordered']){
  const reverse=(seed%3!==1),extra=seed%2===0
  let timer
  try {
    await Promise.race([run(seed,timing,reverse,extra),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('watchdog, further diagnosis needed')),1200)})])
    ok++
  }catch(e){
    bad++;console.log(JSON.stringify({seed,timing,reverse,extra,recipe:recipe(seed),failure:String(e),stack:e.stack?.split('\n').slice(0,8)}))
    if(bad>=12){console.log(JSON.stringify({ok,bad,stopped:true}));process.exit(1)}
  }finally{clearTimeout(timer)}
}
console.log(JSON.stringify({start,end,ok,bad}));process.exitCode=bad>0?1:0