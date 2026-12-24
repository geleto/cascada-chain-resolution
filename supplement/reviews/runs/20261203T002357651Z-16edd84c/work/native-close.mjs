import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const watch=v=>{const s={done:false};Promise.resolve(v).then(v=>Object.assign(s,{done:true,v}),e=>Object.assign(s,{done:true,e}));return s}
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const kind of ['ordered','native'])for(const pull of [false,true])for(const outcome of ['success','failure']){
 const ctx={execution:new r.Execution(),errorContext:'native selection'},calls=[]
 const p=kind==='ordered'?new OrderedThenable():Promise.withResolvers()
 const state=r.externalState({get items(){calls.push('get');return p.promise??p}, edit(){calls.push('edit');return 42}})
 const root=new r.ContextChain({state},ctx,{state:{}},mode)
 const failure=r.validationError('earlier property failure',ctx,r.ERROR_KIND.OperationInputFailed)
 const cursor=r.iterate(root,['state','items'],ctx)
 const request=pull?watch(cursor.next()):undefined
 const closed=await cursor.return(),write=watch(r.run(root,['state'],'edit',[],ctx,{mutationScopeDepth:1}))
 await tick()
 const early=calls.join(',')==='get'&&!write.done&&!request?.done&&closed.done&&(await cursor.next()).done
 if(outcome==='success')p.resolve(['A']);else p.reject(failure)
 await tick()
 const value=!pull?true:outcome==='failure'?request.e===failure:request.done&&!request.v.done&&await r.lookupPath(request.v.value,[],ctx)==='A'
 rows.push({mode,kind,pull,outcome,early,value,final:calls.join(',')==='get,edit'&&write.v===42,log:calls})
}
const pts=(e,group)=>({area:'ordering and repair',expected:e,actual:JSON.stringify({cases:group.length,bad:group.filter(x=>!(x.early&&x.value&&x.final)),first:group[0]}),pass:group.every(x=>x.early&&x.value&&x.final)})
console.log(JSON.stringify({checkout,points:{
 'closed-native-reservation':pts('An issued native getter retains its read reservation after idle return. A conflicting method runs once only after the getter settles, on success or failure.',rows.filter(x=>!x.pull)),
 'issued-native-pull':pts('With a pull pending, the same ordering also delivers the captured A or the exact original Error after return.',rows.filter(x=>x.pull))
}}))
