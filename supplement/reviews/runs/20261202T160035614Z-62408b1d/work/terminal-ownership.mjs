import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2])
const r=await import(pathToFileURL(path.join(checkout,'src/index.js')))
const {OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')))
const tick=()=>new Promise(setImmediate)
async function collect(){for(let i=0;i<8;i++){await tick();global.gc();await tick()}}
function watch(p){
    const s={state:'pending'}
    p.then(value=>Object.assign(s,{state:'ok',value}),value=>Object.assign(s,{state:'error',value}))
    return s
}
function callback(token,log){return (_i,_j,_c,n)=>{log.push([token.label,n])}}
function issue(source,ctx,scenario,label,log){
    const token={label, sample:new Uint8Array(64*1024)}
    const ref=new WeakRef(token)
    const cursor=r.iterate(source,[],ctx,{onSkip:callback(token,log)})
    if(scenario==='idle-close')return {ref,closed:watch(cursor.return())}
    const pending=watch(cursor.next())
    const closed=scenario.endsWith('-close')?watch(cursor.return()):null
    return {ref,pending,closed}
}
const records=[]
for(const scenario of ['terminal','terminal-close','future-skip','future-skip-close','idle-close'])
for(const kind of ['native','ordered'])for(let i=0;i<4;i++){
    const ctx={execution:new r.Execution(),errorContext:'terminal callback lifetime'}
    const E=r.validationError('missing',ctx,r.ERROR_KIND.OperationInputFailed)
    const makeGate=()=>kind==='native'?Promise.withResolvers():new OrderedThenable()
    const diagnostic=makeGate(),selection=makeGate()
    const array=new r.Chain([],ctx,r.CHAIN_MODE.Unordered)
    r.appendMissingOutput(array,diagnostic.promise??diagnostic,ctx)
    const nextRoot=scenario.startsWith('future')
    const source=nextRoot?new r.Chain(selection.promise??selection,ctx,r.CHAIN_MODE.Unordered):array
    const label=scenario+'/'+kind+'/'+i,log=[]
    const state=issue(source,ctx,scenario,label,log)
    records.push({scenario,ctx,E,diagnostic,selection,array,nextRoot,label,log,...state})
    if(!nextRoot)r.assignPath(array,[],null,ctx)
}
await collect()
const points={}
function checkpoint(id,area,expected,rows,predicate){
    const bad=rows.filter(x=>!predicate(x)).map(x=>x.label)
    points[id]={area,expected,actual:JSON.stringify({programs:rows.length,failures:bad}),pass:bad.length===0}
}
const terminal=records.filter(x=>x.scenario.startsWith('terminal'))
const future=records.filter(x=>x.nextRoot)
const idle=records.filter(x=>x.scenario==='idle-close')
const closed=x=>!x.closed||x.closed.state==='ok'&&x.closed.value.done
checkpoint('terminal-releases-callback','ownership','After every skip has fired, an issued terminal pull needs only the still-pending cause and releases the callback capture',terminal,
    x=>!x.ref.deref()&&x.log.length===1&&x.log[0][0]===x.label&&x.pending.state==='pending'&&closed(x))
checkpoint('live-skip-callback','ownership','An issued pull keeps its callback while a future source can still need its first skip, including after return',future,
    x=>!!x.ref.deref()&&x.log.length===0&&x.pending.state==='pending'&&closed(x))
checkpoint('idle-return','ownership','Closing before a pull drops the unused callback',idle,x=>!x.ref.deref()&&!x.log.length&&closed(x))
for(const x of future){
    x.selection.resolve(r.lookupPath(x.array,[],x.ctx))
    r.assignPath(x.array,[],null,x.ctx)
}
await tick()
checkpoint('issued-skip-survives-return','method and cursor surface','Selection delivers one skip to the preserved issued pull before terminal diagnosis',future,
    x=>x.log.length===1&&x.log[0][0]===x.label&&x.log[0][1]===1&&x.pending.state==='pending'&&closed(x))
for(const x of records)x.diagnostic.resolve(x.E)
await collect()
const issued=records.filter(x=>x.pending)
checkpoint('original-terminal-error','ordering and repair','The issued terminal reports precisely the supplied Error including after close',issued,x=>x.pending.state==='error'&&x.pending.value===x.E&&closed(x))
checkpoint('settled-release','ownership','After terminal diagnosis every callback token can be collected',records,x=>!x.ref.deref())
console.log(JSON.stringify({checkout,points}))
