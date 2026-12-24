import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as eq} from 'node:util'
const checkout=path.resolve(process.argv[2]), url=f=>pathToFileURL(path.join(checkout,f))
const r=await import(url('src/index.js'))
const {ready,OrderedThenable}=await import(url('test/ordered-thenable.js'))
const tick=()=>new Promise(setImmediate)
const groups=new Map()
for(const mode of Object.values(r.CHAIN_MODE))
for(const form of ['join','toString','separator','default-key'])
for(const change of ['text','introduce','remove','replace'])
for(const delivery of ['ready','sync','native','ordered'])
for(const keep of [false,true]){
    const ctx={execution:new r.Execution(),errorContext:'earlier scalar reception'}, wrap=(v,m=mode)=>new r.Chain(v,ctx,m)
    const get=c=>r.lookupPath(c,[],ctx), clear=c=>r.assignPath(c,[],null,ctx), call=(c,m,args)=>r.run(c,[],m,args,ctx,{})
    const error=s=>r.validationError(s,ctx,r.ERROR_KIND.OperationInputFailed)
    const oldError=error('before'), newError=error('after'), outer=error('independent')
    const old=change==='remove'||change==='replace'?oldError:'before'
    const later=change==='introduce'||change==='replace'?newError:'zzafter'
    const owner=wrap([old,7],2), seed=wrap(get(owner),2), publication=Promise.withResolvers()
    const graft=r.enter(seed,[0],ctx,true,slot=>{r.assignPath(slot,[],publication.promise,ctx)})
    const parent=wrap(get(seed),2), gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers()
    const deferred=delivery==='native'||delivery==='ordered'
    const entry=r.enter(owner,[1],ctx,true,()=>deferred?gate.promise??gate:delivery==='sync'?ready(undefined):undefined)
    const child=wrap(get(owner),2), history=keep?r.capturePath(child,[],ctx):undefined
    publication.resolve(get(child)); await graft
    const root=wrap([get(parent),change==='replace'?outer:'end'])
    let scalar, target, sorted
    if(form==='separator'){target=wrap(['L','R']);scalar=call(target,'join',[get(root)])}
    else if(form==='default-key'){
        target=wrap([get(root),'middle']);sorted=wrap(call(target,'toSorted',[]))
        scalar=call(sorted,'indexOf',['middle'])
    } else scalar=call(root,form,form==='join'?['|']:[])
    const effects=[]
    const host=new r.ContextChain({sink:r.externalState({note(v){effects.push(v);return v}})},ctx,{sink:{}})
    const external=r.run(host,['sink'],'note',[scalar],ctx,{mutationScopeDepth:1})
    for(const h of [seed,parent,root,owner,target,sorted]) if(h) clear(h)
    await tick()
    r.assignPath(child,[0],later,ctx)
    const laterCommitted=await r.lookupPath(child,[0],ctx)===later
    clear(child)
    if(deferred)gate.resolve()
    await entry
    const actual=await scalar, hostResult=await external, failed=old===oldError
    const text=form==='join'?'before,7,7|end':form==='toString'?'before,7,7,end':form==='separator'?'Lbefore,7,7,endR':1
    const leaves=v=>(v?.errors??[v]).map(e=>e===oldError?'before':e===outer?'independent':e===newError?'after':e?.kind??e).sort()
    const expectedCauses=change==='replace'?['before','independent']:['before']
    const checkValue=v=>failed?eq(leaves(v),expectedCauses):v===text
    const pass=checkValue(actual)&&checkValue(hostResult)&&eq(effects,failed?[]:[text])&&laterCommitted
    const category=keep||!deferred?'retained-or-ready':'earlier-scalar-reception'
    if(!groups.has(category))groups.set(category,{count:0,failed:0,byForm:Object.create(null),byChange:Object.create(null),examples:[]})
    const g=groups.get(category);g.count++
    if(!pass){
        g.failed++;g.byForm[form]=(g.byForm[form]??0)+1;g.byChange[change]=(g.byChange[change]??0)+1
        if(g.examples.length<10)g.examples.push({mode,form,change,delivery,keep,actual:r.isPoisonError(actual)?leaves(actual):actual,
            expected:failed?expectedCauses:text,effects,host:r.isPoisonError(hostResult)?leaves(hostResult):hostResult})
    }
    if(history)clear(history)
}
const points={}
for(const [id,g] of groups)points[id]={area:'ordering and repair',expected:'Earlier scalar, exact causes and declared effect agree with all-ready issuance before the later alias write',actual:JSON.stringify(g),pass:!g.failed}
console.log(JSON.stringify({checkout,points}))
