// Installed lengths over actual issued histories. Count reads of supplied
// controls separately from updates of shared scalar blocks and firings.
import assert from "node:assert/strict"
import {instrumentRuntime} from "../runtime-transform.js"
let work
globalThis.liveWidthCount=key=>work[key]++
const tick=(s,k)=>[s,s+"\n    globalThis.liveWidthCount('"+k+"')"]
const receipt=instrumentRuntime([
    ["array/refine.js",[tick("function sum(left,right) {","joins"),tick("for (const user of node.users) {","updates")]],
    ["array/width-index.js",[tick("function refresh(entry) {","checks")]],
    ["array/incremental.js",[tick("function register(part,blockers) {","registrations")]]
])
const D=await import("../../src/array/describe.js")
const E=await import("../../src/array/evaluate.js")
const C=await import("../../src/array/capacity.js")
const L=await import("../../src/array/lower.js")
const R=await import("../../src/array/rope.js")
const {LIMIT}=await import("../../src/array/coordinates.js")
const {subscriptions,live}=await import("../../src/array/incremental.js")
const {handle}=await import("../../src/array/adapter.js")
const {held,cell,part,node,source,bad,e,WAIT,ORDERED}=await import("./fixture.mjs")
receipt("installed width projections")

const q={kind:D.SHAPE}
const watch=(index,h,done)=>index.watch(h.ask,q,{ready:x=>x.length!==WAIT,done})
const show=x=>x.invalid?.origins?.source ?? x.length
function setup(n,operation,base=1) {
    work={n,operation,reads:0,joins:0,updates:0,registrations:0,checks:0,deliveries:0}
    const index=subscriptions(),counter=E.counters(),values=new Map()
    const controls=Array.from({length:n},(_,i)=>held(source(i,"K"+i)))
    const use=x=>values.get(x) ?? x
    const provider=live({use(x){work.reads++;return use(x)}})
    const add=operation==="concat",description=L.lower(operation,add ? 1 : 2)
    const targets=[],results=new Map(),owners=[]
    let link=E.literal(R.span(base,cell(3)))
    for (const [i,x] of controls.entries()) {
        const capacity=source(i+n,"limit."+i)
        link=E.issue(description,link,add ? [x] : [cell(0),x],{capacity}).output
        targets.push(link)
    }
    function park(i,id=i) {
        const h=handle(targets[i],ORDERED,provider,counter)
        const reader=watch(index,h,answer=>{
            assert(!results.has(id))
            results.set(id,show(answer))
            work.deliveries++
        })
        owners.push(reader)
        return reader
    }
    function settle(i,value) {
        values.set(controls[i],value)
        index.wake(controls[i].blockers)
    }
    // D12 preserves a delivered failure at its actual proof checkpoint.
    // A fresh execution with later facts can hit another producer first.
    const committed=new Map()
    function compare() {
        for (const [i,target] of targets.entries()) {
            const result=E.evaluate(target,q,{...E.scan,use})
            if (result.invalid && !committed.has(i)) committed.set(i,show(result))
            assert.deepEqual(results.get(i) ?? WAIT,committed.get(i) ?? show(result),operation+" position "+i)
        }
    }
    return {park,settle,index,compare,results,owners,counter}
}

function scale(n,operation,reverse,newest) {
    const {park,settle,results,counter,owners}=setup(n,operation)
    const all=operation==="concat" || newest
    const readers=all ? n : 32
    for (let i=0;i<readers;i++) {
        const id=newest ? n-1-i : i
        park(all ? id : n-1,id)
    }
    assert.equal(results.size,0)
    assert.equal(counter.widthTerms,n)
    assert.equal(work.reads,n)
    assert.equal(work.registrations,n)
    for (let i=0;i<n;i++) settle(reverse ? n-1-i : i,cell(1))
    for (let i=0;i<readers;i++) assert.equal(results.get(i),operation==="concat" ? i+2 : 1)
    assert(owners.every(x=>!x.reader))
    assert.equal(counter.nodes[D.EDIT],0)
    assert.equal(work.reads,2*n)
    assert.equal(work.registrations,n)
    assert(work.joins<n)
    assert(work.updates<=n*Math.ceil(Math.log2(n)))
    assert(work.checks<=(n+readers)*(1+Math.ceil(Math.log2(n))))
    return {...work,reverse,readers,newest}
}

function reopen() {
    let checks=0
    for (const op of ["concat","slice"]) {
        const n=33,owners=new Map()
        const {index,park,settle,compare,results}=setup(n,op,4)
        for (let i=n-1;i>=0;i--) owners.set(i,park(i))
        for (let j=0;j<n;j++) {
            const dropped=[]
            for (const [i,owner] of owners) if (owner.reader && (j%3===0 || (i+j)%2)) {
                index.close(owner)
                dropped.push(i)
            }
            settle((17*j)%n,cell(j===29 ? 0 : j%2+1))
            for (const i of dropped) owners.set(i,park(i))
            compare()
            checks+=n
        }
        assert.equal(results.size,n)
    }
    return checks
}

function agreement() {
    const batch=n=>part(node(R.span(n,cell(4))))
    const order=[3,6,1,5,0,4,2]
    let checkpoints=0
    for (const [op,inputs] of [
        ["slice",[1,7,-2,3,bad(e),-2,2]],
        ["sliceCount",[1,7,-2,3,bad(e),-2,2]],
        ["concat",[2,bad(e),batch(0),batch(4),batch(2),batch(0),batch(8)]],
        ["concat",[2,3,batch(0),batch(LIMIT-8),batch(2),batch(0),batch(8)]]
    ]) for (const sequence of [order,order.toReversed()]) {
        const {park,settle,compare}=setup(order.length,op,7)
        for (let i=0;i<order.length;i++) park(i)
        compare()
        for (const i of sequence) {
            settle(i,cell(inputs[i]))
            compare()
            checkpoints+=order.length
        }
    }
    return checkpoints
}

function release() {
    const {park,settle,index,results}=setup(512,"slice")
    const cancelled=park(511)
    const early=park(511,"taken")
    index.close(cancelled)
    settle(241,cell(0))
    assert.equal(results.get("taken"),0)
    assert(!early.reader)
    const before=work.reads
    for (let i=0;i<512;i++) if (i!==241) settle(i,cell(1))
    assert.equal(work.reads,before)
    assert.equal(results.size,1)
    return before
}

function early() {
    const index=subscriptions(),x=held(source(0,"K"))
    let visits=0
    const provider=live({use:y=>{visits++;return y}})
    const h=handle(E.literal(R.span(1,cell(0))),ORDERED,provider)
        .issue(L.lower("slice",2),[cell(0),x]).output
    // A reader can close on a bound. Even a failed callback must
    // leave no registered input for a request the caller never received.
    assert.throws(()=>index.watch(h.ask,q,{ready(){throw Error("stop")}}),/stop/)
    const request=index.watch(h.ask,q,{ready:r=>r.hi===1})
    assert(!request.reader)
    const before=visits
    index.wake(x.blockers)
    assert.equal(visits,before)
    return visits
}

// A delivery can reveal a selected producer. Its later proof is a
// change to the same supplied input, even when the width is settled.
function selected() {
    let checks=0
    for (const n of [2,3,8,9]) for (const mode of ["before","held","same","after","received","fit"]) {
        const ticket=C.producer(),release=C.retain(ticket),failure=bad(e)
        const input={...node(R.span(1,cell(2))),producer:ticket}
        const values=new Map(),operands=[held(source(40,"A")),held(source(41,"B"))]
        const index=subscriptions(),provider=live({use:x=>values.get(x) ?? x})
        let h=handle(E.literal(R.span(0)),ORDERED,provider)
        for (let i=0;i<n;i++)
            h=h.issue(L.lower("concat",1),[i===n-1 ? operands[1] : i ? cell(4) : operands[0]]).output
        const seen=[]
        watch(index,h,a=>seen.push(show(a)))
        if (mode==="before" || mode==="received") C.prove(ticket,failure)
        values.set(operands[0],part(mode==="received" ? C.current(input) : input))
        index.wake(operands[0].blockers)
        function compare() {
            const actual=show(h.ask(q))
            assert.deepEqual(seen,actual===WAIT ? [] : [actual],mode+" "+n)
            checks++
        }
        compare()
        if (mode==="held" || mode==="fit") {
            C.prove(ticket,mode==="held" ? failure : undefined)
            index.wake(operands[0].blockers)
            compare()
        }
        if (mode==="same") C.prove(ticket,failure)
        values.set(operands[1],cell(7))
        index.wake(operands[1].blockers)
        compare()
        if (mode==="after") {
            C.prove(ticket,failure)
            index.wake(operands[0].blockers)
            assert.equal(h.ask(q).invalid,failure)
            assert.deepEqual(seen,[n])
        }
        release()
    }
    return checks
}

const rows=[]
for (const n of [512,10000]) for (const op of ["slice","concat"])
    for (const reverse of [false,true]) for (const newest of [false,true])
        rows.push(scale(n,op,reverse,newest))
console.log(JSON.stringify({rows,release:release(),early:early(),agreement:agreement(),
    selected:selected(),reopen:reopen()}))
