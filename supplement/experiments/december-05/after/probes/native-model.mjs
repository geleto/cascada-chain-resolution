import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const dir = path.resolve(process.argv[2])
const imp = n => import(pathToFileURL(path.join(dir,n)))
const r = await imp('src/index.js'), {OrderedThenable,ready}=await imp('test/ordered-thenable.js')
const N = +(process.argv[3] || 240), start = +(process.argv[4] || 0), tick = () => new Promise(setImmediate)
function random(seed) { let state=(seed^0x81cd69b3)>>>0; return n=>{ state=(Math.imul(state,1664525)+1013904223)>>>0; return Math.floor(state / 2**32 *n) } }
const M={mutationScopeDepth:0}
let runCount=0, phase
process.on('beforeExit',()=>{ if(phase) { console.error('drained with a pending required result',phase); process.exitCode=1 } })
for(let seed=start;seed<start+N;seed++) {
 const rand=random(seed), n=2+rand(6), initial=new Array(n)
 for(let i=0;i<n;i++) if(rand(4)) initial[i]=[undefined,'B','C',3][rand(4)]
 const rel=()=>rand(2*n+3)-n-1
 const position=rel(), take=rand(n+1), dest=rel(), from=rel(), stop=rel(), depth=rand(2), idx=rand(2*n+1)-n
 const inserted=rand(2) ? [] : [undefined,'Q']
 for(const mode of Object.values(r.CHAIN_MODE)) for(const schedule of ['ready','sync','early-fifo','paired-reverse','late-native']) {
   const ctx={execution:new r.Execution(),errorContext:'model '+seed}, c=(v,m=mode)=>new r.Chain(v,ctx,m)
   const call=(a,m,args=[],opt={})=>r.run(a,[],m,args,ctx,opt)
   const model=initial.slice(), nativeRemoved=model.splice(position,take,...inserted)
   model.copyWithin(dest,from,stop)
   const old=model.toReversed(), unchanged=old.slice(), expectedCut=old.slice(-3)
   if(old.length) old.fill('X',0,1)
   const tail=(seed%2 ? old : old.flat(depth)).slice(-3)
   const delayed=schedule.includes('-'), early=schedule!=='late-native'
   const g1=schedule==='early-fifo'?new OrderedThenable():Promise.withResolvers()
   const g2=schedule==='paired-reverse'?new OrderedThenable():Promise.withResolvers()
   const value=(v,g)=>delayed ? g.promise??g : schedule==='sync'?ready(v):v
   const a=c(initial.slice()), cut=c(call(a,'splice',[position,value(take,g1),...inserted],M))
   const copy=c(call(a,'copyWithin',[dest,from,value(stop,g2)]))
   const recv=c(call(copy,'toReversed'),(mode+1)%3), held=r.capturePath(recv,[],ctx,(mode+2)%3)
   if(old.length) call(recv,'fill',['X',0,1],M)
   const followed=seed%2 ? recv : c(call(recv,'flat',[depth]))
   const query=()=>[r.export(cut,[],ctx),r.export(copy,[],ctx),r.export(held,[],ctx),call(held,'at',[idx]),
      r.export(c(call(held,'slice',[-3])),[],ctx),r.export(c(call(followed,'slice',[-3])),[],ctx),
      call(recv,'indexOf',[undefined]),call(recv,'lastIndexOf',['C']),call(recv,'includes',[3])]
   const before=early && query()
   phase={seed,mode,schedule,initial,position,take,dest,from,stop,idx}
   if(delayed) {
     const first=schedule==='paired-reverse' ? [g2,stop,g1,take] : [g1,take,g2,stop]
     first[0].resolve(first[1]); await tick(); first[2].resolve(first[3]); await tick()
   }
   const after=!early||schedule==='paired-reverse'?query():null
   const expected=[nativeRemoved,model,unchanged,unchanged.at(idx),expectedCut,tail,old.indexOf(undefined),old.lastIndexOf('C'),old.includes(3)]
   for(const [group,questions] of [['earlier',before],['fresh',after]]) if(questions) {
     for (let i=0;i<questions.length;i++) {
       const actual=await questions[i]
       try { assert.deepEqual(actual,expected[i]) } catch(e) {
          console.error({ ...phase,group,observer:i,actual,expected:expected[i] }); throw e
       }
     }
   }
   assert.equal(ctx.execution.fatalError,null)
   phase=null;runCount++
 }
}
console.log({start,N,runCount})
