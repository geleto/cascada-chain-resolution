import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const MAX=0xffffffff,tick=()=>new Promise(setImmediate)
function gate(kind){const d=kind==='native'?Promise.withResolvers():new OrderedThenable();return {input:d.promise??d,resolve:v=>d.resolve(v)}}
function watch(x){const o={};Promise.resolve(x).then(value=>Object.assign(o,{done:true,value}));return o}
const rows=[]
for(const producer of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const where of ['receiver','argument'])
for(const kind of ['native','ordered'])for(const push of [false,true])for(const reject of [false,true])for(const observation of ['early','fresh','both']){
    const ctx={execution:new r.Execution(),errorContext:'classified contribution growth'}
    const hold=gate(kind),last=gate(kind), cause=r.validationError('later part',ctx,r.ERROR_KIND.OperationInputFailed)
    const open=new r.Chain(where==='receiver'?new Array(MAX-1):[],ctx,producer)
    let inner
    const entry=r.enter(open,[],ctx,{maximumCount:1,mayPoisonScope:false},x=>{inner=x;return hold.input})
    const base=where==='receiver'?r.capturePath(open,[],ctx,r.CHAIN_MODE.Complete):new r.Chain(new Array(MAX),ctx,r.CHAIN_MODE.Complete)
    const args=where==='receiver'?[['X'],last.input]:[r.lookupPath(open,[],ctx),last.input]
    const result=r.run(base,[],'concat',args,ctx,{})
    const output=new r.Chain(result,ctx,r.CHAIN_MODE.Sequential)
    const exact=watch(result), statuses=[],calls=[]
    function start(){
        const proof=r.hasError(output,[],ctx)
        statuses.push(watch(proof))
        const sink=new r.ContextChain({h:r.externalState({record(x){calls.push(x);return x}})},ctx,{h:{}})
        r.run(sink,['h'],'record',[proof],ctx,{mutationScopeDepth:1})
    }
    if(observation!=='fresh')start()
    await tick()
    const initial=statuses.every(s=>!s.done)&&!exact.done
    if(push)r.run(inner,[],'push',['P'],ctx,{mutationScopeDepth:0})
    else {hold.resolve();await entry}
    if(observation!=='early')start()
    await tick()
    const steps=statuses.map(s=>s.done?s.value:'pending')
    const effectCount=calls.length
    const length=await r.lookupPath(open,['length'],ctx)
    const undecided=!exact.done
    last.resolve(reject?cause:[])
    if(push){hold.resolve();await entry}
    await tick()
    const final=exact.value, failure=reject||push
    const valueOK=reject?final===cause:push?r.isPoisonError(final)&&final.kind===r.ERROR_KIND.InvalidArrayLength:
        await r.lookupPath(output,['length'],ctx)===MAX
    rows.push({producer,where,kind,push,reject,observation,steps,effectCount,initial,undecided,length,
        ok:initial&&undecided&&valueOK&&statuses.every(s=>s.done&&s.value===failure)&&calls.length===statuses.length&&calls.every(v=>v===failure),
        widthOK:length===(where==='receiver'?MAX-1:0)+Number(push)})
}
function point(area,expected,sample,check){
 const bad=sample.filter(x=>!check(x))
 const timing={}
 for(const x of sample){const key=x.where+'/'+x.observation+'/'+x.steps.join(',');timing[key]=(timing[key]??0)+1}
 return {area,expected,actual:JSON.stringify({cases:sample.length,failures:bad.length,timing,examples:bad.slice(0,3)}),pass:sample.length>0&&!bad.length}
}
console.log(JSON.stringify({checkout,points:{
 'width-changes-and-exact-cause':point('ordering and repair','The bound-one append publishes its width. The exact result and each sink preserve classification precedence and final failure or success.',rows,x=>x.ok&&x.widthOK),
 'empty-issuer-opposite':point('progress','An empty closed issuer leaves the remaining part able to choose success or failure. Each early or fresh status still waits.',rows.filter(x=>!x.push),x=>x.steps.every(v=>v==='pending')&&x.effectCount===0),
 'classified-issuer-growth':point('progress','After the observed append has filled its budget the exact cause still needs the unclassified part. Record early and fresh Boolean timing at that point.',rows.filter(x=>x.push),x=>x.undecided&&x.widthOK),
}}))
