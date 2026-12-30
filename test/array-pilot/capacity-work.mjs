// D12. Advancing a proof, committing a replacement and looking up a
// previously selected value are distinct checkpoints, even for a Rope.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"
import * as R from "../../src/array/rope.js"
import * as S from "../../src/array/scatter.js"
import * as L from "../../src/array/lower.js"
import * as E from "../../src/array/evaluate.js"
import { LENGTH,STATUS } from "../../src/array/transfer.js"
import { COMPARE } from "../../src/array/sort.js"
import { LIMIT as M } from "../../src/array/coordinates.js"
import { bad,held,e,k,p,f,g,array,apply,copy,edit,node,shape,slot,part,exact,read,
    ORDERED,HOLE,policies,PREFIX,COMPLETE,contents } from "./fixture.mjs"

let work
const reset=()=>work={local:0,discovery:0,join:0,edges:0,remove:0,closed:0,checks:0,hops:0}
reset()
const tick=(s,x)=>[s,s+"\n    globalThis.capacityWork('"+x+"')"]
globalThis.capacityWork=x=>{work[x]++}
const receipt=instrumentRuntime([["array/capacity.js",[
    tick("function producer() {","local"),
    tick("function status(ticket) {","checks"),
    tick("seen.add(y)","discovery"),
    tick("g.needs.add(source)","edges"),
    tick("source.users.delete(g)","remove"),
    tick("user.needs.delete(g)","remove"),
    tick("g.state=outcome","closed"),
    tick("b.parent=g","join"),
    ["while (group.parent) group=group.parent",
        "while (group.parent) {group=group.parent;globalThis.capacityWork('hops')}"]
]]])
const C=await import("../../src/array/capacity.js")
receipt("D12")

const sparse=n=>node(R.span(n,HOLE))
const ctx={capacity:f}
const join=(base,...inputs)=>C.adopt(apply(base,"concat",inputs,ctx).direct)
const length=v=>shape(v).length
const receiver=(v,op,...inputs)=>C.receiver(apply(v,op,inputs,ctx).next,v)
const resetOwner=v=>C.receiver(edit(v,L.lengthWrite,0),v,true)
const resolved=t=>C.status(t).state
const slices=(v,view)=>[
    copy(v,"slice",-1),
    E.read(E.snapshot(copy(v,"slice",-1),view)).value,
    copy(v,"slice",0,0)
]

function boundary() {
    const full=sparse(M)
    const trial=(...inputs)=>apply(full,"splice",inputs,ctx)
    const unchanged=trial(held(),0)
    assert.equal(unchanged.write.flags,LENGTH)
    assert.deepEqual(contents(unchanged.direct),[])
    assert.equal(length(unchanged.next),M)
    for (const n of [M-1,M]) for (const allowance of [0,1]) {
        const first=edit(sparse(n),L.assignment,0,7)
        const scope={remaining:allowance,blockers:k,mayEmitMissingOutput:false}
        const open=C.adopt(apply(first,L.open,[],scope).next)
        const shapeNow=shape(open,COMPLETE)
        assert.equal(read(open,0),7)
        assert.equal(shapeNow.admission,true)
        assert.equal(shapeNow.hi,n+allowance)
        assert.equal(!!open.producer,n+allowance>M)
        for (let count=0;count<=allowance;count++) {
            const step=count ? receiver(first,"push",9) : first
            if (n+count>M) {
                assert.deepEqual(exact(step),["F"])
                assert.equal(length(edit(step,L.repair)),M)
            } else assert.equal(length(step),n+count)
        }
    }
    const unknown=trial(held(),0,9)
    assert(unknown.next.local)
    assert(unknown.direct.root.blockers)
    const failed=trial(bad(e),0,9)
    assert.equal(length(failed.next),M)
    assert.deepEqual(exact(failed.next),["E"])
    assert.deepEqual(exact(failed.direct),["E"])
    assert.equal(shape(failed.next,ORDERED).count,M+1)
    assert(!apply(failed.next,L.repair).write.changed)
    const fits=trial(M-1,1,9)
    assert.equal(length(fits.next),M)
    assert.equal(read(fits.next,-1),9)
    const overflow=trial(M-1,bad(e),9)
    assert.equal(overflow.write.flags,STATUS)
    assert.deepEqual(exact(overflow.direct),["E","F"])
    assert.equal(overflow.next.root,overflow.direct.root)
    assert.equal(overflow.next.baseline,full)
    assert.deepEqual(exact(apply(full,"toSpliced",[M-1,bad(e),9],ctx).direct),["E","F"])
    assert.deepEqual(exact(trial(0,0,bad(g)).direct),["F"])
    assert.deepEqual(exact(join(full,bad(g))),["F"])
    const trailing=join(full,part(node(R.span(0),S.loss(undefined,0,e))))
    assert.equal(length(trailing),M)
    assert.equal(shape(trailing,PREFIX).count,M+1)
    assert(!apply(trailing,L.repair).write.changed)
    const shortened=edit(trailing,"pop")
    const restored=receiver(shortened,L.repair)
    assert.equal(length(restored),M)
    assert.equal(read(restored,-1),"<E>")
    // The conversion produces a positioned missing part at the full
    // boundary. An unplaced report there has no hypothetical index.
    assert.equal(shape(restored,COMPLETE).admission,true)
    assert.deepEqual(exact(receiver(full,L.missing,bad(g))),["F"])
    assert.deepEqual(exact(receiver(full,L.lengthWrite,bad(e))),["E"])
    assert.equal(read(full,M),undefined)
    assert.equal(read(full,-M-1),undefined)
    assert.equal(slot(full,-M).cell.present,false)
    return {limit:M,orders:[M,M+1],firstLoss:shape(failed.next,PREFIX).count}
}

function twoSlots() {
    let calls=0,routes=0
    for (const view of Object.values(policies)) for (const n of [M-2,M-1,M]) {
        for (const width of [0,1,2]) for (const late of [true,false]) {
            routes++
            const input=late ? held() : part(sparse(n))
            const r=join(array(),input,part(array(10,2)))
            const t=width ? copy(r,"slice",-width) : copy(r,"slice",0,0)
            const failed=!late && n>M-2
            if (!failed) {
                assert.equal(length(t),width)
                assert.equal(t.producer,r.producer)
            }
            const a=join(array(0),part(t),part(array(9)))
            const root=array(0,part(t),9)
            const expand=d=>C.adopt(apply(root,"flat",[d],ctx).direct)
            const deep=expand(1),retained=expand(0)
            assert.equal(length(retained),3)
            assert(!retained.producer)
            assert.equal(slot(retained,1).cell.array,t)
            assert.equal(shape(deep,COMPLETE).admission,!failed)
            assert.equal(length(a),failed ? 3 : 2+width)
            assert.equal(length(deep),length(a))
            const cut=copy(a,"slice",2,3)
            const copies=slices(r,view)
            const detached=r.root ? array() : resetOwner(r)
            const dependents=[a,deep,cut,t,join(t,part(array(9))),...copies]
            if (width===2) {
                const item=failed ? 9 : 2
                assert.equal(read(cut,0),item)
                const b=receiver(cut,"push",5)
                const action=apply(b,"sort",[7],{host:{blockers:p}})
                assert.equal(action.action.kind,COMPARE)
                // This is a single host outcome supplied to the pilot.
                const host=item===9 ? {failure:bad(g)} : {order:[0,1]}
                calls++
                const sorted=apply(b,"sort",[7],{host}).next
                if (item===9) assert.deepEqual(exact(sorted),["G"])
                else {
                    assert.deepEqual(contents(sorted),[2,5])
                    dependents.push(b,sorted)
                }
                const y=join(sparse(M-1),part(t))
                if (failed) assert.equal(length(y),M)
                else assert.deepEqual(exact(y),["F"])
                assert(!y.producer)
            }
            if (!late) continue
            const earlier=read(copies[0],0)
            const issued=join(array(),part(sparse(n)),part(array(10,2)))
            C.prove(r.producer,issued.root)
            assert.equal(earlier,2)
            assert.equal(length(detached),0)
            for (const value of dependents) {
                const current=C.current(value)
                assert.equal(current.root,issued.root)
                assert(!current.producer)
                if (current.root) assert(!current.baseline)
            }
            const child=C.current(slot(retained,1).cell.array)
            assert.equal(child.root,issued.root)
            assert.equal(length(retained),3)
            const fresh=join(array(0),part(child),part(array(9)))
            if (n>M-2) assert.deepEqual(contents(fresh),[0,"<F>",9])
            else assert.equal(length(fresh),2+width)
        }
    }
    assert.equal(calls,18)
    return {routes,calls}
}

function forks(n,fail,release) {
    reset()
    const outside=C.producer(),a=C.producer(),b=C.producer()
    C.depend(a,b)
    C.depend(b,outside)
    C.depend(b,a,true)
    assert.equal(C.status(a),C.status(b))
    const uses=[]
    for (let i=0;i<n;i++) {
        const item=C.producer()
        C.depend(item,i%2 ? a : b)
        C.depend(item,a) // sharing within a demand
        uses.push(C.retain(item))
        C.prove(item)
    }
    C.prove(a)
    C.prove(b)
    assert.equal(resolved(a),C.OPEN)
    assert.equal(C.status(a).users.size,n)
    assert.equal(C.status(a).needs.size,1)
    const reason=fail && bad(f)
    if (!release) {
        C.prove(outside,reason)
        assert.equal(resolved(a),fail ? C.FAILED : C.FIT)
    }
    for (const drop of uses.reverse()) drop()
    if (release) assert.equal(resolved(outside),C.RELEASED)
    assert.equal(work.join,1)
    assert.equal(work.closed,n+2)
    assert.equal(work.remove,n+1)
    assert(work.discovery<5)
    return {n,fail,release,...work}
}

function histories(n) {
    reset()
    const t=C.producer()
    const keep=C.retain(t)
    let previous=t
    for (let i=0;i<n;i++) {
        const next=C.producer()
        C.depend(next,previous)
        previous=next
    }
    // Attach many short live forks to the same unresolved long history.
    // Each delivered choice is new. A search through the long history
    // per choice would be quadratic without sharing a single query.
    const forks=[]
    for (let i=0;i<n;i++) {
        const middle=C.producer(), tip=C.producer()
        C.depend(tip,middle)
        const drop=C.retain(tip)
        C.depend(middle,previous,true)
        forks.push(drop)
    }
    assert(work.discovery<=n*3)
    C.depend(t,previous,true)
    assert.equal(C.status(t).size,n+1)
    assert.equal(C.status(t).users.size,n)
    for (const drop of forks) drop()
    keep()
    assert.equal(resolved(t),C.RELEASED)
    assert.equal(work.closed,2*n+1)
    return {n,...work}
}

function lifetime() {
    const old={},discard={},footer={},captured={}
    const original=join(array(old),held(),part(array(10,footer)))
    const t=copy(original,"slice",-2)
    const b=copy(join(array(0),part(t),part(array(discard))),"slice",2,3)
    const a=join(array(captured),held())
    const growth=receiver(a,"push",7)
    const changed=receiver(growth,L.assignment,0,8)
    const reset=resetOwner(growth)
    assert.equal(read(changed,0),8)
    assert.equal(length(reset),0)
    const keep=C.retain(changed.producer)
    const drop=C.retain(b.producer)
    assert.equal(read(b,0),footer)
    assert.equal(b.producer,original.producer)
    assert(!b.recovery)
    return {changed,keep,drop,b,reset,refs:{
        before:new WeakRef(old),extra:new WeakRef(discard),footer:new WeakRef(footer),
        baseline:new WeakRef(captured),ticket:new WeakRef(growth.producer)
    }}
}

async function gc() {
    const state=lifetime()
    const held=await survivors(state.refs)
    assert.deepEqual(held,{before:0,extra:0,footer:1,baseline:1,ticket:1})
    C.prove(state.changed.producer,bad(f))
    state.changed=C.current(state.changed)
    assert.equal(read(state.changed.baseline,0),state.refs.baseline.deref())
    assert.equal(length(state.reset),0)
    state.keep()
    state.keep=undefined
    const failed=await survivors(state.refs)
    assert.equal(failed.baseline,1)
    assert.equal(read(state.b,0),state.refs.footer.deref())
    state.changed=state.b=undefined
    state.drop()
    const last=await survivors(state.refs)
    assert.equal(last.footer+last.baseline+last.ticket,0)
    return {held,failed,last}
}

function proofs() {
    reset()
    const t=join(array("A"),held())
    const selection=copy(t,"slice",0,1)
    for (let i=0;i<10000;i++) {
        const cut=copy(t,"slice",0,1)
        assert.equal(cut.producer,t.producer)
        assert.equal(read(cut,0),"A")
        C.depend(t.producer,cut.producer,true)
    }
    assert.equal(work.local,1)
    assert.equal(work.discovery,0)
    const before=C.status(t.producer)
    C.prove(t.producer)
    assert.equal(before.state,C.FIT)
    assert.equal(C.current(selection).producer,undefined)
    const byCount={...work}
    for (const first of [0,1]) {
        const x=join(array(0),held()),y=join(array(1),held(p))
        const a=copy(x,"slice",0,1),b=copy(y,"slice",0,1)
        const z=join(a,part(b),part(a))
        assert.equal(C.status(z.producer).needs.size,2)
        const releases=[x,y,z].map(x=>C.retain(x.producer))
        const order=[x,y]
        C.prove(order[first].producer,bad(e))
        C.prove(order[1-first].producer,bad(f))
        assert.deepEqual(exact(C.current(z)),["E"])
        releases.forEach(release=>release())
    }
    return byCount
}
console.log(JSON.stringify({boundary:boundary(),twoSlots:twoSlots(),proofs:proofs(),
    forks:[5000,10000].flatMap(n=>[forks(n,false,false),forks(n,true,false),forks(n,false,true)]),
    history:[5000,10000].map(histories),release:await gc()}))
