import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2])
const load=file=>import(pathToFileURL(path.join(checkout,file)))
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
const MAX=0xffffffff
const tick=()=>new Promise(setImmediate)
const wait=kind=>kind==='native'||kind==='ordered'
function watch(x) {
    const o={done:false}
    Promise.resolve(x).then(value=>Object.assign(o,{done:true,value}),error=>Object.assign(o,{done:true,error}))
    return o
}
function issue(s) {
    const {over,history,kind,reverse,fail,observe,receive,asPart}=s
    const ctx={execution:new r.Execution(),errorContext:'concat classification'}
    const wrap=(x,mode=r.CHAIN_MODE.Complete)=>new r.Chain(x,ctx,mode)
    const fixed=over?MAX:MAX-1
    const child={tag:'original',pin:()=>1}, extra={tag:'added',pin:()=>2}
    const weak=[new WeakRef(child.pin),new WeakRef(extra.pin)]
    const large=new Array(fixed)
    large[0]=child
    const a=wrap(large), b=wrap([extra])
    const aliasA=wrap(child),aliasB=wrap(extra)
    const old=history?[r.capturePath(a,[],ctx),r.capturePath(b,[],ctx)]:[]
    const gate=kind==='ordered'?new OrderedThenable():Promise.withResolvers()
    const cause=r.validationError('late classification',ctx,r.ERROR_KIND.OperationInputFailed)
    const end=fail?cause:[]
    const unknown=wait(kind)?gate.promise??gate:kind==='sync'?ready(end):end
    const part=r.lookupPath(b,[],ctx)
    const prefix=asPart?[r.lookupPath(a,[],ctx)]:[]
    const source=asPart?wrap([]):a
    const args=reverse?[unknown,...prefix,part]:[...prefix,part,unknown]
    const answer=r.run(source,[],'concat',args,ctx,{})
    const output=wrap(answer,receive)
    const direct=watch(answer)
    const effects=[]
    const sink=new r.ContextChain({out:r.externalState({record(x){effects.push(x);return x}})},ctx,{out:{}})
    let has,inside,exact,statusSink
    if(observe){
        const proof=r.hasError(output,[],ctx)
        has=watch(proof)
        statusSink=watch(r.run(sink,['out'],'record',[proof],ctx,{mutationScopeDepth:1}))
        if(observe==='paired'){
            inside=watch(r.lookupPath(output,[0,'tag'],ctx))
            exact=watch(r.getErrors(output,[],ctx))
        }
    }
    for(const owner of new Set([a,b,source]))r.assignPath(owner,[],null,ctx)
    for(const alias of [aliasA,aliasB]){
        r.assignPath(alias,['tag'],'changed',ctx)
        r.assignPath(alias,[],null,ctx)
    }
    return {s,weak,old,gate,cause,end,direct,output,has,inside,exact,effects,statusSink,ctx,fixed}
}
const cases=[]
for(const kind of ['ready','sync','native','ordered'])for(const over of [false,true])
for(const fail of [false,true])for(const reverse of [false,true])
for(const history of [false,true])for(const observe of [false,'solo','paired'])for(const asPart of [false,true])
for(const receive of (observe?Object.values(r.CHAIN_MODE):[r.CHAIN_MODE.Complete]))
    cases.push(issue({kind,over,fail,reverse,history,observe,receive,asPart}))
for(let i=0;i<14;i++){await tick();global.gc()}
const rows=[]
for(const p of cases){
    const s=p.s, held=wait(s.kind)
    const live=p.weak.map(w=>Boolean(w.deref()))
    const at=p.has?.done?p.has.value:'pending', calls=p.effects.slice(), waiting=!p.direct.done
    const exactWasHeld=p.exact && !p.exact.done, pointWasHeld=p.inside && !p.inside.done
    if(held)p.gate.resolve(p.end)
    await tick()
    const final=p.direct.value
    const failure=s.over||s.fail
    const correctResult=failure?(s.fail?final===p.cause:r.isPoisonError(final)&&final.kind===r.ERROR_KIND.InvalidArrayLength):
        !r.isPoisonError(final)&&await r.lookupPath(p.output,['length'],p.ctx)===MAX &&
        await r.lookupPath(p.output,[0,'tag'],p.ctx)==='original'&&await r.lookupPath(p.output,[p.fixed,'tag'],p.ctx)==='added'
    const historical=!s.history||(await r.lookupPath(p.old[0],[0,'tag'],p.ctx)==='original' &&
        await r.lookupPath(p.old[1],[0,'tag'],p.ctx)==='added')
    const seenError=p.exact?.value
    const observed=!s.observe||p.has.value===failure&&p.statusSink.value===failure&&p.effects.length===1&&p.effects[0]===failure&&
        (s.observe!=='paired'||(failure ? p.inside.value===final && seenError===final : p.inside.value==='original'&&seenError===null))
    const finalOK=p.direct.done&&correctResult&&historical&&observed&&(!held||waiting&&(s.observe!=='paired'||exactWasHeld&&pointWasHeld))
    rows.push({...s,live,at,calls,waiting,finalOK,kindReceived:final?.kind,historical,observed,
        exactType:Array.isArray(seenError)?'list':typeof seenError,progressOK:at===true&&calls.length===1&&calls[0]===true})
    for(const x of [...p.old,p.output])r.assignPath(x,[],null,p.ctx)
}
function point(area,expected,group,test) {
    const bad=group.filter(x=>!test(x))
    const samples=Object.fromEntries([false,'solo','paired'].map(key=>{
        const selected=group.filter(row=>row.observe===key)
        return [key,{cases:selected.length,failed:selected.filter(row=>!test(row)).length,
            bothAlive:selected.filter(row=>row.live.every(Boolean)).length}]
    }))
    return {area,expected,actual:JSON.stringify({cases:group.length,failures:bad.length,samples,examples:bad.slice(0,3)}),pass:group.length>0&&bad.length===0}
}
const open=rows.filter(s=>wait(s.kind))
console.log(JSON.stringify({checkout,points:{
    'overflow-before-classification':point('progress','Every candidate fails. Solo status and its host must finish. In a separate run without status observers or history both success-only tokens must collect before classification.',open.filter(s=>s.over&&(s.observe||!s.history)),s=>s.observe?s.progressOK:s.live.every(v=>!v)),
    'classification-can-still-fit':point('progress','With one fewer receiver position an empty part succeeds and a failed part poisons. Boolean status and host wait.',open.filter(s=>!s.over&&s.observe),s=>s.at==='pending'&&s.calls.length===0),
    'still-needed-output-captures':point('ownership','The same children stay reachable and preserve their old data while a successful direct or historical read remains possible.',open.filter(s=>!s.observe&&(!s.over||s.history)),s=>s.live.every(Boolean)&&s.historical),
    'final-classification-and-effects':point('ordering and repair','Exact cause, healthy sparse endpoint values, earlier history and the once-only host call agree across delivery orders. An unclassified argument still gates the exact result.',rows,s=>s.finalOK),
}}))
