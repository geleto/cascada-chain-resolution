import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { pendingCut, pendingRepair } from "../reference/array-worlds/work-inputs.mjs"
import { survivors } from "./gc.mjs"
import * as R from "../../src/array/rope.js"
import * as W from "../../src/array/width.js"
import * as L from "../../src/array/lower.js"
import * as S from "../../src/array/scatter.js"
import { atGap } from "../../src/array/recovery.js"
import { version } from "../../src/array/transfer.js"
import { counted } from "../../src/array/coordinates.js"
import { bad,held,e,k,f,g,p,array,apply,copy,edit,node,shape,part,exact,read,
    WAIT,ORDERED,PREFIX,COMPLETE,contents,cell } from "./fixture.mjs"

const tick=(s,key)=>[s,s+"\n    globalThis.cutVisit('"+key+"')"]
let work
const reset=()=>work={transfers:0,rules:0,nodes:0,subscriptions:0,wakes:0,drained:0,detached:0}
reset()
globalThis.cutVisit=key=>{work[key]++}
const receipt=instrumentRuntime([["array/refine.js",[
    tick("function projectScalar(rule,n) {","transfers"),
    tick("function input(low,high) {","nodes"),
    tick("result.source=source","rules"),
    tick(";(node.readers ??= new Set()).add(reader)","subscriptions"),
    tick("node.readers.delete(reader)","wakes"),
    tick("user.source=user.rule=undefined","drained"),
    tick("previous.users?.delete(node)","detached")
]]])
const A=await import("../../src/array/refine.js")
receipt("pending cut")

const u=node(R.span(0),S.loss(undefined,0,e))
function resolved({n,cuts},value) {
    const prefix=copy(node(R.span(n,cell(1))),"slice",0,value)
    const capture=copy(prefix,"concat",part(u))
    let v=edit(capture,"growTo",n)
    for (const i of cuts) v=edit(v,"splice",i,0,7)
    return {capture,filled:edit(v,"fill",0)}
}

function ready(v,position,width) {
    assert.equal(shape(v,PREFIX).count,position+1)
    assert.equal(shape(v,ORDERED).count,width+1)
    assert.equal(shape(v,COMPLETE).admission,false)
    assert.deepEqual(exact(v),["E"])
    assert.equal(read(v,0),0)
    assert.equal(read(v,-1),0)
    assert.equal(shape(copy(v,"slice",0,1),COMPLETE).admission,position>0)
    assert.equal(shape(copy(v,"slice",-1),COMPLETE).admission,position<width)
}

// The grow reaches the proved ceiling. Each cut keeps just its first
// shifted gap and its amount. All inserted data are ordinary indexed inputs.
function heldPath(job,r,retain,inspect) {
    const {n,cuts,length}=job
    const root=A.input(0,n)
    const grown=A.map(root,W.resize(true,false,n))
    assert.equal(grown.low,grown.high)
    const fixed=R.span(grown.low,held(k))
    let pos=A.retain(root),value=node(fixed)
    const forks=[],payloads=[],rules=[]
    for (const i of cuts) {
        const item={i},cut=counted(value.frames[0].lo,i,0)
        const output=apply(value,"splice",[i,0,item])
        assert.deepEqual(output.plan.cut,cut)
        const next=A.map(pos,A.insertion(output.plan.cut,1))
        if (inspect && i%997===1) {
            payloads.push(new WeakRef(item))
            rules.push(new WeakRef(next.rule))
        }
        A.release(pos)
        pos=next
        if (retain) forks.push(A.retain(pos))
        value=output.next
    }
    const data=edit(value,"fill",0).frames[0].data
    assert.equal(data.length,length)
    assert.equal(data.height,1)
    for (let j=0;j<r;j++) assert.equal(A.park(pos,j),undefined)
    const exposed=version([atGap(data,pos,e,k)])
    assert.equal(shape(exposed,ORDERED).count,length+1)
    assert.equal(shape(exposed,PREFIX).count,WAIT)
    assert.equal(shape(exposed,COMPLETE).admission,false)
    assert.deepEqual(exact(exposed),["E"])
    const independent=edit(exposed,"resize",0)
    assert.deepEqual(contents(independent),[])
    assert.equal(shape(independent,ORDERED).count,0)
    return {root,pos,data,forks,payloads,rules}
}

function exercise(job,key,r,retain=false) {
    reset()
    const x=heldPath(job,r,retain)
    const {n,cuts,at,length}=job
    const k=typeof key==="number"?key:n
    const issue={...work}
    assert.equal(issue.rules,cuts.length)
    assert.equal(issue.subscriptions,r)
    reset()
    const unrelated=A.input(0,n)
    A.resolve(unrelated,n,()=>assert.fail("unrelated notification"))
    assert.equal(work.transfers,0)
    A.resolve(x.root,k,(id,v)=>{
        assert.equal(id,work.wakes-1)
        assert.equal(v,at(k))
    })
    assert.equal(work.wakes,r)
    assert.equal(work.transfers,cuts.length)
    assert.equal(work.drained,cuts.length)
    for (let i=0;i<x.forks.length;i++) {
        const value=x.forks[i]
        assert.equal(value.low,k+Math.max(0,i+1-(cuts.length-(at(k)-k))))
        assert.equal(value.source,undefined)
        A.release(value)
    }
    const v=version([atGap(x.data,x.pos,e)])
    ready(v,at(k),length)
    assert.equal(A.park(x.pos,0),at(k))
    const {filled,capture}=resolved(job,key)
    ready(filled,at(k),length)
    assert.equal(shape(capture).length,k)
    assert.equal(shape(capture,ORDERED).count,k+1)
    A.release(x.pos)
    A.release(x.root)
    return {n,key:typeof key==="number"?k:"failed",r,retain,issue,settle:{...work}}
}

function repair() {
    const {expected,copies,chunk}=pendingRepair
    for (const source of [chunk[1],bad(f)]) {
        let z=copy(u,"concat",part(array(chunk[0],source)))
        for (let i=1;i<copies;i*=2) z=copy(z,"concat",part(z))
        const before=copy(z,"slice",0,held(k))
        const pending=apply(before,L.repair)
        assert.equal(shape(pending.next).length,WAIT)
        assert.equal(shape(pending.next).hi,9)
        assert.equal(read(edit(pending.next,"push","T"),-1),"T")
        const input=A.input(0,8)
        // Capture the first tie from the source before the open cut.
        const rule=A.storePrefix(S.first(z.frames[0].gaps))
        const count=A.map(input,rule)
        A.park(count,p)
        assert.equal(count.high,9)
        for (const val of [...expected.keys(),bad(g)]) {
            const n=typeof val==="number"?val:8
            const selected=copy(z,"slice",0,val)
            const result=edit(selected,L.repair)
            const projected=A.map(A.input(n,n),rule)
            assert.equal(projected.low,expected[n])
            assert.equal(shape(result).length,projected.low)
            const plan=apply(result,L.repair)
            assert(!plan.write.changed)
            const tail=edit(plan.next,"push","T")
            const reversed=edit(copy(tail,"slice",1),"reverse")
            const oracle=[]
            for (let i=0;i<n;i++) {
                const badP=source!==chunk[1] && i%2
                oracle.push(val===n ? badP?"<F>":chunk[i%2] : badP?"<F+G>":"<G>")
            }
            if (n) oracle.push("<E>")
            assert.deepEqual(contents(result),oracle)
            assert.deepEqual(contents(reversed),[...oracle,"T"].slice(1).reverse())
        }
        // Repetition with no intervening effect retains no extra map.
        let receiver=pending.next
        const same=receiver.frames[0]
        for (let i=0;i<10000;i++) {
            const {next,write}=apply(receiver,L.repair)
            assert(!write.changed)
            assert.equal(next.frames[0],same)
            receiver=next
        }
        A.resolve(input,5,(id,value)=>{
            assert.equal(id,p)
            assert.equal(value,expected[5])
        })
        assert(!input.users && !count.rule)
    }
    return {lengths:expected,repeated:20000}
}

async function lifetime() {
    const job=pendingCut(20000)
    const unrelated=A.input(0,1)
    A.park(unrelated,k)
    const x=heldPath(job,2,false,true)
    const held=await survivors({payloads:x.payloads,rules:x.rules})
    assert.equal(held.payloads,0)
    assert.equal(held.rules,x.rules.length)
    reset()
    A.drop(x.pos,0)
    A.release(x.pos)
    assert.equal(work.detached,0)
    A.drop(x.pos,1)
    assert.equal(work.detached,job.cuts.length)
    assert.equal(x.root.users.size,0)
    const after=await survivors({rules:x.rules})
    assert.equal(after.rules,0)
    assert.equal(unrelated.readers.size,1)
    return {held,after,released:work.detached}
}
const small=[]
for (const n of [4,8]) for (const k of [...Array(n+1).keys(),bad(g)]) {
    const result=exercise(pendingCut(n),k,2,true)
    if (n===4) small.push(pendingCut(n).at(typeof k==="number"?k:n)+1)
}
const scale=[]
for (const edits of [1000,5000,10000]) {
    const job=pendingCut(edits*2)
    for (const [r,retain] of [[1,false],[10000,false],[10000,true]])
        scale.push(exercise(job,edits+1,r,retain))
}
console.log(JSON.stringify({small,scale,repair:repair(),gc:await lifetime()}))
