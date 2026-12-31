// The later child stream is deliberately absent. A reader can retain a
// confirmed subset and the unresolved duty independently of the cursor.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import { isDeepStrictEqual } from "node:util"
import { E,F,G,W,arr,empty,gaps,specimen,sequence } from "../reference/array-worlds/checks/helpers.mjs"
import * as S from "../../src/array/scatter.js"
import * as R from "../../src/array/rope.js"
import * as L from "../../src/array/lower.js"
import * as U from "../../src/array/facts.js"
import * as Eval from "../../src/array/evaluate.js"
import { project,REPORT } from "../../src/array/traversal.js"
import { evidence,combine,block,unresolved } from "../../src/array/evidence.js"
import { source,held,bad,node,array,apply,edit,copy,part,shape,slot,bound,exact,list,pull,visible,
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
function narrow(captured,lo,hi,blockers) {
    if (!captured.residual) return captured
    return S.refineSelection(captured,()=>({rear:lo+1,far:hi+1,blockers}))
}
function combined() {
    const x=grouped(held()),r=project(x,ORDERED),sent=[]
    const one=pull(r,sent,1)
    assert.equal(visible(one.value()),"X")
    assert.equal(one.loop.index0,0)
    assert.equal(one.loop.last,false)
    const tail=pull(r,sent,2)
    assert.equal(tail.binding.kind,REPORT)
    assert.equal(tail.loop.first,false)
    assert.equal(tail.loop.last,true)
    assert.equal(tail.source.errorPosition,0)
    assert.equal(visible(tail.value()),"<E+F>")
    assert.equal(pull(r,sent,3),null)
    assert.equal(shape(x,ORDERED).count,2)
    assert.deepEqual(exact(x),["E","F"])
    assert.deepEqual(list(x,PREFIX),["<E+F>"])
    check(tail.partial(),["E","F"],["E","F"],[])
    assert.deepEqual(names(project(x,COMPLETE).partial().certain),["E","F"])
    for (const K of [held(),...settled]) {
        const a=grouped(K)
        if (!K?.blockers) assert.deepEqual(list(a),sequence(original(K)))
        const repaired=edit(a,L.repair)
        assert.deepEqual(list(repaired),["X","<E+F>"])
        const after=edit(repaired,L.assignment,1,"Y")
        assert.deepEqual(list(after),["X","Y"])
        assert.deepEqual(names(tail.partial().certain),["E","F"])
    }
    return settled.length+1
}
function ordered() {
    const a=select(held(j),held())
    const live=project(a,ORDERED)
    const one=pull(live,[],4)
    assert.equal(one.binding.kind,REPORT)
    assert.equal(one.loop.last,true)
    assert.equal(one.loop.index0,WAIT)
    assert.equal(one.source.errorPosition,WAIT)
    assert.equal(one.value(),WAIT)
    const captured=one.partial()
    check(captured,["F"],["E","F"],["J","K"])
    let branches=0
    for (const firstJ of [true,false]) for (const J of settled) {
        const lo=J===0 ? 0 : 1
        const intermediate=narrow(captured,lo,lo+1,firstJ ? k : j)
        check(intermediate,lo ? ["F"] : ["E","F"],["E","F"],lo ? [firstJ ? "K" : "J"] : [])
        const state=firstJ ? select(J,held()) : select(held(j),J)
        const cold=project(state,ORDERED).inspect(one.binding).partial()
        assert.deepEqual(names(cold.certain),names(intermediate.certain))
        assert.deepEqual(names(cold.possible),names(intermediate.possible))
        for (const K of [0,1,bad(w)]) {
            const n=lo+Number(K!==0)
            const refined=narrow(intermediate,n,n,undefined)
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
// itself a diagnostic. Only the terminal and its stored payload owe the open evidence.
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
    assert.deepEqual(names(ordered.at(2).partial().certain),["E","F"])
    assert.equal(ordered.at(2).value(),WAIT)
    assert.equal(visible(ordered.at(0).value()),3)
    assert.deepEqual(names(project(certain,COMPLETE).partial().certain),["E","F"])
    const repaired=edit(certain,L.repair)
    assert.equal(slot(repaired,2).cell.blockers,selectors)
    assert.equal(visible(slot(repaired,0).cell),3)
    assert.deepEqual(exact(copy(repaired,"slice",0,2)),[])
    return 2
}

// The same regional evidence can move past an unfinished prefix or
// suffix. Its causes are independent of its position in that version.
function regions() {
    const pair=copy(gap(e),"concat",part(array("X")),part(gap(f)))
    const width=copy(array("A"),"slice",0,held())
    for (const front of [true,false]) {
        const input=front ? copy(pair,"concat",part(width)) : copy(width,"concat",part(pair))
        const step=project(input,ORDERED).inspect({kind:REPORT})
        assert(step)
        assert.equal(step.loop.last,true)
        assert.equal(step.source.errorPosition,front ? 0 : WAIT)
        assert.equal(visible(step.value()),"<E+F>")
        const stored=edit(input,L.repair)
        assert.equal(visible(slot(stored,-1).use),"<E+F>")
        assert.equal(project(stored,ORDERED).inspect({kind:REPORT}),undefined)
        if (!front) assert.equal(visible(slot(stored,-2).use),"X")
    }
    const combined=copy(pair,"concat",part(width))
    for (const operation of [["pop"],["shift"],["trimTo",1],["trimBy",1]]) {
        const version=edit(combined,...operation)
        const terminal=project(version,ORDERED).inspect({kind:REPORT})
        assert.equal(visible(terminal.value()),"<E+F>")
        assert.equal(terminal.source.errorPosition,0)
        assert.equal(visible(slot(edit(version,L.repair),-1).use),"<E+F>")
    }
    const flipped=edit(combined,"reverse")
    assert.equal(project(flipped,ORDERED).inspect({kind:REPORT}).source.errorPosition,WAIT)
    const narrow=copy(combined,"slice",-2,2)
    const projected=project(narrow,ORDERED).inspect({kind:REPORT})
    assert.deepEqual(names(projected.partial().certain),["F"])
    assert.deepEqual(names(projected.partial().possible),["E","F"])
    const widened=copy(narrow,"slice",0,Infinity)
    assert.equal(project(widened,ORDERED).inspect({kind:REPORT}).value(),WAIT)
    const moving=edit(pair,"splice",held(),0,1)
    for (const a of [edit(moving,"push","T"),copy(moving,"concat",part(array("T")))]) {
        assert.equal(visible(slot(a,-1).use),"T")
        const tail=project(a,ORDERED).inspect({kind:REPORT})
        assert.deepEqual(names(tail.partial().certain),["E","F"])
        assert.equal(tail.value(),WAIT)
        const stored=edit(a,L.repair)
        assert.equal(visible(slot(stored,-2).use),"T")
        assert.equal(project(stored,ORDERED).inspect({kind:REPORT}),undefined)
    }
    return 4
}

// A retained cut tests the original width, even when the surviving
// point subsequently moves. A new full slice cannot reopen that cut.
function recut() {
    const pair=copy(gap(e),"concat",part(array("X")),part(gap(f)))
    const withWidth=(a,x)=>copy(a,"concat",part(copy(array("A"),"slice",0,x)))
    const full=a=>copy(a,"slice",0,Infinity)
    const mirror=a=>edit(a,"reverse")
    let checks=0
    for (const rear of [false,true]) {
        const select=x=>{
            const a=withWidth(pair,x)
            return rear ? copy(a,"slice",-2) : copy(mirror(a),"slice",0,2)
        }
        const prefix=copy(array("B"),"slice",0,held(j))
        for (const move of [mirror,a=>edit(a,"push","T"),a=>edit(a,"unshift","T"),
            a=>copy(prefix,"concat",part(a))]) {
            const apply=x=>full(move(select(x)))
            const captured=project(apply(held()),ORDERED).inspect({kind:REPORT}).partial()
            check(captured,["F"],["E","F"],["K"])
            for (const K of settled) {
                const n=K===0 ? 1 : 2
                const causes=K===0 ? ["E","F"] : ["F"]
                const current=S.refineSelection(captured,()=>rear ?
                    {rear:n,far:n,blockers:undefined} : {lo:n,hi:n,blockers:undefined})
                check(current,causes,causes,[])
                const version=apply(K)
                assert.deepEqual(names(project(version,ORDERED).inspect({kind:REPORT}).partial().certain),causes)
                assert.deepEqual(names(slot(edit(version,L.repair),-1).use.origins),causes)
                checks++
            }
        }
    }
    const only=copy(withWidth(copy(gap(e),"concat",part(array("X"))),held()),"slice",-2)
    // The optional E still decides position and repair, even when a
    // second E already fixes the whole terminal diagnostic.
    const rejected=apply(only,L.assignment,[3,9],{miss:e}).next
    const repeated=copy(only,"concat",part(gap(e)))
    for (const version of [repeated,rejected]) {
        const tail=project(version,ORDERED).inspect({kind:REPORT})
        assert.equal(tail.source.errorPosition,WAIT)
        assert.equal(tail.value().origins,e)
        check(tail.partial(),["E"],["E"],[])
    }
    assert.equal(visible(slot(edit(repeated,L.repair),-1).use),"<E>")
    assert.equal(visible(slot(edit(rejected,L.repair),-1).use),WAIT)
    const open=copy(only,"concat",part(gap(unresolved(e,j))))
    assert.equal(project(open,ORDERED).inspect({kind:REPORT}).value(),WAIT)
    const pending=edit(only,L.repair)
    assert.equal(visible(slot(pending,0).use),"X")
    assert.equal(visible(slot(edit(pending,"push","T"),-1).use),"T")
    return checks
}

// A fresh scalar cannot add a gap. An unclassified value can bring
// another managed support, even when the earlier position is fixed.
function incoming() {
    const n=2**32-1
    for (const prefix of [array(),array("A")]) {
        const a=copy(prefix,"concat",part(gap(e)))
        const open=copy(a,"concat",held())
        const reader=project(open,ORDERED)
        const step=reader.inspect({kind:REPORT})
        assert.equal(step.source.errorPosition,shape(prefix).length)
        assert.equal(step.loop.last,true)
        assert.equal(step.value(),WAIT)
        assert.deepEqual(names(step.partial().certain),["E"])
        assert.deepEqual(names(step.partial().blockers),["K"])
        assert.equal(pull(reader,[],n+1).binding.kind,REPORT)
        assert.equal(visible(slot(edit(open,L.repair),-1).use),WAIT)
        for (const partValue of [held(k,U.OK,U.NUMBER),part(copy(array(1),"slice",0,held()))]) {
            const clean=copy(a,"concat",partValue)
            assert.equal(visible(project(clean,ORDERED).inspect({kind:REPORT}).value()),"<E>")
        }
        const more=copy(a,"concat",part(gap(f)))
        assert.equal(visible(project(more,ORDERED).inspect({kind:REPORT}).value()),"<E+F>")
    }
    return 2
}

// The only possible prefix widths are 0, 1 and 2. Failure also gives
// width 2. The subsequent fill consumes every indexed marker. A gap
// selection therefore has a finite independent expectation at each cut.
function sharedOffsets(repeated) {
    const [u,v,w]=(repeated ? [e,e,e] : [e,f,g]).map(gap)
    const [a,b,c]=(repeated ? [E,E,E] : [E,F,G]).map(empty)
    const worlds=[0,1,2,W].map(end=>{
        const head=O.call(arr(0,1),"slice",0,end)
        const joined=O.call(head,"concat",a,arr("X"),b,arr("X"),c)
        return O.edit(O.edit(joined,"growTo",4),"fill","X")
    })
    const head=copy(array(0,1),"slice",0,held())
    const joined=copy(head,"concat",part(u),part(array("X")),part(v),part(array("X")),part(w))
    const start=[edit(edit(joined,"growTo",4),"fill","X"),worlds,[]]

    // A clean gap at each outer edge keeps its own exclusion proof.
    // Grouping this sparse suffix as a fully occupied window loses it.
    const x=part(array("X"))
    const sparse=copy(head,"concat",x,part(u),x,part(v),x,part(w),x)
    const inserted=edit(edit(edit(sparse,"growTo",6),"fill","X"),"splice",2,0,"A")
    assert.equal(shape(copy(inserted,"slice",0,1),ORDERED).count,1)
    assert.deepEqual(exact(copy(inserted,"slice",0,7)),repeated ? ["E"] : ["E","F","G"])
    function step([value,models,path],...op) {
        const [apply,run]=op[0]==="slice" ? [copy,O.call] : [edit,O.edit]
        return [apply(value,...op),models.map(x=>run(x,...op)),[...path,op]]
    }
    const leaves=x=>x.tokens.length ? O.sources(O.query(x)) : []
    let checked=0
    function compare([value,models,path]) {
        const label=JSON.stringify(path)
        function agree(read) {
            const first=read(models[0])
            return models.every(x=>isDeepStrictEqual(read(x),first)) ? first : WAIT
        }
        const ordered=shape(value,ORDERED)
        assert.equal(ordered.count,agree(x=>O.loopLength(x)),label)
        assert.equal(ordered.first,agree(x=>gaps(x)[0] ?? Infinity),label)
        assert.equal(shape(value,COMPLETE).admission,agree(x=>!x.tokens.length),label)
        assert.deepEqual(exact(value),agree(leaves),label)
        assert.equal(shape(edit(value,L.repair)).length,agree(x=>O.repair(x).length),label)
        checked++
    }
    function cuts(sample) {
        compare(sample)
        const n=sample[1][0].length
        for (let i=0;i<=n;i++) for (let j=i;j<=n+1;j++) compare(step(sample,"slice",i,j))
    }
    for (const base of [start,step(start,"slice",2),step(start,"slice",1,4),step(start,"slice",0,3)]) {
        const n=base[1][0].length
        const edits=[["pop"],["shift"],["reverse"]]
        for (let i=0;i<n;i++) edits.push(["trimTo",i])
        for (let i=0;i<=n;i++) edits.push(["splice",i,0,"A"],["splice",i-n-1,0,"A","B"])
        for (const op of edits) {
            const one=step(base,...op)
            cuts(one)
            for (const more of [["reverse"],["pop"],["shift"],["splice",1,0,"T"]]) cuts(step(one,...more))
            if (op[0]==="splice") cuts(step(one,"splice",1,1,"T"))
        }
    }

    // Even when every source coalesces at a single gap, refinement of
    // the selected diagnostic must consume its full original interval.
    const tail=step(start,"slice",2)
    const [clipped]=step(step(tail,"pop"),"slice",0,1)
    assert.equal(project(clipped,ORDERED).inspect({kind:REPORT}).source.errorPosition,0)
    assert(project(clipped,COMPLETE).refused)
    const [replaced]=step(step(start,"splice",1,0,"A"),"splice",1,1,"T")
    const terminal=project(replaced,ORDERED).inspect({kind:REPORT})
    assert.equal(terminal.source.errorPosition,WAIT)
    assert.equal(visible(terminal.value()),repeated ? "<E>" : "<E+F+G>")
    assert.equal(visible(slot(edit(replaced,L.repair),-1).use),visible(terminal.value()))
    for (const op of [["shift"],["pop"],["trimTo",0]]) {
        const [value,models]=step(tail,...op)
        const capture=S.evidenceAt(value.frames[0],0,models[0].length)
        for (let i=0;i<=2;i++) {
            const ready=capture.residual ? S.refineSelection(capture,()=>({lo:2-i,hi:2-i})) : capture
            assert.deepEqual(names(ready.certain),leaves(models[i]))
            assert.equal(ready.blockers,undefined)
        }
    }
    return checked
}

// Selecting two adjacent gaps through a moving prefix always includes
// the middle diagnostic. A later prefix changes only the rank and position.
function windows() {
    const prefix=copy(array(0),"slice",0,held())
    const select=(second,last)=>edit(copy(copy(prefix,"concat",part(gap(e)),part(array("A")),
        part(gap(second)),part(array("B")),part(gap(g)),part(array("C"))),"slice",1,last),"fill","X")
    const a=select(f,3)
    const left=copy(array("L"),"slice",0,held(j))
    const shifted=copy(left,"concat",part(a))
    for (const [version,at] of [[a,0],[edit(a,"reverse"),1],[shifted,WAIT],[copy(shifted,"slice",0,3),WAIT]]) {
        const step=project(version,ORDERED).inspect({kind:REPORT})
        assert.equal(step.source.errorPosition,at)
        check(step.partial(),["F"],["E","F","G"],["K"])
        const saved=slot(edit(version,L.repair),-1).use
        assert.equal(saved.origins,f)
        assert.deepEqual(names(saved.blockers),["K"])
    }
    const reverse=copy(left,"concat",part(edit(a,"reverse")))
    const clipped=copy(reverse,"slice",0,3)
    check(project(clipped,ORDERED).inspect({kind:REPORT}).partial(),[],["E","F","G"],["J","K"])
    const split=edit(a,"splice",1,0,"T")
    for (const [current,index] of [[split,1],[edit(split,"reverse"),2]]) {
        const step=project(current,ORDERED).inspect({kind:REPORT})
        assert.equal(step.source.errorPosition,index-1)
        const captured=step.partial()
        check(captured,["F"],["E","F","G"],["K"])
        for (const i of [0,1]) {
            const settled=S.refineSelection(captured,()=>({lo:i,hi:i,blockers:undefined}))
            const expected=i===index-1 ? ["E","F"] : ["F","G"]
            check(settled,expected,expected,[])
        }
        assert.equal(shape(copy(current,"slice",index,index+1),COMPLETE).admission,true)
        const side=copy(current,"slice",index-1,index)
        assert.equal(shape(side,ORDERED).count,2)
        check(project(side,ORDERED).inspect({kind:REPORT}).partial(),[],
            index===1 ? ["E","F"] : ["F","G"],["K"])
    }
    const repeated=select(e,2)
    assert.deepEqual(list(repeated),["X","<E>"])
    assert.equal(visible(slot(edit(repeated,L.repair),-1).use),"<E>")
    const pair=copy(gap(e),"concat",part(array("X")),part(gap(f)))
    const whole=edit(edit(copy(prefix,"concat",part(pair)),"growTo",2),"fill","X")
    for (const single of [select(f,2),copy(whole,"slice",1,2)]) {
        const step=project(single,ORDERED).inspect({kind:REPORT})
        assert.equal(step.source.errorPosition,0)
        check(step.partial(),[],["E","F"],["K"])
    }
    const right=copy(whole,"slice",1)
    const front=project(right,ORDERED).inspect({kind:REPORT})
    assert.equal(front.source.errorPosition,0)
    assert.equal(front.partial().certain,f)
    // Rewriting the same length excludes the final gap. Restricting
    // again to the middle still selects one of E and F in every world.
    const resized=edit(whole,L.lengthWrite,2)
    for (const next of [copy(resized,"slice",1),copy(edit(resized,"reverse"),"slice",1,2),
        copy(edit(whole,"splice",1,0,"T"),"slice",1)]) {
        const step=project(next,ORDERED).inspect({kind:REPORT})
        assert.equal(shape(next,ORDERED).count,shape(next).length+1)
        assert.equal(shape(edit(next,L.repair)).length,shape(next).length+1)
        assert.equal(step.value(),WAIT)
    }
    const splitPair=edit(whole,"splice",1,1,"T")
    assert.equal(shape(splitPair,ORDERED).count,3)
    assert.equal(shape(edit(splitPair,L.repair)).length,3)
    assert.equal(project(splitPair,ORDERED).inspect({kind:REPORT}).value(),WAIT)
    const same=copy(gap(e),"concat",part(array("X")),part(gap(e)))
    const equal=edit(edit(copy(prefix,"concat",part(same)),"growTo",2),"fill","X")
    const once=edit(equal,"splice",1,1,"T")
    assert.equal(visible(project(once,ORDERED).inspect({kind:REPORT}).value()),"<E>")
    return 16
}

function deletion() {
    const base=copy(gap(e),"concat",part(array("A")),part(gap(f)))
    for (const K of [held(),0,2]) {
        const after=edit(edit(edit(base,"splice",0,K),"growTo",1),L.assignment,0,"X")
        const length=K.blockers ? WAIT : K===0 ? 2 : 1
        assert.equal(shape(after,ORDERED).count,length)
        assert.equal(shape(edit(after,L.repair)).length,length)
        if (!K.blockers) assert.deepEqual(list(after),K===0 ? ["X","<E+F>"] : ["X"])
    }
    const before=edit(array("A","B"),"splice",bad(e),0,"lost")
    const kept=edit(before,"splice",1,held())
    assert.equal(shape(kept,COMPLETE).admission,false)
    assert.equal(visible(project(kept,ORDERED).inspect({kind:REPORT}).value()),"<E>")
    assert.equal(visible(slot(edit(kept,L.repair),-1).use),"<E>")
    return 4
}

// Establishing all the cells does not determine which side of X holds F.
// Slices and length writes can discard one side. Scalar removal contracts
// both and a directional resize keeps both.
function fixedWidth() {
    for (const K of [held(),0,1]) {
        const head=copy(array(0),"slice",0,K)
        const a=edit(edit(copy(head,"concat",part(gap(f))),"growTo",1),L.assignment,0,"X")
        const b=edit(a,"push","T")
        for (const [version,at] of [[copy(a,"slice",1),1],[edit(a,L.lengthWrite,1),0],
            [edit(a,"splice",1,1,"Y"),0],[copy(a,"splice",1,1,"Y"),1],
            [copy(b,"slice",0,1),0],[copy(b,"slice",1),1]]) {
            const expected=K.blockers ? WAIT : shape(version).length+Number(at===K)
            assert.equal(shape(version,ORDERED).count,expected)
            assert.equal(shape(version,COMPLETE).admission,K.blockers ? WAIT : at!==K)
            assert.equal(shape(edit(version,L.repair)).length,expected)
        }
        for (const version of [copy(edit(b,"reverse"),"slice",1),edit(a,"pop"),edit(a,"shift"),
            edit(a,"growTo",2),edit(a,"trimTo",0),edit(a,"splice",0,0,"Y"),copy(a,"flat",1)]) {
            assert.equal(shape(version,ORDERED).count,shape(version).length+1)
            const step=project(version,ORDERED).inspect({kind:REPORT})
            assert.equal(visible(step.value()),"<F>")
            if (!shape(version).length) assert.equal(step.source.errorPosition,0)
        }
        const damaged=edit(a,L.lengthWrite,bad(g))
        assert.deepEqual(list(damaged),["<G>","<F>"])
        for (const pending of [edit(a,"splice",0,held(j)),copy(a,"slice",0,held(j))]) {
            const known=edit(edit(pending,"growTo",1),L.assignment,0,"Q")
            assert.equal(shape(known,ORDERED).count,WAIT)
            assert.equal(shape(edit(known,L.repair)).length,WAIT)
        }
        const movable=edit(a,"splice",held(j),0,"Y")
        const again=edit(movable,"splice",held(p),0,"Z")
        for (const version of [movable,again]) {
            assert.equal(shape(version,COMPLETE).admission,false)
            assert.equal(project(version,ORDERED).inspect({kind:REPORT}).partial().certain,f)
        }
    }
    return 3
}

// Each possible omission pays for the one payload repair may add.
// Stacking independent starts never creates an indexed marker.
function insertions() {
    const start=edit(array("A"),"splice",held(),0,"X")
    const second=edit(start,"splice",held(j),0,"Y")
    for (const op of ["push","unshift"]) {
        const extended=edit(second,op,"T")
        assert.equal(visible(slot(extended,op==="push" ? -1 : 0).use),"T")
        const stored=edit(extended,L.repair)
        assert.equal(shape(stored,COMPLETE).admission,true)
        assert.equal(shape(stored).hi,4)
    }
    const value=edit(second,L.repair)
    assert.equal(shape(value,COMPLETE).admission,true)
    assert.equal(shape(value).lo,2)
    assert.equal(shape(value).hi,3)
    for (const K of [0,bad(e)]) for (const J of [1,bad(f)]) {
        const a=edit(edit(array("A"),"splice",K,0,"X"),"splice",J,0,"Y")
        const r=edit(a,L.repair)
        assert.equal(shape(r).length,K===0 || J===1 ? 3 : 2)
        assert.deepEqual(list(r),list(a))
    }
    return 4
}

// One remaining slot. A shorter input stores E. A full input retains
// its support and needs a logical item beyond the native length limit.
function capacity() {
    const n=2**32-1
    const base=node(R.span(n-1,U.payload("X")),S.loss(undefined,n-1,e,0,0))
    for (const K of [held(),...settled]) {
        const joined=copy(base,"concat",part(copy(array("A"),"slice",0,K)))
        const fixed=edit(joined,L.repair)
        const result=shape(fixed,ORDERED)
        assert.equal(result.length,n)
        assert.equal(result.count,K.blockers ? WAIT : n+Number(K!==0))
        assert.equal(result.admission,K.blockers ? WAIT : K===0)
        assert.equal(bound(fixed).has,true)
        assert.equal(visible(slot(fixed,0).use),"X")
        assert.equal(visible(slot(fixed,-1).use),K.blockers ? WAIT : K===0 ? "<E>" : K===1 ? "A" : "<G>")
        const failed=edit(fixed,L.lengthWrite,bad(f))
        assert.equal(visible(slot(failed,0).use),"<F>")
        assert.equal(shape(failed,ORDERED).count,result.count)
        for (const [method,args] of [["pop",[]],["shift",[]],["trimTo",[n-1]],[L.lengthWrite,[n-1]]]) {
            const smaller=edit(fixed,method,...args)
            assert.equal(shape(smaller).length,n-1)
            assert.equal(visible(slot(smaller,0).use),"X")
            const width=K.blockers ? WAIT : n-1+Number(K!==0)
            assert.equal(shape(smaller,ORDERED).count,width)
            const retry=edit(smaller,L.repair)
            assert.equal(shape(retry).length,width)
            if (!K.blockers && K!==0) assert.equal(visible(slot(retry,-1).use),"<E>")
        }
        const tail=project(fixed,ORDERED).inspect({kind:REPORT})
        if (K.blockers || K===0) assert.equal(tail,undefined)
        else {
            assert.equal(tail.rank,n)
            assert.equal(visible(tail.value()),"<E>")
        }
    }
    return settled.length+1
}

function keep() {
    const tail={owner:true},left=source(24,{selector:true}),right=source(25,{selector:true})
    const a=select(held(left),held(right),tail)
    const cursor=project(a,ORDERED)
    const report=pull(cursor,[],4)
    const partial=report.partial()
    const refs={tail:new WeakRef(tail),array:new WeakRef(a),cursor:new WeakRef(cursor),
        left:new WeakRef(left.source),right:new WeakRef(right.source)}
    return {partial,refs}
}
async function lifetime() {
    const state=keep()
    const before=await survivors(state.refs)
    assert.deepEqual(before,{tail:0,array:0,cursor:0,left:1,right:1})
    state.partial=narrow(state.partial,1,2,source(25,state.refs.right.deref()))
    const during=await survivors(state.refs)
    assert.deepEqual(during,{tail:0,array:0,cursor:0,left:0,right:1})
    state.partial=narrow(state.partial,1,1,undefined)
    const after=await survivors(state.refs)
    assert.deepEqual(after,{tail:0,array:0,cursor:0,left:0,right:0})
    assert.deepEqual(names(state.partial.certain),["E","F"])
    return {before,during,after}
}

console.log(JSON.stringify({ordered:ordered(),combined:combined(),payload:payload(),dependent:dependent(),
    regions:regions(),recut:recut(),incoming:incoming(),windows:windows(),deletion:deletion(),
    offsets:[false,true].map(sharedOffsets),
    fixedWidth:fixedWidth(),insertions:insertions(),capacity:capacity(),gc:await lifetime()}))
