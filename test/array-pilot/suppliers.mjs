// Cross-check materialized summaries, points and clipped runs. An
// occurrence is identified by its destination, even after a later edit
// has made that destination one alternative of a conditional write.
import assert from "node:assert/strict"
import * as D from "../../src/array/describe.js"
import * as E from "../../src/array/evaluate.js"
import * as F from "../../src/array/facts.js"
import * as R from "../../src/array/rope.js"
import * as L from "../../src/array/lower.js"
import {live,subscriptions,exactWidth} from "../../src/array/incremental.js"
import {handle} from "../../src/array/adapter.js"
import {survivors} from "./gc.mjs"
import {array,node,cell,tree,held,copy,edit,apply,shape,read,slot,part,source,e,k,bad,WAIT,HOLE,COMPLETE,ORDERED} from "./fixture.mjs"

function destinations() {
    const a=apply(array(1,2,3,4),"fill",[7],{token:42}).next
    const b=copy(edit(a,"reverse"),"slice",1,4)
    for (const rear of [true,false]) {
        const got=[],steps=[]
        E.ask(b,{kind:D.RANGE,from:0,to:3,rear},E.scan,null,(i,span)=>{
            span.visitRuns((x,n,j,step)=>{
                steps.push(step)
                for (let d=0;d<n;d++) {
                    const y=span.at(j+d)
                    assert.equal(x.coordinate+d*step,y.coordinate)
                    got.push(y.coordinate)
                }
            })
            assert.equal(span.fold({run:x=>x.coordinate}),span.at(0).coordinate)
        })
        assert.deepEqual(got,rear ? [0,1,2] : [2,1,0])
        assert.deepEqual(steps,rear ? [1] : [-1])
    }
    const data=b.frames[0].data
    const assigned=edit(b,L.assignment,held(),8)
    const sparse=R.stamp(R.span(4,HOLE),x=>({...x,token:43}),3)
    for (let i=0;i<3;i++) {
        assert.equal(R.presentAt(data,i).placement.coordinate,2-i)
        assert.equal(R.absentAt(R.reverse(sparse),i).placement.coordinate,6-i)
        const x=slot(assigned,i).cell
        const coords=F.reduceUses(x,use=>use.token===42 ? [use.coordinate] : [],(a,b)=>a.concat(b))
        assert.deepEqual(coords,[2-i])
    }
    const three=apply(array(1,2,3,HOLE),"fill",[7,0,3],{token:44}).next
    const dense=copy(three,"flat",0),cycle={}
    Object.assign(cycle,edit(three,"push",part(cycle)))
    const projected=node(R.projected(0,3,(i,j)=>R.restrict(data,i,j),(i,rear)=>rear ? i+1 : 3-i))
    for (const [v,rear,expected] of [
        [copy(dense,"concat",held()),false,[0,1,2]],
        [copy(array(),"concat",held(),part(dense)),true,[2,1,0]],
        [copy(cycle,"flat",2),false,[0,1,2,0,1,2,0,1,2]],
        [edit(dense,L.assignment,bad(e),1),false,[0,1,2]],
        [projected,false,[2,1,0]],[projected,true,[0,1,2]]
    ]) {
        const got=[]
        E.ask(v,{kind:D.RANGE,to:expected.length,rear},E.scan,null,(i,span)=>{
            for (let j=0;j<span.length;j++) {
                const point=slot(v,rear ? -1-i-j : i+j).cell
                assert.equal(point.coordinate,span.at(j).coordinate)
                got.push(point.coordinate)
            }
        })
        assert.deepEqual(got,expected)
    }
    const pending=edit(three,L.assignment,held(),9)
    const open=copy(pending,"flat",0),cut=copy(open,"slice",0,3)
    const coordinates=x=>F.reduceUses(x,y=>y.token===44 ? [y.coordinate] : [],(a,b)=>a.concat(b))
    for (const v of [pending,open,cut,copy(cut,"flat",0)]) {
        const got=[]
        E.ask(v,{kind:D.RANGE,to:3,placements:true},E.scan,null,(i,span)=>{
            for (let j=0;j<span.length;j++) {
                const expected=[i+j]
                assert.deepEqual(coordinates(slot(v,i+j).cell),expected)
                assert.deepEqual(coordinates(span.at(j)),expected)
                got.push(...expected)
            }
        })
        assert.deepEqual(got,[0,1,2])
    }
    const reflected=R.reverse(cut.frames[0].data)
    assert.deepEqual(coordinates(R.presentAt(reflected,1).placement),[1])
    const rebased=R.fold(reflected,{restamp:true,empty:R.span(0),combine:R.join,run:(x,k)=>R.span(k,x)})
    assert.deepEqual([0,1,2].map(i=>coordinates(R.at(rebased,i))),[[2],[1],[0]])
    const second=edit(apply(array(1,2,3),"fill",[8],{token:45}).next,"reverse")
    const mixed={selector:k,frames:[copy(three,"slice",0,3).frames[0],second.frames[0]]}
    let seen=0
    E.ask(mixed,{kind:D.RANGE,to:3,placements:true},E.scan,null,(i,span)=>{
        for (let j=0;j<span.length;j++) {
            const both=F.reduceUses(span.at(j),x=>[x.coordinate],(a,b)=>a.concat(b))
            assert.deepEqual(both,[i+j,2-i-j])
            seen++
        }
    })
    assert.equal(seen,3)
    return 19
}

function counts(n) {
    let visits=0
    const before=tree(Array.from({length:n},(_,i)=>cell(i)))
    const base=node(R.stamp(before,x=>{visits++;return {...x,token:1}},0))
    const v=edit(base,L.assignment,held(),7)
    const plus=edit(edit(base,"push",9),L.assignment,held(),7)
    assert.equal(shape(plus,ORDERED).admission,true)
    assert.equal(shape(plus,COMPLETE).count,WAIT)
    assert.equal(shape(v,ORDERED).admission,true)
    // The missing-key rejection may add a terminal without affecting
    // admission or the number of indexed positions.
    assert.equal(shape(v,COMPLETE).count,WAIT)
    assert.equal(shape(edit(v,"reverse")).length,n)
    assert.equal(shape(copy(v,"flat",0)).length,n)
    assert.equal(shape(edit(v,L.deletion,held())).length,n)
    assert.equal(shape(edit(v,"splice",0,1)).length,n-1)
    assert.equal(visits,0)
    assert.equal(read(v,0),WAIT)
    assert.equal(visits,1)
    return visits
}

function placements() {
    const absent=F.choice({...HOLE,blockers:k},HOLE,k)
    assert.equal(slot(edit(array(absent),L.deletion,held()),0).cell.present,false)
    const original={...held(),present:undefined}
    let current=original
    const provider=live({slot:x=>x===original ? current : x,settled:()=>true})
    const h=handle(E.literal(R.span(1,original)),COMPLETE,provider).issue(L.lower("push",1),[cell(9)]).output
    assert.equal(h.traversal().admission,WAIT)
    assert.equal(h.ask({kind:D.ERROR_BOUND}).has,WAIT)
    current=F.marker(e,F.MISSING)
    assert.equal(h.traversal().admission,false)
    assert.equal(h.cursor().evidence(),e)
    assert.equal(h.ask({kind:D.ERROR_BOUND}).exact,e)
    const flagged=F.flag(cell(1),F.failed(e,F.NUMBER))
    const choice=F.choice(flagged,cell(2),k)
    for (const strict of [false,true]) {
        assert.equal(F.compare(choice,cell("text"),strict),WAIT)
        assert.equal(F.compare(F.choice(cell(1),cell(2),k),cell("text"),strict),false)
    }
    return 2
}

function certified() {
    const original={...held(),present:undefined}
    let current=original
    const provider=live({slot:x=>x===original ? current : x,settled:()=>true,
        placementsSettled:()=>current!==original})
    const root=provider.link(E.literal(R.span(1,original)).issued)
    const {output}=E.issue(L.lower("push",1),root,[cell(9)],undefined,provider.link)
    const work=E.counters()
    assert.equal(shape(E.read(output,provider,work).value,COMPLETE).admission,WAIT)
    current=F.marker(e,F.MISSING)
    for (let i=0;i<10;i++) {
        const v=E.read(output,provider,work).value
        assert.equal(shape(v,COMPLETE).admission,false)
        assert.equal(read(v,1),9)
    }
    assert.equal(work.nodes[D.EDIT],2)
    return work.nodes[D.EDIT]
}

function trimmed() {
    const discarded={},kept={...held(),present:undefined}
    let ready=false
    const provider=live({slot:x=>x===kept && ready ? cell(7) : x,
        use:x=>x.blockers && ready ? cell(1) : x})
    const root=provider.link(E.literal(R.join(R.span(1,cell(discarded)),R.span(1,kept))).issued)
    const {result}=E.issue(L.lower("splice",2),root,[cell(1),held(k,F.OK)],undefined,provider.link)
    assert.equal(shape(E.read(result,provider).value).length,WAIT)
    return {refs:{discarded:new WeakRef(discarded)},finish() {
        ready=true
        assert.equal(read(E.read(result,provider).value,0),7)
    }}
}

function sharedNames() {
    let v=array({...cell(8),token:"x"})
    for (let i=0;i<30;i++) v=apply(v,"concat",[part(v)],{token:i}).direct
    let leaves=0
    const width=R.fold(v.frames[0].data,{run:(x,k)=>{leaves++;return k},combine:(a,b)=>a+b})
    assert.equal(width,2**30)
    assert.equal(leaves,1)
    const keys=[0,1,2,3,-2,-1].map(i=>slot(v,i).cell.token)
    assert.equal(new Set(keys).size,keys.length)
    const damaged=edit(v,L.assignment,bad(e),1)
    assert.equal(slot(damaged,-1).cell.token,keys.at(-1))

    // Grouped, variable-width repetitions must also stay shared.
    let open=copy(array({...cell(1),token:"a"}),"concat",held(),{...cell(2),token:"b"})
    for (let i=0;i<24;i++) open=apply(open,"concat",[part(open)],{token:i}).direct
    assert.deepEqual([read(open,0),read(open,-1)],[1,2])
    return {width,leaves}
}

function diamond(n) {
    let root=E.literal(tree([0]))
    const append=L.lower("push",1),join=L.lower("concat",1),cut=L.lower("slice",2)
    for (let i=0;i<n;i++) {
        const a=E.issue(append,root,[cell(1)]).output,b=E.issue(append,root,[cell(2)]).output
        const c=E.issue(join,a,[{present:true,link:b}]).output
        root=E.issue(cut,c,[cell(0),cell(1)]).output
    }
    for (const provider of [E.scan,live()]) {
        const work=E.counters()
        assert.equal(read(E.read(root,provider,work).value,0),0)
        assert.equal(work.nodes[D.ROPE],1)
        assert.equal(work.nodes[D.EDIT],4*n)
    }
    return 4*n
}

function pending(rear,ordered) {
    const index=subscriptions(),received=[]
    let ready=false
    const provider=live({slot:x=>x.blockers && ready ? cell(7) : x})
    const uses=[cell({}),cell({}),{...held(),present:undefined},cell({}),cell({})]
    const data=(rear ? uses.toReversed() : uses).map(x=>R.span(1,x)).reduce(R.join)
    const ask=handle(provider.link(E.literal(data).issued),ORDERED,provider).ask
    const owner=index.watch(ask,{kind:D.RANGE,from:1,to:4,ordered,rear},{
        take(i,span) {received.push([i,typeof span.at(0).value])}
    })
    const refs=Object.fromEntries(uses.map((x,i)=>[i,new WeakRef(x)]))
    function resume() {
        ready=true
        index.wake(k)
        assert(!owner.reader)
        assert.deepEqual(received,ordered ? [[1,"object"],[2,"number"],[3,"object"]] :
            [[1,"object"],[3,"object"],[2,"number"]])
    }
    return {refs,resume}
}

async function retained() {
    const cut=trimmed()
    assert.deepEqual(await survivors(cut.refs),{discarded:0})
    cut.finish()
    for (const rear of [false,true]) for (const ordered of [false,true]) {
        const {refs,resume}=pending(rear,ordered)
        assert.deepEqual(await survivors(refs),{0:0,1:0,2:1,3:+ordered,4:0})
        resume()
        assert.deepEqual(await survivors(refs),{0:0,1:0,2:0,3:0,4:0})
    }
    return 4
}

function widthReader(op) {
    const index=subscriptions(),values=new Map(),seen=[]
    const provider=live({use:x=>values.get(x.blockers) ?? x})
    const signals=[source(44,"A"),source(45,"B")]
    const add=op==="concat",desc=L.lower(op,add ? 1 : 2)
    const value={},first=held(signals[0]),second=held(signals[1])
    const issue=(h,x)=>h.issue(desc,add ? [x] : [cell(0),x]).output
    const raw=E.literal(R.span(1,cell(value)))
    const base=handle(provider.link(raw.issued),ORDERED,provider)
    const h=issue(issue(base,first),second)
    const owner=index.watch(h.ask,{kind:D.SHAPE},{ready:exactWidth,done:x=>seen.push(x.length)})
    function deliver(i) {
        const v=add ? part(array({})) : cell(1)
        values.set(signals[i],v)
        index.wake(signals[i])
        values.delete(signals[i])
        return new WeakRef(v)
    }
    return {index,owner,deliver,seen,refs:{base:new WeakRef(value),ask:new WeakRef(h.ask),
        first:new WeakRef(first),second:new WeakRef(second)}}
}

async function widths() {
    for (const op of ["concat","slice"]) for (const stop of [false,true]) {
        const {index,owner,deliver,seen,refs}=widthReader(op)
        assert.deepEqual(await survivors(refs),{base:0,ask:0,first:1,second:1})
        refs.delivered=deliver(0)
        assert.deepEqual(await survivors(refs),{base:0,ask:0,first:0,second:1,delivered:0})
        if (stop) index.close(owner)
        else deliver(1)
        assert.deepEqual(seen,stop ? [] : [op==="concat" ? 3 : 1])
        assert.deepEqual(await survivors(refs),{base:0,ask:0,first:0,second:0,delivered:0})
        assert(!owner.reader)
    }
    return 4
}

function reentrant() {
    const a=subscriptions()
    let ready=false,delivered=false
    const ask=()=>ready ? {} : {pending:k}
    const error=new Error()
    assert.throws(()=>a.watch(()=>({}),{},{done(){throw error}}),x=>x===error)
    a.watch(ask,{},{done(){delivered=true}})
    ready=true
    a.wake(k)
    assert(delivered)
    return 1
}
console.log(JSON.stringify({destinations:destinations(),placements:placements(),certified:certified(),reads:counts(100000),
    shared:sharedNames(),diamond:diamond(64),retained:await retained(),widths:await widths(),reentrant:reentrant()}))
