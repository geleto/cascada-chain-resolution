// Occurrence proofs under optional input, motion and clipping. Work to
// change positions is separate from the comparison requested by a reader.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"

let work
const reset=()=>work={groups:0,pieces:0,projected:0,placements:0,leaves:0,splits:0,links:0,comparisons:0}
reset()
globalThis.memberTick=k=>work[k]++
const tick=(site,key)=>[site,site+"\n    globalThis.memberTick('"+key+"')"]
const receipt=instrumentRuntime([
    ["array/layout.js",[tick("for (const p of parts.flatMap(p => p.terms ?? p)) {","pieces"),
        tick("const p=work.pop()","groups"),tick("function shift(b,front,back,hi=front,far=back) {","projected")]],
    ["array/rope.js",[tick("function at(node, index, rear = false) {","placements"),
        tick("function branch(left, right) {","links"),tick("function restrict(node, start, end) {","splits"),
        tick("const back=rear!==node.reversed","leaves")]],
    ["array/facts.js",[tick("function compare(cell,needle,strict=false) {","comparisons")]]
])
const F=await import("../../src/array/facts.js")
const E=await import("../../src/array/evaluate.js")
const D=await import("../../src/array/describe.js")
const L=await import("../../src/array/lower.js")
const {find}=await import("./typed.mjs")
const {cell,source,held,array,shape,read,slot,bound,edit,bad,e,f,k,p,WAIT,COMPLETE,apply,copy,
    part,HOLE,tree,node}=await import("./fixture.mjs")
receipt("E3 / guaranteed occurrences")

const optional=(key,value="P")=>copy(array(value),"slice",0,held(key))
const keyAt=i=>source(100+i,i)
const call=(a,...args)=>copy(a,"concat",...args)
function ranges(v) {
    const rows=[]
    E.ask(v,{kind:D.MEMBERS},E.scan,undefined,(index,b)=>{
        const {span,front,lastFront,rear,lastRear}=b
        if (span.length) rows.push([index,front,lastFront,rear,lastRear,span.length])
    })
    return rows
}

function positions(v,x,min=0,back=false) {
    const points=[]
    E.ask(v,{kind:D.MEMBERS},E.scan,undefined,(index,b)=>{
        b.span.visitRuns((u,count,i)=>{
            if (F.compare(u ?? HOLE,cell(x))!==true) return
            const opposite=b.span.length-i-count
            if ((back ? b.rear+opposite : b.front+i)>=min)
                points.push([index,b.front+i,b.lastFront+i,b.rear+opposite,b.lastRear+opposite,count])
        })
    })
    return points
}

function bothEnds() {
    const x=optional(k,"a"),y=optional(p,"b")
    let checks=0
    for (const right of [copy(y,"slice",0),y]) for (const swapped of [false,true]) {
        const a=call(x,part(swapped ? array("X","L") : array("L","X")),part(right))
        const reversed=edit(a,"reverse")
        const offset=swapped ? 0 : 1,back=1-offset
        assert.deepEqual(positions(a,"X"),[[0,offset,offset+1,back,back+1,1]])
        assert.deepEqual(positions(reversed,"X"),[[0,back,back+1,offset,offset+1,1]])
        assert.equal(positions(a,"X",1).length,offset)
        assert.equal(positions(reversed,"X",1,true).length,offset)
        const cropped=copy(a,"slice",1),mirrored=copy(reversed,"slice",1)
        assert.equal(find(cropped,"X").value,swapped ? undefined : true)
        assert.equal(find(mirrored,"X").value,swapped ? true : undefined)
        assert.equal(find(swapped ? cropped : mirrored,"X"),WAIT)
        assert.equal(find(a,"X",true),WAIT)
        assert.equal(find(a,"X",true,true),WAIT)
        checks+=9
    }
    const leading=call(x,part(array(9))),tail=call(array("A"),part(x))
    assert.equal(read(copy(leading,"slice",0,2),-1),9)
    assert.equal(read(copy(leading,"slice",0,1),0),WAIT)
    assert.equal(read(copy(tail,"slice",-2),0),"A")
    const extension=call(array("A"),held(),part(array("X")),held())
    assert.equal(find(extension,"X").value,true)
    const filtered=call(x,part(array(held(p),0,0)))
    assert.equal(read(filtered,2),0)
    const dense=edit(leading,"fill",0)
    assert.equal(read(dense,-1),0)
    assert.equal(read(edit(dense,L.assignment,0,7),-1),WAIT)
    const equal=call(x,part(array(0,-0,NaN,HOLE,NaN)))
    assert(Object.is(read(equal,-4),-0))
    assert(Object.is(read(equal,-5),0))
    assert.equal(positions(equal,NaN).length,2)
    assert.equal(find(equal,NaN).value,true)
    assert.equal(find(array(NaN,0),NaN,true).value,-1)
    assert.equal(find(array(0,-0),0,true,true).value,1)
    assert.equal(find(array(HOLE),undefined,true).value,-1)
    assert.equal(find(array(HOLE),undefined).value,true)
    assert.equal(slot(copy(array(HOLE),"slice"),0).cell.present,false)
    assert.equal(slot(copy(array(HOLE),"toReversed"),0).cell.present,true)
    return checks+17
}

function moving() {
    let total=0
    for (let n=1;n<=6;n++) for (const reverse of [false,true]) for (let from=0;from<=n;from++)
    for (let to=from;to<=n+1;to++) {
        const values=Array.from({length:n},(_,i)=>i)
        let x=edit(array(...values),"splice",held(k,F.OK),0,"X")
        const worlds=Array.from({length:n+1},(_,start)=>values.toSpliced(start,0,"X"))
        if (reverse) {
            x=edit(x,"reverse")
            for (const world of worlds) world.reverse()
        }
        const c=copy(x,"slice",from,to)
        const t=edit(edit(c,"unshift","H"),"push","T")
        const expected=worlds.map(w=>["H",...w.slice(from,to),"T"])
        for (const side of [false,true]) {
            const target=side ? edit(t,"reverse") : t
            const cases=side ? expected.map(a=>a.toReversed()) : expected
            for (const item of [...values,"X","H","T"]) {
                const indices=cases.map(w=>w.indexOf(item))
                const guaranteed=indices.every(i=>i>=0)
                assert.equal(positions(target,item).length,+guaranteed)
                if (guaranteed) assert.equal(find(target,item).value,true)
                total++
            }
            for (let i=0;i<cases[0].length;i++) {
                const first=cases[0][i],agreed=cases.every(w=>w[i]===first)
                assert.equal(read(target,i),agreed ? first : WAIT)
                assert.equal(read(target,i-cases[0].length),agreed ? first : WAIT)
                total+=2
            }
        }
    }
    const protectedTail=x=>copy(edit(x,"splice",held(),0,9),"slice",1)
    assert.equal(find(protectedTail(array(7,8)),8).value,true)
    assert.equal(find(protectedTail(array(8,7)),8),WAIT)
    return total+2
}

function chain(n) {
    let link=E.literal(tree([bad(e)]))
    for (let i=0;i<n;i++) {
        const x=held(keyAt(i))
        link=E.issue(L.lower("concat",2),link,[x,part(array(i))],{capacity:f,producer:p}).output
    }
    reset()
    const cold=E.read(link).value
    const issued=work
    assert(issued.pieces<=5*n)
    reset()
    assert.equal(read(cold,-1),n-1)
    assert.equal(read(cold,0),"<E>")
    const reverse=edit(cold,"reverse")
    assert.equal(read(reverse,0),n-1)
    assert.equal(read(reverse,-1),"<E>")
    const ends=work
    assert(ends.groups<=16)
    reset()
    assert.equal(bound(cold,{cap:1}).has,true)
    assert.equal(bound(reverse,{cap:1}).has,true)
    const parts=ranges(reverse)
    assert.equal(parts.length,n+1)
    const query=work
    assert(query.groups<=12*n)
    reset()
    const answer=E.read(link,{...E.scan,use:x=>x.blockers ? part(array(-x.blockers.source)) : x}).value
    assert.equal(shape(answer).length,2*n+1)
    assert.equal(read(answer,-2),1-n)
    assert.equal(read(answer,0),"<E>")
    assert.deepEqual(ranges(answer),[[0,0,0,0,0,n*2+1]])
    return {n,issued,ends,query,settled:{...work}}
}

function open(n) {
    const first=Array.from({length:n},(_,i)=>i)
    const more=apply(array(),L.open,[],{remaining:2,mayEmitMissingOutput:false,blockers:k})
    const prefix=array(...first)
    reset()
    const a=call(prefix,part(more.next),part(array("A","B")))
    const t=copy(a,"slice",1,-1)
    const middle=copy(t,"slice",1,-1)
    assert.equal(read(t,0),1)
    assert.equal(read(t,-1),"A")
    assert.equal(read(middle,-1),WAIT)
    assert.equal(shape(middle).lo,n-2)
    assert.equal(shape(middle).hi,n)
    assert.equal(shape(middle,COMPLETE).admission,true)
    const reversed=edit(t,"reverse")
    const extended=edit(reversed,"unshift","Y")
    const clipped=copy(extended,"slice",1)
    assert.equal(read(clipped,0),"A")
    assert.equal(read(clipped,-1),1)
    const groups=ranges(clipped)
    assert.deepEqual(groups,[[0,0,0,n-1,n+1,1],[0,1,3,0,0,n-1]])
    assert(work.placements<=6)
    return {n,groups,...work}
}

function run(n) {
    const values=Array.from({length:n},(_,i)=>i)
    const original=node(tree(values))
    reset()
    const a=call(optional(k),part(original))
    const shifted=edit(edit(a,"reverse"),"unshift","head")
    const c=copy(shifted,"slice",3)
    const bands=ranges(c)
    assert.deepEqual(bands,[[0,0,0,0,1,n-2]])
    assert.equal(work.comparisons,0)
    assert.equal(work.leaves,0)
    assert(work.splits<3*Math.ceil(Math.log2(n)))
    const update=work
    reset()
    assert.equal(find(c,0).value,true)
    assert.equal(work.comparisons,n-2)
    return {n,bands,update,search:{...work}}
}

function clipped(n) {
    const refs=[]
    const source=Array.from({length:n},(_,i)=>{
        const value={i}
        if (!(i%50)) refs.push(new WeakRef(value))
        return value
    })
    const a=call(optional(k),part(array(...source)))
    const c=copy(edit(a,"reverse"),"slice",n/2)
    return {refs,c}
}

async function collected(n) {
    const {refs,c}=clipped(n)
    const live=await survivors({kept:refs.slice(0,n/100),expired:refs.slice(n/100)})
    assert.deepEqual(live,{kept:n/100,expired:0})
    assert.equal(read(c,0).i,n/2-1)
    return {n,...live}
}

const sizes=[5000,10000]
console.log(JSON.stringify({both:bothEnds(),moving:moving(),chains:sizes.map(chain),open:sizes.map(open),
    members:sizes.map(run),gc:await collected(10000)}))
