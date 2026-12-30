// Width and point controls for credited and retained suffixes. Compare
// the pure checkpoint and the shared scalar propagation independently.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"
import { historyJobs,historySteps } from "../reference/array-worlds/work-inputs.mjs"
import * as O from "../reference/array-worlds/index.mjs"
import { E as poison,arr,cells } from "../reference/array-worlds/checks/helpers.mjs"
let work
const reset=()=>work={inputs:0,joins:0,heads:0,blocks:0,updates:0,wakes:0,drops:0,released:0,
    rope:0,spans:0,versions:0,reads:0,placements:0}
reset()
globalThis.countHistory=key=>work[key]++
const tick=(s,k)=>[s,s+"\n    globalThis.countHistory('"+k+"')"]
const receipt=instrumentRuntime([
    ["array/refine.js",[tick("function input(low,high) {","inputs"),tick("function sum(left,right) {","joins"),
        tick("function append(head,width) {","heads"),tick("for (let h=head;h;h=h.rest) {","blocks"),
        tick("for (const user of node.users) {","updates"),tick("node.readers.delete(reader)","wakes"),
        tick("node.source=node.rule=node.other=undefined","drops"),tick("release(head.part)","released")]],
    ["array/rope.js",[tick("function span(length, placement) {","spans"),
        tick("function branch(left, right) {","rope"),
        tick("function read(part, rear) {","reads"),tick("function at(node, index, rear = false) {","placements")]],
    ["array/transfer.js",[tick("function version(frames,selector,root,producer) {","versions")]]
])
const T=await import("../../src/array/refine.js")
const W=await import("../../src/array/width.js")
const R=await import("../../src/array/rope.js")
const F=await import("../../src/array/facts.js")
const L=await import("../../src/array/lower.js")
const D=await import("../../src/array/describe.js")
const E=await import("../../src/array/evaluate.js")
const {LIMIT:M}=await import("../../src/array/coordinates.js")
const {source,held,bad,node,cell,array,apply,edit,copy,part,shape,slot,bound,exact,contents,
    read,e,f,k,p,COMPLETE,HOLE}=await import("./fixture.mjs")
receipt("E1/E3 histories")

function order(n,delivery) {
    const list=Array.from({length:n},(_,i)=>i)
    if (delivery==="reverse") return list.reverse()
    if (delivery==="interleaved") return list.filter(i=>i%2).concat(list.filter(i=>!(i%2)).reverse())
    if (delivery==="shuffled") {
        let seed=1207
        for (let i=n-1;i>0;i--) {
            seed=(Math.imul(1664525,seed)+1013904223)>>>0
            const j=seed%(i+1)
            ;[list[i],list[j]]=[list[j],list[i]]
        }
    }
    return list
}

function prefixes(n,delivery) {
    reset()
    const inputs=[],all=[],expected=[],results=[]
    let head,count=0,max=0,waiting=0,peak=0,dispatches=0
    for (let i=0;i<n;i++) {
        const width=T.input(0,2),previous=head
        head=T.append(head,width)
        inputs.push(width)
        all.push(head)
        count+=i%3
        expected.push(count)
        const before=work.blocks,answer=T.total(head)
        max=Math.max(max,work.blocks-before)
        assert.deepEqual(answer,{low:0,high:2*(i+1)})
        if (!(i%2) && head.rest) assert.equal(head.rest,previous)
        let left=0
        const notify=()=>{
            waiting--
            if (!--left) {
                assert.equal(results[i],undefined)
                const {low,high}=T.total(all[i])
                assert.equal(low,high)
                results[i]=low
                dispatches++
            }
        }
        for (let h=head;h;h=h.rest) {
            T.park(h.part,notify)
            left++
        }
        waiting+=left
        peak=Math.max(peak,waiting)
    }
    // A lookup precedes a fork. A single new block per side points at
    // exactly the same old suffix. No old captured width is overwritten.
    const even=all[n-1]
    assert.equal(T.total(even).high,2*n)
    const fixed1=T.input(3,3),fixed2=T.input(7,7)
    const a=T.append(even,fixed1),b=T.append(even,fixed2)
    assert.equal(a.rest,b.rest)
    assert.equal(a.rest,even)
    assert.equal(T.total(a).low,3)
    assert.equal(T.total(b).low,7)
    const issue=work
    assert(max<=1+Math.floor(Math.log2(n)))
    assert(issue.joins<n)
    assert(peak<16*n)
    reset()
    for (const i of order(n,delivery)) {
        T.resolve(inputs[i],i%3,notify=>notify())
        assert.equal(inputs[i].users,undefined)
        if (!i) assert.equal(results[0],0)
    }
    assert.equal(waiting,0)
    assert.deepEqual(results,expected)
    assert.equal(T.total(even).low,count)
    assert.equal(T.total(a).low,count+3)
    assert.equal(T.total(b).low,count+7)
    assert(work.updates<=n*(1+Math.ceil(Math.log2(n))))
    assert.equal(work.wakes,peak)
    const settlement=work
    reset()
    for (const h of all) T.releaseHead(h)
    T.releaseHead(a)
    T.releaseHead(b)
    for (const x of [...inputs,fixed1,fixed2]) {
        assert.equal(x.uses,1)
        T.release(x)
    }
    assert.equal(work.released,n+2)
    return {n,delivery,max,peak,dispatches,issue,settlement,release:work.released}
}

function expired(n) {
    let first=T.input(0,1),head=T.append(undefined,first)
    const refs=[]
    for (let i=1;i<n;i++) {
        const leaf=T.input(0,1)
        const next=T.append(head,leaf)
        if (!(i%50)) refs.push(new WeakRef(leaf))
        T.releaseHead(head)
        T.release(leaf)
        head=next
    }
    const reader=()=>assert.fail("retired")
    T.park(head.part,reader)
    T.drop(head.part,reader)
    T.releaseHead(head)
    assert.equal(first.users?.size ?? 0,0)
    return {first,refs}
}

async function lifetime(n) {
    reset()
    const {first,refs}=expired(n)
    const released=work
    const remaining=await survivors({widths:refs})
    assert.equal(remaining.widths,0)
    reset()
    T.resolve(first,1)
    assert.equal(work.updates,0)
    return {n,sampled:refs.length,remaining,dropped:released.drops}
}

function matrix() {
    const q=E.counters()
    const scalar=F.expected(held(k),F.NUMBER)
    assert.equal(L.lower("concat",3).kind,D.EDIT)
    const join=(source,args)=>apply(source,"concat",args,{capacity:f,producer:p}).direct
    const a=join(array(),[held(),part(array(bad(e)))])
    assert.equal(E.ask(a,{kind:D.SHAPE},E.scan,q).lo,1)
    const reversed=copy(a,"toReversed")
    assert.equal(E.ask(reversed,{kind:D.RANGE},E.scan,q).use.origins,e)
    assert.equal(E.ask(a,{kind:D.ERROR_BOUND},E.scan,q).has,true)
    const members=[]
    E.ask(a,{kind:D.MEMBERS},E.scan,q,(_,b)=>{
        b.span.visitRuns(x=>members.push([x.origins,b.front,b.rear]))
    })
    assert.deepEqual(members,[[e,0,0]])
    assert.equal(a.producer,p)
    assert.equal(copy(a,"slice",0,0).producer,p)
    assert.equal(shape(join(array(),[scalar])).length,1)
    assert.equal(shape(join(array(),[scalar]),COMPLETE).admission,true)
    assert.equal(shape(join(array(),[bad(e)]),COMPLETE).admission,false)
    const jobs=[0,1,2,3,4,5]
    let checks=0
    for (const i of jobs) for (const j of jobs) {
        const left=jobs.slice(0,i),right=jobs.slice(0,j)
        const model=O.call(arr(),"concat",arr(...left),arr(poison),arr(...right))
        const result=join(array(),[part(array(...left)),part(array(bad(e))),part(array(...right))])
        assert.deepEqual(contents(result),cells(model))
        assert.deepEqual(exact(result),["E"])
        assert.equal(read(result,i),"<E>")
        assert.equal(read(result,-j-1),"<E>")
        checks++
    }
    for (const after of [false,true]) {
        const args=[held(),part(array(bad(e))),held(k)]
        const order=after ? [2,0] : [0,2]
        for (const i of order) {
            const a=join(array(),args)
            assert.equal(bound(a).has,true)
            args[i]=part(array(i))
            const b=join(array(),args)
            assert.equal(bound(b).has,true)
            assert.equal(read(b,i===0 ? 1 : -2),"<E>")
        }
        assert.deepEqual(contents(join(array(),args)),[0,"<E>",2])
    }
    return {checks,q}
}

function doubling() {
    reset()
    let a=array(1,bad(e)),maxReads=0
    for (let i=1;i<=30;i++) {
        a=copy(a,"concat",part(a))
        const n=2**(i+1)
        assert.equal(shape(a).length,n)
        assert.equal(read(a,0),1)
        assert.equal(read(a,-1),"<E>")
        const before=work.reads
        assert.deepEqual(exact(a),["E"])
        maxReads=Math.max(maxReads,work.reads-before)
    }
    const x=apply(a,"concat",[part(a)],{capacity:f}).direct
    assert.equal(x.root.origins,f)
    assert.equal(read(a,1),"<E>")
    assert(maxReads<=2*32+1)
    const sparse=node(R.span(M,HOLE))
    assert.equal(shape(copy(sparse,"concat",part(array()))).length,M)
    assert.equal(apply(sparse,"concat",[cell(0)],{capacity:f}).direct.root.origins,f)
    return {length:shape(a).length,maxReads,...work}
}

function arithmetic() {
    const controls=[-20,-1,0,1,5,10,Infinity]
    let checks=0
    for (const x of controls) for (const y of controls) {
        const a={low:3,high:40,loss:3,removed:1,base:0}
        const b={low:Math.max(0,x),high:Math.max(40,x),loss:Math.max(0,y),removed:Math.max(0,y),base:0}
        if (x===Infinity || y===Infinity) continue
        const result=W.cuts(a,b)
        assert.equal(result.high,Math.max(0,Math.min(b.high,40-b.removed)))
        assert.equal(result.low,Math.max(b.low,3-b.loss))
        assert.equal(W.affineDeletion({low:3,high:6,offset:2},{low:1,high:4,offset:0}),2)
        assert.equal(W.affineDeletion({low:3,high:6,offset:2},{low:1,high:5,offset:0}),undefined)
        checks++
    }
    for (const rooms of [[0,1,2],[10,10,10],[4,5,6,9],[0,0,0,1,9]]) {
        for (let n=1;n<=30;n++) {
            const allowance=W.allowance(n,rooms.slice())
            const covered=x=>rooms.reduce((a,b)=>a+Math.min(x,b),0)
            assert(covered(allowance)<n)
            if (Number.isFinite(allowance)) assert(covered(allowance+1)>=n)
            checks++
        }
    }
    return checks
}

// The same public jobs and checkpoint locations as L0's work suite.
// Retain only three earlier slices. A delivered payload changes one use
// in the provider, never the placement chosen by an earlier slice.
function windows() {
    reset()
    let jobs=0,misses=0,checkpoints=0
    for (const {route,delivery,size,readers,order} of historyJobs()) {
        const tokens=[],ready=new Map(),inputs=[],saved=[]
        const provider={...E.scan,slot:x=>ready.get(x) ?? x}
        const settle=i=>ready.set(inputs[i],cell(i+10))
        const current=array(0,HOLE,2,3),model=arr(0,O.hole,2,3)
        let v=current,m=model
        for (let i=0;i<size;i++) {
            const input=held(source(i,i)),token={i}
            inputs.push(input)
            tokens.push(token)
            if (delivery==="ready") settle(i)
            if (route==="sparse-assignment") {
                const wrong=apply(v,L.assignment,[4,input],{miss:f}).next
                assert.equal(shape(wrong).length,4)
                assert.equal(bound(wrong).has,true)
                assert.equal(edit(wrong,L.repair).frames[0].data,v.frames[0].data)
                assert.equal(shape(copy(wrong,"slice",1)).length,3)
                misses++
            }
            const expected=historySteps(route,i,token)
            for (const [j,[op,...args]] of historySteps(route,i,input).entries()) {
                const values=expected[j].slice(1)
                if (op==="concat") {
                    v=copy(v,op,part(array(...args[0])))
                    m=O.call(m,op,arr(...values[0]))
                } else if (op==="slice") {
                    v=copy(v,op,...args)
                    m=O.call(m,op,...values)
                } else {
                    v=edit(v,op==="length" ? L.lengthWrite : op==="assign" ? L.assignment : op,...args)
                    m=O.edit(m,op,...values)
                }
                assert.equal(shape(v).length,m.length)
            }
            if (readers && i%8===0) {
                saved.push([copy(v,"slice"),O.call(m,"slice")])
                if (saved.length>3) saved.shift()
            }
        }
        for (const phase of [[],order.slice(0,size/2),order.slice(size/2)]) {
            phase.forEach(settle)
            for (const [actual,expected] of [...saved,[current,model],[v,m]]) {
                assert.equal(shape(actual).length,expected.length)
                for (const [i,{data,present}] of expected.cells.entries()) {
                    const x=slot(actual,i).cell
                    const input=typeof data==="object" ? inputs[data.i] : undefined
                    if (input) assert.equal(x,input)
                    assert.equal(x.present,present)
                    const result=E.ask(actual,{kind:D.RANGE,from:i},provider)
                    if (input && !ready.has(input)) assert.equal(result.blockers,input.blockers)
                    else assert.equal(result.use.value,input ? data.i+10 : data)
                }
                checkpoints++
            }
        }
        assert.equal(ready.size,tokens.length)
        jobs++
    }
    assert.deepEqual([jobs,misses,checkpoints],[96,896,1008])
    return {jobs,misses,checkpoints,...work}
}

const sizes=[500,1000,2000,5000,10000],samples=[]
for (const s of sizes) for (const delivery of ["forward","reverse","interleaved","shuffled"])
    samples.push(prefixes(s,delivery))
console.log(JSON.stringify({arithmetic:arithmetic(),matrix:matrix(),doubling:doubling(),samples,windows:windows(),
    gc:await lifetime(10000)}))
