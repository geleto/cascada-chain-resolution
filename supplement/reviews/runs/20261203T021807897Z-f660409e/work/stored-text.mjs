import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function program(mode,receive,kind,stage,repr,bad,releaseBad,timing){
 const ctx={execution:new r.Execution(),errorContext:'stored join result'},w=(v,m=mode)=>new r.Chain(v,ctx,m)
 const E=r.validationError('first',ctx,r.ERROR_KIND.OperationInputFailed),F=r.validationError('gate',ctx,r.ERROR_KIND.OperationInputFailed)
 const g=kind==='ordered'?new OrderedThenable():Promise.withResolvers(),input=g.promise??g
 const first=bad?E:{x:E},sparse=stage==='convert'?[first,,input]:[first,,'b']
 const source=w(repr==='sparse'?sparse:r.run(w([]),[],'concat',[sparse],ctx,{}))
 const raw=r.run(source,[],'join',stage==='convert'?['|']:[input],ctx,{})
 const parent=w({value:'initial',alias:'intact'},receive)
 r.assignPath(parent,['value'],raw,ctx)
 const past=r.capturePath(parent,['value'],ctx,receive)
 const args=[],host=new r.ContextChain({port:r.externalState({release(v){args.push(v);if(v&&!owner){owner='host';g.resolve(delivered)}return v}})},ctx,{port:{}})
 let owner,effect
 const delivered=releaseBad?F:stage==='convert'?'b':'|'
 function start(){const signal=r.hasError(past,[],ctx);effect=r.run(host,['port'],'release',[signal],ctx,{mutationScopeDepth:1})}
 if(timing==='early')start()
 r.assignPath(parent,['value'],'current',ctx);r.assignPath(source,[0],'later',ctx)
 r.poisonPath(parent,['alias'],E,ctx);r.repairPath(parent,['alias'],ctx)
 return {mode,receive,kind,stage,repr,bad,releaseBad,timing,start,save(){this.before=owner??null;this.effects=args.length},supply(){if(!owner){owner='rescue';g.resolve(delivered)}},async finish(){
 const v=await r.lookupPath(past,[],ctx),err=await r.getErrors(past,[],ctx),required=bad||releaseBad
 const proper=stage==='convert'&&bad&&releaseBad?v?.errors?.length===2&&[E,F].every(e=>v.errors.includes(e)):required?v===(releaseBad?F:E):v==='[object Object]||b'
 this.ok=proper&&err===(required?v:null)&&await effect===required&&args.length===1&&args[0]===required&&await r.lookupPath(parent,['value'],ctx)==='current'&&await r.lookupPath(parent,['alias'],ctx)==='intact'&&await r.lookupPath(source,[0],ctx)==='later'
 }}
}
const rows=[]
for(const m of Object.values(r.CHAIN_MODE))for(const n of Object.values(r.CHAIN_MODE))for(const k of ['native','ordered'])
for(const stage of ['convert','separator'])for(const repr of ['sparse','logical'])for(const bad of [false,true])for(const tail of [false,true])for(const when of ['early','fresh'])rows.push(program(m,n,k,stage,repr,bad,tail,when))
await tick();for(const x of rows)if(x.timing==='fresh')x.start()
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const x of rows){x.save();x.supply()}
await tick();for(const x of rows)await x.finish()
const outcomes={}
for(const x of rows){const key=x.stage+'-'+(x.bad?'certain':'conditional'),o=outcomes[key]??={cases:0,host:0};o.cases++;if(x.before==='host')o.host++}
const bad=rows.filter(x=>!x.ok||!x.bad&&(x.before||x.effects))
console.log(JSON.stringify({checkout,points:{'stored-generation-and-sole-host':{area:'ownership',expected:'The saved scalar generation preserves its exact causes or string and drives one host effect even after replacement and sibling repair. A cleanable result waits. Record independently which hosts supplied the last input unaided before Node quiescence.',actual:JSON.stringify({cases:rows.length,failures:bad.length,outcomes,examples:bad.slice(0,2)}),pass:!bad.length}}}))
