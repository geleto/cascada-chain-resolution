// Cost of exclusion, permission and explicit delivery. These are distinct
// consumers of a selected use. Only a failed comparison requests a report.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"
let work
const reset=()=>work={uses:0,checks:0,links:0,decisions:0,refs:0,spans:0}
reset()
globalThis.measureTypes=k=>{ work[k]++ }
const tick=(s,k)=>[s,s+"\n    globalThis.measureTypes('"+k+"')"]
const receipt=instrumentRuntime([
    ["array/facts.js",[tick("function held(blockers,domain=ANY,outcomes=OK|ORDINARY|SKIP) {","uses"),
        tick("function compare(cell,needle,strict=false) {","checks"),
        tick("function failures(controls,domain=ANY) {","decisions")]],
    ["array/evidence.js",[tick("function branch(bit, left, right) {","links"),
        tick("function contribution(id, source) {","refs")]],
    ["array/rope.js",[tick("function span(length, placement) {","spans")]]
])
const T=await import("../../src/array/refine.js")
const F=await import("../../src/array/facts.js")
const D=await import("../../src/array/describe.js")
const L=await import("../../src/array/lower.js")
const R=await import("../../src/array/rope.js")
const E=await import("../../src/array/evaluate.js")
const {visitEvidence}=await import("../../src/array/evidence.js")
const {held,cell,source,shape,array,copy,k,bad,tree,node,edit,exact,bound,apply,WAIT,ORDERED,
    COMPLETE}=await import("./fixture.mjs")
receipt("D32 counts")

function exclusion(n,mode) {
    const mixed=mode==="mixed",repeat=mode.startsWith("repeat")
    const string=mode==="strings" || mode==="repeat"
    const ready=mode==="plain"
    reset()
    const use=i=>ready ? cell(String(i)) :
        held(source(i,i),F.OK|F.SKIP,(string || mixed && i<n-1) ? F.STRING : mode==="untyped" ? F.ANY : F.NUMBER)
    const a=node(repeat ? R.span(n,use(0)) : tree(Array.from({length:n},(_,i)=>use(i))))
    const signals=new Map()
    let visits=0,deferred=0,subscriptions=0,wakes=0
    const needle=cell(42)
    E.ask(a,{kind:D.MEMBERS},E.scan,undefined,(i,b)=>b.span.visitRuns((x,k)=>{
        visits++
        const test=F.compare(x,needle)
        if (test!==WAIT) return assert.equal(test,false)
        deferred+=k
        if (signals.has(x.blockers)) return
        const q=T.input(0,1)
        signals.set(x.blockers,q)
        T.park(q,()=>{wakes++})
        subscriptions++
    }))
    for (const signal of signals.values()) T.resolve(signal,0,read=>read())
    assert.equal(visits,repeat ? 1 : n)
    assert.equal(subscriptions,ready || string ? 0 : mixed || repeat ? 1 : n)
    assert.equal(deferred,ready || string ? 0 : mixed ? 1 : n)
    assert.equal(wakes,subscriptions)
    if (ready) assert.equal(work.uses+work.refs+work.links+work.decisions,0)
    return {n,mode,visits,deferred,subscriptions,wakes,...work}
}

const numeric=x=>F.expected(x,F.NUMBER)
function batched(n,shared) {
    const spent=[],causes=[],versions=[]
    reset()
    let a=array("A","B")
    const common=source(0,{id:0})
    for (let i=0;i<n;i++) {
        const reason=shared ? common : source(i,{id:i})
        const x={insert:i}
        const step=apply(a,"splice",[numeric(bad(reason)),0,x])
        assert(step.write.changed)
        assert.equal(step.next.frames[0].data,a.frames[0].data)
        assert.equal(step.next.frames[0].gaps,undefined)
        a=step.next
        if (i%100===0) {
            spent.push(new WeakRef(x))
            causes.push(new WeakRef(reason.source))
            versions.push(new WeakRef(a))
        }
    }
    assert.equal(shape(a,ORDERED).count,3)
    assert.equal(shape(a,COMPLETE).admission,true)
    const report=bound(a).exact
    assert.equal(report.size,shared?1:n)
    const repaired=edit(a,L.repair)
    assert.deepEqual(exact(repaired),[])
    assert.equal(shape(repaired,ORDERED).count,2)
    const issue=work
    reset()
    const seen=new Set()
    let leaves=0
    visitEvidence(report,()=>{leaves++},seen)
    assert.equal(leaves,shared?1:n)
    return {refs:{spent,causes,versions},report,repaired,issue,visits:seen.size,leaves}
}

async function vetoes(n,shared) {
    const state=batched(n,shared)
    const before=await survivors(state.refs)
    assert.deepEqual(before,{spent:0,causes:n/100,versions:0})
    state.report=undefined
    const after=await survivors(state.refs)
    assert.deepEqual(after,{spent:0,causes:0,versions:0})
    assert.deepEqual(exact(state.repaired),[])
    return {n,shared,issue:state.issue,visits:state.visits,leaves:state.leaves,before,after}
}

// Exact delivery can finish before a shared selection. A scalar consumer
// never enrolls for disposition. Park once for each real decision and
// only readers which still need it. Drop a cancelled reader synchronously.
function pending(n,shared,permissionFirst) {
    reset()
    const heldElsewhere=T.input(0,1)
    T.park(heldElsewhere,()=>assert.fail("unrelated wake"))
    const groups=new Set(),readers=[]
    const outer=source(0,{})
    const signals=new Map()
    let decisions=0,wakes=0,reports=0,typed=0,registrations=0
    const repeated=bad(outer)
    for (let i=0;i<n;i++) {
        const ordinary=shared ? repeated : bad(source(i+1,{}))
        let signal=signals.get(ordinary)
        if (!signal) {
            signal=T.input(0,1)
            signals.set(ordinary,signal)
        }
        const selected=F.choice(numeric(ordinary),ordinary,k)
        const result=F.failures([numeric(ordinary),selected],F.NUMBER)
        assert.equal(result.vetoed,true)
        const use=result.result
        assert.equal(F.permission(use),WAIT)
        assert.equal(use.blockers,undefined)
        assert.equal(use.origins,ordinary.origins)
        assert.equal(F.compare(use,cell("text")),false)
        assert.equal(shape(copy(array(),"concat",use)).length,1)
        typed++
        if (!permissionFirst) {
            visitEvidence(use.origins,()=>{reports++},groups)
        }
        for (let j=0;j<2;j++) {
            const cb=()=>{
                wakes++
                if (permissionFirst) visitEvidence(use.origins,()=>{reports++},groups)
            }
            T.park(signal,cb)
            registrations++
            if (j===1) readers.push({signal,cb})
        }
    }
    for (const r of readers) T.drop(r.signal,r.cb)
    for (const q of [...signals.values()].reverse()) {
        T.resolve(q,1,cb=>cb())
        decisions++
        assert.equal(q.readers,undefined)
    }
    assert.equal(heldElsewhere.readers.size,1)
    assert.equal(wakes,n)
    assert.equal(reports,shared?1:n)
    assert.equal(decisions,shared?1:n)
    assert.equal(work.decisions,n)
    return {n,shared,permissionFirst,registrations,closed:readers.length,decisions,wakes,reports,typed,
        joins:work.decisions,links:work.links,spans:work.spans}
}

const exclusionRuns=[],failures=[],uses=[]
for (const n of [5000,10000]) {
    for (const mode of ["plain","strings","mixed","repeat","repeat-number","untyped"])
        exclusionRuns.push(exclusion(n,mode))
    for (const shared of [true,false]) {
        failures.push(await vetoes(n,shared))
        for (const early of [true,false]) uses.push(pending(n,shared,early))
    }
}
console.log(JSON.stringify({exclusionRuns,failures,uses}))
