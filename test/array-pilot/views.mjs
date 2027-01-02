// D33 selection costs and streaming delivery. The policy rides on one
// handle. Traversal work is charged only to the later requesting reader.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"

let cost
function reset() {
    return cost={handles:0,questions:0,visits:0,descents:0,spans:0,branches:0,placements:0,
        projections:0,structural:0,causes:0,deliveries:0,values:0,diagnostics:0,fields:0}
}
reset()
globalThis.viewProbe=name=>cost[name]++
const tick=(s,k,n=1)=>[s,s+"\n    globalThis.viewProbe('"+k+"')",n]
const received=instrumentRuntime([
    ["array/adapter.js",[tick("function handle(link,view,provider=E.scan,work) {","handles")]],
    ["array/evaluate.js",[tick("function ask(v,q,provider=scan,work,take) {","questions")]],
    ["array/rope.js",[tick("function span(length, placement) {","spans"),
        tick("function branch(left, right) {","branches"),
        tick("while (node.left) {","descents",2),tick("while (node.deferred || node.left) {","descents"),
        tick("function at(node, index, rear = false) {","placements"),
        tick("const back=rear!==node.reversed","visits")]],
    ["array/observe.js",[tick("function traversal(part,policy) {","projections")]],
    ["array/traversal.js",[tick("function inspect(binding,retain=true) {","deliveries"),
        tick("function value() {","values"),tick("function partial() {","diagnostics"),
        tick("function positions(length,index0,revindex0,first,last) {","fields")]],
    ["array/container.js",[tick("function make([head,...rest],points,blocks) {","structural")]],
    ["array/evidence.js",[tick("function branch(bit, left, right) {","causes")]]
])
const R=await import("../../src/array/rope.js")
const F=await import("../../src/array/facts.js")
const D=await import("../../src/array/describe.js")
const E=await import("../../src/array/evaluate.js")
const L=await import("../../src/array/lower.js")
const {handle}=await import("../../src/array/adapter.js")
const {project}=await import("../../src/array/traversal.js")
const {array,shape,read,apply,edit,copy,held,e,f,k,node,bad,source,cell,contents,exported,
    ORDERED,PREFIX,COMPLETE}=await import("./fixture.mjs")
received("view work")
const policies=[ORDERED,PREFIX,COMPLETE]
const wrapped=(a,view=ORDERED)=>handle(E.snapshot(a,view),view)
const loss=cause=>F.marker(cause,F.MISSING)

function shared() {
    let layout=R.join(R.span(1,cell(0)),R.span(1,cell(1)))
    for (let i=0;i<29;i++) layout=R.join(layout,layout)
    return layout
}
function measureSelections(n,pending) {
    const layout=shared()
    const input=node(layout)
    const open=pending ? edit(input,"splice",held(),0,2) : input
    const selected=edit(open,"push","T"),root=wrapped(selected)
    const saved=[]
    const retained=reset(),samples=[]
    for (let i=0;i<n;i++) {
        const view=i%2 ? PREFIX : COMPLETE
        const next=root.select(view)
        assert.equal(next.select(view),next)
        saved.push(next)
    }
    assert.equal(retained.handles,n)
    assert.equal(Object.values(retained).reduce((a,b)=>a+b),n)
    const discarded=reset()
    for (let i=0;i<n;i++) {
        const selection=root.select(PREFIX)
        if (!(i%100)) samples.push(new WeakRef(selection))
    }
    assert.deepEqual(discarded,retained)
    const changed=reset()
    const old=selected
    const current=edit(old,"resize",0)
    assert.equal(shape(current).length,0)
    const reads=reset()
    for (const s of saved) assert.equal(s.ask({kind:D.RANGE,rear:true}).use.value,"T")
    assert.equal(reads.questions,n)
    assert.equal(reads.projections+reads.structural+reads.visits,0)
    assert.equal(reads.placements,n*(pending ? 2 : 1))
    const pairs=reset()
    let value=input
    for (let i=0;i<n;i++) {
        value=edit(value,"push",i)
        const step=apply(value,"pop")
        assert.equal(step.item.value,i)
        value=step.next
    }
    assert.equal(shape(value).length,layout.length)
    assert.equal(pairs.structural+pairs.causes,0)
    const failure=reset()
    const failed=apply(node(R.span(layout.length)),L.assignment,[bad(f),9]).next
    assert.equal(!!failed.frames[0].data.left,false)
    assert.equal(read(failed,layout.length-1),"<F>")
    assert.equal(read(failed,layout.length),undefined)
    assert.equal(read(failed,2**32),undefined)
    assert(failure.spans<8)
    return {n,pending,retained,discarded,changed,reads,pairs,failure,samples,saved}
}

function tailLimit() {
    const data=shared(),n=data.length
    const input=node(R.join(data,R.span(1,loss(e))))
    const first=reset()
    assert.equal(R.firstMarked(data),Infinity)
    const cursor=project(input,PREFIX)
    assert.equal(cursor.count,n+1)
    assert.equal(cursor.at(0).value().value,0)
    assert(first.descents<=3*data.height)
    assert.equal(first.visits,0)
    assert.equal(first.diagnostics,0)
    const last=reset()
    assert.equal(cursor.at(n).value().origins,e)
    assert.equal(shape(input,COMPLETE).admission,false)
    assert.equal(shape(edit(input,"reverse"),PREFIX).count,1)
    assert(last.visits<3)
    return {n,first,last}
}

function run(n,structural,close) {
    const x=structural ? loss(e) : bad(e)
    const a=node(R.span(n,x))
    const rows=[]
    for (const policy of policies) {
        const counts=reset()
        const view=project(a,policy)
        let delivered=0
        if (view.refused) {
            assert.equal(policy,COMPLETE)
            assert.equal(view.evidence(),e)
        } else {
            const terminal=policy===PREFIX && structural
            assert.equal(view.count,terminal ? 1 : n)
            assert.equal(counts.deliveries,0)
            const max=close ? 1 : view.count
            for (let i=0;i<max;i++) {
                const step=view.at(i)
                assert.equal(step.rank,i)
                assert.equal(step.loop.index0,i)
                assert.equal(step.loop.revindex0,view.count-1-i)
                assert.equal(step.source.present,terminal ? undefined : true)
                assert.equal(step.loop.structuralError,terminal)
                if (!i || i===max-1) assert.equal(step.value().origins,e)
                delivered++
            }
            if (!close) assert.equal(view.at(delivered),undefined)
            assert.equal(counts.values,Math.min(2,max))
            assert.equal(counts.diagnostics,Number(terminal))
        }
        assert.equal(counts.deliveries,delivered)
        assert.equal(counts.branches+counts.visits+counts.causes,0)
        assert(counts.fields<=2*delivered)
        rows.push({policy,delivered,...counts})
    }
    return {n,structural,close,rows}
}

function interrupted() {
    const record={value:1},u=source(10,record)
    const value=node(R.span(1e9,loss(u)))
    const projection=project(value,ORDERED)
    const body=projection.at(0)
    // Retain just an independently delivered field.
    return {index:body.loop.index0,weak:[new WeakRef(record),new WeakRef(value.frames[0].data)]}
}

function branches(n) {
    const causes=[],unused=[],kept=[],clean=[],refs=[]
    let v=array(7,8)
    const created=reset()
    for (let i=0;i<n;i++) {
        const key=source(i+100,{i}),item=held(source(i+n+100,{i}))
        if (i%100===0) {
            causes.push(new WeakRef(key.source))
            unused.push(new WeakRef(item.blockers.source))
        }
        v=edit(v,"splice",bad(key),0,item)
    }
    const old=edit(edit(v,"unshift","H"),"push","T")
    const calls=reset()
    for (let i=0;i<n;i++) {
        const full=wrapped(old)
        kept.push(full.select(policies[i%3]))
        const head=copy(old,"slice",0,1)
        const end=copy(old,"slice",-1)
        const exposed=copy(old,"slice",1,2)
        const empty=copy(old,"slice",1,1)
        assert.equal(shape(head,COMPLETE).admission,true)
        assert.equal(shape(end,COMPLETE).admission,true)
        assert.equal(shape(exposed,COMPLETE).admission,false)
        assert.equal(shape(empty,COMPLETE).admission,true)
        if (i%100===0) refs.push(new WeakRef(exposed.frames[0]))
        clean.push(head,end,empty)
    }
    const changes=reset()
    const shifted=edit(old,"splice",2,0,"middle")
    assert.deepEqual(exported(copy(shifted,"slice",2,3)),["middle"])
    assert.equal(shape(copy(shifted,"slice",-3,-2),COMPLETE).admission,false)
    const empty=edit(shifted,"resize",0)
    assert.deepEqual(exported(empty),[])
    assert.equal(kept.at(-1).ask({kind:D.ERROR_BOUND}).exact.size,n)
    assert.equal(shape(old,ORDERED).count,5)
    return {created,calls,changes,kept,causes,unused,refs,clean}
}

async function work(n) {
    const early=interrupted()
    const selectionsMade=[measureSelections(n,false),measureSelections(n,true)]
    const {created,calls,changes,kept,causes,unused,refs,clean}=branches(n)
    const weak={old:causes,unused,discarded:refs,closed:early.weak,views:selectionsMade.flatMap(x=>x.samples)}
    const before=await survivors(weak)
    assert.deepEqual(before,{old:n/100,unused:0,discarded:0,closed:0,views:0})
    kept.length=0
    const after=await survivors(weak)
    assert.deepEqual(after,{old:0,unused:0,discarded:0,closed:0,views:0})
    assert.equal(early.index,0)
    assert.equal(clean.length,3*n)
    assert.deepEqual(contents(clean[0]),["H"])
    assert.deepEqual(contents(clean.at(-2)),["T"])
    const selections=selectionsMade.map(({saved,samples,...data})=>{
        assert.equal(saved.length,n)
        assert.equal(saved[0].ask({kind:D.RANGE,rear:true}).use.value,"T")
        return data
    })
    return {n,selections,created,calls,changes,before,after}
}

const loops=[10000,20000,1e9].flatMap(n=>[true,false].map(s=>run(n,s,n>20000)))
const tail=tailLimit(),rows=[]
for (const size of [5000,10000]) rows.push(await work(size))
for (const field of ["calls","created"]) for (const k of Object.keys(rows[0][field]))
    assert(rows[1][field][k]<=2.5*rows[0][field][k]+4,k)
console.log(JSON.stringify({loops,tail,rows}))
