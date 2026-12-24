import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function gate(kind){const x=kind==='native'?Promise.withResolvers():new OrderedThenable();return {input:x.promise??x,resolve:v=>x.resolve(v)}}
function watch(input){const o={done:false};Promise.resolve(input).then(value=>Object.assign(o,{done:true,value}),error=>Object.assign(o,{done:true,error}));return o}
function leaves(value){return !r.isPoisonError(value)?[]:value.errors?value.errors.flatMap(leaves):[value]}
function issue(mode,receiver,method,kind,proof,late,nested,when){
 const ctx={execution:new r.Execution(),errorContext:'ordered sorting'},w=(v,m=mode)=>new r.Chain(v,ctx,m)
 const payload=gate(kind),rank=gate(kind),symbol=Symbol('key'),bad=nested?[symbol]:symbol
 const cause=r.validationError('late item',ctx,r.ERROR_KIND.OperationInputFailed)
 const input=[bad,...(proof==='conditional'?[]:[when==='already'?1:rank.input]),payload.input]
 const root=w(input),historical=r.capturePath(root,[],ctx),mutating=method==='mutation'
 const raw=r.run(root,[],mutating?'sort':method,[],ctx,mutating?{mutationScopeDepth:0}:{})
 const copy=mutating?root:w(raw,receiver),saved=r.capturePath(copy,[],ctx,receiver)
 const exact=watch(r.getErrors(saved,[],ctx)),direct=watch(raw),step=watch(r.iterate(saved,[],ctx).next())
 const log=[]
 let actor,atHost
 function supply(who){if(actor)return;actor=who;payload.resolve(late==='cause'?cause:late==='defined'?'3':undefined)}
 const endpoint=new r.ContextChain({port:r.externalState({supply(status){
   log.push(status);atHost={direct:direct.done,exact:exact.done,step:step.done};if(status)supply('host');return status
 }})},ctx,{port:{}})
 const status=watch(r.hasError(saved,[],ctx))
 const effect=watch(r.run(endpoint,['port'],'supply',[r.hasError(saved,[],ctx)],ctx,{mutationScopeDepth:1}))
 if(!mutating)r.assignPath(root,[0],'parent',ctx)
 return {mode,receiver,method,kind,proof,late,nested,when,ctx,rank,actor:()=>actor,supply,atHost:()=>atHost,root,saved,historical,direct,exact,step,log,status,effect,symbol,cause}
}
const programs=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const receiver of Object.values(r.CHAIN_MODE))
for(const method of ['sort','toSorted','mutation'])for(const kind of ['native','ordered'])
for(const proof of ['certain','conditional'])for(const late of ['undefined','defined','cause'])
for(const nested of [false,true])for(const when of proof==='conditional'?['already']:['already','later']){
 if(method==='mutation'&&receiver!==mode)continue
 programs.push(issue(mode,receiver,method,kind,proof,late,nested,when))
}
await tick()
for(const p of programs){p.before=p.actor();p.rank.resolve(1)}
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const p of programs){p.idle={actor:p.actor(),status:p.status.done?!!p.status.value:'pending',direct:p.direct.done,exact:p.exact.done,step:p.step.done,effects:p.log.slice()};p.supply('control')}
await tick();await tick()
const results=[]
for(const p of programs){
 const successful=p.proof==='conditional'&&p.late==='undefined'
 const diagnostics=leaves(p.exact.value),rawLeaves=leaves(p.direct.value),sameLeaves=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x))
 let final=p.direct.done&&p.exact.done&&p.effect.done&&p.log.length===1&&p.log[0]===!successful&&p.status.value===!successful
 if(successful)final&&=p.exact.value===null&&!r.isPoisonError(p.direct.value)&&!p.step.value?.done&&p.step.done&&!p.step.error
 else final&&=diagnostics.some(e=>e.kind===r.ERROR_KIND.ScalarConversionFailed)&&diagnostics.includes(p.cause)===(p.late==='cause')&&sameLeaves(rawLeaves,diagnostics)&&sameLeaves(leaves(p.step.error),diagnostics)
 if(p.method==='mutation')await r.repairPath(p.root,[],p.ctx)
 const current=await r.lookupPath(p.root,p.method==='mutation'&&p.nested?[0,0]:[0],p.ctx)
 const old=await r.lookupPath(p.historical,p.nested?[0,0]:[0],p.ctx)
 final&&=current===(p.method==='mutation'?p.symbol:'parent')&&old===p.symbol
 results.push({mode:p.mode,receiver:p.receiver,method:p.method,kind:p.kind,proof:p.proof,late:p.late,nested:p.nested,when:p.when,before:p.before??null,idle:p.idle,atHost:p.atHost(),final,diagnostics:diagnostics.map(x=>x.kind)})
}
function point(area,expected,rows,f){
 const bad=rows.filter(x=>!f(x));return {area,expected,actual:JSON.stringify({cases:rows.length,failures:bad.length,selfCompleted:rows.filter(x=>x.idle.actor==='host').length,examples:bad.slice(0,3)}),pass:rows.length>0&&!bad.length}
}
const copy=results.filter(x=>x.method!=='mutation'),guaranteed=x=>x.idle.actor==='host'&&x.atHost?.direct===false&&x.atHost?.exact===false&&x.atHost?.step===false
console.log(JSON.stringify({checkout,points:{
 'certain-copy-authorizes-host':point('progress','Once a comparison is mandatory and its default key fails, the captured copy hasError authorizes the only producer of the remaining diagnostic input. The exact result and failed cursor still wait at the host call.',copy.filter(x=>x.proof==='certain'),guaranteed),
 'possible-singleton-waits':point('progress','With one available sortable root, undefined permits a healthy comparison-free result. No host, exact result, successful step or failure is available before independent input.',results.filter(x=>x.proof==='conditional'),x=>!x.idle.actor&&x.idle.status==='pending'&&!x.idle.direct&&!x.idle.exact&&!x.idle.step&&!x.idle.effects.length),
 'mutation-owner-can-authorize':point('ordering and repair','A mutating sort can release the same host through owner status while its exact error and captured step remain open.',results.filter(x=>x.method==='mutation'&&x.proof==='certain'),guaranteed),
 'captured-status-effects-and-repair':point('ordering and repair','After host or control delivery, exactly one host call, default-key failure, distinct late cause, original step, earlier capture and first post-repair read agree with issuance order.',results,x=>x.final)
}}))
