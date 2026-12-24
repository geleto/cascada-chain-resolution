import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2])
const load=file=>import(pathToFileURL(path.join(checkout,file)))
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
const MAX=0xffffffff, tick=()=>new Promise(setImmediate)
const rows=[]
for(const kind of ['ready','sync','native','ordered'])for(const route of ['parts-over','needs-length','invalid-part','healthy'])
for(const reverse of [false,true])for(const receiverMode of Object.values(r.CHAIN_MODE)){
    const ctx={execution:new r.Execution(),errorContext:'concat receiver length'}
    const readCause=new Error('receiver length unavailable')
    const partCause=r.validationError('unavailable part',ctx,r.ERROR_KIND.OperationInputFailed)
    let active=false,reads=0
    const receiver=new r.Chain(new Proxy(['R'],{get(target,key,self){
        if(active&&key==='length'){reads++;if(route!=='healthy')throw readCause}
        return Reflect.get(target,key,self)
    }}),ctx,r.CHAIN_MODE.Complete)
    const delayed=kind==='ordered' ? new OrderedThenable() : Promise.withResolvers()
    const deferred=kind==='ordered'||kind==='native'
    const final=route==='invalid-part'?partCause:['B']
    const a=route==='parts-over'?new Array(MAX):['A']
    const b=deferred?delayed.promise??delayed:kind==='sync'?ready(final):final
    const args=reverse?[b,a]:[a,b]
    active=true
    const value=r.run(receiver,[],'concat',args,ctx,{})
    const out=new r.Chain(value,ctx,receiverMode)
    const calls=[],h=new r.ContextChain({out:r.externalState({note(x){calls.push(x);return x}})},ctx,{out:{}})
    const effect=r.run(h,['out'],'note',[r.lookupPath(out,[0],ctx)],ctx,{mutationScopeDepth:1})
    if(deferred)delayed.resolve(final)
    const answer=await value, actual=await effect
    await tick()
    const good=route==='parts-over'?r.isPoisonError(answer)&&answer.kind===r.ERROR_KIND.InvalidArrayLength:
        route==='needs-length'?r.isPoisonError(answer)&&answer.cause===readCause:
        route==='invalid-part'?answer===partCause:
        await r.lookupPath(out,['length'],ctx)===3&&await r.lookupPath(out,[1],ctx)===(reverse?'B':'A')
    const effectsOK=route==='healthy'?actual==='R'&&calls.length===1&&calls[0]==='R':actual===answer&&calls.length===0
    rows.push({kind,route,reverse,receiverMode,reads,good,effectsOK,got:answer?.kind,lengthCause:answer?.cause===readCause})
}
function point(area,expected,route) {
    const cases=rows.filter(row=>row.route===route),bad=cases.filter(row=>!row.good||!row.effectsOK)
    return {area,expected,actual:JSON.stringify({cases:cases.length,failures:bad.length,reads:[...new Set(cases.map(x=>x.reads))],examples:bad.slice(0,3)}),pass:cases.length>0&&bad.length===0}
}
console.log(JSON.stringify({checkout,points:{
    'arguments-already-too-long':point('ordering and repair','The fixed argument widths alone exceed MAX. The earlier capacity Error reaches the dependent call and suppresses its effect.', 'parts-over'),
    'receiver-length-is-needed':point('ordering and repair','When the fixed parts fit by themselves, determining the output consumes receiver length and preserves its inspection cause.', 'needs-length'),
    'classification-precedes-layout':point('ordering and repair','A failed required argument remains the exact result and the dependent sink is skipped.', 'invalid-part'),
    'ordinary-concat':point('representation and identity','When every input is available, all receiving modes preserve the order of the three positions and authorize the sink.', 'healthy'),
}}))
