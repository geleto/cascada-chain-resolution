import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const plain=process.argv[3]==='plain', {instrumentRuntime}=await load('test/runtime-transform.js')
let phase,counts
globalThis.withRankQuestion=i=>{if(!counts)return;const c=counts[phase]??={zero:0,other:0};c[i===0?'zero':'other']++}
const anchor='function registerQuestion(questions, index, deliver) {'
const check=!plain&&instrumentRuntime([['array-width.js',[[anchor,anchor+'\n    globalThis.withRankQuestion(index)']]]])
const r=await load('src/index.js'),{OrderedThenable,ready}=await load('test/ordered-thenable.js'),tick=()=>new Promise(setImmediate)
function monitor(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s}
const scale=[],opposites=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const n of [8,32,128])for(const signed of [1.8,-2.8])
for(const kind of ['ready','sync'])for(const grow of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'captured rank'},w=v=>new r.Chain(v,ctx,mode),a=w([])
 const gate=Promise.withResolvers();let inner
 const entry=r.enter(a,[],ctx,{maximumCount:3,mayPoisonScope:false},c=>{inner=c;return gate.promise})
 const old=r.capturePath(a,[],ctx)
 counts={};phase='issue'
 const arg=kind==='ready'?signed:ready(signed)
 let last;for(let i=0;i<n;i++)last=r.run(a,[],'with',[arg,'X'],ctx,{})
 const state=monitor(last);await tick();const early=state.done
 phase='settle';if(grow)r.run(inner,[],'push',['a','b'],ctx,{mutationScopeDepth:0})
 gate.resolve();await entry;await tick()
 const visits=counts;counts=undefined
 const raw=await last,savedLength=await r.lookupPath(old,['length'],ctx)
 const output=grow?await r.export(w(raw),[],ctx):raw.kind
 const expected=grow?(signed<0?['X','b']:['a','X']):r.ERROR_KIND.InvalidArrayOperation
 const ok=!early&&state.done&&JSON.stringify(output)===JSON.stringify(expected)&&savedLength===(grow?2:0)
 scale.push({mode,n,signed,kind,grow,visits,ok})
}
for(const mode of Object.values(r.CHAIN_MODE))for(const kind of ['native','ordered'])
for(const size of ['known-empty','empty-first','nonempty-first','cause-first-empty','cause-first-nonempty','out-of-bound']){
 const ctx={execution:new r.Execution(),errorContext:'with empty precedence'},w=v=>new r.Chain(v,ctx,mode),source=w([])
 const held=Promise.withResolvers(),index=kind==='native'?Promise.withResolvers():new OrderedThenable(),replacement=new OrderedThenable()
 const cause=r.validationError('index supplied',ctx,r.ERROR_KIND.OperationInputFailed)
 let inside
 const close=size==='known-empty'?undefined:r.enter(source,[],ctx,{maximumCount:2,mayPoisonScope:false},a=>{inside=a;return held.promise})
 const out=monitor(r.run(source,[],'with',[size==='out-of-bound'?3:index.promise??index,replacement],ctx,{}))
 await tick();const early=out.done
 if(size.startsWith('cause-first'))index.resolve(cause)
 await tick();const causeOnly=out.done
 const grow=size==='nonempty-first'||size==='cause-first-nonempty'
 if(grow)r.run(inside,[],'push',[1],ctx,{mutationScopeDepth:0})
 held.resolve();await close;await tick();const beforeIndex=out.done
 if(!size.startsWith('cause-first'))index.resolve(cause)
 await tick()
 const ok=early===(size==='known-empty'||size==='out-of-bound')&&causeOnly===early&&beforeIndex===(size!=='nonempty-first')&&
 (grow?out.value===cause:out.value?.kind===r.ERROR_KIND.InvalidArrayOperation)&&
 (!['known-empty','out-of-bound'].includes(size)||replacement.subscriptions===0)&&
 (kind!=='ordered'||size!=='known-empty'||index.subscriptions===0)
 opposites.push({mode,kind,size,early,causeOnly,beforeIndex,error:out.value?.kind,ok})
}
if(check)check('actual width threshold registrations')
function p(area,expected,xs,test){const bad=xs.filter(x=>!test(x));return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,examples:bad.slice(0,2),counts:xs.filter(x=>x.mode===0&&x.signed===1.8&&x.kind==='ready'&&!x.grow).map(({n,visits})=>({n,visits}))}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'known-rank-decides-validity':p('progress','Both signed numeric ranks become valid at two elements. Prior to growth they stay open. Closing the empty entry immediately returns the documented index Error. The sole retained output is fixed for each outcome.',scale,x=>x.ok),
 'empty-precedes-failed-or-pending-index':p('ordering and repair','An empty result settles ahead of an unavailable index, a growing nonempty receiver must take its own index cause, and already-invalid indices leave a replacement unconsumed.',opposites,x=>x.ok),
 ...(plain?{}:{'width-registration-count':p('work','Count actual registered width thresholds at issuance and settlement for 8, 32 and 128 calls with one retained output; at least the rank threshold per call is required before source closure.',scale,x=>x.ok&&x.visits.issue?.other>=x.n)})
}}))
