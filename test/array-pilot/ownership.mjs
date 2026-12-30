// Real kernel boundaries only. No engine-version fields are attached to
// a Chain. The separate pure handle supplies the read projections.
import assert from "node:assert/strict"
import { setImmediate as turn } from "node:timers/promises"
import { instrumentRuntime } from "../runtime-transform.js"
import { OrderedThenable } from "../ordered-thenable.js"
import { survivors } from "./gc.mjs"

let work
const reset=()=>work={add:0,remove:0,restore:0,retire:0,retain:0,release:0,
    backing:0,placed:0,read:0,captures:0,versions:0,subscriptions:0,shape:0,handle:0}
reset()
globalThis.probeOwners=field=>work[field]++
const tick=(site,key)=>[site,site+"\n    globalThis.probeOwners('"+key+"')"]
const loaded=instrumentRuntime([
    ["parent-placements.js",[
        tick("function linkParent(value, source, key, operationContext) {","add"),
        tick("function unlinkParent(value, source, key, operationContext) {","remove"),
        tick("function retireRelationships(owner, operationContext) {","retire"),
        tick("function activateRelationships(owner, operationContext) {","restore")]],
    ["meta.js",[tick("function incrementReadLease(value, operationContext) {","retain"),
        tick("function decrementReadLease(value, operationContext) {","release")]],
    ["array-view.js",[
        tick("static recordBackingPlacement(owner, key, previous, value, operationContext, countChange = 0) {","backing")]],
    ["property-versions.js",[
        tick("function createVersionFromPlacement(placement) {","versions"),
        tick("function capturePlacement(owner, key, operationContext, capturedVersion, storage, readOpenPoint) {","captures"),
        tick("function continueCapturedPromiseVersion(promise, promiseVersion, operationContext, onValue, operation, project) {","subscriptions"),
        [/function transferPlacement\([^)]*\) \{/g,"$& globalThis.probeOwners('placed');"]]],
    ["array/adapter.js",[tick("function handle(link,view,provider=E.scan,work) {","handle")]],
    ["array/evaluate.js",[tick("function ask(v,q,provider=scan,work,take) {","shape")]],
    ["array/rope.js",[tick("function at(node, index, rear = false) {","read")]]
])
const r=await import("../../src/index.js")
const V=await import("../../src/property-versions.js")
const H=await import("../../src/parent-placements.js")
const M=await import("../../src/meta.js")
const {runGraphTransition}=await import("../../src/ownership.js")
const {verifyRefCounts}=await import("../verify-refcounts.js")
const E=await import("../../src/array/evaluate.js")
const F=await import("../../src/array/facts.js")
const R=await import("../../src/array/rope.js")
const D=await import("../../src/array/describe.js")
const {handle}=await import("../../src/array/adapter.js")
loaded("kernel ownership and pure shape handle")

const mutate={mutationScopeDepth:0}
const context=()=>({execution:new r.Execution(),errorContext:"held baseline"})
const active=(x,c)=>M.requireMeta(x,c).relationshipsActive
const parents=(x,c)=>H.getParentPlacements(x,c)
const clear=(a,c)=>r.assignPath(a,[],null,c)
const cyclic=()=>{const v={n:1};v.self=v;return v}
const mode=r.CHAIN_MODE.Scatter

// verifyParents enumerates incoming keys again at each outgoing edge.
// Keep this independent recount off the large cases and out of all
// runtime totals. Count every logical edge once at every test size.
function audit(n,c,...owners) {
    if (n>130) return
    const saved=work
    reset()
    verifyRefCounts(c,...owners.map(x=>x._state))
    work=saved
}

function leases(n,kind) {
    const c=context(), child=cyclic(),independent=kind==="separate"
    const material=independent ? Array(n).fill(0) : new Array(n)
    const create=reset()
    const a=new r.Chain(r.import(material,c),c,mode)
    const read=(a,...path)=>r.lookupPath(a,path,c)
    const fill=reset()
    if (!independent) r.run(a,[],"fill",[kind==="managed" ? child : 0],c,mutate)
    const root=read(a)
    assert.equal(r.hasError(a,[],c),false)
    audit(n,c,a)
    const captured=V.capturePlacement(root,"0",c)
    const sample=kind==="managed" ? child : 0
    assert.equal(captured.value,sample)
    const reading=reset()
    const release=V.retainPlacement(captured,c)
    const parent=new r.Chain({},c)
    const consumer=read(parent)
    const done=V.retainPlacement(captured,c,consumer)
    if (sample) {
        assert.equal(parents(child,c).length,n+1)
        assert.equal(M.requireMeta(child,c).readLeaseCount,1)
        assert(M.requireMeta(child,c).retentionParents.has(consumer))
    }
    const input=F.payload(sample)
    input.version=captured
    const tree=independent ? new R.Builder() : undefined
    if (independent) for (let i=0;i<n;i++) {
        const version=V.capturePlacement(root,String(i),c)
        tree.append(R.span(1,{...F.payload(version.value),version}))
    }
    const linked=E.literal(independent ? tree.finish() : R.span(n,input))
    const source=handle(linked,F.ORDERED)
    const selecting=reset()
    for (let i=0;i<n;i++) {
        const view=source.select(i%2 ? F.COMPLETE : F.PREFIX)
        assert.equal(view.select(view.view),view)
        assert.equal(view.ask({kind:D.RANGE,from:i}).cell.value,sample)
    }
    assert.deepEqual([selecting.shape,selecting.handle,selecting.read],[n,n,n])
    assert.equal(selecting.add+selecting.remove+selecting.versions+selecting.backing+selecting.captures+
        selecting.retain+selecting.release,0)
    const capture=reset()
    const older=r.capturePath(a,[],c)
    if (sample) r.assignPath(a,[n>>1,"n"],2,c)
    else r.assignPath(a,[n>>1],1,c)
    assert.equal(read(older,n>>1),sample)
    assert.equal(sample ? read(a,n>>1,"n") : read(a,n>>1),sample ? 2 : 1)
    if (sample) {
        assert.equal(read(a,0),child)
        assert.equal(read(a,n>>1,"self"),child)
        // N old positions, N-1 current positions and two self fields.
        assert.equal(parents(child,c).length,2*n+1)
        assert.equal(child.n,1)
    }
    audit(n,c,a,older,parent)
    const retirement=reset()
    clear(a,c)
    clear(older,c)
    if (sample) assert.equal(parents(child,c).length,1)
    runGraphTransition(c,release)
    if (sample) {
        assert(active(child,c))
        assert(!M.hasReadLease(child,c))
    }
    runGraphTransition(c,done)
    clear(parent,c)
    if (sample) {
        assert.equal(active(child,c),false)
        assert.equal(parents(child,c).length,0)
    }
    // A new reception of the admitted *host* identity is supported even
    // after all earlier uses in this execution have ended.
    const restore=reset()
    const again=new r.Chain(r.import(sample || material,c),c)
    if (sample) {
        assert.equal(read(again,"self"),child)
        assert.equal(parents(child,c).length,2)
        assert.equal(M.requireMeta(child,c).retentionParents,undefined)
    } else assert.equal(read(again,"length"),n)
    clear(again,c)
    if (sample) assert(!active(child,c))
    assert(!c.execution.fatalError)
    return {n,kind,create,fill,reading,selecting,capture,retirement,restore:{...restore}}
}

async function delayed(n,held,retire) {
    const c=context(), signal=new OrderedThenable()
    const a=new r.Chain(new Array(n),c,mode)
    const fill=reset()
    r.run(a,[],"fill",[signal],c,mutate)
    const old=held && r.capturePath(a,[],c)
    const previous=r.lookupPath(a,[],c)
    const capture=V.capturePlacement(previous,"0",c)
    const before=held && V.retainPlacement(capture,c)
    const supersede=reset()
    if (retire) clear(a,c)
    else r.run(a,[],"fill",[0],c,mutate)
    if (!held) assert(!active(previous,c))
    const settle=reset()
    const child=cyclic()
    signal.resolve(child)
    await turn()
    const keys=parents(child,c)
    if (held) {
        assert.equal(keys.length,n+1)
        assert.equal(await r.lookupPath(old,[0],c),child)
        assert.equal(M.requireMeta(child,c).readLeaseCount,1)
    } else assert.equal(keys.length,0)
    assert.equal(r.lookupPath(a,retire ? [] : [0],c),retire ? null : 0)
    const last=reset()
    if (held) {
        clear(old,c)
        assert.equal(parents(child,c).length,1)
        runGraphTransition(c,before)
    }
    assert.equal(parents(child,c).length,0)
    assert(!active(previous,c))
    assert(signal.subscriptions<=2)
    assert(!c.execution.fatalError)
    return {n,held,retire,subscriptions:signal.subscriptions,fill,supersede,settle,last:{...last}}
}



function pending(retire,held) {
    const c=context(), signal=new OrderedThenable()
    const owner=new r.Chain(new Array(10000),c,mode)
    r.run(owner,[],"fill",[signal],c,mutate)
    const layout=new WeakRef(r.lookupPath(owner,[],c))
    const before=held && r.capturePath(owner,[],c)
    if (retire) clear(owner,c)
    else r.run(owner,[],"fill",[0],c,mutate)
    return {layout,c,signal,owner,before}
}

async function lifetime() {
    const cases=[false,true].flatMap(held=>[true,false].map(retire=>pending(retire,held)))
    const refs={ended:cases.slice(0,2).map(x=>x.layout),saved:cases.slice(2).map(x=>x.layout)}
    const prior=await survivors(refs)
    assert.deepEqual(prior,{ended:0,saved:2})
    for (const x of cases) if (x.before) clear(x.before,x.c)
    const after=await survivors(refs)
    assert.deepEqual(after,{ended:0,saved:0})
    for (const x of cases) x.signal.resolve(cyclic())
    await turn()
    for (const x of cases) assert(!x.c.execution.fatalError)
    return {prior,after}
}

async function boundary() {
    let trials=0
    for (const mode of Object.values(r.CHAIN_MODE)) for (const when of [0,1,2]) {
        const c=context(),signal=new OrderedThenable(),id=Symbol("token")
        let calls=0
        const resource=r.externalState({get(){calls++;return 41}})
        const a=new r.Chain([signal,id],c,mode)
        const issue=()=>new r.ContextChain({resource},c,{resource:{}})
        let authority=when===0 ? issue() : undefined
        const prior=r.capturePath(a,[],c)
        const iterator=r.iterate(a,[],c)
        const first=await iterator.next()
        if (when===1) authority=issue()
        signal.resolve(resource)
        await turn()
        if (when===2) authority=issue()
        assert.equal(await r.hasError(first.value,[],c),false)
        assert.equal((await r.lookupPath(first.value,[],c)).kind,r.ERROR_KIND.ExternalLocationConflict)
        assert.equal((await r.lookupPath(prior,[0],c)).kind,r.ERROR_KIND.ExternalLocationConflict)
        assert.equal((await r.run(prior,[],"at",[0],c,{})).kind,r.ERROR_KIND.ExternalCapabilityEscape)
        assert.equal((await r.run(prior,[0],"get",[],c,{})).kind,r.ERROR_KIND.ExternalLocationConflict)
        assert.equal((await r.export(prior,[],c)).kind,r.ERROR_KIND.ExternalCapabilityEscape)
        assert.equal(calls,0)
        assert.equal(await r.run(authority,["resource"],"get",[],c,{}),41)
        assert.equal(calls,1)
        assert.equal(r.lookupPath(a,[1],c),id)
        assert.equal(r.run(a,[],"at",[1],c,{}),id)
        assert.equal(r.lookupPathForExpression(a,[1],c).error.kind,r.ERROR_KIND.InvalidExpressionValue)
        const second=await iterator.next()
        assert.equal(await r.lookupPath(second.value,[],c),id)
        await iterator.return()
        r.assignPath(a,[0],null,c)
        assert.deepEqual(await r.export(a,[],c),[null,id])
        assert.equal((await r.export(prior,[],c)).kind,r.ERROR_KIND.ExternalCapabilityEscape)
        trials++
    }
    return trials
}

const widths=[65,130,5000,10000]
const repeated=widths.flatMap(n=>["managed","repeated","separate"].map(name=>leases(n,name)))
const delivery=[]
for (const n of [65,10000]) for (const held of [false,true]) for (const retire of [false,true])
    delivery.push(await delayed(n,held,retire))
console.log(JSON.stringify({repeated,delivery,release:await lifetime(),boundary:await boundary()}))
