import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const rows=[]
async function run(mode,kind,change,continuous){
 const ctx={execution:new r.Execution(),errorContext:'captured suffix version'},wrap=v=>new r.Chain(v,ctx,mode)
 const tail=kind==='native'?Promise.withResolvers():new OrderedThenable()
 const src=wrap(r.run(wrap(['P']),[],'concat',[['one','two'],tail.promise??tail],ctx,{}))
 const cause=r.validationError('earlier suffix status',ctx,r.ERROR_KIND.OperationInputFailed)
 r.assignPath(src,[1],'old',ctx)
 const opts=()=>({metadata:['index0','last'],...(mode===r.CHAIN_MODE.Unordered?{windowEnd:1,onSkip(first,end){fresh?.setWindow(1,3)}}:{})})
 let fresh
 const original=Array.from({length:2},()=>r.iterate(src,[],ctx,opts()))
 const spare=continuous?r.iterate(src,[],ctx,opts()):undefined
 async function stepAt(c,i){
   if(mode===r.CHAIN_MODE.Unordered)c.setWindow(i,i+1)
   const step=await c.next()
   return {i:await step.metadata?.index0,tag:step.done?'DONE':await r.lookupPath(step.value,[],ctx),step}
 }
 const heads=await Promise.all(original.map(c=>stepAt(c,0)))
 if(change==='replace')r.assignPath(src,[1],'new',ctx)
 else if(change==='hole')r.deletePath(src,[1],ctx)
 else if(change==='poison')r.poisonPath(src,[1],cause,ctx)
 fresh=r.iterate(src,[],ctx,opts())
 const freshHead=await stepAt(fresh,0)
 const saved=await Promise.all(original.map(c=>stepAt(c,1)))
 let seen
 try {const x=await stepAt(fresh,1);seen=x.tag}
 catch(e){seen=e===cause?'ORIGINAL ERROR':'different error'}
 const expected=change==='replace'?'new':change==='hole'?undefined:change==='poison'?(mode===r.CHAIN_MODE.Unordered?'two':'ORIGINAL ERROR'):'old'
 if(change==='poison')r.repairPath(src,[1],ctx)
 let spareOK=true
 if(spare){const first=await stepAt(spare,0),old=await stepAt(spare,1);spareOK=first.tag==='P'&&old.tag==='old';await spare.return()}
 tail.resolve(['T']);await tick()
 for(const c of [...original,fresh])await c.return()
 const repaired=await r.lookupPath(src,[1],ctx)
 rows.push({mode,kind,change,continuous,seen:seen??null,expected:expected??null,
   ok:heads.every(x=>x.tag==='P')&&freshHead.tag==='P'&&saved.every(x=>x.i===1&&x.tag==='old')&&spareOK&&seen===expected&&(change!=='poison'||repaired==='old')})
}
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const kind of ['native','ordered'])
for(const change of ['unchanged','replace','hole','poison'])for(const continuous of [true,false])await run(mode,kind,change,continuous)
function point(expected,xs){const bad=xs.filter(x=>!x.ok);return {area:'ordering and repair',expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,bad}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'edit-after-handoff':point('A fresh cursor after a replacement, hole or poison sees the new placement. Old readers retain the earlier value, and repair restores the flagged value.',rows.filter(x=>x.change!=='unchanged'&&!x.continuous)),
 'continuous-history':point('An unconsumed reader retains the original source across the write. Unchanged captures have equal results with either lifetime.',rows.filter(x=>x.continuous||x.change==='unchanged'))
}}))
