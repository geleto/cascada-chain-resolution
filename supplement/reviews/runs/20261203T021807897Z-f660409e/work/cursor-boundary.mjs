import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]), load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'), {ready, OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
async function program(producer,mode,timing,ok,registration,close) {
    const ctx={execution:new r.Execution(),errorContext:'paused sparse cursor'}
    const wrap=(v,m=mode)=>new r.Chain(v,ctx,m)
    const oldResource=r.externalState({id:1}), newResource=r.externalState({id:2})
    const suffix=wrap([, {tag:'old',cap:oldResource}, 'end'],producer)
    const joined=wrap(r.run(wrap(['head'],producer),[],'concat',[r.lookupPath(suffix,[],ctx)],ctx,{}),producer)
    const source=wrap({box:{items:r.lookupPath(joined,[],ctx),stamp:0},side:'initial'})
    let skips=0
    const facts={windowEnd:1,bindingMode:producer,metadata:['index0','last'],onSkip(){skips++}}
    const earlier=r.iterate(source,['box','items'],ctx,facts)
    const head=await earlier.next()
    const err=r.validationError('private entry',ctx,r.ERROR_KIND.OperationInputFailed)
    const events=[]
    const port=new r.ContextChain({port:r.externalState({note(v){events.push(v);return v}})},ctx,{port:{}})
    const gate=timing==='ordered'?new OrderedThenable():Promise.withResolvers()
    const input=timing==='ready'?ok:timing==='sync'?ready(ok):(gate.promise??gate)
    const entry=r.enter(source,['box'],ctx,true,inner=>r.continueOperation(input,ctx,success=>{
        if(!success)r.poisonPath(inner,[],err,ctx)
        else r.assignPath(inner,['items',2,'tag'],'entered',ctx)
    }))
    const after=r.iterate(source,['box','items'],ctx,facts)
    let stepState='pending'
    const issued=after.next().then(async s=>{
        stepState='item'
        return await r.run(port,['port'],'note',[r.lookupPath(s.value,[],ctx)],ctx,{mutationScopeDepth:1})
    },e=>{stepState='failed';return e})
    if(close)await after.return()
    r.assignPath(source,['box','stamp'],7,ctx)
    const repaired=r.repairPath(source,['box'],ctx)
    const later=r.assignPath(source,['box','items',2],{tag:'new',cap:newResource},ctx)
    r.assignPath(source,['side'],'changed',ctx)
    const register=()=>new r.ContextChain({old:oldResource},ctx,{old:{}})
    if(registration==='before')register()
    r.assignPath(suffix,[1],{tag:'separate',cap:newResource},ctx)
    if(registration==='after')register()
    earlier.setWindow(1,2)
    const hole=await earlier.next()
    const historical=earlier.next()
    if(close)await earlier.return()
    let pendingBeforeCredit=true
    historical.then(()=>{pendingBeforeCredit=false})
    await tick()
    const deferred=timing==='native'||timing==='ordered'
    const starts=(!deferred||stepState==='pending'&&!events.length)&&await r.lookupPath(source,['side'],ctx)==='changed'
    const paced=mode!==r.CHAIN_MODE.Unordered||pendingBeforeCredit
    earlier.setWindow(2,3)
    const item=await historical, tag=await r.lookupPath(item.value,['tag'],ctx)
    const selected=await r.lookupPath(item.value,['cap'],ctx), exported=await r.export(item.value,[],ctx)
    const oldOK=registration==='none'?exported.tag==='old'&&!r.isPoisonError(selected):selected.kind===r.ERROR_KIND.ExternalLocationConflict&&exported.kind===r.ERROR_KIND.ExternalCapabilityEscape
    if(deferred)gate.resolve(ok)
    await entry;await repaired;await later
    const result=await issued, fresh=r.capturePath(source,['box','items',2],ctx,producer)
    const current=await r.export(fresh,[],ctx)
    const fin=await r.lookupPath(source,['box','stamp'],ctx)===(ok?7:0)&&current.tag==='new'&&
      await r.lookupPath(suffix,[1,'tag'],ctx)==='separate'&&await r.lookupPath(joined,[2,'tag'],ctx)==='old'
    await earlier.return();await after.return()
    return {producer,mode,timing,ok,registration,close,starts,paced,oldOK,fin,order:ok?result==='head'&&events.join()==='head':result===err&&!events.length,
        roles:await r.lookupPath(head.value,[],ctx)==='head'&&await r.lookupPath(hole.value,[],ctx)===undefined&&hole.metadata.index0===1&&item.metadata.index0===2&&!item.metadata.last&&tag==='old'&&!skips,
        selected:selected?.kind,exported:exported?.kind}
}
const rows=[]
for(const p of Object.values(r.CHAIN_MODE))for(const m of Object.values(r.CHAIN_MODE))
for(const delivery of ['ready','sync','native','ordered'])for(const ok of [false,true])
for(const register of ['none','before','after'])for(const close of [false,true])rows.push(await program(p,m,delivery,ok,register,close))
function point(area,expected,select,test){const chosen=rows.filter(select),bad=chosen.filter(x=>!test(x));return {area,expected,actual:JSON.stringify({cases:chosen.length,failed:bad.length,examples:bad.slice(0,2)}),pass:bad.length===0}}
console.log(JSON.stringify({checkout,points:{
 'post-entry-pull-and-effect':point('ordering and repair','A later cursor runs its host only on successful scope selection. Failure preserves its own cause and suppresses the intervening stamp write. Later repair and replacement publish in order.',x=>true,x=>x.starts&&x.order&&x.fin),
 'historical-sparse-pull':point('method and cursor surface','A pre-entry cursor owns the old sparse suffix across repair, alias writes and return. Its bound-one request needs window credit; a healthy hole still runs a body.',x=>true,x=>x.roles&&x.paced),
 'registered-old-child':point('ownership','The saved item sees its old generation. Exporting the enclosing managed record observes later registration of its external child. The replacement is independently exportable.',x=>x.registration!=='none',x=>x.oldOK&&x.fin),
 'unregistered-old-child':point('ownership','When the old external stays unregistered the same saved item exports and the current record still exposes the new generation.',x=>x.registration==='none',x=>x.oldOK&&x.fin)
}}))
