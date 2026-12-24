import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout = path.resolve(process.argv[2])
const url = file => pathToFileURL(path.join(checkout,file))
const plain = process.argv[3] === 'plain'
const {instrumentRuntime} = await import(url('test/runtime-transform.js'))
let waitCount = 0
globalThis.identityWait = () => waitCount++
const verify = plain ? undefined : instrumentRuntime([['captured-identity.js',[
    ['function waitIdentities(left, right, owner) {','function waitIdentities(left, right, owner) { globalThis.identityWait();']
]]],true,url('src/'))
const r = await import(url('src/index.js'))
const {OrderedThenable,ready} = await import(url('test/ordered-thenable.js'))
const tick = () => new Promise(setImmediate)
const checks = new Map()
function check(id,area,expected,pass,example) {
    if (!checks.has(id)) checks.set(id,{area,expected,count:0,failed:0,examples:[]})
    const result = checks.get(id)
    result.count++
    if (!pass) {
        result.failed++
        if (result.examples.length<4) result.examples.push(example)
    }
}
function watch(p) {
    const state={pending:true}
    Promise.resolve(p).then(value=>Object.assign(state,{pending:false,value}))
    return state
}
// Two paths reach shared. One edge is recursive on one path, but a first
// visit on the other. A later entry write separates the two Array generations.
for (const mode of Object.values(r.CHAIN_MODE))
for (const write of [false,true]) for (const reverse of [false,true])
for (const delivery of ['ready','sync','native','ordered'])
for (const order of ['key-first','entry-first']) {
    const ctx = {execution:new r.Execution(),errorContext:'two active scalar paths'}
    const wrap = (value,m=mode)=>new r.Chain(value,ctx,m)
    const lookup = (owner,route=[])=>r.lookupPath(owner,route,ctx)
    const hold = delivery==='ordered'?new OrderedThenable():Promise.withResolvers()
    const late = delivery==='ordered'?new OrderedThenable():Promise.withResolvers()
    const deferred = delivery==='ordered'||delivery==='native'
    const signal = deferred ? hold.promise??hold : ready(write)
    const origin=[], shared=['s',origin]
    origin.push(shared,7)
    const a=wrap(origin,r.CHAIN_MODE.Unordered), old=r.capturePath(a,[],ctx)
    const entry=r.enter(a,[1],ctx,true,slot=>signal.then(w=>{if(w) r.assignPath(slot,[],8,ctx)}))
    const successor=r.capturePath(a,[],ctx)
    const input=deferred?late.promise??late:delivery==='sync'?ready(lookup(successor)):lookup(successor)
    const sibling=lookup(old,[0])
    const root=wrap(reverse?[input,sibling]:[sibling,input])
    const nativeOrigin=[],nativeShared=['s',nativeOrigin]
    nativeOrigin.push(nativeShared,7)
    const next=write?[nativeShared,8]:nativeOrigin
    const expected=(reverse?[next,nativeShared]:[nativeShared,next]).join('|')
    const effects=[]
    const host=new r.ContextChain({sink:r.externalState({note(v){effects.push(v);return v}})},ctx,{sink:{}})
    const result=r.run(root,[],'join',['|'],ctx,{})
    const output=r.run(host,['sink'],'note',[result],ctx,{mutationScopeDepth:1})
    const state=watch(result),spec={mode,write,reverse,delivery,order}
    if (deferred) {
        const deliver=()=>late.resolve(lookup(successor))
        if (order==='key-first') deliver(); else hold.resolve(write)
        await tick()
        check('required-cycle-gate','progress','Earlier join and external write await the remaining required input',
            state.pending && !effects.length,spec)
        if (order==='key-first') hold.resolve(write); else deliver()
    }
    await entry
    const actual=await output
    check('cycle-sibling-order','ordering and repair','Each recursive edge contributes empty text, sibling aliases contribute their text on each path and the host receives it once',
        actual===expected && effects.length===1 && effects[0]===expected,{...spec,expected,actual,effects})
    check('entry-old-and-new','representation and identity','A no-op or effective entry preserves the independent earlier value',
        await lookup(old,[1])===7 && await lookup(successor,[1])===(write?8:7),spec)
}
// Separate same-lineage physical Arrays, with a pending identity and a later
// write through the last owner. The original child cause must reach the join.
for (const mode of Object.values(r.CHAIN_MODE)) for (const history of [false,true])
for (const method of ['join','toString']) for (const timing of ['before','after-entry']) {
    const ctx={execution:new r.Execution(),errorContext:'unread conversion'}
    const wrap=v=>new r.Chain(v,ctx,r.CHAIN_MODE.Unordered), clear=c=>r.assignPath(c,[],null,ctx)
    const failure=s=>r.validationError(s,ctx,r.ERROR_KIND.OperationInputFailed)
    const old=failure('old'), later=failure('later'), outer=failure('outer')
    const owner=wrap([old,7]), seed=wrap(r.lookupPath(owner,[],ctx))
    const graftGate=Promise.withResolvers(), entryGate=Promise.withResolvers()
    const graft=r.enter(seed,[0],ctx,true,slot=>{r.assignPath(slot,[],graftGate.promise,ctx)})
    const parent=wrap(r.lookupPath(seed,[],ctx))
    const entry=r.enter(owner,[1],ctx,true,()=>entryGate.promise)
    const child=r.capturePath(owner,[],ctx), saved=history?r.capturePath(child,[],ctx):undefined
    graftGate.resolve(r.lookupPath(child,[],ctx)); await graft
    const root=new r.Chain([r.lookupPath(parent,[],ctx),outer],ctx,mode)
    const prior=waitCount
    const joined=r.run(root,[],method,[],ctx,{})
    for (const h of [seed,parent,root,owner]) clear(h)
    await tick()
    if (timing==='after-entry') {entryGate.resolve();await entry}
    r.assignPath(child,[0],later,ctx)
    const committed=await r.lookupPath(child,[0],ctx)===later
    clear(child)
    if(timing==='before')entryGate.resolve()
    await entry
    const result=await joined, leaves=result?.errors??[result]
    const spec={mode,history,method,timing,original:leaves.includes(old),outer:leaves.includes(outer),later:leaves.includes(later)}
    check(history||timing==='after-entry'?'saved-cause-opposite':'unread-cause','ordering and repair',
        'The required causes are exactly the original child Error and the other root Error after a later alias write',
        committed && leaves.length===2 && leaves.includes(old) && leaves.includes(outer) && !leaves.includes(later),spec)
    if (!plain) check('entered-identity-wait','progress','The scalar operation reaches the same-domain identity waiter',
        waitCount>prior,{...spec,delta:waitCount-prior})
    if (saved) {check('history-keeps-cause','ownership','Independent saved child still returns the original Error',
        await r.lookupPath(saved,[0],ctx)===old,spec);clear(saved)}
}
function startLifetime(mode,save) {
    const ctx={execution:new r.Execution(),errorContext:'scalar last use'}, token=function unique(){}, ref=new WeakRef(token)
    const child={token}, alias=new r.Chain(child,ctx,mode), tail=Promise.withResolvers()
    const src=new r.Chain([[child],tail.promise],ctx,mode), history=save?r.capturePath(src,[],ctx):undefined
    const result=r.run(src,[],'join',['|'],ctx,{})
    r.assignPath(src,[],null,ctx); r.assignPath(alias,['token'],null,ctx);r.assignPath(alias,[],null,ctx)
    tail.resolve('end')
    return {ctx,ref,history,result,save}
}
const cases=Object.values(r.CHAIN_MODE).flatMap(mode=>[false,true].map(keep=>startLifetime(mode,keep)))
for (const c of cases) check('text-result','ordering and repair','Completed text uses original record conversion',
    await c.result==='[object Object]|end',{save:c.save})
async function collect(){for(let i=0;i<12;i++){await tick();global.gc()}}
await collect()
for(const c of cases){
    check('text-owner-lifetime','ownership','Only an explicit historical owner keeps the Function after scalar completion',
        Boolean(c.ref.deref())===c.save,{save:c.save})
    if(c.history)r.assignPath(c.history,[],null,c.ctx)
}
await collect()
check('text-last-release','ownership','All Functions collect when the last historical holders clear',
    cases.every(c=>!c.ref.deref()),{})
verify?.('actual same-domain comparisons')
const points={}
for(const [k,{area,expected,count,failed,examples}] of checks) points[k]={area,expected,actual:JSON.stringify({count,failed,examples}),pass:!failed}
console.log(JSON.stringify({checkout,points}))
