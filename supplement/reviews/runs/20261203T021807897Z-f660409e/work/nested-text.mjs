import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js'),tick=()=>new Promise(setImmediate)
function gate(kind){const g=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {value:g.promise??g,send:x=>g.resolve(x)}}
function watch(x){const s={done:false};Promise.resolve(x).then(value=>Object.assign(s,{done:true,value}));return s}
async function program(mode,receive,kind,bad,order,query){
 const ctx={execution:new r.Execution(),errorContext:'nested membership projection'},w=(x,m=mode)=>new r.Chain(x,ctx,m)
 const E=r.validationError('unused record member',ctx,r.ERROR_KIND.OperationInputFailed),F=r.validationError('separator',ctx,r.ERROR_KIND.OperationInputFailed)
 const end=gate(kind),sep=gate(kind)
 const inner=r.run(w([{ignored:E},'B'],r.CHAIN_MODE.Complete),[],'fill',['Q',1,end.value],ctx,{})
 const innerFlag=watch(r.hasError(w(inner),[],ctx))
 const src=w([inner,'tail']),raw=r.run(src,[],'join',[sep.value],ctx,{}),out=r.capturePath(w(raw),[],ctx,receive)
 const flag=query==='deep'?r.hasError(out,[],ctx):r.isPoisoned(out,[],ctx),observed=watch(flag)
 const calls=[],host=new r.ContextChain({port:r.externalState({take(v){calls.push(v);return v}})},ctx,{port:{}})
 const effect=r.run(host,['port'],'take',[flag],ctx,{mutationScopeDepth:1})
 await tick();const initial={nested:innerFlag.done&&innerFlag.value,outer:observed.done?observed.value:null,calls:calls.length}
 if(order==='inner')end.send(2);else sep.send(bad?F:'|')
 await tick()
 const intermediate=observed.done?observed.value:null
 if(order==='inner')sep.send(bad?F:'|');else end.send(2)
 const result=await raw,exact=await r.getErrors(out,[],ctx)
 const ok=!initial.calls&&initial.outer===null&&initial.nested===true&&(order==='inner'?intermediate===null:true)&&result===(bad?F:'[object Object],Q|tail')&&exact===(bad?F:null)&&await effect===bad&&calls.length===1&&calls[0]===bad
 return {mode,receive,kind,bad,order,query,initial,intermediate,ok}
}
const rows=[]
for(const m of Object.values(r.CHAIN_MODE))for(const recv of Object.values(r.CHAIN_MODE))for(const kind of ['native','ordered'])for(const bad of [false,true])for(const order of ['inner','separator'])for(const query of ['deep','shallow'])rows.push(await program(m,recv,kind,bad,order,query))
const bad=rows.filter(x=>!x.ok)
console.log(JSON.stringify({checkout,points:{'nested-membership-is-conditional-text':{area:'ordering and repair',expected:'A pending inner Array correctly proves deep membership from a record field. The outer string can still succeed because converting that record ignores its fields. The outer host waits until its own conversion is decided and receives exactly its own Boolean.',actual:JSON.stringify({cases:rows.length,failures:bad.length,examples:bad.slice(0,2)}),pass:!bad.length}}}))
