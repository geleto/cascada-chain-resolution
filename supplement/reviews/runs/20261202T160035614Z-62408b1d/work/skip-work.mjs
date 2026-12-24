import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const watch=v=>{const s={state:'pending'};Promise.resolve(v).then(value=>Object.assign(s,{state:'ok',value}),value=>Object.assign(s,{state:'error',value}));return s}
const samples=[],holes=[]
for(const width of [2,8,32,128,512])for(const kind of ['native','ordered'])for(const observers of [0,1,3]){
 const ctx={execution:new r.Execution(),errorContext:'repeated runs'}
 const wrap=v=>new r.Chain(v,ctx,r.CHAIN_MODE.Unordered)
 const gate=()=>kind==='native'?Promise.withResolvers():new OrderedThenable()
 const g=gate(),h=gate(),E=r.validationError('E',ctx,r.ERROR_KIND.OperationInputFailed),F=r.validationError('F',ctx,r.ERROR_KIND.OperationInputFailed)
 const get=(c,p=[])=>r.lookupPath(c,p,ctx),call=(c,method,args,mutation=false)=>r.run(c,[],method,args,ctx,mutation?{mutationScopeDepth:0}:{})
 let src=wrap([])
 r.appendMissingOutput(src,g.promise??g,ctx);r.appendMissingOutput(src,h.promise??h,ctx)
 for(let size=2;size<width;size*=2)src=wrap(call(src,'concat',[get(src)]))
 call(src,'push',['body'],true)
 const paths=Array.from({length:observers},(_,i)=>watch(get(src,[i%2])))
 let calls=0,credits=0,contiguous=true
 const cursor=r.iterate(src,[],ctx,{windowEnd:1,onSkip(first,last,cause,n){
  calls++;contiguous&&=first===credits&&last===first+n;credits+=n;cursor.setWindow(credits,credits+1)
 }})
 const body=watch(cursor.next());await tick()
 const early=body.state==='ok'&&!body.value.done&&await body.value.index===width&&await get(body.value.value)==='body'
 const captured={width,kind,observers,calls,credits,contiguous,early,before:paths.every(s=>s.state==='pending')}
 g.resolve(E);h.resolve(F);await tick()
 if(body.state!=='ok'||body.value.done)throw Error('Missing final body')
 const terminal=watch(cursor.next());await tick()
 const leaves=new Set(terminal.value?.errors)
 samples.push({...captured,terminal:terminal.state==='error'&&leaves.size===2&&leaves.has(E)&&leaves.has(F),exact:paths.every((s,i)=>s.value===(i%2?F:E))})
}
for(const width of [2,8,32,128,512]){
 const ctx={execution:new r.Execution(),errorContext:'holes'},src=new r.Chain(new Array(width),ctx,r.CHAIN_MODE.Unordered)
 let credits=0
 const c=r.iterate(src,[],ctx,{windowEnd:1,onSkip(_i,_j,_e,n){credits+=n}})
 const item=await c.next();holes.push({width,credits,first:await item.index,value:await r.lookupPath(item.value,[],ctx)===undefined,closed:(await c.return()).done})
}
const points={
 'compact-callback-growth':{area:'work',expected:'A compact doubled marker run earns every credit without a callback per position, at each observer count; at least the large runs are processed in batches',actual:JSON.stringify(samples.map(({width,kind,observers,calls,credits})=>[width,kind,observers,calls,credits])),pass:samples.every(x=>x.credits===x.width&&x.calls>0&&(x.width<=8||x.calls<=2*Math.log2(x.width)+2))},
 'observers-and-terminal':{area:'progress',expected:'Body and exact observers independently respect progress, positional causes and terminal union',actual:JSON.stringify({total:samples.length,failures:samples.filter(x=>!x.early||!x.contiguous||!x.exact||!x.terminal||!x.before)}),pass:samples.every(x=>x.early&&x.contiguous&&x.exact&&x.terminal&&x.before)},
 'healthy-hole-opposite':{area:'work',expected:'A healthy hole still needs one admitted body and earns zero structural skip callbacks',actual:JSON.stringify(holes),pass:holes.every(x=>!x.credits&&x.first===0&&x.value&&x.closed)}
}
console.log(JSON.stringify({checkout,points}))
