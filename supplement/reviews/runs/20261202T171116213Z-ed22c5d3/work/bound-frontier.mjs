import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function signal(type,v){
 const g=type==='ordered'?new OrderedThenable():Promise.withResolvers()
 return {value:type==='ready'?v:type==='sync'?ready(v):g.promise??g, finish(){if(type==='native'||type==='ordered')g.resolve(v)}}
}
function watch(v){const s={state:'pending'};Promise.resolve(v).then(value=>Object.assign(s,{state:'ok',value}),value=>Object.assign(s,{state:'rejected',value}));return s}
const points={}
function test(k,area,expected,ok,detail){
 const p=points[k]??={area,expected,pass:true,actual:{total:0,failed:0,examples:[]}};p.actual.total++
 if(!ok){p.pass=false;p.actual.failed++;if(p.actual.examples.length<8)p.actual.examples.push(detail)}
}
for(const route of ['fill','entry'])for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
for(const kind of ['ready','sync','native','ordered'])for(const finishFirst of [false,true])
for(const excluded of [false,true])for(const outcome of (route==='fill'?['hit','failed']:['hit','absent'])){
 const ctx={execution:new r.Execution(),errorContext:'search bound'}, E=r.validationError('selector',ctx,r.ERROR_KIND.OperationInputFailed)
 const src=new r.Chain(['A'],ctx,mode),old=r.capturePath(src,[],ctx),mut={mutationScopeDepth:0}
 const from=excluded?(route==='fill'?1:2):0
 const bound=signal(kind,from),gate=signal(kind,outcome==='failed'?E:0)
 let close,ref
 if(route==='fill'){
  r.run(src,[],'fill',['X',gate.value,1],ctx,mut)
  r.run(src,[],'push',['I'],ctx,mut)
 }else{
  const h=Promise.withResolvers()
  r.enter(src,[],ctx,{maximumCount:1,mayPoisonScope:false},a=>{ref=a;return h.promise})
  close=()=>{if(outcome==='hit')r.run(ref,[],'push',['X'],ctx,mut);h.resolve()}
  if(kind==='ready'||kind==='sync')close()
 }
 const later=r.capturePath(src,[],ctx)
 const answer=r.run(src,[],'includes',['X',bound.value],ctx,{})
 const seen=watch(answer),effects=[]
 const sink=new r.ContextChain({sink:r.externalState({record(value){effects.push(value);return value}})},ctx,{sink:{}})
 const effect=watch(r.run(sink,['sink'],'record',[answer],ctx,{mutationScopeDepth:1}))
 r.assignPath(src,[],['replacement'],ctx)
 const resolveSource=()=>{if(route==='fill')gate.finish();else if(kind==='native'||kind==='ordered')close()}
 if(finishFirst){resolveSource();await tick();bound.finish()}else bound.finish()
 await tick()
 const spec={route,mode,kind,finishFirst,excluded,outcome,state:seen.state,value:seen.value===E?'E':seen.value,effect:effect.state,log:[...effects]}
 const deferred=kind==='native'||kind==='ordered'
 if(deferred&&!finishFirst){
  if(excluded)test('excluded-frontier','progress','A delivered bound excludes every unresolved position, so includes and its host effect finish before the producer',seen.state==='ok'&&seen.value===false&&effect.value===false&&effects.length===1,spec)
  else test('still-reachable','progress','A reachable unsettled occurrence can still hit, fail or disappear; search and host effect wait for it',seen.state==='pending'&&effect.state==='pending'&&!effects.length,spec)
 }
 if(!finishFirst)resolveSource()
 await tick()
 const wanted=excluded?false:outcome==='failed'?E:outcome==='hit'
 test('answer-and-effects','ordering and repair','The saved search and effect follow the original captured range across later root assignment for all source/bound delivery orders',seen.state==='ok'&&seen.value===wanted&&effect.value===wanted&&(wanted===E?!effects.length:effects.length===1&&effects[0]===wanted),spec)
 const original=await r.export(old,[],ctx),current=await r.export(src,[],ctx)
 const suffix=await r.lookupPath(later,[route==='fill'?1:0],ctx)
 test('captured-siblings','representation and identity','Historical prefix, unaffected sibling, and replacement holder each retain their correct values',original.length===1&&original[0]==='A'&&current[0]==='replacement'&&suffix===(route==='fill'?'I':'A'),spec)
}
for(const p of Object.values(points))p.actual=JSON.stringify(p.actual)
console.log(JSON.stringify({checkout,points}))
