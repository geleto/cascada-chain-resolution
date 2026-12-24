import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2])
const load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'), {OrderedThenable,ready}=await load('test/ordered-thenable.js')
const max=0xffffffff,tick=()=>new Promise(setImmediate)
function gate(kind,value) {
    const d=kind==='ordered'?new OrderedThenable():Promise.withResolvers()
    const pending=kind==='native'||kind==='ordered'
    return {input:pending?d.promise??d:kind==='sync'?ready(value):value,finish(){if(pending)d.resolve(value)}}
}
function watch(x){const o={done:false};Promise.resolve(x).then(value=>Object.assign(o,{done:true,value}));return o}
const rows=[]
for(const receive of Object.values(r.CHAIN_MODE))for(const kind of ['ready','sync','ordered','native'])
for(const add of [false,true])for(const outcome of ['empty','item','fail'])for(const order of ['width-first','diagnosis-first'])
for(const reversed of [false,true]){
    const ctx={execution:new r.Execution(),errorContext:'width arriving at concat'},wrap=(x,m=0)=>new r.Chain(x,ctx,m)
    const source=wrap(new Array(max)),error=r.validationError('classification',ctx,r.ERROR_KIND.OperationInputFailed)
    const width=gate(kind,add?['A']:[]), diagnostic=gate(kind,outcome==='fail'?error:outcome==='item'?['B']:[])
    const args=[width.input,diagnostic.input]
    const raw=r.run(source,[],'concat',reversed?args.toReversed():args,ctx,{})
    const chain=wrap(raw,receive), exact=watch(raw),boolean=r.hasError(chain,[],ctx),status=watch(boolean),effects=[]
    const host=new r.ContextChain({out:r.externalState({log(x){effects.push(x);return x}})},ctx,{out:{}})
    const effect=watch(r.run(host,['out'],'log',[boolean],ctx,{mutationScopeDepth:1}))
    r.assignPath(source,[],[],ctx)
    const early=order==='width-first'?width:diagnostic,late=order==='width-first'?diagnostic:width
    await tick()
    const pending=kind==='native'||kind==='ordered'
    const initial=pending?!status.done&&!exact.done&&effects.length===0:true
    early.finish()
    await tick()
    const at=status.done?status.value:'pending',effectCount=effects.length
    const known=order==='width-first'?add:outcome!=='empty'
    const stillPossible=!pending||known||!status.done&&!exact.done&&effects.length===0
    const diagnosis=pending?!exact.done:true
    late.finish()
    await tick()
    const fails=add||outcome!=='empty'
    const goodCause=outcome==='fail'?exact.value===error:fails?r.isPoisonError(exact.value)&&exact.value.kind===r.ERROR_KIND.InvalidArrayLength:
        (await r.lookupPath(chain,['length'],ctx))===max
    rows.push({kind,add,order,reversed,receive,outcome,initial,at,effectCount,known,pending,
        maybe:stillPossible,exact:diagnosis,ok:initial&&goodCause&&status.value===fails&&effect.value===fails&&effects.length===1&&effects[0]===fails})
}
function point(area,expected,group,accept){
    const bad=group.filter(x=>!accept(x))
    return {area,expected,actual:JSON.stringify({programs:group.length,failed:bad.length,
        afterFirst:group.reduce((m,x)=>(m[x.at]=(m[x.at]??0)+1,m),{}),
        firstHostCalls:group.reduce((n,x)=>n+x.effectCount,0),examples:bad.slice(0,2)}),pass:group.length>0&&bad.length===0}
}
console.log(JSON.stringify({checkout,points:{
    'both-inputs-classified':point('ordering and repair','The direct result collects the selected cause. Boolean and host publish the corresponding result once in all delivery orders.',rows,x=>x.ok),
    'empty-contribution-opposite':point('progress','Receiving an empty first contribution leaves success and failure possible. Neither the exact result nor Boolean host call is authorized yet.',rows.filter(x=>x.pending&&!x.known),x=>x.maybe&&x.exact),
    'classification-held-after-width':point('progress','A newly classified positive width leaves the precise cause unresolved. Record Boolean and host timing at this same checkpoint.',rows.filter(x=>x.pending&&x.order==='width-first'&&x.add),x=>x.initial&&x.exact&&x.ok),
}}))
