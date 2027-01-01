// The shadow retains every issued node. Each live reader is installed
// exactly once, before the first delivery. No commands are replayed here.
import assert from "node:assert/strict"
import * as C from "../../src/array/capacity.js"
import * as D from "../../src/array/describe.js"
import * as E from "../../src/array/evaluate.js"
import * as F from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import * as R from "../../src/array/rope.js"
import * as S from "../../src/array/scatter.js"
import {handle} from "../../src/array/adapter.js"
import {live,subscriptions,exactWidth} from "../../src/array/incremental.js"
import {survivors} from "./gc.mjs"
import {array,tree,part,cell,held,bad,visible,names,k,j,p,e,f,g,WAIT,ORDERED,PREFIX,COMPLETE} from "./fixture.mjs"

const width={kind:D.SHAPE,threshold:2},deep={kind:D.ERROR_BOUND}
const checks=[[{kind:D.SHAPE},"length"],[width,"length"],[width,"enough"],[deep,"has"],[deep,"exact"]]
for (const policy of [ORDERED,PREFIX,COMPLETE]) for (const field of ["count","first","admission"])
    checks.push([{kind:D.SHAPE,policy},field])

const stats={schedules:0,fields:0,intervals:0,checkpoints:0,collapsed:0}
// Inaccessibility can precede the complete diagnostic. Check its
// origins independently through the exact ErrorBound demand.
const invalid=x=>x ? "inaccessible" : null
function scalar(x,field,q) {
    if (q.policy===COMPLETE && field==="count" && x.admission===false) return "refused"
    if (x[field]===WAIT) return WAIT
    if (field in x) return field==="exact" ? names(x.exact) : x[field]
    return invalid(x.invalid) ?? WAIT
}
function placement(x) {
    return [x.present,x.role,x.coordinate,x.ownFailure?.origins?.id,visible(x)]
}

function compare(index,old,fresh,label) {
    const verify=[]
    for (const [q,field] of checks) {
        let value=WAIT
        const demand=index.watch(old.ask,q,{ready:x=>scalar(x,field,q)!==WAIT,done(answer){
            assert.equal(value,WAIT)
            value=scalar(answer,field,q)
            assert.notEqual(value,WAIT,label+" premature "+field)
        }})
        verify.push(()=>{
            const expected=scalar(fresh.ask(q),field,q)
            assert.deepEqual(value,expected,label+" parked "+field+" "+q.policy)
            assert.deepEqual(scalar(old.ask(q),field,q),expected,label+" replay "+field)
            for (const part of demand.parts) assert(part.keys.size,label+" no input for "+field)
            stats.fields++
        })
    }
    for (const rear of [false,true]) for (const ordered of [false,true]) {
        const requested={kind:D.RANGE,from:0,to:6,rear,ordered}
        let finished=false,error
        const seen=new Map()
        function put(map) {
            return (i,span)=>span.visitRuns((x,n,offset)=>{
                for (let d=0;d<n;d++) {
                    const key=i+offset+d
                    assert(!map.has(key),label+" duplicate "+key)
                    const item=placement(d ? span.at(offset+d) : x)
                    map.set(key,item)
                    // Range grants the captured slot once. A pending
                    // payload has a separate value demand at that slot.
                    if (map===seen && item.at(-1)===WAIT)
                        index.watch(old.ask,{kind:D.RANGE,from:key,rear},{
                            ready:answer=>visible(answer.use)!==WAIT,
                            done:answer=>{item[item.length-1]=visible(answer.use)}
                        })
                }
            })
        }
        const demand=index.watch(old.ask,requested,{take:put(seen),done(answer){
            assert(!finished)
            finished=true
            error=invalid(answer.invalid)
        }})
        verify.push(()=>{
            const expected=new Map(),answer=fresh.ask(requested,put(expected))
            assert.equal(finished,!answer.pending && !answer.residual,label+" range completion")
            if (finished) assert.deepEqual(error,invalid(answer.invalid))
            assert.deepEqual(seen,expected,label+" range "+rear+"/"+ordered)
            for (const part of demand.parts) assert(part.keys.size,label+" no range input")
            stats.intervals++
        })
    }
    return ()=>{ for (const test of verify) test() }
}

function issue(base,name,args=[],ctx) {
    const desc=typeof name==="string" ? L.lower(name,args.length) : name
    return E.issue(desc,base,args,ctx)
}

function write(x) {
    return x?.spans ? {...x,spans:[...x.spans]} : x
}

function run(label,links,schedule) {
    const values=new Map(),supplied=x=>values.get(x) ?? x
    const facts={...E.scan,use:supplied,context:supplied}
    const provider=live({...facts,settled:(_,inputs,ctx)=>
        !ctx?.host?.blockers && !inputs.some(x=>x?.blockers)})
    const index=subscriptions()
    const probes=[]
    for (const [name,link] of Object.entries(links)) {
        const shadow=handle(link,ORDERED,facts),current=handle(link,ORDERED,provider)
        const verify=compare(index,current,shadow,label+"/"+name)
        probes.push(()=>{
            verify()
            const a=E.read(link,provider),b=E.read(link,facts)
            assert.deepEqual(write(a.write),write(b.write))
            assert.deepEqual(a.action,b.action)
            assert.deepEqual(a.plan,b.plan)
            assert.deepEqual(a.item,b.item)
            stats.checkpoints++
        })
    }
    for (const next of [undefined,...schedule]) {
        if (next) {
            const [input,answer]=next
            values.set(input,answer)
            index.wake(input.blockers ?? input.host.blockers)
        }
        for (const probe of probes) probe()
    }
    for (const link of Object.values(links)) {
        assert.equal(link.live.kind,D.ROPE,label)
        stats.collapsed++
    }
    stats.schedules++
}

// Use a fresh issue per schedule. Never let a prior schedule's live
// redirection enter a later run, including through a shared argument.
function parity() {
    const start=held(k),end=held(j)
    for (const a of [cell(0),cell(1),bad(e)]) for (const b of [cell(0),cell(2),bad(f)])
        for (const reverse of [false,true]) {
            const order=[[start,a],[end,b]]
            if (reverse) order.reverse()
            const source=E.literal(tree([7,8]))
            const splice=issue(source,"splice",[start,end,cell(9)])
            const fill=issue(source,"fill",[cell(9),start,end])
            const assigned=issue(issue(source,"slice",[cell(0),end]).result,L.assignment,
                [cell(0),cell(4)],{miss:g}).output
            const gap=E.literal(R.span(0),ORDERED,S.loss(undefined,0,g))
            run("edits "+visible(a)+"/"+visible(b)+"/"+reverse,{
                kept:splice.output,removed:splice.result,fill:fill.output,direct:fill.result,
                reversed:issue(fill.output,"toReversed").result,
                assigned,repaired:issue(assigned,L.repair).output,
                copied:issue(assigned,"slice").result,
                cut:issue(gap,"slice",[cell(0),start]).result
            },order)
        }
    for (const value of [part(array(10,11)),bad(e),cell(9)]) {
        const base=E.literal(tree([bad(g)]))
        const join=issue(base,"concat",[start]).result
        const reversed=issue(join,"toReversed").result
        const linked=issue(base,"concat",[{present:true,link:join}]).result
        run("edge",{join,reversed,linked},[[start,value]])
    }
    for (const host of [{order:[1,0]},{failure:bad(f)}]) {
        const ctx={host:{blockers:j}}
        const sort=issue(E.literal(tree([2,1])),"sort",[cell(1)],ctx)
        run("action",sort,[[ctx,{host}]])
    }
}
function disjoint() {
    // One visitor closes its peer, another finishes on the first span.
    // The remaining reader gets each settled span just once, including
    // when the second change is made during the first delivery.
    const left={...held(k),present:undefined},right={...held(j),present:undefined}
    const input=E.literal(R.join(R.span(1,left),R.join(tree([8]),R.span(1,right))))
    const values=new Map(),reads=[]
    const h=handle(input,ORDERED,live({slot:x=>{reads.push(x);return values.get(x) ?? x}}))
    const index=subscriptions(),whole={kind:D.RANGE,to:3},seen=[],peer=[],ordered=[]
    let cancelled,completed=0
    const put=i=>{
        seen.push(i)
        if (!i) {
            index.close(cancelled)
            values.set(right,cell(9))
            index.wake(j)
        }
    }
    const finish=()=>{completed++}
    index.watch(h.ask,whole,{take:put,done:finish})
    cancelled=index.watch(h.ask,whole,{take:i=>peer.push(i),done:()=>assert.fail()})
    index.watch(h.ask,{...whole,ordered:true},{take:i=>ordered.push(i),done:finish})
    index.watch(h.ask,whole,{take:()=>false,done:x=>assert(x.stopped)})
    assert.deepEqual(seen,[1])
    assert.deepEqual(ordered,[])
    reads.length=0
    index.wake(p)
    assert.equal(reads.length,0)
    values.set(left,cell(7))
    index.wake(k)
    assert.deepEqual(seen,[1,0,2])
    assert.deepEqual(peer,[1])
    assert.deepEqual(ordered,[0,1,2])
    assert.equal(completed,2)
    assert.equal(reads.filter(x=>x===left).length,2)
    assert.equal(reads.filter(x=>x===right).length,2)
    assert.equal(reads.length,5)
    return reads.length
}

function inline() {
    const start=held(),index=subscriptions(),selections=[]
    let current=start
    const facts=live({use:x=>x===start ? current : x,settled:()=>current!==start})
    const h=handle(E.literal(tree([7,8])),ORDERED,facts)
    const output=h.issue(L.lower("fill",3),[cell(9),start,cell(1)]).output
    function take(i,span) {
        span.visitRuns(x=>selections.push([i,x.value]))
        if (i===1) {
            current=cell(0)
            index.wake(k)
        }
    }
    const reader=index.watch(output.ask,{kind:D.RANGE,to:2},{take})
    assert.equal(reader.reader,undefined)
    assert.deepEqual(selections,[[1,8],[0,9]])
    return selections
}

function narrow() {
    const start=held(),index=subscriptions(),base=E.literal(tree([7,8]))
    let current=start
    const facts=live({use:x=>x===start ? current : x,settled:()=>!current.blockers})
    const h=handle(base,ORDERED,facts).issue(L.lower("splice",3),[start,cell(0),cell(9)]).output
    const answers=[]
    for (const field of ["length","admission"])
        index.watch(h.ask,{kind:D.SHAPE,policy:COMPLETE},{ready:x=>x[field]!==WAIT,
            done:x=>answers.push([field,x[field]])})
    assert.deepEqual(answers,[])
    current=held(k,F.OK)
    index.wake(k)
    assert.deepEqual(answers,[["length",3],["admission",true]])
    assert.equal(visible(h.ask({kind:D.RANGE}).use),WAIT)
    current=cell(1)
    index.wake(k)
    assert.equal(visible(h.ask({kind:D.RANGE}).use),7)
    assert.equal(answers.length,2)
    return answers
}

// Cross two held controls before either is delivered. A later selection
// can cease to depend on its own control when the earlier one narrows.
function paired() {
    const edits=t=>[["splice",t,cell(0),cell(6)],["slice",cell(0),t],
        ["fill",cell(3),t],["copyWithin",cell(0),t],["toSpliced",t,cell(0),cell(9)],
        ["trimTo",t],["growTo",t],["setAt",t,cell(7)],["deleteAt",t],["with",t,cell(7)]]
    const veto=x=>F.failed(x,F.ANY,F.SKIP)
    const mixed=(a,b)=>[[0,0],[1,b],[a,2],[a,b]]
    const cases=[
        [F.OK,[[0,0],[1,0],[0,2],[2,1]]],
        [F.OK|F.ORDINARY,mixed(bad(e),bad(g))],
        [F.OK|F.SKIP,mixed(veto(e),veto(g))],
        [F.OK|F.ORDINARY|F.SKIP,[...mixed(bad(e),veto(g)),[0,2],[1,1]]]
    ]
    const before=stats.schedules
    for (const [options,answers] of cases) {
        const first=held(k,options),second=held(j,options)
        for (const [a,...args] of edits(first)) for (const [b,...tail] of edits(second))
            for (const [u,v] of answers) for (const reverse of [false,true]) {
                const source=E.literal(tree([1,2]))
                const middle=issue(source,a,args,{miss:g}).output
                const result=issue(middle,b,tail,{miss:f}).output
                const order=[[first,cell(u)],[second,cell(v)]]
                if (reverse) order.reverse()
                const label=[options,a,b,visible(cell(u)),visible(cell(v)),reverse].join("/")
                run(label,{result},order)
            }
    }
    assert.equal(stats.schedules-before,3600)
}

function mixedControls() {
    const start=held(k),end=held(j,F.OK|F.SKIP,F.NUMBER)
    const zero=cell(0),one=cell(1)
    for (const left of [zero,one,bad(e)]) for (const right of [zero,one,bad(f)])
        for (const reverse of [false,true]) {
            const base=E.literal(tree([1]))
            const small=issue(base,"slice",[zero,start]).result
            const root=issue(base,"with",[end,bad(e)]).result
            const resized=issue(small,L.lower("resize",1),[one]).output
            const insert=issue(small,"splice",[end,zero,cell(9)]).output
            const loss=issue(base,"splice",[bad(e),zero,cell(9)]).output
            const backwards=issue(issue(loss,"growTo",[start]).output,"reverse").output
            const removed=issue(base,"splice",[end,one]).result
            const order=[[start,left],[end,F.expected(right,F.NUMBER)]]
            const label=[visible(left),visible(right),reverse].join("/")
            run("mixed "+label,{
                cut:issue(small,"slice",[end]).result,
                trim:issue(small,"trimBy",[end]).result,
                resized,again:issue(resized,L.lower("resize",1),[one]).output,
                clear:issue(root,L.lower("resize",1),[zero]).output,
                append:issue(removed,"push",[one]).output,
                insert,repaired:issue(insert,L.repair).output,
                clip:issue(backwards,L.lower("resize",1),[one]).output
            },reverse ? order.reverse() : order)
        }
}

function directions() {
    const start=held(k,F.OK),end=held(j,F.OK)
    const source=E.literal(tree([7]))
    for (const operation of ["trimTo","trimBy","growTo"]) {
        for (const reverse of [false,true]) {
            const base=issue(source,operation==="growTo" ? "growTo" : "slice",
                operation==="growTo" ? [start] : [cell(0),start]).output
            const target=issue(base,operation,[end]).output
            const schedule=[[end,cell(operation==="trimTo" ? 0 : operation==="trimBy" ? 1 : 0xffffffff)],[start,cell(1)]]
            if (reverse) schedule.reverse()
            assert.equal(E.read(target).write.changed,WAIT)
            run(operation,{target},schedule)
        }
    }
}

// The link binds a selected Array. A failure *received* instead of an
// Array has no success edge. Observation must never choose between them.
function selectedProducers() {
    let count=0
    for (const warm of [false,true]) for (const collapse of [true,false]) {
        const before=array(3),candidate=C.receiver({...array(7),local:true},before)
        const ticket=candidate.producer,release=C.retain(ticket),reason=bad(e)
        const facts=live()
        if (!collapse) delete facts.adopt
        const base=E.literal(tree([])),v={...array(1),producer:ticket}
        const child=E.snapshot(v,ORDERED),prefix=E.literal(tree([0]))
        const selected={present:true,link:child}
        const copies=[
            issue(base,"concat",[selected]).output,
            issue(prefix,"concat",[part(v)]).output,
            issue(E.snapshot(array(part(v)),ORDERED),"flat",[cell(1)]).output,
            issue(base,"concat",[{present:true,link:issue(child,"slice",[cell(0),cell(0)]).output}]).output
        ]
        const write=issue(E.snapshot(candidate,ORDERED),"fill",[cell(9)])
        const captures=[...copies,write.output,write.result]
        if (warm) for (const link of captures) assert(!E.read(link,facts).value.root)
        C.prove(ticket,reason)
        for (const link of [child,...captures]) {
            assert.equal(E.read(link,facts).value.root,reason)
            assert.equal(E.read(link,facts).value.root,reason)
        }
        const restore=link=>E.read(issue(link,L.repair).output,facts).value
        assert.equal(E.ask(restore(write.output),{kind:D.RANGE}).use.value,3)
        assert.equal(restore(write.result).root,reason)
        const received=issue(base,"concat",[part(C.current(v))]).output
        assert.equal(handle(received,ORDERED,facts).width().length,1)
        assert.equal(handle(received,COMPLETE,facts).traversal().admission,false)
        release()
        count++
    }
    return count
}

function capacity() {
    for (const failure of [undefined,bad(e)]) {
        const producer=C.producer(),release=C.retain(producer)
        const h=handle(E.literal(tree([1,2]),ORDERED,undefined,undefined,producer),ORDERED,live())
        const copy=h.issue(L.lower("slice",2),[cell(0),cell(1)]).output
        const earlier=copy.ask({kind:D.RANGE})
        assert.equal(earlier.use.value,1)
        C.prove(producer,failure)
        assert.equal(earlier.use.value,1)
        if (failure) assert.equal(copy.width().invalid,failure)
        else assert.equal(copy.width().length,1)
        release()
    }
    // A copy still depends on the producer, but only the reached
    // receiver can repair back to its own earlier placements.
    for (const provider of [E.scan,live()]) {
        const before=array(3),current=C.receiver({...array(7),local:true},before)
        const source=E.snapshot(current,ORDERED),target=issue(source,"slice").output
        const direct=E.read(target,provider).value
        assert.equal(direct.producer,current.producer)
        const reason=bad(e)
        C.prove(current.producer,reason)
        assert.equal(C.current(current).baseline,before)
        for (const item of [direct,E.read(target,provider).value]) {
            assert.equal(C.current(item).root,reason)
            assert.equal(C.current(item).baseline,undefined)
        }
    }
    return 4
}

function closing() {
    const index=subscriptions(),got=[]
    const h=handle(E.literal(tree([1,2,3])),ORDERED,live())
    const owner=index.watch(h.ask,{kind:D.RANGE,to:3},{
        take(i,span,reader) {
            got.push(i)
            index.close(reader)
        },
        done:()=>assert.fail()
    })
    assert.deepEqual(got,[0])
    assert(!owner.reader)
    return got
}

function fillInput(at) {
    let start=held(k)
    const provider=live({use:x=>x.blockers===k ? start : x,
        settled:(_,inputs)=>!inputs.some(x=>x.blockers)})
    const input=held(p),index=subscriptions()
    const base=E.literal(tree([7,8]))
    const target=E.issue(L.lower("fill",3),base,[input,start,cell(1)],{},provider.link).output
    const h=handle(target,ORDERED,provider)
    const reader=index.watch(h.ask,{kind:D.RANGE},{take:()=>{}})
    assert(reader.reader)
    start=cell(at)
    index.wake(k)
    assert(!reader.reader)
    return {target,h,ref:new WeakRef(input)}
}

async function unused() {
    const hit=fillInput(0),miss=fillInput(1)
    const alive=await survivors({hit:hit.ref,miss:miss.ref})
    assert.deepEqual(alive,{hit:1,miss:0})
    assert.equal(hit.h.ask({kind:D.RANGE}).use,hit.ref.deref())
    assert.equal(miss.h.ask({kind:D.RANGE}).use.value,7)
    assert.equal(E.read(miss.target,live()).write.changed,false)
    return alive
}

function scalarOwner(operation,reading) {
    const index=subscriptions()
    let control=held(k,F.OK),other=held(j,F.OK),answer
    const provider=live({use:x=>x.blockers===k ? control : x.blockers===j ? other : x,
        settled:(_,inputs)=>!inputs.some(x=>x?.blockers)})
    const payload={},inserted={}
    const h=handle(E.literal(tree([payload])),ORDERED,provider)
    const base=operation==="chain" ? h.issue(L.lower("slice",2),[cell(0),control]).output : h
    let port=operation==="chain" ? base.issue(L.lower("slice",2),[cell(0),other]).output :
        base.issue(L.lower(operation,operation==="slice" ? 2 : 3),[cell(0),control,cell(inserted)]).output
    if (operation==="chain") port=port.issue(L.lower("fill",1),[cell(inserted)]).output
    if (reading) index.watch(port.ask,{kind:D.RANGE},{take:(i,span)=>span.visitRuns(x=>{answer=x.value})})
    else index.watch(port.ask,width,{ready:exactWidth,done:x=>{answer=x.length}})
    function settle() {
        control=cell(1)
        index.wake(k)
        if (operation==="chain") {
            assert.equal(answer,undefined)
            other=cell(0)
            index.wake(j)
        }
        return answer
    }
    return {settle,ref:new WeakRef(payload),inserted:new WeakRef(inserted)}
}

function linkedOwner(depth) {
    const index=subscriptions(),heldControl=held(k,F.OK)
    let control=heldControl,answer
    const provider=live({use:x=>x===heldControl ? control : x})
    const payload={},inserted={}
    const cut=E.issue(L.lower("slice",2),E.literal(tree([payload])),[cell(0),control],{},provider.link)
    let link=E.issue(L.lower("fill",1),cut.output,[cell(inserted)],{},provider.link).output
    for (let i=0;i<depth;i++) link=E.issue(L.lower("concat",1),E.literal(tree([])),[
        {present:true,link}],{},provider.link).output
    const h=handle(link,ORDERED,provider)
    const owner=index.watch(h.ask,{kind:D.SHAPE},{ready:exactWidth,done:x=>{answer=x.length}})
    assert(owner.reader)
    return {refs:[payload,inserted,link].map(x=>new WeakRef(x)),settle(){
        control=cell(1)
        index.wake(k)
        assert(!owner.reader)
        return answer
    }}
}

async function restrictions() {
    const slice=scalarOwner("slice"),splice=scalarOwner("splice"),read=scalarOwner("slice",true)
    const chain=scalarOwner("chain"),one=linkedOwner(1),nested=linkedOwner(32)
    const kept=await survivors({slice:slice.ref,splice:splice.ref,inserted:splice.inserted,read:read.ref,
        chain:chain.ref,tail:chain.inserted,one:one.refs,nested:nested.refs})
    assert.deepEqual(kept,{slice:0,splice:0,inserted:0,read:1,chain:0,tail:0,one:0,nested:0})
    assert.equal(one.settle(),1)
    assert.equal(nested.settle(),1)
    assert.equal(chain.settle(),0)
    assert.equal(slice.settle(),1)
    assert.equal(splice.settle(),1)
    assert.equal(read.settle(),read.ref.deref())
    return kept
}

function waiters() {
    const input={...held(),present:undefined}
    const h=handle(E.literal(R.span(1,input)),ORDERED,live())
    const index=subscriptions()
    function add(destination) {
        return index.watch(h.ask,{kind:D.RANGE},{take:i=>destination.push(i)})
    }
    const kept=[],closed=[],a=add(kept),b=add(closed)
    index.close(b)
    return {index,a,b,refs:{kept:new WeakRef(kept),closed:new WeakRef(closed)}}
}

async function release() {
    const {index,a,b,refs}=waiters()
    const before=await survivors(refs)
    assert.deepEqual(before,{kept:1,closed:0})
    index.close(a)
    const after=await survivors(refs)
    assert.deepEqual(after,{kept:0,closed:0})
    assert(!a.reader && !b.reader)
    return {before,after}
}

parity()
paired()
mixedControls()
directions()
console.log(JSON.stringify({...stats,resumedSlots:disjoint(),inline:inline(),narrow:narrow(),
    selected:selectedProducers(),capacity:capacity(),closing:closing(),unused:await unused(),restrictions:await restrictions(),release:await release()}))
