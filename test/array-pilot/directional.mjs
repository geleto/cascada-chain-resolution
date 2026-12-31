// Directional growth, rear coordinates, counted ranges and the D31
// arithmetic witnesses. All method inputs here are already converted.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"
import * as L0 from "../reference/array-worlds/index.mjs"
import { cells, E, F, G } from "../reference/array-worlds/checks/helpers.mjs"
let work
const reset=()=>work={bounds:0,folds:0,spans:0,visits:0,links:0,images:0,thresholds:0}
reset()
globalThis.measureSizes=key=>{work[key]++}
const tick=(s,key)=>[s,s+"\n    globalThis.measureSizes('"+key+"')"]
const receipt=instrumentRuntime([
    ["array/width.js",[tick("function project(map, n) {","bounds"),tick("function compose(a, b) {","folds")]],
    ["array/rope.js",[tick("function span(length, placement) {","spans"),
        tick("const back=rear!==node.reversed","visits")]],
    ["array/evidence.js",[tick("function branch(bit, left, right) {","links")]],
    ["array/container.js",[tick("function spreadLeft(set,n,end) {","images")]],
    ["array/observe.js",[tick("function shape(v,policy,threshold) {","thresholds")]]
])
const W=await import("../../src/array/width.js")
const T=await import("../../src/array/refine.js")
const V=await import("../../src/array/layout.js")
const R=await import("../../src/array/rope.js")
const S=await import("../../src/array/scatter.js")
const L=await import("../../src/array/lower.js")
const D=await import("../../src/array/describe.js")
const H=await import("../../src/array/evaluate.js")
const U=await import("../../src/array/facts.js")
const { LIMIT:M }=await import("../../src/array/coordinates.js")
const {bad,held,e,k,p,f,g,array,apply,edit,copy,node,shape,slot,exact,read,source,part,
    WAIT,HOLE,COMPLETE,ORDERED,contents,cell,names}=await import("./fixture.mjs")
receipt("D31")
const enough=(v,threshold)=>H.ask(v,{kind:D.SHAPE,threshold}).enough
const sparse=n=>node(R.span(n,HOLE))

function cases() {
    // Contraction can have a decided length but no decided identity.
    // In the empty world there is no directional length write.
    for (const [name,n] of [["trimTo",0],["trimBy",1]]) {
        for (const [end,changed] of [[held(k,U.OK),WAIT],[0,false],[1,true]]) {
            const before=copy(array(1),"slice",0,end)
            const after=apply(before,name,[n])
            assert.equal(shape(after.next).length,0)
            assert.equal(after.write.changed,changed)
        }
    }
    const a=array("A","B")
    for (const op of ["growTo","growBy"]) {
        const outcome=apply(a,op,[held()])
        assert.equal(read(outcome.next,0),"A")
        assert(outcome.direct.root.blockers)
        const x=edit(a,op,bad(g))
        const old=apply(x,L.assignment,[2,9],{miss:e}).next
        const y=edit(old,"trimTo",0)
        assert.equal(shape(y,ORDERED).count,1)
        assert.equal(shape(old,ORDERED).first,2)
        assert.deepEqual(contents(edit(y,L.repair)),["<G>"])
        assert.deepEqual(exact(edit(y,L.lengthWrite,0)),[])
        assert.deepEqual(exact(edit(x,"trimBy",1)),["G"])
        assert.deepEqual(exact(edit(x,L.lengthWrite,1)),[])
        assert.deepEqual(exact(copy(edit(x,"push","T"),"sliceCount",-1,1)),[])
        assert.equal(apply(x,"growTo",[2]).write.changed,false)
        assert.equal(apply(x,"trimTo",[2]).write.changed,false)
    }
    for (const op of ["trimTo","trimBy"]) {
        assert.equal(read(edit(a,op,held()),0),WAIT)
        assert.equal(apply(array(),op,[bad(g)]).write.changed,false)
        const loss=edit(a,op,bad(g))
        assert.equal(shape(loss,COMPLETE).admission,false)
        assert.deepEqual(contents(loss),["<G>","<G>"])
        assert.deepEqual(exact(edit(edit(loss,L.assignment,0,"Y"),"trimTo",1)),[])
    }
    const pending=edit(array("A","B","C","D"),"splice",1,held())
    const grown=edit(pending,"growTo",3)
    assert.equal(read(edit(grown,L.assignment,2,"X"),2),"X")
    assert.equal(read(edit(pending,"trimTo",3),3),undefined)
    const stretched=copy(array("A"),"concat",part(copy(array("X","Y","Z"),"slice",0,held())),
        part(array("B","C","D")))
    for (const [t,answer] of [[4,true],[8,false],[5,WAIT],[NaN,false],[-Infinity,true],[Infinity,false]])
        assert.equal(enough(stretched,t),answer)
    assert.equal(enough(a,2.5),false)
    assert.equal(enough(array(1,2,3),2.5),true)
    const holes=edit(stretched,"growBy",2)
    assert.equal(read(holes,-3),"D")
    assert.equal(slot(holes,-2).cell.present,false)
    assert.equal(read(edit(stretched,"trimBy",2),-1),"B")
    assert.equal(read(edit(stretched,"setAt",-2,"W"),-2),"W")
    assert.equal(slot(edit(stretched,"deleteAt",-2),-2).cell.present,false)
    assert.equal(read(stretched,-2),"C")
    assert.equal(read(edit(copy(a,"concat",part(copy(array("C","D"),"slice",0,held()))),
        "fillCount","X",-3,2),1),"X")
    const optional=copy(a,"concat",part(copy(array("C"),"slice",0,held())))
    const maybe=apply(optional,"setAt",[2,"Z"],{miss:g})
    assert.equal(read(maybe.next,0),"A")
    assert.equal(shape(maybe.next,COMPLETE).admission,true)
    assert.equal(shape(maybe.next,ORDERED).count,3)
    assert(maybe.direct.root.blockers)
    const x=edit(array(1,2,3,4),"copyWithinCount",0,held(),1)
    assert.equal(read(x,0),WAIT)
    for (let i=1;i<4;i++) assert.equal(read(x,i),i+1)
    assert.equal(apply(a,"fillCount",[bad(f),2,U.expected(bad(e),U.NUMBER)]).write.changed,false)
    assert.equal(apply(a,"copyWithinCount",[0,0,bad(f)]).write.changed,false)
    assert.equal(apply(a,"fillCount",[7,1]).write.changed,false)
    const cut=copy(array(bad(f),"B",bad(g)),"sliceCount",bad(e),2)
    assert.deepEqual(contents(cut),["<E+F+G>","<E+G>"])
    assert.equal(read(copy(a,"sliceCount",held(),1),1),undefined)
    const empty=node(R.span(0),S.loss(undefined,0,g))
    for (const [start,count,expected] of [[0,1,["G"]],[1,1,[]],[bad(e),1,["E","G"]],[bad(e),0,[]]])
        assert.deepEqual(exact(copy(empty,"sliceCount",start,count)),expected)
    const both=copy(empty,"concat",part(array("X")),part(node(R.span(0),S.loss(undefined,0,f))))
    for (const [s,c,expected] of [[0,1,["G"]],[-1,1,["F"]],[0,2,["F","G"]],[0,0,[]]])
        assert.deepEqual(exact(copy(both,"sliceCount",s,c)),expected)
    const clipped=copy(copy(array("A","B"),"concat",part(empty)),"sliceCount",bad(e),1)
    for (const at of [0,1]) assert.deepEqual(names(S.summarize(clipped.frames[0].gaps,at,at,true)),["G"])
    const ordered=copy(copy(array("A","B"),"concat",part(empty)),"slice",bad(e))
    assert(!S.summarize(copy(ordered,"slice",0,1).frames[0].gaps,1,1))
    for (const n of [0,M-1,M]) {
        const x=sparse(n)
        for (const [op,count] of [["growTo",n],["trimTo",n],["growBy",0],["trimBy",0]]) {
            assert.equal(edit(x,op,count),x)
        }
        if (n>0) {
            const y=edit(x,"setAt",-1,7)
            assert.equal(slot(y,-1).cell.value,7)
            assert.equal(shape(y).length,n)
            assert.equal(edit(x,"deleteAt",-1),x)
        }
    }
    const full=sparse(M)
    assert.equal(edit(full,"growTo",bad(e)),full)
    assert.deepEqual(exact(apply(full,"growBy",[1],{capacity:f}).direct),["F"])
    return {liveLengths:[4,7],thresholds:[2.5,4,5,8],sparse:[0,M-1,M]}
}

function examples() {
    const terms=[0,1,-1,3,-4,Infinity,-Infinity,2**53+1,-(2**53)-2,Number.MAX_VALUE]
    const map=new Map([[E,bad(e)],[F,bad(f)],[G,bad(g)],[L0.hole,HOLE]])
    let checks=0
    for (let n=0;n<=5;n++) {
        const data=[F,L0.hole,"Z",G,undefined].slice(0,n)
        const source=L0.literal(data)
        const test=array(...data.map(x=>map.get(x)??x))
        for (const op of ["sliceCount","slice"]) for (const s of [...terms,E]) for (const c of [...terms,G]) {
            const args=[s,c],o=L0.call(source,op,...args),x=copy(test,op,...args.map(x=>map.get(x)??x))
            assert.equal(shape(x).length,o.length)
            const model=cells(o)
            for (let i=0;i<model.length;i++) {
                const actual=slot(x,i).cell.present ? read(x,i):L0.hole
                assert.equal(actual,model[i])
                assert.equal(slot(x,-(model.length-i)).cell.present,model[i]!==L0.hole)
            }
            checks++
        }
    }
    return checks
}

function sizes(n) {
    let map=W.projection(0),actual=0
    const source=T.input(0,n)
    let tail=T.retain(source)
    const sent=[]
    reset()
    for (let i=1;i<=n;i++) {
        const rule=W.resize(true,false,i)
        map=W.compose(map,rule)
        actual=Math.max(i,actual)
        const next=T.map(tail,rule)
        const out={frames:[V.variable(k,next.low,next.high)]}
        if (enough(out,i)) sent.push(i)
        if (i<n) assert.equal(enough(out,i+1),WAIT)
        T.release(tail)
        tail=next
    }
    assert.equal(sent.length,n)
    assert.equal(tail.low,n)
    assert.equal(W.project(map,0),actual)
    assert(!source.users.size,"saturated threshold releases every prior cut")
    const composed={...work}
    reset()
    const unresolved=T.input(0,n)
    let last=T.retain(unresolved)
    for (let i=1;i<=n;i++) {
        const rule=W.resize(true,true,1)
        const next=T.map(last,rule)
        T.park(next,i)
        T.release(last)
        last=next
    }
    const issue={...work}
    reset()
    let wakes=0
    T.resolve(unresolved,3,(i,value)=>{
        assert.equal(i,++wakes)
        assert.equal(value,i+3)
    })
    assert.equal(wakes,n)
    assert.equal(work.bounds,n)
    return {n,composed,issue,wakes,settled:{...work}}
}

function slices(n,op,count) {
    let a=node(R.join(R.span(1,bad(f)),R.join(R.span(2,cell("A")),R.span(1,bad(g)))),
        S.loss(undefined,4,k,2,2))
    reset()
    for (let i=0;i<n;i++) {
        const start=bad(source(100+i,i))
        a=count===undefined ? copy(a,op,start) : copy(a,op,start,count)
    }
    const issue={...work},{data,gaps}=a.frames[0],width=count??4
    assert.equal(data.length,width)
    assert.equal(slot(a,0).cell.origins.size,n+2)
    assert.equal(slot(a,-1).cell.origins.size,n+1)
    for (let gap=0;gap<=width;gap++) assert.equal(S.summarize(gaps,gap,gap,true),gap<=2?k:undefined)
    assert.equal(S.first(gaps),0)
    return {op,n,width,issue}
}

function magnitude(n) {
    const a=array(1,2,3,4)
    reset()
    assert.deepEqual(contents(copy(a,"slice",-n,n)),[1,2,3,4])
    assert.deepEqual(contents(apply(a,"splice",[-n,n],{}).direct),[1,2,3,4])
    assert.deepEqual(contents(edit(a,"copyWithin",1,-n,n)),[1,1,2,3])
    assert.deepEqual(contents(edit(a,"copyWithinCount",-n,1,n)),[2,3,4,4])
    const x=copy(a,"sliceCount",bad(e),n)
    assert.equal(shape(x).length,4)
    const y=copy(node(R.span(n,bad(f))),"sliceCount",bad(e),2)
    assert.equal(read(y,-1),"<E+F>")
    return {n,...work}
}

function clipped() {
    const pending=source(88,{key:true}), old={a:1}
    const v=edit(array(old,1,held(p)),"growTo",held(pending))
    const capture=copy(v,"slice",0,1)
    const gone=edit(v,L.lengthWrite,0)
    const selected=copy(edit(array(old,bad(g)),"trimBy",1),"slice",0,0)
    return {refs:{pending:new WeakRef(pending.source),old:new WeakRef(old)},capture,gone,selected}
}
async function checkRelease() {
    const sample=clipped()
    const before=await survivors(sample.refs)
    assert.deepEqual(before,{pending:0,old:1})
    assert.equal(read(sample.capture,0),sample.refs.old.deref())
    sample.capture=undefined
    const after=await survivors(sample.refs)
    assert.equal(after.old,0)
    assert.deepEqual(exact(sample.gone),[])
    assert.deepEqual(exact(sample.selected),[])
    return {before,after}
}
const widths=[5000,10000]
const counts=widths.flatMap(n=>[slices(n,"slice"),slices(n,"sliceCount",2)])
for (let i=0;i<2;i++) for (const field of ["spans","visits","images","links"])
    assert(counts[i+2].issue[field]<=2.5*counts[i].issue[field])
console.log(JSON.stringify({cases:cases(),l0:examples(),arithmetic:[1000,1e6,1e9].map(magnitude),
    sizes:widths.map(sizes),counts,gc:await checkRelease()}))
