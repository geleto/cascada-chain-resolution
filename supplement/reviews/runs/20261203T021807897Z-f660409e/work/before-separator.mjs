import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function gate(k){const d=k==='ordered'?new OrderedThenable():Promise.withResolvers();return {input:d.promise??d,send:x=>d.resolve(x)}}
function state(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s}
function task(mode,receive,repr,delivery,shape,query,fail,when){
 const ctx={execution:new r.Execution(),errorContext:'required join separator'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m)
 const E=r.validationError('element',ctx,r.ERROR_KIND.OperationInputFailed),F=r.validationError('separator',ctx,r.ERROR_KIND.OperationInputFailed)
 const separator=gate(delivery),elem=gate(delivery),ref=delivery==='ready'||delivery==='sync'
 const val=shape==='symbol'?Symbol('entry'):shape==='record'?{ignored:E}:E
 const a=shape==='later'&&!ref?elem.input:val
 const data=shape==='hole'?[, 'B']:[a,'B']
 const src=wrap(repr==='physical'?data:r.run(wrap([]),[],'concat',[data],ctx,{}))
 const old=r.capturePath(src,[],ctx),arg=ref?(delivery==='ready'?(fail?F:'|'):ready(fail?F:'|')):separator.input
 const raw=r.run(src,[],'join',[arg],ctx,{}),view=r.capturePath(wrap(raw),[],ctx,receive)
 const final=state(raw),exact=state(r.getErrors(view,[],ctx)),actions=[]
 let owner,atHost,status,effect
 const host=new r.ContextChain({port:r.externalState({release(value){actions.push(value);if(value&&!owner){owner='host';atHost={final:final.done,exact:exact.done};separator.send(fail?F:'|')}return value}})},ctx,{port:{}})
 const start=()=>{const flag=query==='deep'?r.hasError(view,[],ctx):r.isPoisoned(view,[],ctx);status=state(flag);effect=state(r.run(host,['port'],'release',[flag],ctx,{mutationScopeDepth:1}))}
 if(when==='early')start()
 r.assignPath(src,[0],'after',ctx)
 return {mode,receive,repr,delivery,shape,query,fail,when,ref,start,deliver(){this.before=owner??null;elem.send(E)},remember(){this.idle={owner:owner??null,atHost,events:actions.length,done:status.done}},rescue(){if(!owner)owner='rescue';separator.send(fail?F:'|')},async check(){
 const out=await raw,bad=['direct','later','symbol'].includes(shape),expectedError=bad||fail
 const chosen=fail?out===F:shape==='symbol'?out?.kind===r.ERROR_KIND.ScalarConversionFailed:bad?out===E:out===(shape==='hole'?'|B':'[object Object]|B')
 return chosen&&exact.value===(expectedError?out:null)&&status.value===expectedError&&effect.value===expectedError&&actions.length===1&&await r.lookupPath(src,[0],ctx)==='after'&&await r.lookupPath(old,[1],ctx)==='B'
 }}
}
const rows=[]
for(const m of Object.values(r.CHAIN_MODE))for(const n of Object.values(r.CHAIN_MODE))for(const repr of ['physical','logical'])
for(const timing of ['ready','sync','native','ordered'])for(const shape of ['direct','later','symbol','record','hole'])
for(const query of ['shallow','deep'])for(const fail of [false,true])for(const when of ['early','fresh'])rows.push(task(m,n,repr,timing,shape,query,fail,when))
await tick();for(const x of rows)x.deliver();await tick();for(const x of rows)if(x.when==='fresh')x.start()
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const x of rows){x.remember();x.rescue()}
await tick();for(const x of rows)x.finalOK=await x.check()
function point(area,expected,choose,ok){const xs=rows.filter(choose),bad=xs.filter(x=>!ok(x)),groups={};for(const x of xs){const g=groups[x.shape]??=[0,0];g[0]++;if(x.idle.owner==='host')g[1]++}return {area,expected,actual:JSON.stringify({cases:xs.length,failed:bad.length,groups,examples:bad.slice(0,2)}),pass:!bad.length}}
const guaranteed=x=>['direct','later','symbol'].includes(x.shape)
console.log(JSON.stringify({checkout,points:{
 'failure-before-separator':point('progress','A failed separator would poison the root. A successful separator would consume the direct erroneous or unconvertible element. Either permits a Boolean-dependent host before exact precedence is decided.',x=>!x.ref&&guaranteed(x),x=>x.idle.owner==='host'&&!x.idle.atHost.exact&&!x.idle.atHost.final&&(x.shape!=='later'||!x.before)),
 'unconsumed-record-member':point('progress','An Error inside an ordinary record is ignored by its scalar conversion. A healthy hole also permits text. Only the separator can decide these root queries.',x=>!x.ref&&!guaranteed(x),x=>!x.idle.owner&&!x.idle.done&&!x.idle.events),
 'required-separator-wins':point('ordering and repair','A failed required separator wins over every element Error. A successful separator exposes the captured source result and every host runs once.',x=>true,x=>x.finalOK)
}}))
