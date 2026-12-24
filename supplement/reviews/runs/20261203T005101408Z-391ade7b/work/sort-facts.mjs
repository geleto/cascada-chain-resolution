import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const measured=process.argv[3]!=='plain'
let counts,phase
globalThis.countSortVisit=()=>{if(counts)counts[phase]=(counts[phase]??0)+1}
const {instrumentRuntime}=await load('test/runtime-transform.js')
const entry='function knownSortPoison(p) {'
const verify=measured&&instrumentRuntime([['array-methods.js',[[entry,entry+'\n globalThis.countSortVisit()']]]])
const r=await load('src/index.js'),{OrderedThenable,ready}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function gate(k){const d=k==='native'?Promise.withResolvers():new OrderedThenable();return {v:d.promise??d,set:x=>d.resolve(x)}}
function watch(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s}
const all=[]
for(const n of [8,32,128])for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['sort','toSorted','mutation'])for(const timing of ['ready','sync','native','ordered']){
 const ctx={execution:new r.Execution(),errorContext:'one classification'},w=v=>new r.Chain(v,ctx,mode),item=gate('native'),cmp=gate(timing)
 const array=Array.from({length:n},(_,i)=>n-i);array.push(item.v)
 const src=w(array),old=r.capturePath(src,[],ctx)
 const arg=timing==='ready'?42:timing==='sync'?ready(42):cmp.v
 phase='issue';counts={}
 const direct=watch(r.run(src,[],method==='mutation'?'sort':method,[arg],ctx,method==='mutation'?{mutationScopeDepth:0}:{}))
 await tick();const early=direct.done
 phase='select';cmp.set(42);await tick()
 const fixed=direct.done&&direct.value?.kind===r.ERROR_KIND.NotAFunction
 phase='settle';item.set('last');await tick()
 phase='read';if(method==='mutation')await r.repairPath(src,[],ctx)
 const final=await r.lookupPath(src,[n],ctx)==='last'&&await r.lookupPath(old,[0],ctx)===n
 all.push({mode,method,timing,n,visits:counts,ok:fixed&&early===(timing==='ready'||timing==='sync')&&final})
 counts=undefined
}
const opposite=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const form of ['separate','span'])for(const kind of ['native','ordered'])
for(const outcome of ['none','one','two'])for(const reverse of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'unresolved sortable roots'},w=v=>new r.Chain(v,ctx,mode)
 const a=gate(kind),b=gate(kind),cmp=gate(kind)
 let src=w([,a.v,b.v,undefined])
 if(form==='span'){src=w([,null,null,undefined]);r.run(src,[],'fill',[a.v,1,3],ctx,{mutationScopeDepth:0})}
 const out=watch(r.run(src,[],'toSorted',[cmp.v],ctx,{}))
 await tick();const before=out.done
 const av=outcome==='two'?8:undefined,bv=outcome==='none'?undefined:3
 if(reverse){b.set(bv);await tick();a.set(av)}else{a.set(av);await tick();b.set(bv)}
 await tick()
 const defined=form==='span'?(av===undefined?0:2):Number(av!==undefined)+Number(bv!==undefined)
 const needs=defined>=2
 const beforeCmp=out.done
 cmp.set(42);await tick()
 const result=out.value
 const actual=needs?result?.kind===r.ERROR_KIND.NotAFunction:
   !r.isPoisonError(result)&&JSON.stringify(await r.export(w(result),[],ctx))===JSON.stringify(defined?[3,undefined,undefined,undefined]:[undefined,undefined,undefined,undefined])
 opposite.push({mode,form,kind,outcome,reverse,needs,ok:!before&&beforeCmp===!needs&&out.done&&actual})
}
if(verify)verify('comparator-demand classification')
const point=(area,expected,xs)=>({area,expected,actual:JSON.stringify({cases:xs.length,failures:xs.filter(x=>!x.ok).length,examples:xs.filter(x=>!x.ok).slice(0,2),visits:xs.filter(x=>x.mode===1&&x.method==='sort'&&['native','ready'].includes(x.timing)).map(({n,timing,visits})=>({n,timing,visits}))}),pass:xs.length>0&&xs.every(x=>x.ok)})
console.log(JSON.stringify({checkout,points:{
 'settled-demand':point('progress','Once two roots are known, an invalid selected comparator fails ahead of the trailing held item, preserving the original input and repaired state.',all),
 'still-conditional-demand':point('ordering and repair','Zero or one surviving sortable occurrence ignores the held comparator. Two require it, including two occurrences of a single shared placement. Both settlement orders agree.',opposite),
 ...(measured?{'classification-visits':point('work','Count the same classification predicate by phase at 8, 32 and 128 known roots. Each case returns one invalid-comparator result while its final item stays unresolved.',all.map(x=>({...x,ok:x.ok&&x.visits.issue>=x.n})))}:{})
}}))
