import {K,world,control,tick} from './public.mjs'
import assert from 'node:assert/strict'
const between=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i])
function scenario(seed){
  let st=seed>>>0
  const roll=n=>{st=(Math.imul(st,1664525)+1013904223)>>>0;return (st>>>7)%n}
  const init=new Array(2+roll(3))
  for(let i=0;i<init.length;i++)if(roll(4))init[i]=roll(5)===0?undefined:roll(3)
  const bound=()=>roll(3)===0?'E':roll(7)-3
  const start=bound(),count=roll(4)===0?'F':roll(4)
  const first=['splice','fill','copyWithin','toSpliced','slice','flat'][roll(6)]
  const next=['copyWithin','fill','slice','toReversed','reverse','shift','toSpliced','sort','toSorted','flat','concat'][roll(11)]
  const params=name=>name==='splice'||name==='toSpliced'?[start,count,8]:name==='copyWithin'?[start,count,bound()]:name==='fill'?[3,start,count]:name==='slice'?[start,count]:name==='concat'?[[,1]]:name==='flat'?[start]:[]
  return {init,first,next,p:params(first),q:params(next),mode:roll(3),mode2:roll(3),i:roll(init.length),flag:roll(3),end:roll(3),extra:roll(2)}
}
async function simulate(seed,style,reverse,extraOverride){
  const s=scenario(seed), w=world(s.mode), release=[]
  const E=K.validationError('E',w.op('E'),K.ERROR_KIND.OperationInputFailed)
  const F=K.validationError('F',w.op('F'),K.ERROR_KIND.InvalidArrayOperation)
  function wire(x){const c=control(style,x==='E'?E:x==='F'?F:x); release.push(c);return c.input}
  const a=w.chain(s.init), reports=[]
  const fmt=v=>K.isPoisonError(v)?((v.errors??[v]).map(e=>[e.kind,e.errorContext,e.message].join('/')).sort().join('+')):Array.isArray(v)?{array:v.length,keys:Object.keys(v).map(k=>[k,fmt(v[k])])}:v===undefined?'[undefined]':v
  const observe=(op,val)=>reports.push([op,Promise.resolve(val).then(fmt)])
  function capture(label,h){
    observe(label+' export',w.exp(h));observe(label+' shallow',K.isPoisoned(h,[],w.op('shallow')))
    observe(label+' bool',K.hasError(h,[],w.op('any')))
    observe(label+' exact',K.getErrors(h,[],w.op('exact')))
    for(const i of [0,1,2])observe(label+' at'+i,w.call(h,'at',[i]))
    observe(label+' includes',w.call(h,'includes',[1]));observe(label+' index',w.call(h,'indexOf',[undefined]))
  }
  if(s.flag===1)K.poisonPath(a,[s.i],F,w.op('flag'))
  if(s.flag===2)K.appendMissingOutput(a,F,w.op('missing'))
  function dispatch(h,name,args,m){
    const mutating=['copyWithin','fill','reverse','shift','sort','splice'].includes(name)
    const output=w.chain(w.call(h,name,args.map(wire),mutating),m)
    observe('direct '+name,w.exp(output))
    return mutating?K.capturePath(h,[],w.op('handoff'),m):output
  }
  const first=dispatch(a,s.first,s.p,s.mode2)
  if(extraOverride??s.extra)capture('between',first)
  const last=dispatch(first,s.next,s.q,s.mode2)
  const frozen=K.capturePath(last,[],w.op('historical'),s.mode2)
  if(s.end===0)K.assignPath(last,[s.i],7,w.op('replace'))
  if(s.end===1)K.deletePath(last,[s.i],w.op('delete'))
  if(s.end===2)K.repairPath(last,[s.i],w.op('repair'))
  capture('old',frozen);capture('live',last)
  for(const c of reverse?release.toReversed():release){c.release();if(style==='native'||style==='ordered')await Promise.resolve()}
    if(process.env.TRACE) {
    const result=new Map(reports.map(([k])=>[k,"waiting"]))
    for(const [k,p] of reports)p.then(v=>result.set(k,v))
    await tick()
    console.log(JSON.stringify({seed,style,reverse,waiting:[...result].filter(([,v])=>v==="waiting").map(([k])=>k),values:Object.fromEntries(result)}))
  }
  return Promise.all(reports.map(async([k,p])=>[k,await p]))
}
async function bounded(action){let timer;try{return await Promise.race([action,new Promise((_,j)=>{timer=setTimeout(()=>j(Error('watchdog; cause unclassified')),1000)})])}finally{clearTimeout(timer)}}
let bad=0,pass=0
for(let seed=+(process.argv[2]??1);seed<=+(process.argv[3]??512);seed++){
  let ready
  try{
    ready=await bounded(simulate(seed,'ready',false))
    for(const [s,r] of [['sync',false],['native',false],['ordered',true]]){
      const observed=await bounded(simulate(seed,s,r))
      for(const [i,one] of ready.entries())if(JSON.stringify(observed[i])!==JSON.stringify(one)){
        console.log(JSON.stringify({seed,schedule:s,reverse:r,program:scenario(seed),first:one,actual:observed[i]}));bad++;break
      }
    }
    pass++
  }catch(e){console.log(JSON.stringify({seed,failure:String(e),cause:String(e.cause),trace:e.stack?.split('\n').slice(0,5),program:scenario(seed)}));bad++}
  if(bad>=18)break
}
console.log(JSON.stringify({seeds:pass,discrepancies:bad}));process.exitCode=bad?1:0