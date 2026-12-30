// The later child stream is deliberately absent. A reader can retain a
// confirmed subset and the unresolved duty independently of the cursor.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import { G,W,arr,specimen,sequence } from "../reference/array-worlds/checks/helpers.mjs"
import * as S from "../../src/array/scatter.js"
import * as R from "../../src/array/rope.js"
import * as L from "../../src/array/lower.js"
import * as U from "../../src/array/facts.js"
import * as Eval from "../../src/array/evaluate.js"
import { project,REPORT } from "../../src/array/traversal.js"
import { evidence,combine,block } from "../../src/array/evidence.js"
import { source,held,bad,node,array,edit,copy,part,shape,slot,bound,exact,list,pull,visible,
    names,e,f,g,w,j,k,p,q,WAIT,ORDERED,PREFIX,COMPLETE } from "./fixture.mjs"
import { survivors } from "./gc.mjs"

const gap=x=>node(R.span(0),S.loss(undefined,0,x))
const {u,v}=specimen()
const settled=[0,1,bad(g)]
const ordinary=x=>x===0 || x===1 ? x : G
const grouped=x=>copy(gap(e),"concat",part(edit(edit(
    copy(copy(array(0),"slice",0,x),"concat",part(gap(f))),"growTo",1),L.assignment,0,"X")))
const select=(a,b,tail="X")=>copy(copy(gap(e),"concat",part(copy(array("A"),"slice",0,a)),
    part(copy(array("B"),"slice",0,b)),part(gap(f)),part(array(tail))),"slice",-3,3)
const original=x=>O.call(u,"concat",O.run(O.edit(O.call(O.call(arr(0),"slice",0,ordinary(x)),
    "concat",v),"growTo",1),"assign",[0,"X"],{ordinal:4}).after)
const two=(a,b)=>O.call(O.call(u,"concat",O.call(arr("A"),"slice",0,ordinary(a)),
    O.call(arr("B"),"slice",0,b===0 || b===1 ? b : W),v,arr("X")),"slice",-3,3)
function first(a) {
    return O.sources(O.traversal(a).items.find(i=>!i.cell).value)
}
function check(stage,certain,possible,blockers) {
    assert.deepEqual(names(stage.certain),certain)
    assert.deepEqual(names(stage.possible),possible)
    assert.deepEqual(names(stage.blockers),blockers)
    if (blockers.length) assert(stage.residual)
    else assert.equal(stage.residual,undefined)
}
// K and J carry lengths of slices of one-position inputs. Ordinary
// rejection contributes the marker's width. Once an endpoint settles
// only the distance across that piece can change. Extending on the right
// updates the rear distance, leaving the front anchor in place.
function narrow(captured,lo,hi,blockers,extended) {
    const n=extended ? 1 : hi+1
    return S.refineGroup(captured.residual,(from,to)=>to===0 && from===0 ?
        {rear:extended ? 1 : lo+1,far:n,blockers} :
        {lo,hi,rear:extended ? 1-hi : 1,far:extended ? 1-lo : 1,blockers},n)
}
function grouping() {
    const x=grouped(held()),r=project(x,ORDERED),sent=[]
    const one=pull(r,sent,1)
    assert.equal(one.binding.kind,REPORT)
    assert.equal(one.loop.first,true)
    assert.equal(one.loop.last,false)
    assert.equal(one.source.errorPosition,0)
    assert.equal(one.value(),WAIT)
    const second=pull(r,sent,2)
    assert.equal(visible(second.value()),"X")
    assert.equal(second.loop.index0,1)
    assert.equal(second.loop.last,WAIT)
    assert.equal(pull(r,sent,3),WAIT)
    assert.equal(shape(x,ORDERED).count,WAIT)
    assert.deepEqual(exact(x),["E","F"])
    assert.deepEqual(list(x,PREFIX),["<E+F>"])
    const active=one.partial()
    check(active,["E"],["E","F"],["K"])
    assert.deepEqual(names(project(x,COMPLETE).partial().certain),["E","F"])
    for (const K of settled) {
        const a=grouped(K),model=original(K)
        assert.deepEqual(list(a),sequence(model))
        const n=K===0 ? 0 : 1,report=narrow(active,n,n,undefined,true)
        const expected=first(model)
        check(report,expected,expected,[])
        const repaired=edit(a,L.repair)
        const after=edit(repaired,L.assignment,0,"Y")
        assert.deepEqual(list(after),n ? ["Y","X","<F>"] : ["Y","X"])
        assert.deepEqual(names(report.certain),expected)
    }
    return settled.length
}
function ordered() {
    const a=select(held(j),held())
    const live=project(a,ORDERED)
    const one=pull(live,[],3)
    assert.equal(one.binding.kind,REPORT)
    assert.equal(one.binding.i,0)
    assert.equal(one.source.errorPosition,WAIT)
    assert.equal(one.value(),WAIT)
    const captured=one.partial()
    check(captured,[],["E","F"],["J","K"])
    let branches=0
    for (const firstJ of [true,false]) for (const J of settled) {
        const lo=J===0 ? 0 : 1
        const intermediate=narrow(captured,lo,lo+1,firstJ ? k : j,false)
        check(intermediate,lo ? [] : ["E"],["E","F"],[firstJ ? "K" : "J"])
        const state=firstJ ? select(J,held()) : select(held(j),J)
        const cold=project(state,ORDERED).inspect(one.binding).partial()
        assert.deepEqual(names(cold.certain),names(intermediate.certain))
        assert.deepEqual(names(cold.possible),names(intermediate.possible))
        for (const K of [0,1,bad(w)]) {
            const n=lo+Number(K!==0)
            const refined=narrow(intermediate,n,n,undefined,false)
            const model=firstJ ? two(J,K) : two(K,J)
            const result=firstJ ? select(J,K) : select(K,J)
            const expected=first(model)
            assert.deepEqual(names(project(result,ORDERED).inspect(one.binding).partial().certain),expected)
            check(refined,expected,expected,[])
            const live=edit(edit(result,L.repair),L.assignment,0,"Y")
            assert.equal(slot(live,0).use.value,"Y")
            assert.deepEqual(names(refined.certain),expected)
            branches++
        }
    }
    return branches
}

function payload() {
    let checks=0
    for (const incoming of [undefined,e,f]) {
        const src=copy(array("H"),"concat",bad(e),part(array(held(p))))
        const version=Eval.read(Eval.snapshot(src,PREFIX)).value
        const terminal=project(version,PREFIX),sent=[]
        const head=pull(terminal,sent,2)
        assert.equal(visible(head.value()),"H")
        const report=pull(terminal,sent,2)
        assert.equal(report.value(),WAIT)
        const marker=project(version,ORDERED),items=[]
        pull(marker,items,2)
        const separate=pull(marker,items,2)
        const failure=project(version,COMPLETE)
        assert.equal(failure.evidence(),e)
        assert.equal(separate.partial().certain,e)
        assert.equal(separate.partial().blockers,undefined)
        const damaged=edit(array(1,held(p),3),"fill","V",bad(e))
        assert.equal(U.evidenceOf(slot(damaged,0).cell).blockers,undefined)
        assert.equal(U.evidenceOf(slot(damaged,2).cell).blockers,undefined)
        const live=[report.partial(),U.evidenceOf(slot(damaged,1).cell),bound(damaged).refs]
        for (const refs of live) {
            assert.equal(refs.certain,e)
            assert.equal(refs.blockers,p)
            // These three are additive, unlike a report membership guard.
            const done=combine(evidence(refs.certain),evidence(incoming))
            assert.deepEqual(names(done.certain),incoming===f ? ["E","F"] : ["E"])
            if (incoming!==f) assert.equal(done.certain,e)
            checks++
        }
    }
    return checks
}

// A watch can be a DAG of several selections. None of those keys is
// itself a diagnostic. Only the affected group owes the open evidence.
function dependent() {
    const selectors=block(block(k,j),block(p,q))
    const src=node(R.span(2,U.payload(3)),S.loss(undefined,2,e,1,1))
    const pending=edit(src,"splice",held(selectors),0,4)
    for (const a of [pending,edit(pending,L.repair)]) {
        const result=bound(a)
        assert.equal(result.has,true)
        assert.equal(result.exact,WAIT)
        assert.equal(result.refs.certain,e)
        assert.deepEqual(names(result.refs.blockers),["J","K","P","Q"])
    }
    const certain=edit(src,"splice",{...bad(f),blockers:selectors},0,4)
    const ordered=project(certain,ORDERED)
    assert.equal(ordered.at(0).partial().certain,f)
    assert.equal(ordered.at(0).value(),WAIT)
    assert.equal(visible(ordered.at(2).value()),"<E>")
    assert.deepEqual(names(project(certain,COMPLETE).partial().certain),["E","F"])
    const repaired=edit(certain,L.repair)
    assert.equal(slot(repaired,0).cell.blockers,selectors)
    assert.equal(visible(slot(repaired,2).cell),"<E>")
    assert.deepEqual(exact(copy(repaired,"slice",1)),["E"])
    return 2
}

function keep() {
    const tail={owner:true},left=source(24,{selector:true}),right=source(25,{selector:true})
    const a=select(held(left),held(right),tail)
    const cursor=project(a,ORDERED)
    const report=pull(cursor,[],3)
    const partial=report.partial()
    const refs={tail:new WeakRef(tail),array:new WeakRef(a),cursor:new WeakRef(cursor),
        left:new WeakRef(left.source),right:new WeakRef(right.source)}
    return {partial,refs}
}
async function lifetime() {
    const state=keep()
    const before=await survivors(state.refs)
    assert.deepEqual(before,{tail:0,array:0,cursor:0,left:1,right:1})
    state.partial=narrow(state.partial,0,1,source(25,state.refs.right.deref()),false)
    const during=await survivors(state.refs)
    assert.deepEqual(during,{tail:0,array:0,cursor:0,left:0,right:1})
    state.partial=narrow(state.partial,0,0,undefined,false)
    const after=await survivors(state.refs)
    assert.deepEqual(after,{tail:0,array:0,cursor:0,left:0,right:0})
    assert.deepEqual(names(state.partial.certain),["E","F"])
    return {before,during,after}
}

console.log(JSON.stringify({ordered:ordered(),grouping:grouping(),payload:payload(),dependent:dependent(),gc:await lifetime()}))
