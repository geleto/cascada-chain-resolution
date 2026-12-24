import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f))),r=await load('src/index.js')
const {OrderedThenable}=await load('test/ordered-thenable.js'),tick=()=>new Promise(setImmediate)
const gate=ordered=>{const d=ordered?new OrderedThenable():Promise.withResolvers();return {v:d.promise??d,send:v=>d.resolve(v)}}
function create(mode,ordered,fail,keep,ask){
 const ctx={execution:new r.Execution(),errorContext:'with lifetime'},w=v=>new r.Chain(v,ctx,mode)
 const head=gate(ordered),tail=gate(ordered),err=r.validationError('last index component',ctx,r.ERROR_KIND.OperationInputFailed)
 let oldToken={name:'source'},newToken={name:'replacement'},source=w(['old',{oldToken}]),replacement={newToken}
 const oldWeak=new WeakRef(oldToken),newWeak=new WeakRef(newToken),saved=keep?r.capturePath(source,[],ctx):null
 const raw=r.run(source,[],'with',[[head.v,tail.v],replacement],ctx,{}),out=w(raw)
 const deep=ask?r.hasError(out,[],ctx):undefined
 r.assignPath(source,[],null,ctx);oldToken=newToken=replacement=source=undefined
 head.send(fail?Symbol('required conversion'):'0')
 return {mode,ordered,fail,keep,ask,ctx,err,tail,oldWeak,newWeak,raw,out,saved,deep}
}
const cases=[],rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const ordered of [false,true])for(const fail of [false,true])
for(const keep of [false,true])for(const ask of [false,true])cases.push(create(mode,ordered,fail,keep,ask))
for(let turn=0;turn<30;turn++){await tick();global.gc()}
for(const c of cases){
 const oldLive=!!c.oldWeak.deref(),replacementLive=!!c.newWeak.deref()
 c.tail.send(c.fail?c.err:undefined);const val=await c.raw
 const leaves=val?.errors??[val],savedOK=!c.keep||await r.lookupPath(c.saved,[1,'oldToken','name'],c.ctx)==='source'
 const valueOK=c.fail?leaves.length===2&&leaves.includes(c.err)&&leaves.some(e=>e?.kind===r.ERROR_KIND.ScalarConversionFailed):
 await r.lookupPath(c.out,[0,'newToken','name'],c.ctx)==='replacement'&&await r.lookupPath(c.out,[1,'oldToken','name'],c.ctx)==='source'
 const ok=valueOK&&savedOK&&(!c.ask||await c.deep===c.fail)
 rows.push({mode:c.mode,ordered:c.ordered,fail:c.fail,keep:c.keep,ask:c.ask,oldLive,replacementLive,ok})
}
function p(expected,rs,f){const bad=rs.filter(x=>!f(x));return {area:'ownership',expected,actual:JSON.stringify({cases:rs.length,oldLive:rs.filter(x=>x.oldLive).length,replacementLive:rs.filter(x=>x.replacementLive).length,failures:bad.length,examples:bad.slice(0,3)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'failed-index-releases-unused-inputs':p('After a late required index conversion failure, neither old data nor the replacement is owned by a possible copy. The exact second cause remains owed.',rows.filter(x=>x.fail&&!x.keep),x=>x.ok&&!x.oldLive&&!x.replacementLive),
 'live-historical-or-successful-values':p('A historical source still owns its own token. A possible successful copy still owns both inputs and supplies them intact after the index settles.',rows.filter(x=>!x.fail||x.keep),x=>x.ok&&x.oldLive&&x.replacementLive===!x.fail)
}}))
