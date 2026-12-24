import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const fields=[],optional=[],tick=()=>new Promise(setImmediate)
function state(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s}
function makeGate(kind){const a=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {v:a.promise??a,send:x=>a.resolve(x)}}
for(const mode of Object.values(r.CHAIN_MODE))for(const recv of Object.values(r.CHAIN_MODE))for(const kind of ['native','ordered']){
 for(const slots of [0,1])for(const shape of ['record','symbol','hole']){
  const ctx={execution:new r.Execution(),errorContext:'unused separator'},w=v=>new r.Chain(v,ctx,mode),g=makeGate(kind)
  const E=r.validationError('ignored separator',ctx,r.ERROR_KIND.OperationInputFailed)
  const array=slots===0?[]:shape==='hole'?Array(1):[shape==='symbol'?Symbol('scalar'):{x:E}]
  const src=w(array),arg=[E,g.v],raw=r.run(src,[],'join',[arg],ctx,{}),out=r.capturePath(w(raw),[],ctx,recv)
  const text=state(raw),deep=state(r.hasError(out,[],ctx)),shallow=state(r.isPoisoned(out,[],ctx))
  await tick();const need=!!slots&&shape==='symbol',expected=slots&&shape==='record'?'[object Object]':''
  const ok=text.done&&deep.done&&shallow.done&&deep.value===need&&shallow.value===need&&(need?text.value?.kind===r.ERROR_KIND.ScalarConversionFailed:text.value===expected)
  g.send(E);fields.push({mode,recv,kind,slots,shape,ok})
 }
 for(const grow of [false,true])for(const first of ['separator','shape']){
  const ctx={execution:new r.Execution(),errorContext:'conditional second slot'},w=v=>new r.Chain(v,ctx,mode)
  const sep=makeGate(kind),close=makeGate(kind),E=r.validationError('separator one',ctx,r.ERROR_KIND.OperationInputFailed),F=r.validationError('separator two',ctx,r.ERROR_KIND.OperationInputFailed)
  const src=w([{ignored:E}]);let inner
  const entry=r.enter(src,[],ctx,{maximumCount:1,mayPoisonScope:false},ch=>{inner=ch;return close.v})
  const text=r.run(src,[],'join',[[E,sep.v]],ctx,{}),out=r.capturePath(w(text),[],ctx,recv),deep=state(r.hasError(out,[],ctx)),exact=state(r.getErrors(out,[],ctx))
  const put=()=>{if(grow)r.run(inner,[],'push',['tail'],ctx,{mutationScopeDepth:0});close.send()}
  await tick();const held=!deep.done&&!exact.done
  if(first==='separator')sep.send(F);else put()
  await tick();const firstOK=first!=='separator'||!deep.done&&!exact.done
  if(first==='shape')sep.send(F);else put()
  await entry;const result=await text,diagnostic=await r.getErrors(out,[],ctx)
  const ok=held&&firstOK&&await r.hasError(out,[],ctx)===grow&&(grow?diagnostic===result&&result.errors?.length===2&&[E,F].every(x=>result.errors.includes(x)):result==='[object Object]'&&diagnostic===null)
  optional.push({mode,recv,kind,grow,first,held,firstOK,ok})
 }
}
function report(area,expected,rows){const bad=rows.filter(x=>!x.ok);return {area,expected,actual:JSON.stringify({cases:rows.length,failures:bad.length,examples:bad.slice(0,2)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'unused-separator':report('ordering and repair','An empty or singleton Array ignores both failures of the unused separator. It returns the slot text or its own Symbol failure before the separator completes.',fields),
 'optional-second-slot':report('progress','A potentially absent second slot keeps the failed separator conditional. Closing empty yields record text. Growth demands both separator causes. Closing or supplying the separator first preserves the two legal answers.',optional)
}}))
