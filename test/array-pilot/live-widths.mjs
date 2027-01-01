// Installed lengths over actual issued histories. Count reads of supplied
// controls separately from updates of shared scalar blocks and firings.
import assert from "node:assert/strict"
import {instrumentRuntime} from "../runtime-transform.js"
let work
globalThis.liveWidthCount=key=>work[key]++
const tick=(s,k)=>[s,s+"\n    globalThis.liveWidthCount('"+k+"')"]
const receipt=instrumentRuntime([
    ["array/refine.js",[tick("function sum(left,right) {","joins"),tick("for (const user of node.users) {","updates")]],
    ["array/width-index.js",[tick("function refresh(entry,send) {","checks"),
        tick("while (p.proof) {","proofs")]],
    ["array/incremental.js",[tick("function register(part,blockers) {","registrations")]]
])
const D=await import("../../src/array/describe.js")
const F=await import("../../src/array/facts.js")
const E=await import("../../src/array/evaluate.js")
const C=await import("../../src/array/capacity.js")
const L=await import("../../src/array/lower.js")
const R=await import("../../src/array/rope.js")
const {LIMIT}=await import("../../src/array/coordinates.js")
const {subscriptions,live,exactWidth}=await import("../../src/array/incremental.js")
const {handle}=await import("../../src/array/adapter.js")
const {held,cell,part,node,source,bad,e,WAIT,ORDERED}=await import("./fixture.mjs")
receipt("installed width projections")

const q={kind:D.SHAPE}
const watch=(index,h,done)=>index.watch(h.ask,q,{ready:exactWidth,done})
const show=x=>x.invalid?.origins?.source ?? x.length
function setup(n,operation,base=1) {
    work={n,operation,reads:0,joins:0,updates:0,registrations:0,checks:0,proofs:0,deliveries:0}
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
    // D12 preserves each delivered answer at its actual proof checkpoint.
    // A fresh execution with later facts can hit another producer first.
    const committed=new Map()
    function compare() {
        for (const [i,target] of targets.entries()) {
            const result=E.evaluate(target,q,{...E.scan,use})
            if (result.length!==WAIT && !committed.has(i)) committed.set(i,show(result))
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
    const inputs=operation==="concat" ? n : 2*n
    assert.equal(work.reads,inputs)
    assert.equal(work.registrations,n)
    for (let i=0;i<n;i++) settle(reverse ? n-1-i : i,cell(1))
    for (let i=0;i<readers;i++) assert.equal(results.get(i),operation==="concat" ? i+2 : 1)
    assert(owners.every(x=>!x.reader))
    assert.equal(counter.nodes[D.EDIT],0)
    assert.equal(work.reads,inputs+n)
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

function linked(n,late,repeated) {
    const index=subscriptions(),A=held(source(n+3,"A")),values=new Map()
    const counter=E.counters(),seen=[]
    const add=L.lower("concat",1),empty=E.literal(R.span(0))
    let visits=0
    const provider=live({use:x=>values.get(x) ?? x})
    const resolve=provider.resolve
    provider.resolve=x=>{visits++;return resolve(x)}
    const controls=Array.from({length:n},(_,i)=>held(source(i,"X"+i)))
    let link=E.literal(R.span(1,cell(0)))
    for (const x of controls) link=E.issue(add,link,[x],{},provider.link).output
    const child={present:true,link}
    let h=handle(empty,ORDERED,provider,counter).issue(add,[late ? A : child]).output
    if (repeated) h=h.issue(add,[child]).output
    watch(index,h,x=>seen.push(show(x)))
    if (late) {
        values.set(A,child)
        index.wake(A.blockers)
    }
    const before=visits
    for (const x of controls) {
        values.set(x,cell(1))
        index.wake(x.blockers)
    }
    assert.deepEqual(seen,[(1+n)*(repeated ? 2 : 1)])
    assert.equal(counter.nodes[D.EDIT],0)
    assert.equal(visits,before)
    assert(visits<=n+6 && counter.inputs<=2*n+3)
    return {n,late,repeated,visits,inputs:counter.inputs}
}

function selectedLink() {
    // When a link is first disclosed by delivery, its own control is
    // sufficient to refresh the projection, even with no outer wake.
    for (const late of [false,true]) {
        const index=subscriptions(),A=held(source(0,"A")),B=held(source(1,"B")),x=held(source(2,"X"))
        const values=new Map(),provider=live({use:x=>values.get(x) ?? x})
        const add=L.lower("concat",1),empty=E.literal(R.span(0)),seen=[]
        const child={present:true,link:E.issue(add,empty,[A],{},provider.link).output}
        const h=handle(empty,ORDERED,provider).issue(add,[late ? x : child]).output.issue(add,[B]).output
        watch(index,h,r=>seen.push(show(r)))
        if (late) {
            values.set(x,child)
            index.wake(x.blockers)
        }
        const ticket=C.producer(),release=C.retain(ticket)
        values.set(A,part({...node(R.span(1,cell(1))),producer:ticket}))
        index.wake(A.blockers)
        assert.deepEqual(seen,[])
        C.prove(ticket,bad(e))
        index.wake(A.blockers)
        assert.deepEqual(seen,["E"])
        assert.equal(show(h.width()),"E")
        release()
    }
    const rows=[]
    for (const n of [256,1024,4096]) for (const late of [false,true])
        for (const shared of [false,true]) rows.push(linked(n,late,shared))
    return rows
}

function proofs() {
    let count=0
    // A literal producer has no operand wake. Deliver the proof itself,
    // with an unrelated second operand still outstanding.
    for (const kind of ["literal","link","selected","shared","distinct","feedback","base"]) {
        for (const close of [false,true]) {
            const ticket=C.producer(),upstream=C.producer(),other=C.producer()
            const drops=[ticket,upstream,other].map(t=>C.retain(t))
            const A=held(source(0,"A")),B=held(source(1,"B")),values=new Map()
            const provider=live({use:x=>values.get(x) ?? x}),index=subscriptions()
            const add=L.lower("concat",1),empty=E.literal(R.span(0))
            const v=part({...node(R.span(2,cell(7))),producer:ticket})
            const wrap=x=>({present:true,link:E.issue(add,empty,[x],{},provider.link).output})
            const operand=kind==="literal" ? v : kind==="selected" ? A : wrap(A)
            let h=kind==="base" ? handle(E.snapshot(v.array),ORDERED,provider) :
                handle(empty,ORDERED,provider).issue(add,[operand]).output
            if (kind==="distinct" || kind==="shared") h=h.issue(add,[
                part({...node(R.span(1,cell(1))),producer:kind==="shared" ? ticket : other})]).output
            h=h.issue(add,[B]).output
            const sent=[]
            const owner=watch(index,h,x=>sent.push(show(x)))
            values.set(A,v)
            index.wake(A.blockers)
            if (kind==="feedback") {
                C.depend(ticket,upstream)
                C.depend(upstream,ticket,true)
            }
            assert.deepEqual(sent,[])
            if (close) index.close(owner)
            const receipt=C.prove(kind==="feedback" ? upstream : ticket,bad(e))
            assert.equal(!!receipt,!close)
            index.wake(receipt)
            assert.deepEqual(sent,close ? [] : ["E"])
            assert.equal(show(h.width()),"E")
            assert(!owner.reader)
            for (const drop of drops) drop()
            count++
        }
    }
    return count
}

function preserved(n,op,pending) {
    const index=subscriptions(),x=held(source(95,"K"))
    let observed=x,resolutions=0,consumed=0
    const provider=live({use:y=>y===x ? observed : y})
    const resolve=provider.resolve
    provider.resolve=link=>{resolutions++;return resolve(link)}
    let h=handle(E.literal(R.span(3,cell(0))),ORDERED,provider)
    if (pending) h=h.issue(L.lower("slice",2),[cell(0),x]).output
    for (let i=0;i<n;i++) {
        const args=op==="fill" ? [cell(i)] : []
        h=h.issue(L.lower(op,args.length),args).output
        watch(index,h,r=>{assert.equal(r.length,pending ? 1 : 3);consumed++})
    }
    assert.equal(consumed,pending ? 0 : n)
    observed=cell(1)
    index.wake(x.blockers)
    assert.equal(consumed,n)
    assert(resolutions<=3*n+2,op+" "+n+" traversed "+resolutions)
    return {n,op,pending,resolutions}
}

function skips() {
    const results=[]
    for (const n of [500,1000,2000]) for (const op of ["reverse","fill"])
        for (const pending of [true,false]) results.push(preserved(n,op,pending))
    return results
}

function focused() {
    let checks=0
    const left=source(70,"left"),right=source(71,"right")
    const a=held(left),b=held(right)
    const push=L.lower("concat",1),cut=L.lower("slice",2)
    {
        // A provider can require its issued context. A contraction never
        // needs a capacity diagnostic, even in a growing history.
        const index=subscriptions(),outputs=[]
        let value=a
        const provider=live({use:x=>x===a ? value : x,context:({data})=>data})
        const root=handle(E.literal(R.span(4,cell(1))),ORDERED,provider)
        const slice=root.issue(cut,[cell(0),a],{data:{}}).output
        const shortened=slice.issue(L.lower("pop",0),[],{data:{}}).output
        watch(index,shortened,x=>outputs.push(show(x)))
        value=cell(3)
        index.wake(left)
        assert.deepEqual(outputs,[shortened.width().length])
        assert.deepEqual(outputs,[2])
        checks++
    }
    function series(n=0) {
        const values=new Map(),index=subscriptions(),outputs=[]
        const provider=live({use:x=>values.get(x) ?? x,context:x=>x && {capacity:e}})
        const root=handle(E.literal(R.span(n,cell(1))),ORDERED,provider)
        function put(x,v) {
            values.set(x,v)
            index.wake(x.blockers)
        }
        const receive=x=>outputs.push(show(x))
        return {index,root,put,receive,outputs}
    }
    {
        const {index,root,put,receive,outputs}=series()
        const x=root.issue(push,[a]).output
        watch(index,x,receive)
        put(a,{present:true,link:E.literal(R.span(3,cell(7)))})
        assert.deepEqual(outputs,[3])
        checks++
    }
    // Existing successful results stand when a later delivery proves overflow.
    for (const n of [LIMIT,LIMIT-1]) {
        const {index,root,put,receive,outputs}=series(n)
        const joined=root.issue(push,[a],{}).output
        const fixed=joined.issue(L.lower("growTo",1),[cell(LIMIT)]).output
        for (const value of [joined,fixed]) watch(index,value,receive)
        assert.deepEqual(outputs,n===LIMIT ? [LIMIT,LIMIT] : [LIMIT])
        assert.equal(fixed.width().length,LIMIT)
        assert.equal(fixed.width(LIMIT+1).enough,false)
        put(a,part(node(R.span(2,cell(7)))))
        assert.deepEqual(outputs,n===LIMIT ? [LIMIT,LIMIT] : [LIMIT,"E"])
        for (const value of [joined,fixed]) {
            assert.equal(show(value.width()),"E")
            watch(index,value,receive)
            assert.equal(outputs.at(-1),"E")
        }
        checks++
    }
    // A listener can issue another indexed read of the same captured
    // prefix, including after a nested wake during its own callback.
    for (const indexFirst of [true,false]) for (const trigger of ["ordinary","nested","indexed"]) {
        const nested=trigger!=="ordinary"
        const {index,root,put}=series(LIMIT-1)
        const joined=root.issue(push,[a],{}).output
        const reset=joined.issue(L.lower("resize",1),[cell(0)]).output
        const seen=[]
        const deliver=()=>put(a,part(node(R.span(2,cell(9)))))
        const startCallback=()=>index.watch((nested ? root.issue(push,[b],{}).output : joined).ask,q,{
            ready:trigger==="indexed" ? exactWidth : r=>exactWidth(r),done:r=>{
                if (nested) deliver()
                else assert.equal(show(r),"E")
                watch(index,reset,x=>seen.push(show(x)))
                assert.equal(show(reset.width()),"E")
            }
        })
        const indexed=()=>watch(index,joined,r=>seen.push(show(r)))
        for (const start of indexFirst ? [indexed,startCallback] : [startCallback,indexed]) start()
        if (nested) put(b,cell(0))
        else deliver()
        assert.deepEqual(seen,["E","E"])
        checks++
    }
    {
        const {index,root,put,receive,outputs}=series()
        const choice=source(72,"choice"),ticket=C.producer()
        const keep=C.retain(ticket)
        const x=part({...node(R.span(2,cell(2))),producer:ticket})
        const y=part(node(R.span(2,cell(3))))
        const both=root.issue(push,[a]).output.issue(push,[b]).output
        watch(index,both,receive)
        put(a,F.choice(x,y,choice))
        put(a,x)
        index.wake(choice)
        C.prove(ticket,bad(e))
        index.wake(left)
        assert.deepEqual(outputs,["E"])
        put(b,cell(1))
        assert.deepEqual(outputs,["E"])
        keep()
        checks++
    }
    // The bound itself can release the other control.
    for (const grow of [false,true]) {
        const {index,root,put}=series(grow ? 1 : 5)
        const next=(h,x)=>grow ? h.issue(push,[x]).output : h.issue(cut,[cell(0),x]).output
        const h=next(next(root,a),b)
        let answer
        const reader=index.watch(h.ask,q,{ready:v=>grow ? v.lo>=2 : v.hi<=1,done:v=>{answer=v}})
        assert(reader.reader)
        put(a,cell(1))
        assert.equal(answer.length,WAIT)
        assert(!reader.reader)
        checks++
    }
    {
        const {index,root,put,receive,outputs}=series()
        const h=root.issue(push,[a]).output
        const error=new Error("listener")
        const first=watch(index,h,()=>{throw error})
        const second=watch(index,h,receive)
        const third=watch(index,h.issue(push,[cell(3)]).output,receive)
        assert.throws(()=>put(a,cell(8)),x=>x===error)
        assert.deepEqual(outputs.sort(),[1,2])
        assert(!first.reader && !second.reader && !third.reader)
        checks++
    }
    {
        const {index,root,put,receive,outputs}=series(1)
        const pending=watch(index,root.issue(push,[a]).output,receive)
        const error=new Error("synchronous listener")
        assert.throws(()=>watch(index,root,()=>{
            put(a,cell(8))
            throw error
        }),x=>x===error)
        assert.deepEqual(outputs,[2])
        assert(!pending.reader)
        checks++
    }
    return checks
}

// Interleave capacity-changing edits with arbitrary contractions.
// The reference here is the full issued evaluator at every checkpoint.
function mixed(linked=false,rounds=240) {
    const fixed=[["push",[7]],["pop",[]],["shift",[]],["unshift",[1,2]]]
    const varying=["resize","concat","slice","sliceCount","growTo","trimBy","growBy","trimTo"]
    let seed=1907,checks=0
    function pick(xs) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0
        return xs[Math.floor(seed*xs.length/2**32)]
    }
    for (let sample=0;sample<rounds;sample++) {
        const values=new Map(),index=subscriptions(),results=new Map(),inputs=[],targets=[]
        const use=x=>values.get(x) ?? x
        const provider=live({use})
        let link=E.literal(R.span(pick([0,2,7,LIMIT-3,LIMIT]),cell(1)))
        for (let i=0;i<10;i++) {
            const operation=pick(varying)
            const [op,args]=pick([true,false,false]) ? pick(fixed) : [operation,[]]
            if (op===operation) {
                const x=held(source(10+i,"x"+i))
                if (op.startsWith("slice")) args.push(cell(0))
                args.push(x)
                const answers=[0,1,2,4,bad(e)]
                if (op.startsWith("slice")) answers.push(-2,-3)
                if (op==="concat") for (const n of [0,3,LIMIT])
                    answers.push(part(node(R.span(n,cell(9)))))
                inputs.push([x,cell(pick(answers))])
            }
            link=E.issue(L.lower(op,args.length),link,args,{capacity:source(32+i,"over"+i)}).output
            if (linked && i%3===2) {
                const child={present:true,link}
                const choice=held(source(50+i,"part"+i))
                const base=E.literal(R.span(pick([0,2,LIMIT-1]),cell(2)))
                const heldLink=pick([false,true])
                if (heldLink) inputs.push([choice,child])
                link=E.issue(L.lower("concat",1),base,[heldLink ? choice : child],
                    {capacity:source(70+i,"wrap"+i)}).output
            }
            targets.push(link)
            watch(index,handle(link,ORDERED,provider),answer=>{
                assert(!results.has(i))
                results.set(i,show(answer))
            })
        }
        const committed=new Map()
        function compare() {
            for (const [i,target] of targets.entries()) {
                const current=E.evaluate(target,q,{...E.scan,use})
                if (current.length!==WAIT && !committed.has(i)) committed.set(i,show(current))
                assert.deepEqual(results.get(i) ?? WAIT,committed.get(i) ?? WAIT,
                    JSON.stringify([sample,i,values.size]))
                checks++
            }
        }
        compare()
        while (inputs.length) {
            const [x,value]=pick(inputs)
            inputs.splice(inputs.findIndex(pair=>pair[0]===x),1)
            values.set(x,value)
            index.wake(x.blockers)
            compare()
        }
    }
    return checks
}

function varied(n,operation,reverse) {
    const concat=operation!=="slice" && operation!=="trimBy"
    const controls=Array.from({length:n},(_,i)=>held(source(i,"X"+i)))
    work={n,operation,reads:0,joins:0,updates:0,registrations:0,checks:0,proofs:0,deliveries:0}
    const index=subscriptions(),counter=E.counters(),values=new Map(),results=[]
    const provider=live({use:x=>{work.reads++;return values.get(x) ?? x}})
    const base=concat ? 1 : 100000
    let h=handle(E.literal(R.span(base,cell(3))),ORDERED,provider,counter)
    const guard=operation==="shared" || operation==="distinct"
    const common=C.producer(),release=[C.retain(common)]
    for (const [i,x] of controls.entries()) {
        if (i===n/2 && (operation==="push" || operation==="pop")) {
            const args=operation==="push" ? [cell(8)] : []
            h=h.issue(L.lower(operation,args.length),args).output
        }
        const args=operation==="slice" ? [cell(0),x] : [x]
        h=h.issue(L.lower(concat ? "concat" : operation,args.length),args).output
        watch(index,h,r=>{assert(!Object.hasOwn(results,i));results[i]=r.length;work.deliveries++})
    }
    for (let step=0;step<n;step++) {
        const i=reverse ? n-1-step : step,x=controls[i]
        let v=cell(operation==="slice" ? n-i : 1)
        if (guard) {
            const producer=operation==="shared" ? common : C.producer()
            if (producer!==common) release.push(C.retain(producer))
            v=part({...node(R.span(0)),producer})
        }
        values.set(x,v)
        index.wake(x.blockers)
    }
    for (const drop of release) drop()
    assert.equal(work.deliveries,n)
    for (let i=0;i<n;i++) {
        const change=i<n/2 ? 0 : operation==="push" ? 1 : operation==="pop" ? -1 : 0
        const expected=guard ? base : operation==="slice" ? n-i :
            operation==="trimBy" ? base-i-1 : base+i+1+change
        assert.equal(results[i],expected,operation+"#"+i)
    }
    assert.equal(counter.nodes[D.EDIT],0)
    assert.equal(work.proofs,0)
    assert(work.checks<2*n*(1+Math.ceil(Math.log2(n))))
    assert(work.updates<=n*(1+Math.ceil(Math.log2(n))))
    return {...work,reverse}
}

const rows=[],combined=[]
for (const n of [512,10000]) for (const op of ["slice","concat"])
    for (const reverse of [false,true]) for (const newest of [false,true])
        rows.push(scale(n,op,reverse,newest))
for (const n of [256,512,1024]) for (const op of ["slice","push","pop","trimBy","shared","distinct"])
    for (const reverse of [false,true]) combined.push(varied(n,op,reverse))
console.log(JSON.stringify({rows,combined,release:release(),early:early(),agreement:agreement(),
    selected:selected(),skips:skips(),proofs:proofs(),linked:selectedLink(),reopen:reopen(),focused:focused(),mixed:mixed(),wrapped:mixed(true)}))
