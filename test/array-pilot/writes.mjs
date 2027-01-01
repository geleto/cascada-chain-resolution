// D30. Direct effects and live obligations are different counters.
// The command supplies its validation cause separately from the path key.
import assert from "node:assert/strict"
import {methods} from "../reference/array-worlds/index.mjs"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"
let work
const reset=()=>work={decisions:0,reads:0,joins:0,spans:0,links:0,assignments:0,causes:0}
reset()
globalThis.boundedWork=field=>{work[field]++}
const tick=(s,key)=>[s,s+"\n    globalThis.boundedWork('"+key+"')"]
const receipt=instrumentRuntime([
    ["array/rope.js",[
        tick("function span(length, placement) {","spans"),
        tick("function join(a, b) {","joins"),
        ["else result = measure.run(part.placement, part.length,offset)",
            "else {globalThis.boundedWork('reads'); result = measure.run(part.placement, part.length,offset)}"]
    ]],
    ["array/facts.js",[tick("function choice(a,b,selector) {","decisions")]],
    ["array/edit.js",[tick("function assign(tree,key,value,remove,signed) {","assignments")]],
    ["array/evidence.js",[tick("function branch(bit, left, right) {","links"),
        tick("function contribution(id, source) {","causes")]]
])
const F=await import("../../src/array/facts.js")
const R=await import("../../src/array/rope.js")
const E=await import("../../src/array/evaluate.js")
const S=await import("../../src/array/scatter.js")
const L=await import("../../src/array/lower.js")
const D=await import("../../src/array/describe.js")
const {project}=await import("../../src/array/traversal.js")
const { LIMIT:M }=await import("../../src/array/coordinates.js")
const {bad,held,e,k,p,f,g,array,apply,copy,edit,node,shape,slot,part,exact,read,source,WAIT,
    ORDERED,HOLE,policies,COMPLETE,contents,bound,cell,list,pull,exported,names}=await import("./fixture.mjs")
receipt("bounded writes")
const sparse=n=>node(R.span(n,HOLE))
const write=(v,i,x=9,miss=g)=>apply(v,L.assignment,[i,x],{miss})
const repair=v=>edit(v,L.repair)
const slices=(v,view)=>shape(v,view).count

function namesAndResize() {
    const base=array(1,HOLE,3)
    const open=copy(array(1),"concat",held())
    const keys=["length",...methods,"then","prefix","constructor","01",-1,M]
    for (const key of keys) {
        const denial=write(base,key,held())
        assert.equal(denial.write.changed,true)
        assert.deepEqual(contents(denial.next,true),contents(base,true))
        assert.deepEqual(exact(denial.next),["G"])
        assert.equal(shape(denial.next,COMPLETE).count,4)
        assert.equal(read(edit(denial.next,"push",7),3),7)
        assert.deepEqual(exact(repair(denial.next)),[])
        const rejected=write(open,key,held()).next
        assert.equal(bound(rejected).has,true)
        assert.equal(read(rejected,0),1)
        assert.deepEqual(exact(write(sparse(M),key).next),["G"])
        for (const a of [base,open,array(),sparse(M)]) {
            const del=apply(a,L.deletion,[key],{miss:g})
            if (key!=="length" && !methods.includes(key)) {
                assert.equal(del.next,a)
                continue
            }
            assert.equal(del.write.changed,true)
            assert.equal(bound(del.next).has,true)
            assert.equal(shape(del.next).length,shape(a).length)
            assert.equal(read(del.next,0),read(a,0))
            if (a===open) continue
            assert.deepEqual(exact(del.next),["G"])
            assert.equal(shape(del.next,COMPLETE).admission,true)
            assert.deepEqual(exact(repair(del.next)),[])
            if (a===base) {
                assert.deepEqual(contents(del.next,true),contents(a,true))
                assert.equal(read(edit(del.next,"push",7),3),7)
                assert.deepEqual(exact(copy(del.next,"slice")),[])
            }
        }
    }
    for (const a of [array(),sparse(2)]) {
        const del=apply(a,L.deletion,[held()],{miss:g})
        assert.equal(del.write.changed,WAIT)
        assert.equal(bound(del.next).has,WAIT)
        assert.equal(shape(del.next,COMPLETE).admission,true)
        assert.equal(shape(del.next,ORDERED).count,WAIT)
        assert.equal(read(edit(del.next,"push",7),-1),7)
        assert.deepEqual(exact(repair(del.next)),[])
        const integer=F.expected(held(),F.NUMBER)
        assert.equal(apply(a,L.deletion,[integer]).next,a)
    }
    assert.equal(read(write(base,"1",2).next,1),2)
    const rejected=write(base,"length").next
    const retry=apply(rejected,"resize",[3])
    assert.equal(retry.write.changed,true)
    assert.equal(retry.direct,retry.next)
    assert.deepEqual(exact(retry.next),["G"])
    assert.deepEqual(exported(edit(retry.next,"resize",0)),[])
    const failed=apply(base,"resize",[bad(e)])
    assert.deepEqual(exact(failed.direct),["E"])
    assert.equal(shape(failed.next,COMPLETE).admission,false)
    const veto=apply(base,"resize",[F.expected(bad(e),F.NUMBER)])
    assert.deepEqual(exact(veto.direct),["E"])
    assert.deepEqual(contents(veto.next,true),contents(base,true))
    assert.equal(shape(veto.next,COMPLETE).admission,true)
    assert.equal(shape(write(sparse(M),held()).next,ORDERED).count,WAIT)
    return keys.length
}

function controls() {
    // When just the last slot is optional, a miss supplies one rejection
    // and a hit supplies that slot. A structural copy and a repair both
    // remove the rejection. Neither can inherit the old loop count.
    for (const n of [0,1]) for (const end of [held(k,F.OK),0,1]) {
        const part=copy(array("x"),"slice",0,end)
        const a=n ? copy(array("A"),"concat",{present:true,array:part}) : part
        const hit=write(a,n).next
        for (const view of Object.values(policies)) {
            assert.equal(slices(hit,view),n+1)
            for (const cleared of [copy(hit,"slice"),repair(hit),copy(hit,"toReversed")])
                assert.equal(slices(cleared,view),end.blockers ? WAIT : n+end)
        }
    }
    const filled=edit(array("A","B"),L.assignment,held(),9)
    const old=edit(array("A","B"),L.deletion,held())
    for (const x of [old,filled]) {
        assert.equal(read(x,2),undefined)
        assert.equal(read(x,100),undefined)
        assert.equal(shape(x).length,2)
        const changed=edit(edit(x,L.assignment,0,7),"push","T")
        assert.equal(read(changed,0),7)
        assert.equal(read(changed,-1),"T")
        assert.deepEqual(exported(copy(changed,"slice",0,1)),[7])
        assert.deepEqual(exported(copy(changed,"slice",-1)),["T"])
        assert.equal(exported(changed),WAIT)
    }
    for (const [key,b,rejection] of [
        [0,"B"],[1,9],[2,"B","<G>"],[100,"B","<G>"],[bad(e),"<E>","<E>"],
        [F.expected(bad(e),F.NUMBER),"B","<E>"],[F.expected(bad(e),F.NUMBER,cell(0)),"B"]
    ]) {
        const a=write(array("A","B"),key).next
        const next=edit(write(a,0,7).next,"push","T")
        for (const view of Object.values(policies)) {
            const values=[7,b,"T"]
            assert.deepEqual(contents(next),values)
            assert.deepEqual(list(next,view),rejection?[...values,rejection]:values)
            assert.deepEqual(list(repair(next),view),values)
        }
    }
    const empty=write(array(),held()).next
    const report=pull(project(empty,ORDERED))
    assert.equal(report.rank,0)
    assert.equal(report.loop.last,true)
    assert.equal(report.value(),WAIT)
    assert.equal(bound(empty).has,true)
    assert.equal(slices(empty,ORDERED),1)
    assert.equal(slices(repair(empty),ORDERED),0)
    assert.equal(slices(edit(empty,"push",5),ORDERED),2)
    assert.equal(read(write(array("A"),1,9).next,1),undefined)
    for (const base of [array(),sparse(2),array(1,HOLE)]) {
        for (const key of [bad(e),F.expected(bad(e),F.STRING),true]) {
            const {write,next}=apply(base,L.deletion,[key],{segment:e})
            assert.equal(write.changed,true)
            assert.equal(bound(next).has,true)
            assert.equal(shape(next,COMPLETE).admission,true)
            assert.deepEqual(exact(next),["E"])
            assert.equal(shape(next,ORDERED).count,shape(base).length+1)
            assert.equal(read(edit(next,"push",7),-1),7)
            assert.deepEqual(exact(edit(next,"fill",1)),["E"])
            assert.deepEqual(exact(repair(edit(next,"fill",1))),[])
        }
    }
    for (const base of [array(),sparse(2)])
        assert.equal(edit(base,L.deletion,F.expected(bad(e),F.NUMBER)),base)
    for (const [partInput,remaining] of [[held(),WAIT],[part(sparse(M)),false],[part(sparse(M-1)),true]]) {
        const base=copy(array(),"concat",partInput)
        const damaged=write(base,bad(e)).next
        assert.equal(bound(damaged).has,true)
        assert.equal(bound(edit(damaged,"fill",0)).has,remaining)
        assert.equal(bound(edit(edit(base,"setAt",bad(e),1),"fill",0)).has,true)
    }
    const simultaneous=write(array("A",bad(f)),held(),bad(g)).next
    assert.equal(bound(simultaneous).has,true)
    assert.equal(exact(simultaneous),WAIT)
    const selected=write(array("A",held(p)),bad(e),held(k)).next
    assert.equal(bound(selected).has,true)
    assert.equal(slot(selected,1).use.blockers,p)
    assert.equal(slot(selected,1).use.origins,e)
    const clean=edit(filled,"fill",0)
    assert.equal(exact(clean),WAIT)
    assert.deepEqual(exact(copy(clean,"slice")),[])
    assert.deepEqual(exported(repair(clean)),[0,0])
    // D26 and rejected attempts can owe the same diagnostic at the
    // same terminal rank. Repair stores only the unplaced loss.
    for (const cause of [e,f]) for (const i of [0,2]) {
        const base=node(R.span(2,cell(7)),S.loss(undefined,2,e,i,i))
        const x=write(base,2,4,cause).next
        const y=repair(x)
        assert.equal(slices(x,ORDERED),3)
        assert.equal(shape(x,COMPLETE).admission,false)
        assert.equal(read(y,2),"<E>")
        assert.equal(read(y,0),7)
        assert.equal(shape(y,COMPLETE).admission,true)
        assert.deepEqual(exact(y),["E"])
        assert.deepEqual(exact(x),cause===e ? ["E"] : ["E","F"])
        assert.deepEqual(exact(copy(x,"slice")),["E"])
    }
    const reject=write(array(1),1).next
    const retry=write(edit(reject,"resize",3),1,7).next
    assert.equal(read(retry,1),7)
    assert.deepEqual(exact(retry),["G"])
    assert.deepEqual(exact(edit(retry,"resize",0)),[])
    assert.deepEqual(exact(edit(retry,"trimTo",0)),["G"])
    for (const i of [-3,-1,0,2]) {
        const miss=i< -2 || i>=2
        const a=write(array(HOLE,2),3).next
        const selected=apply(a,"setAt",[i,10],{miss:e})
        const copied=apply(a,"with",[i,10],{miss:e}).direct
        if (miss) assert.deepEqual(exact(selected.direct),["E"])
        assert.equal(slot(copied,0).cell.present,true)
        assert.deepEqual(exact(selected.next),miss ? ["E","G"] : ["G"])
        assert.deepEqual(exact(copied),miss ? ["E"] : [])
        assert.equal(read(selected.next,0),miss ? undefined : i===0 ? 10 : undefined)
    }
    const oldHole=F.flag(HOLE,bad(f))
    const flagged=write(array(oldHole,"B"),bad(e)).next
    assert.equal(slot(flagged,0).cell.present,true)
    assert.equal(slot(flagged,0).cell.ownFailure,undefined)
    assert.equal(read(repair(flagged),0),"<E+F>")
    assert.equal(slot(edit(flagged,L.deletion,0),0).cell.present,false)
    const markers=copy(flagged,"flat",1)
    assert.equal(shape(markers,COMPLETE).admission,false)
    assert.equal(shape(copy(flagged,"flat",0),COMPLETE).admission,true)
    assert.equal(shape(repair(flagged),COMPLETE).admission,true)
    return {keys:7,policies:3,combined:4}
}

function spans(v) {
    const out=[]
    const q={kind:D.RANGE,from:0,to:M}
    const work=E.counters()
    const {blockers}=E.ask(v,q,E.scan,work,(i,span)=>out.push([i,span.length]))
    return {out,blockers,visits:work.slots}
}

function sparseWork(n) {
    const a=sparse(n)
    reset()
    const x=write(a,bad(e)).next
    const failed={...work}
    assert.deepEqual(spans(x).out,[[0,n]])
    assert.equal(slices(x,ORDERED),n+Number(n<M))
    assert.equal(slot(x,-1).cell.present,true)
    assert.equal(slot(x,-1).cell,slot(x,0).cell)
    const heldKey=write(a,held()).next
    const pending=spans(heldKey)
    assert.deepEqual(pending.out,[])
    assert.equal(pending.blockers,k)
    assert.equal(read(heldKey,M),undefined)
    const signed=edit(a,"setAt",bad(e),9)
    assert.equal(slices(signed,ORDERED),n+1)
    assert.equal(slices(repair(signed),ORDERED),n)
    const y=edit(x,"copyWithin",1,0,n-1)
    const narrow=edit(y,"resize",2)
    const changed=edit(narrow,"push",8)
    assert.equal(read(changed,-1),8)
    assert.equal(read(copy(changed,"toReversed"),1),"<E>")
    assert.equal(read(copy(changed,"slice",0,1),0),"<E>")
    const z=copy(array(1),"concat",held(),part(array(2)))
    const partial=spans(z)
    // Fixed header, a guaranteed position, then the possibly absent band.
    assert.deepEqual(partial,{out:[[0,1]],blockers:k,visits:3})
    return {n,failed,all:work}
}

function history(n,mode) {
    const initial=array(1,2,3)
    let a=initial,old
    reset()
    for (let i=0;i<n;i++) {
        const key=source(100+i,i)
        if (mode==="failed") a=write(a,bad(key),held()).next
        if (mode==="held") a=write(a,held(key),i).next
        if (mode==="superseded") {
            const before=write(a,held(key),i).next
            a=repair(edit(before,"fill",1))
        }
        if (mode==="miss") a=write(a,100,held(),key).next
        if (mode==="skip") a=write(a,F.expected(bad(key),F.NUMBER),held()).next
        if (i===n/2-1) old=a
    }
    const issue=work
    reset()
    const first=bound(old),last=bound(a)
    const reads={...work}
    const heldKey=mode==="held", clean=mode==="superseded"
    const count=heldKey ? WAIT : clean ? 3 : 4
    assert.equal(slices(a,ORDERED),count)
    assert.equal(shape(a,COMPLETE).admission,true)
    if (heldKey) {
        assert.equal(first.has,WAIT)
        assert.equal(names(last.refs.blockers).length,n)
        assert.equal(names(a.frames[0].rejection.blockers).length,n)
        assert.equal(F.compare(slot(a,0).cell,cell(0)),WAIT)
    } else if (clean) {
        assert.equal(last.has,false)
        assert.deepEqual(contents(a),[1,1,1])
    } else {
        assert.equal(first.exact.size,n/2)
        assert.equal(last.exact.size,n)
        assert.equal(bound(repair(a)).has,mode==="failed")
    }
    const moved=edit(edit(a,"copyWithin",1,0,2),"reverse")
    const truncated=edit(edit(moved,"resize",2),"push",7)
    assert.equal(read(truncated,-1),7)
    assert.equal(shape(truncated).length,3)
    assert.equal(bound(repair(edit(truncated,"fill",3))).has,false)
    const live=spans(a).out.length
    if (mode==="failed") assert.equal(live,1)
    assert.equal(issue.assignments,mode==="skip" ? 0 : n)
    return {n,mode,issue,reads,live,causes:last.exact?.size ?? 0,selectors:names(last.refs?.blockers).length}
}

function discarded(n) {
    const keys=[],values=[]
    let a=array(1,2),old
    for (let i=0;i<n;i++) {
        const key=source(i+100,{i}),value={i}
        if (i%500===0) {
            keys.push(new WeakRef(key.source))
            values.push(new WeakRef(value))
        }
        a=write(a,held(key),value).next
        if (i===n/2-1) old=a
        a=edit(a,"fill",0)
    }
    const failure=write(array(1),bad(f),{values}).next
    const clean=repair(a)
    const tail=copy(edit(a,"push","T"),"slice",-1)
    return {keys,values,old,a,clean,tail,failure}
}
async function lifetime() {
    const saved=discarded(10000)
    const refs={keys:saved.keys,payloads:saved.values}
    const issued=await survivors(refs)
    assert.deepEqual(issued,{keys:20,payloads:0})
    saved.a=undefined
    const dropped=await survivors(refs)
    assert.deepEqual(dropped,{keys:10,payloads:0})
    saved.old=undefined
    const after=await survivors(refs)
    assert.deepEqual(after,{keys:0,payloads:0})
    assert.deepEqual(exported(saved.tail),["T"])
    assert.deepEqual(exported(saved.clean),[0,0])
    assert.deepEqual(exact(saved.failure),["F"])
    return {issued,dropped,after}
}

const sizes=[5000,10000], modes=["held","failed","miss","skip","superseded"]
const keys=namesAndResize(),small=controls()
const boundaries=[1e3,1e6,1e9,M-1,M].map(sparseWork)
const histories=sizes.flatMap(n=>modes.map(key=>history(n,key)))
for (const i of modes.keys()) for (const metric of ["reads","joins","links","spans"]) {
    assert(histories[i+5].issue[metric]<=histories[i].issue[metric]*2.5+10)
}
console.log(JSON.stringify({keys,small,boundaries,histories,gc:await lifetime()}))
