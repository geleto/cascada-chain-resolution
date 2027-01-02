// E6. Try an interval per requested occurrence before paying for shared
// suffix projections. Include both position and advance-by-one workloads.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"
let work
const reset=()=>work={projections:0,branches:0,joins:0,descents:0,allocations:0}
reset()
globalThis.rankTouch=k=>{work[k]++}
const tick=(s,k,n=1)=>[s,s+"\n    globalThis.rankTouch('"+k+"')",n]
const receipt=instrumentRuntime([
    ["array/rope.js",[tick("function branch(left, right) {","branches"),
        tick("function join(a, b) {","joins"),
        tick("while (node.left) {","descents",2),tick("while (node.deferred || node.left) {","descents"),
        tick("function span(length, placement) {","allocations")]],
    ["array/ranks.js",[tick("function predecessor({early,late},{lo,hi,width}) {","projections")]]
])
const Q=await import("../../src/array/ranks.js")
const { counted }=await import("../../src/array/coordinates.js")
receipt("rank bounds")

function intervals(edits) {
    const positions=[]
    let visits=0
    for (let i=0;i<edits.length;i++) {
        const source=edits[i]
        for (let j=0;j<source.width;j++) {
            let lo=source.lo+j,hi=source.hi+j
            for (let next=i+1;next<edits.length;next++) {
                const p=edits[next]
                if (p.hi<=lo) lo+=p.width
                if (p.lo<=hi) hi+=p.width
                visits++
            }
            positions.push({lo,hi})
        }
    }
    return {positions,visits}
}
const total=edits=>edits.reduce((n,p)=>n+p.width,0)
function backwards(edits) {
    let remaining=Q.remaining(total(edits))
    const positions=[]
    for (const p of edits.toReversed()) {
        for (let j=p.width-1;j>=0;j--)
            positions.push(Q.bounds(remaining,p.lo+j,p.hi+j))
        remaining=Q.predecessor(remaining,p)
    }
    return positions.reverse()
}
function literal(edits) {
    const lists=[[]],indexes=[]
    let i=0
    for (const p of edits) {
        const group=Array.from({length:p.width},()=>i++)
        indexes.push(...group)
        const previous=lists.splice(0)
        for (const a of previous) for (let start=p.lo;start<=p.hi;start++)
            lists.push(a.toSpliced(start,0,...group))
    }
    return indexes.map(i=>{
        const values=lists.map(row=>row.indexOf(i))
        return {lo:Math.min(...values),hi:Math.max(...values)}
    })
}

function stack() {
    const starts=[1,0,3]
    let comparisons=0
    for (const order of [[2,0,1],[0,1,2],[1,2,0]]) {
        const edits=[0,2,4,6].map(n=>({lo:0,hi:n,width:2}))
        const metadata=edits.flatMap((p,i)=>[0,1].map(j=>({i,j})))
        const before=backwards(edits)
        assert.deepEqual(before,literal(edits))
        assert(!before.some(x=>x.hi===0))
        assert(before.every(x=>x.hi<8))
        for (const i of order) {
            const target=edits[i+1]
            target.lo=target.hi=starts[i]
            const result=backwards(edits)
            assert.deepEqual(result,intervals(edits).positions)
            assert.deepEqual(result,literal(edits))
            if (i===2) {
                assert.deepEqual(result[6],{lo:3,hi:3})
                assert.deepEqual(result[7],{lo:4,hi:4})
                assert(result[6].hi<4)
            }
            if (i===1) assert(result[0].lo>0)
            comparisons+=metadata.length
        }
        const result=backwards(edits)
        const expected=["C","c","A","D","d","B","b","a"]
        for (const [i,x] of result.entries()) {
            assert.equal(x.lo,x.hi)
            const item=metadata[i]
            const index=expected.indexOf(["Aa","Bb","Cc","Dd"][item.i][item.j])
            assert.equal(x.lo,index)
            assert.equal(7-x.hi,expected.toReversed().indexOf("AaBbCcDd"[i]))
        }
    }
    // A negative start at -1 fixes Y's rear distance even when the old
    // crop can leave one to three cells. A separate front cut fixes X.
    for (const width of [1,2,3]) {
        const pos=counted(width+1,-1,0).i
        assert.equal(width+1-pos,1)
        const before=[{lo:0,hi:0,width},{lo:0,hi:width,width:1},{lo:pos,hi:pos,width:1}]
        const y=backwards(before).at(-1)
        assert.equal(y.lo,width)
        before[1].hi=0
        assert.deepEqual(backwards(before)[width],{lo:0,hi:0})
    }
    for (let x=0;x<=2;x++) {
        const a=[{lo:0,hi:0,width:2},{lo:x,hi:x,width:1},{lo:0,hi:3,width:1}]
        const bounds=backwards(a)[2]
        for (const start of [1,2,3]) {
            const hit=bounds.lo>=start ? true : bounds.hi<start ? false : undefined
            assert.equal(hit,x>=start ? true : x+1<start ? false : undefined)
        }
    }
    const split=Q.predecessor(Q.remaining(7),{lo:2,hi:2,width:2})
    assert.equal(Q.contiguous(split,0,5),2)
    assert.equal(Q.contiguous(split,2,3),3)
    return comparisons
}

function generate(n) {
    let seed=8601
    return Array.from({length:n},(_,i)=>{
        seed=(Math.imul(seed,1664525)+1013904223)>>>0
        const at=seed%(i+1)
        return {lo:at,hi:at,width:1}
    })
}
function experiment(n) {
    const edits=generate(n)
    const linear=intervals(edits)
    reset()
    const reverse=backwards(edits)
    const closed={...work}
    assert.deepEqual(reverse,linear.positions)
    // One grant at a time. Settling the newest cut fixes its rank
    // independently of all earlier cuts. Keep only the unassigned rope
    // and the numeric results for issued metadata, shared by two readers.
    const fast=[],slow=[],ready=Array(n)
    let active=Q.remaining(n),steps=0,waits=0
    reset()
    function drain(reader,credit) {
        while (reader.length<credit) {
            steps++
            const slot=ready[reader.length]
            if (slot===undefined) {waits++;return}
            reader.push(slot)
        }
    }
    for (let i=n-1;i>=0;--i) {
        const x=edits[i]
        const position=Q.bounds(active,x.lo)
        assert.equal(position.lo,linear.positions[i].lo)
        assert.equal(ready[position.lo],undefined)
        ready[position.lo]=i
        active=Q.predecessor(active,x)
        drain(fast,n)
        if (i%16===0) drain(slow,n)
    }
    assert.deepEqual(fast,slow)
    assert.equal(new Set(fast).size,n)
    assert(steps<=4*n)
    assert(active.early.present===0 && active.early===active.late)
    const scale=n*(1+Math.ceil(Math.log2(n)))
    assert(closed.descents<6*scale && closed.branches<6*scale)
    return {n,intervalVisits:linear.visits,closed,advancing:{...work,steps,waits}}
}

function retain(n) {
    const released=[],metadata=[]
    let slots=Q.remaining(n)
    for (const cut of generate(n).reverse()) {
        const item={...cut,payload:{opaque:true}}
        if (!(metadata.length%40)) released.push(new WeakRef(item.payload))
        metadata.push(Q.bounds(slots,item.lo))
        slots=Q.predecessor(slots,item)
    }
    return {metadata,released}
}
async function lifetime() {
    const kept=retain(10000)
    const counts=await survivors({payloads:kept.released})
    assert.equal(counts.payloads,0)
    assert.equal(kept.metadata.length,10000)
    return {sampled:kept.released.length,...counts}
}
const rows=[120,240,480,1000,2000,5000,10000].map(experiment)
assert(rows.at(-1).intervalVisits>3.9*rows.at(-2).intervalVisits)
assert(rows.at(-1).closed.descents<2.6*rows.at(-2).closed.descents)
console.log(JSON.stringify({stack:stack(),rows,gc:await lifetime()}))
