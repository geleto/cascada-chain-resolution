import assert from "node:assert/strict"
import * as C from "../../src/array/capacity.js"
import * as D from "../../src/array/describe.js"
import * as E from "../../src/array/evaluate.js"
import * as F from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import * as R from "../../src/array/rope.js"
import {live,subscriptions,exactWidth} from "../../src/array/incremental.js"
import {handle} from "../../src/array/adapter.js"
import {survivors} from "./gc.mjs"
import {array,node,part,edit,cell,held,tree,bad,read,slot,visible,names,k,e,
    WAIT,HOLE,ORDERED,COMPLETE} from "./fixture.mjs"

const range={kind:D.RANGE,from:0,to:2}
function provider() {
    const first={...held(),present:undefined}
    const input=E.literal(R.join(R.span(1,first),R.span(1,cell(9))))
    let current=first
    const reads=[]
    const facts=live({slot:x=>{
        reads.push(x)
        return x===first ? current : x
    }})
    let source=input
    for (let i=0;i<10000;i++) source=E.issue(L.lower("slice",0),source,[]).output
    const work=E.counters()
    const old=handle(source,ORDERED,facts,work)
    const emitted=[]
    const put=(offset,span)=>span.visitRuns(x=>emitted.push([offset,visible(x)]))
    const index=subscriptions()
    let ready
    const demand=index.watch(old.ask,range,{take:put,done:answer=>{ready=answer}})
    const result=[...demand.parts].map(part=>part.q)
    assert.deepEqual(emitted,[[1,9]])
    assert.deepEqual(names(result[0].blockers),["K"])
    assert.equal(work.nodes[D.EDIT],10000)
    assert.equal(result.length,1)
    assert.deepEqual(result.map(x=>[x.from,x.to]),[[0,1]])
    const ordered=old.ask({...range,ordered:true},()=>assert.fail())
    assert.equal(ordered.residual[0].to,2)
    assert.equal(old.ask(range,()=>false).residual,undefined)
    // The evaluator collapsed the spine, preserving the original use.
    assert.equal(source.live,input.issued)
    current=F.marker(e,F.LOST)
    reads.length=0
    const before=work.nodes[D.EDIT]
    index.wake(k)
    assert.equal(demand.reader,undefined)
    assert(!ready.blockers && !ready.residual)
    assert.equal(work.nodes[D.EDIT],before)
    assert.deepEqual(reads,[first])
    assert.deepEqual(emitted,[[1,9],[0,"<E>"]])
    for (const supply of [{...E.scan,slot:facts.slot},facts]) {
        const h=handle(source,COMPLETE,supply)
        assert.equal(h.traversal().admission,false)
        assert.equal(h.cursor().evidence(),e)
        const members=[]
        h.ask({kind:D.MEMBERS},(_,b)=>b.span.visitRuns(x=>members.push(visible(x))))
        assert.deepEqual(members,["<E>",9])
        const info=h.ask({kind:D.ERROR_BOUND})
        assert.equal(info.has,true)
        assert.equal(info.exact,e)
        const next=h.issue(L.lower("toReversed",0),[]).output
        assert.equal(visible(next.ask({kind:D.RANGE,from:1}).use),"<E>")
        const after=next.issue(L.assignment,[cell(1),cell(7)]).output
        assert.equal(after.traversal().admission,true)
        assert.equal(after.ask({kind:D.ERROR_BOUND}).has,false)
        assert.equal(h.cursor().evidence(),e)
    }
    const sibling=E.issue(L.lower("concat",2),input,
        [{present:true,link:input},{present:true,link:input}]).output
    const counted=E.counters()
    const a=E.read(sibling,facts,counted).value
    assert.equal(read(a,4),"<E>")
    assert.equal(counted.nodes[D.ROPE],1)
    assert.equal(E.ask(a,{kind:D.ERROR_BOUND}).lo,3)
    const currentVersion=C.current(E.read(source,facts).value)
    assert.equal(slot(currentVersion,0).cell.structural,e)
    return {cold:10000,resumed:work.nodes[D.EDIT]-before}
}

function nested() {
    const first={...held(),present:undefined}
    const child=node(R.span(1,first))
    const input=E.literal(tree([part(child),part(child)]))
    const flat=L.lower("flat",1)
    for (const ready of [F.marker(e,F.LOST),cell(7),HOLE]) {
        let current=first
        const facts={...E.scan,slot:x=>x===first ? current : x}
        const output=handle(input,COMPLETE,facts).issue(flat,[cell(1)]).output
        assert.equal(output.traversal().admission,WAIT)
        current=ready
        assert.equal(output.traversal().admission,!ready.structural)
        assert.equal(output.width().length,ready.present ? 2 : 0)
        assert.equal(visible(output.ask({kind:D.RANGE}).use),visible(ready))
        if (ready.structural) assert.equal(output.cursor().evidence(),e)
    }
    const cycle=array()
    cycle.frames[0]=array(part(cycle)).frames[0]
    const path=handle(E.snapshot(cycle),ORDERED,{...E.scan,slot:x=>x})
    const infinite=path.issue(flat,[cell(Infinity)],{cycle:e}).output
    assert.equal(infinite.ask({kind:D.ERROR_BOUND}).exact,e)
    assert.equal(path.issue(flat,[cell(1e300)]).output.width().length,1)
    return 5
}

// The same live handle survives settlement and automatic collapse. The
// removed port never owns the inserted payload, even before collapse.
function removed() {
    const argument={},excluded={},selected={}
    const base=E.literal(tree([excluded,selected]))
    const input=held(k,F.OK)
    let current=input
    const facts=live({use:x=>x===input ? current : x,settled:()=>current!==input})
    const {result}=E.issue(L.lower("splice",3),base,[cell(1),input,cell(argument)],undefined,facts.link)
    const h=handle(result,ORDERED,facts)
    assert.equal(h.width().length,WAIT)
    const index=subscriptions()
    let delivered,placements=0
    index.watch(h.ask,{kind:D.SHAPE},{ready:exactWidth,done:x=>{delivered=x.length}})
    // A holder needs the actual placements, independently of the
    // length-only reader that drops its payloads on suspension.
    index.watch(h.ask,{kind:D.RANGE},{take:(i,span)=>{
        assert.equal(i,0)
        placements+=span.length
    }})
    assert.equal(placements,0)
    function settle() {
        current=cell(1)
        index.wake(k)
        assert.equal(delivered,1)
        assert.equal(placements,1)
    }
    return {h,settle,refs:{argument:new WeakRef(argument),
        excluded:new WeakRef(excluded),selected:new WeakRef(selected),binding:new WeakRef(result.live)}}
}

async function lifetime() {
    const state=removed()
    const issued=await survivors(state.refs)
    assert.deepEqual(issued,{argument:0,excluded:0,selected:1,binding:1})
    state.settle()
    const restricted=await survivors(state.refs)
    assert.deepEqual(restricted,{argument:0,excluded:0,selected:1,binding:0})
    assert.equal(state.h.ask({kind:D.RANGE}).use.value,state.refs.selected.deref())
    state.h=undefined
    const released=await survivors(state.refs)
    assert.deepEqual(released,{argument:0,excluded:0,selected:0,binding:0})
    return {issued,restricted,released}
}

function restrict(n) {
    const source=E.literal(tree(Array.from({length:n},(_,i)=>i)))
    let slots=0
    const facts={...E.scan,slot:x=>{slots++;return x}}
    const h=handle(source,ORDERED,facts)
    const written=h.issue(L.assignment,[held(k,F.OK),cell(-1)]).output
    const tail=written.issue(L.lower("push",1),[cell("T")]).output
    assert.equal(tail.width().length,n+1)
    assert.equal(tail.ask({kind:D.RANGE,rear:true}).use.value,"T")
    assert.equal(slots,0)
    assert.equal(visible(written.ask({kind:D.RANGE,from:n-1}).use),WAIT)
    assert.equal(slots,1)
    const reversed=written.issue(L.lower("toReversed",0),[]).output
    assert.equal(visible(reversed.ask({kind:D.RANGE}).use),WAIT)
    assert.equal(slots,2)
    const copy=h.issue(L.lower("copyWithin",2),[cell(0),held(k,F.OK)]).output
    assert.equal(copy.ask({kind:D.RANGE,rear:true}).use.value,n-1)
    assert(slots<=5,slots)
    const stopped=h.ask({kind:D.RANGE,from:0,to:n},()=>false)
    assert(stopped.stopped)
    assert(slots<=6,slots)
    return {n,slots}
}

function narrow(n) {
    const source=E.literal(tree(Array.from({length:n},(_,i)=>i)))
    let bindings=0,slots=0
    const facts={...E.scan,use:x=>{bindings++;return x},slot:x=>{slots++;return x}}
    const base=handle(source,ORDERED,facts)
    const assign=base.issue(L.assignment,[held(k,F.OK),cell(1)]).output
    const copy=assign.issue(L.lower("copyWithin",2),[cell(0),held(k,F.OK)]).output
    const deleted=copy.issue(L.deletion,[held()]).output
    const filled=deleted.issue(L.lower("fill",2),[cell(9),held()]).output
    const reversed=filled.issue(L.lower("toReversed",0),[]).output
    assert.equal(reversed.width(n).enough,true)
    assert.equal(bindings,0)
    assert.equal(visible(reversed.observe(L.lower("lengthAtLeast",1),[cell(n)])),true)
    assert.equal(bindings,1)
    assert.equal(slots,0)
    const failed=base.issue(L.lower("fill",2),[cell(5),bad(e)])
    assert.equal(failed.output.width().length,n)
    assert.equal(failed.result.width().invalid.origins,e)
    const skipped=base.issue(L.lower("with",2),[F.expected(bad(e),F.NUMBER),cell(0)]).output
    assert.equal(skipped.issue(L.deletion,[held()]).output.width().invalid.origins,e)
    slots=0
    const lost=base.issue(L.lower("slice",1),[bad(e)]).output
    assert.equal(lost.width().length,n)
    assert.equal(slots,0)
    assert.equal(visible(lost.ask({kind:D.RANGE,rear:true}).use),"<E>")
    assert.equal(slots,1)
    const sparse=handle(E.literal(tree(Array.from({length:n},(_,i)=>i%2 ? HOLE : i))),ORDERED,facts)
    const back=sparse.issue(L.lower("toReversed",0),[]).output
    assert.equal(back.ask({kind:D.RANGE}).cell.present,true)
    assert.equal(slots,2)
    const written=base.issue(L.assignment,[cell(0),cell(-1)]).output
    assert.equal(written.ask({kind:D.RANGE}).use.value,-1)
    assert.equal(slots,2)
    const removed=base.issue(L.deletion,[cell(0)]).output
    assert.equal(removed.ask({kind:D.RANGE}).cell.present,false)
    assert.equal(slots,3)
    return {n,slots}
}

function choices(n) {
    const input=array(...Array.from({length:n},(_,i)=>i))
    const output=edit(input,"copyWithin",0,held(k,F.OK),n)
    const seen=new Set()
    function inspect(x) {
        const todo=[x]
        while (todo.length) {
            const next=todo.pop()
            if (!next?.choices || seen.has(next)) continue
            seen.add(next)
            todo.push(...next.choices)
        }
    }
    R.visitRuns(output.frames[0].data,inspect)
    assert(seen.size<=2*n*Math.log2(n),seen.size)
    return {n,choices:seen.size}
}

function history(n) {
    let a=array(1,2)
    for (let i=0;i<n;i++) a=edit(edit(a,L.assignment,held(k,F.OK),7),"push",i)
    assert.equal(read(a,-1),n-1)
    assert.equal(read(a,0),WAIT)
    assert.equal(a.frames[0].lo,n+2)
    const clipped=R.restrict(a.frames[0].data,0,1)
    assert.equal(read(node(clipped),0),WAIT)
    const sparse=R.join(R.span(1,HOLE),R.span(10**9,cell(2)))
    assert.equal(read(edit(node(sparse),L.assignment,held(k,F.OK),2),-1),2)
    return n
}

console.log(JSON.stringify({provider:provider(),nested:nested(),lifetime:await lifetime(),points:[1000,100000].map(restrict),
    narrow:[1000,100000].map(narrow),choices:[128,256,512,1024,2048].map(choices),history:history(20000)}))
