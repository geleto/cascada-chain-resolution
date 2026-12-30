// Charge each stage of the disjoint flat workload separately. Only the
// test knows the pattern. The production projection receives aligned
// child starts and their length-preserving offsets, not the bit formula.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"

let active
globalThis.patternWork=name=>active && (active[name]=(active[name] ?? 0)+1)
const tick=(anchor,name)=>[anchor,anchor+"\n    globalThis.patternWork('"+name+"')"]
const receipt=instrumentRuntime([
    ["array/rope.js",[
        tick("function ranked(length,index,present,marked) {","ranked"),
        tick("function span(length, placement) {","spans"),
        tick("function branch(left, right) {","branches"),
        tick("const width=node.length","cuts"),
        tick("function at(node, index, rear = false) {","seeks"),
        tick("function opaque(node) {","published"),
        tick("function read(part, rear) {","folds")
    ]],
    ["array/start-union.js",[
        tick("function pair(left,right) {","pairs"),tick("function tile(length, columns) {","tiles"),
        tick("function startUnion(inputs) {","unions"),tick("function partial(t,lo,hi) {","partial"),
        tick("function total(nodes,lo,hi,cap) {","totals"),tick("for (const block of nodes) {","columns"),
        tick("function has(t,i) {","leaves")
    ]],
    ["array/scatter.js",[
        tick("function ordered(n,count,group) {","orders"),
        tick("function ordinal(rank,t=Infinity) {","ordinal"),
        tick("function item(rank,t=Infinity,exact=false) {","item")
    ]]
])
const S=await import("../../src/array/scatter.js")
const R=await import("../../src/array/rope.js")
const {interleave}=await import("../../src/array/recovery.js")
const {handle}=await import("../../src/array/adapter.js")
const E=await import("../../src/array/evaluate.js")
const D=await import("../../src/array/describe.js")
const L=await import("../../src/array/lower.js")
const {cell,e,source,ORDERED}=await import("./fixture.mjs")
receipt("stored pattern span")
const at=(a,i)=>a.ask({kind:D.RANGE,from:i}).use

function experiment(d,distinct=false) {
    const stages={},inputs=[],observed=[]
    const n=d*2**d,k=n/2
    function phase(name) { active=stages[name]={} }
    phase("index")
    const child=R.span(n,cell("X"))
    const z=[S.tile(d,0)]
    for (let i=1;i<=d;i++) z.push(S.pair(z.at(-1),z.at(-1)))
    let order
    for (let i=0;i<d;i++) {
        phase("flat"+i)
        let tile=S.tile(d,1<<i)
        for (let j=0;j<i;j++) tile=S.pair(tile,tile)
        tile=S.pair(z[i],tile)
        for (let j=i+1;j<d;j++) tile=S.pair(tile,tile)
        const ref=distinct ? source(100+i,{column:i}) : e
        inputs.push({block:tile,ref})
        observed.push(new WeakRef(ref))
        order=S.aligned(inputs.slice())(n)
        active.sources=inputs.length
        assert.equal(active.totals,undefined)
        assert.equal(active.pairs,d)
    }
    phase("first")
    assert.equal(order.group(0).gap,d)
    assert.equal(order.count(n+1,1),1)
    assert.equal(order.ordinal(1),0)
    assert.equal(active.totals,undefined)
    phase("count")
    assert.equal(order.count(),k)
    assert.equal(active.totals,1)
    phase("repair")
    const stored=interleave(child,order,k)
    assert.equal(stored.length,n+k)
    assert.equal(active.ranked,1)
    phase("collapse")
    const old=handle(E.literal(stored),ORDERED)
    assert.equal(old.width().length,n+k)
    assert.equal(old.traversal().admission,true)
    const failures=old.ask({kind:D.ERROR_BOUND})
    assert.equal(failures.lo,k)
    assert.equal(failures.hi,k)
    assert.equal(failures.exact.size,distinct ? d : 1)
    assert.equal(active.item,undefined)
    phase("publish")
    let handed
    old.ask({kind:D.RANGE,to:n+k},(i,span)=>{
        assert.equal(i,0)
        handed=span
    })
    assert.equal(handed.length,n+k)
    assert.equal(active.published,1)
    assert.equal(active.item,undefined)
    phase("close")
    let runs=0
    handed.visitRuns(x=>{assert.equal(x.value,"X");runs++;return false})
    assert.equal(runs,1)
    assert.equal(active.item,1)
    handed=undefined
    for (const name of ["read","again"]) {
        phase(name)
        assert.equal(at(old,n+k-2).origins,inputs.at(-1).ref)
        assert.equal(at(old,n+k-1).value,"X")
        assert.equal(active.item,2)
    }
    phase("crop")
    const tail=old.issue(L.lower("slice",1),[cell(-4)]).result
    const flip=tail.issue(L.lower("reverse",0),[]).output
    assert.equal(flip.width().length,4)
    assert.equal(at(flip,0).value,"X")
    assert.equal(at(flip,1).origins,inputs.at(-1).ref)
    phase("overwrite")
    const replaced=flip.issue(L.assignment,[cell(1),cell("Y")]).output
    assert.equal(at(replaced,1).value,"Y")
    assert.equal(at(old,n+k-2).origins,inputs.at(-1).ref)
    // Keep just the restricted result, with neither the earlier owner
    // nor its uncollapsed history rooting excluded origins.
    const projected=E.read(E.issue(L.lower("slice",1),E.literal(stored),[cell(-4)]).result).value
    const saved=handle(E.snapshot(projected,ORDERED),ORDERED)
    assert.equal(saved.ask({kind:D.ERROR_BOUND}).lo,2)
    assert.equal(saved.ask({kind:D.ERROR_BOUND}).exact.size,distinct ? 2 : 1)
    active=undefined
    return {d,n,k,stages,old,saved,observed}
}
const rows=[]
for (const d of [2,4,8,12,26]) {
    const {n,k,stages}=experiment(d)
    rows.push({d,n,k,stages})
}
const sample=experiment(26,true)
const refs={sources:sample.observed}
const before=await survivors(refs)
assert.equal(before.sources,26)
sample.old=undefined
const clipped=await survivors(refs)
assert.equal(clipped.sources,2)
assert.equal(at(sample.saved,2).origins.source.column,25)
sample.saved=undefined
const after=await survivors(refs)
assert.equal(after.sources,0)
console.log(JSON.stringify({rows,before,clipped,after}))
