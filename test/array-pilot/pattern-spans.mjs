// Measure the disjoint flat workload. Large coordinate patterns stay
// shared through projection. Repair stores one ordinary payload.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"

let active
globalThis.patternWork=name=>active && (active[name]=(active[name] ?? 0)+1)
const tick=(anchor,name)=>[anchor,anchor+"\n    globalThis.patternWork('"+name+"')"]
const receipt=instrumentRuntime([
    ["array/rope.js",[
        tick("function span(length, placement) {","spans"),
        tick("function branch(left, right) {","branches"),
        tick("function restrict(node, start, end) {","cuts"),
        tick("function at(node, index, rear = false) {","seeks"),
        tick("function opaque(node) {","published"),
        tick("function read(part, rear, offset) {","folds")
    ]],
    ["array/container.js",[
        tick("function expand(parts,n,cache) {","expansions"),
        tick("function combine(sets, cache) {","merges"),
        tick("function first(set) {","first"),
        tick("function summarize(set,first,last,exact = false) {","summaries")
    ]],
    ["array/gap-points.js",[
        tick("function merge(a,b,cache) {","unions"),
        tick("function range(t, i, j) {","ranges")
    ]]
])
const S=await import("../../src/array/scatter.js")
const R=await import("../../src/array/rope.js")
const {bits,plane,overlay}=await import("./pattern-input.mjs")
const {handle}=await import("../../src/array/adapter.js")
const E=await import("../../src/array/evaluate.js")
const D=await import("../../src/array/describe.js")
const L=await import("../../src/array/lower.js")
const {cell,e,source,ORDERED}=await import("./fixture.mjs")
receipt("terminal pattern span")
const at=(a,i)=>a.ask({kind:D.RANGE,from:i}).use

function experiment(d,distinct=false) {
    const stages={},observed=[]
    const n=d*2**d
    function phase(name) { active=stages[name]={} }
    phase("index")
    const child=R.span(n,cell("X"))
    let set
    for (const [i,clause] of bits(d).entries()) {
        phase("flat"+i)
        const ref=distinct ? source(100+i,{column:i}) : e
        set=overlay(set,plane(d,d,i,clause,ref))
        observed.push(new WeakRef(ref))
        assert.equal(active.expansions,d+1)
        assert.equal(active.ranges,undefined)
    }
    phase("first")
    assert.equal(S.first(set),d)
    const input=E.literal(child,ORDERED,set)
    const original=handle(input,ORDERED)
    assert.equal(original.traversal().count,n+1)
    assert.equal(original.traversal().admission,false)
    assert.equal(active.ranges,undefined)
    phase("repair")
    const stored=E.read(E.issue(L.repair,input,[]).output).value
    assert.equal(stored.frames[0].gaps,undefined)
    assert.equal(active.ranges,d)
    assert(active.folds<1000*d*d)
    phase("collapse")
    const old=handle(E.snapshot(stored,ORDERED),ORDERED)
    assert.equal(old.width().length,n+1)
    assert.equal(old.traversal().admission,true)
    const failures=old.ask({kind:D.ERROR_BOUND})
    assert.equal(failures.lo,1)
    assert.equal(failures.hi,1)
    assert.equal(failures.exact.size,distinct ? d : 1)
    assert.equal(active.ranges,undefined)
    phase("publish")
    const spans=[]
    old.ask({kind:D.RANGE,to:n+1},(i,span)=>{spans.push([i,span])})
    assert.deepEqual(spans.map(([i,span])=>[i,span.length]),[[0,n],[n,1]])
    assert.equal(active.published,2)
    phase("close")
    let runs=0
    old.ask({kind:D.RANGE,to:n+1},(i,span)=>{
        span.visitRuns(x=>{assert.equal(x.value,"X");runs++})
        return false
    })
    assert.equal(runs,1)
    assert.equal(active.published,1)
    for (const name of ["read","again"]) {
        phase(name)
        assert.equal(at(old,n-1).value,"X")
        assert.equal(at(old,n).origins.size,distinct ? d : 1)
        assert.equal(active.ranges,undefined)
    }
    phase("crop")
    const tail=old.issue(L.lower("slice",1),[cell(-4)]).result
    const flip=tail.issue(L.lower("reverse",0),[]).output
    assert.equal(flip.width().length,4)
    assert.equal(at(flip,0).origins.size,distinct ? d : 1)
    assert.equal(at(flip,1).value,"X")
    phase("overwrite")
    const replaced=flip.issue(L.assignment,[cell(0),cell("Y")]).output
    assert.equal(at(replaced,0).value,"Y")
    assert.equal(at(old,n).origins.size,distinct ? d : 1)
    phase("select")
    // A cut before repair still selects local causes. Only the two
    // selected columns may stay alive through the restricted capture.
    const selected=E.issue(L.lower("slice",1),input,[cell(n-2)]).result
    const projected=E.read(E.issue(L.repair,selected,[]).output).value
    const saved=handle(E.snapshot(projected,ORDERED),ORDERED)
    assert.equal(saved.ask({kind:D.ERROR_BOUND}).lo,1)
    assert.equal(saved.ask({kind:D.ERROR_BOUND}).exact.size,distinct ? 2 : 1)
    active=undefined
    return {d,n,stages,old,saved,observed}
}
const rows=[]
for (const d of [2,4,8,12,26]) {
    const {n,stages}=experiment(d)
    rows.push({d,n,stages})
}
const sample=experiment(26,true)
const refs={sources:sample.observed}
const before=await survivors(refs)
assert.equal(before.sources,26)
sample.old=undefined
const clipped=await survivors(refs)
assert.equal(clipped.sources,2)
assert.equal(at(sample.saved,2).origins.size,2)
sample.saved=undefined
const after=await survivors(refs)
assert.equal(after.sources,0)
console.log(JSON.stringify({rows,before,clipped,after}))
