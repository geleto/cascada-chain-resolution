import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout = path.resolve(process.argv[2])
const load = file => import(pathToFileURL(path.join(checkout,file)))
const measured = process.argv[3] !== 'plain'
let duringSearchCapture = 0, stats
globalThis.enterSearchPayload = (fn,...args) => {
    duringSearchCapture++
    try { return fn(...args) } finally { duringSearchCapture-- }
}
globalThis.recordSearchLease = release => {
    if (!duringSearchCapture || !stats) return release
    const own = stats
    own.opened++
    let active = true
    return () => {
        if (active) { own.released++; active=false }
        return release()
    }
}
globalThis.recordIdentity = () => { if (stats) stats.identities++ }
const verify = measured && (await load('test/runtime-transform.js')).instrumentRuntime([
    ['array-search.js',[
        ['const identity = resolveVisiblePlacement(selected, ctx,','const identity = globalThis.enterSearchPayload(resolveVisiblePlacement, selected, ctx,'],
        ['ready => captureIdentity(ready.value, ctx)','ready => (globalThis.recordIdentity(), captureIdentity(ready.value, ctx))'],
    ]],
    ['property-versions.js',[
        ['const release = retainPlacement(capturePlacementFromVersion(promiseVersion), operationContext)',
         'const release = globalThis.recordSearchLease(retainPlacement(capturePlacementFromVersion(promiseVersion), operationContext))'],
    ]],
])
const r=await load('src/index.js')
const {OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function deferred(kind) {
    const control=kind==='ordered' ? new OrderedThenable() : Promise.withResolvers()
    return {input:control.promise ?? control,resolve:v=>control.resolve(v)}
}
function watch(x) {
    const state={settled:false}
    Promise.resolve(x).then(value=>Object.assign(state,{settled:true,value}))
    return state
}
async function run(s) {
    const {kind,n,mode,method,policy,lateHit,reverse,history}=s
    const any=method==='includes', backwards=method==='lastIndexOf'
    const ctx={execution:new r.Execution(),errorContext:'payload read after search'}
    const wrap=v=>new r.Chain(v,ctx,mode)
    const target=wrap({tag:'target'}), other=wrap({tag:'other'})
    const needle=r.lookupPath(target,[],ctx)
    const flights=Array.from({length:n},()=>deferred(kind))
    const early=deferred(kind), bound=deferred(kind)
    const readyWinner=policy==='ready-win'
    const excluded=policy==='outside'
    const candidate=readyWinner ? needle : early.input
    const array=flights.map(f=>f.input)
    if(backwards)array.unshift(candidate)
    else array.push(candidate)
    const base=wrap(array)
    const list=history==='slice' ? wrap(r.run(base,[],'slice',[],ctx,{})) : base
    const effects=[],sink=new r.ContextChain({out:r.externalState({note(x){effects.push(x);return x}})},ctx,{out:{}})
    stats={opened:0,released:0,identities:0}
    const args=excluded ? [needle,bound.input] : [needle]
    const answer=r.run(list,[],method,args,ctx,{})
    const result=watch(answer)
    const effect=watch(r.run(sink,['out'],'note',[answer],ctx,{mutationScopeDepth:1}))
    r.assignPath(list,[],null,ctx)
    if(base!==list)r.assignPath(base,[],null,ctx)
    await tick()
    const issued={...stats}
    if(excluded)bound.resolve(backwards ? -(n+2) : n+1)
    else if(!readyWinner)early.resolve(policy==='win' ? needle : 'unrelated')
    await tick()
    const atDecision={...stats}, won=result.settled, callsAtDecision=effects.length
    const sequence=reverse ? flights.toReversed() : flights
    for(let i=0;i<sequence.length;i++)
        sequence[i].resolve(r.lookupPath(lateHit && i===sequence.length-1 ? target : other,[],ctx))
    if(excluded)early.resolve(needle)
    await tick()
    const captures=stats.identities-atDecision.identities
    const live=atDecision.opened-atDecision.released
    const expected=any ? !excluded && (policy!=='need' || lateHit) : -1
    const closed=policy!=='need'
    const semantic=result.settled && result.value===expected && won===closed && callsAtDecision===Number(closed) &&
        effect.settled && effect.value===expected && effects.length===1 && effects[0]===expected
    const row={...s,expected,observed:result.value,won,issued,atDecision,live,captures,effects,semantic}
    row.finishedOK=!measured || live===0 && captures===0
    row.neededOK=!measured || live===n && captures===n
    stats=undefined
    return row
}
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const kind of ['native','ordered'])
for(const history of ['literal','slice'])for(const method of ['includes','indexOf','lastIndexOf'])
for(const policy of (method==='includes' ? ['win','ready-win','outside','need'] : ['outside']))
for(const n of (method==='includes' && kind==='native' ? [4,16,64] : [4]))
for(const lateHit of (policy==='need' ? [false,true] : [false]))
    rows.push(await run({mode,kind,history,method,policy,n,lateHit,reverse:history==='slice'}))
if(verify)verify('search pending-placement reader release')
function point(area,expected,group,fn) {
    const bad=group.filter(x=>!fn(x))
    const bands=Object.fromEntries([4,16,64].map(n=>[n,[...new Set(group.filter(x=>x.n===n && x.policy==='win').map(x=>[x.live,x.captures].join('/')))]]))
    return {area,expected,actual:JSON.stringify({cases:group.length,failures:bad.length,bands,examples:bad.slice(0,2)}),pass:group.length>0 && bad.length===0}
}
console.log(JSON.stringify({checkout,points:{
    'finished-placement-readers':point('ownership','A completed search releases already-started pending-placement readers. No later payload delivery extracts an identity for that search.',rows.filter(x=>x.policy==='win'||x.policy==='outside'),x=>x.finishedOK),
    'still-needed-placements':point('ownership','When late items can still decide includes, their readers remain active and their eventual identities are consumed.',rows.filter(x=>x.policy==='need'),x=>x.neededOK),
    'ready-win-skips-reads':point('work','An already-ready match avoids launching losing payload readers during the initial sweep.',rows.filter(x=>x.policy==='ready-win'),x=>x.finishedOK && (!measured || x.issued.opened===0)),
    'late-delivery-effects':point('ordering and repair','The result and dependent effect obey the selected range, terminal match and two allowed completions of the held no-winner case.',rows,x=>x.semantic),
}}))
