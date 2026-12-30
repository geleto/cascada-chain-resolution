// D26. Independent compressed supports overlap without a distinct-gap
// union. Check the same mask families at a point and as one terminal.
import assert from "node:assert/strict"
import { survivors } from "./gc.mjs"
import { plane, overlay, bits, range } from "./pattern-input.mjs"
import * as S from "../../src/array/scatter.js"
import * as R from "../../src/array/rope.js"
import { fixed } from "../../src/array/layout.js"
import { repaired } from "../../src/array/recovery.js"
import { project } from "../../src/array/traversal.js"
import { ORDERED } from "../../src/array/facts.js"
import { contribution, visitEvidence } from "../../src/array/evidence.js"
import { LIMIT } from "../../src/array/coordinates.js"

const E=contribution(1,"E"), X={present:true,value:"X"}
const view=part=>project({frames:[part]},ORDERED)
const names=group=>{
    const values=[]
    visitEvidence(group,x=>values.push(x))
    return values.sort()
}
function irregular(d) {
    let s=23
    const draw=() => s = Math.imul(s,1664525)+1013904223 >>> 0
    return range(3*d).map(() => {
        const clause = new Map()
        while (clause.size<3) {
            const i=Math.floor(d*draw()/2**32), v=draw()>>>31
            if (!clause.has(i)) clause.set(i,v)
        }
        return [...clause]
    })
}
const paired = d => range(d/2).flatMap(i => [[[i,0],[i+d/2,1]], [[i,1],[i+d/2,0]]])

function build(d,clauses,width,distinct) {
    const n=width*2**d
    let set
    const refs=clauses.map((clause,i)=>{
        const ref=distinct ? contribution(i,"E"+i) : E
        const part=plane(d,width,width===1 ? 0 : i,clause,ref)
        assert.equal(n,part.length)
        assert(n+part.length<=LIMIT)
        set=overlay(set,part)
        return ref
    })
    return {set,refs,n}
}

function measure(d,clauses,width,distinct) {
    const start=performance.now()
    const {set,n,refs}=build(d,clauses,width,distinct)
    const created=performance.now()
    const data=R.span(n,X)
    const frame=fixed(data,set)
    const q=view(frame)
    assert.equal(q.count,n+1)
    assert.equal(q.at(n-1).value(),X)
    assert.equal(q.at(n-1).loop.last,false)
    const terminal=q.at(n)
    const first=Math.min(...clauses.map((mask,i)=>(width===1 ? 0 : i)+
        width*mask.reduce((b,[p,v])=>b+v*2**p,0)))
    assert.equal(terminal.source.errorPosition,first)
    const expected=[...new Set(refs.map(x=>x.source))].sort()
    assert.deepEqual(names(terminal.value().origins),expected)
    const collected=performance.now()
    const samples=d<=12 ? range(n) : [0,1,first,first+1,n/2,n-2,n-1]
    const flipped=S.reflect(set,n)
    for (const i of samples) {
        const bits=Math.floor(i/width)
        const at=clauses.flatMap((c,j)=>(width===1 || j===i%width) &&
            c.every(([p,v])=>(bits>>p & 1)===v) ? [refs[j].source] : [])
        const selected=[...new Set(at)].sort()
        assert.deepEqual(names(S.summarize(set,i,i,true)),selected)
        assert.deepEqual(names(S.summarize(flipped,n-i,n-i,true)),selected)
    }
    const result=repaired(frame,n+1)
    assert.equal(result.gaps,undefined)
    assert.equal(result.lo,n+1)
    assert.equal(R.at(result.data,n-1),X)
    assert.deepEqual(names(R.at(result.data,n).origins),expected)
    const full=fixed(R.span(LIMIT,X),S.expand([{length:n,set},{length:LIMIT-n}],LIMIT))
    assert.equal(view(full).count,LIMIT+1)
    assert.equal(repaired(full),full)
    return {d,n,width,distinct,causes:expected.length,first,checks:samples.length,
        buildMs:+(created-start).toFixed(2),collectMs:+(collected-created).toFixed(2)}
}

function small() {
    for (const [a,b] of [[11,11],[11,13],[0,0]]) {
        let set
        for (const mask of [a,b]) {
            let child
            for (let i=0;i<4;i++) if (mask & 1<<i) child=S.loss(child,4,E,i,i)
            set=overlay(set,{length:4,width:4,set:child})
        }
        const q=view(fixed(R.span(4,X),set))
        assert.equal(q.count,a|b ? 5 : 4)
        for (let i=0;i<4;i++) {
            assert.equal(q.at(i).value(),X)
            assert.equal(S.summarize(set,i,i,true),(a|b)&1<<i ? E : undefined)
        }
        if (set) assert.equal(q.at(4).value().origins,E)
    }
    let u=S.loss(undefined,0,E)
    for (let i=0;i<53;i++) {
        u=S.expand([{length:0,set:u},{length:0,set:u}],0)
        assert.equal(S.first(u),0)
        assert.equal(S.summarize(u,0,0,true),E)
        assert.equal(u.points.present,1)
        assert.equal(u.head,undefined)
    }
    let doubled=S.expand([{length:0,set:u},{length:1},{length:0,set:u}],1)
    for (let i=0;i<=31;i++) {
        const n=2**i
        const frame=fixed(R.span(n,X),doubled)
        const q=view(frame)
        assert.equal(q.count,n+1)
        assert.equal(q.at(n).value().origins,E)
        if (i===31) {
            const result=repaired(frame)
            assert.equal(result.lo,n+1)
            assert.equal(result.gaps,undefined)
            assert.equal(R.at(result.data,n).origins,E)
        }
        if (i===10 || i===11) for (let r=0;r<n;r++) {
            assert.equal(q.at(r).source.index0,r)
            assert.equal(S.summarize(doubled,r,r,true),E)
        }
        const p={length:n,set:doubled}
        if (i<31) doubled=S.expand([p,p],n*2)
    }
}

function patterns() {
    small()
    const rows=[]
    for (const d of [2,4,8,12,26]) rows.push(measure(d,bits(d),d,false))
    for (const d of [4,8,12,14,18,22,26,30]) {
        for (const formula of d<14 || d===30 ? [paired,bits,irregular] : [irregular]) {
            for (const distinct of [false,true]) {
                const row=measure(d,formula(d),1,distinct)
                rows.push({formula:formula.name,...row})
                if (process.argv.includes("--progress")) console.error(d,formula.name,distinct,row.collectMs)
            }
        }
    }
    return rows
}

function released() {
    const {set,refs,n}=build(14,irregular(14),1,true)
    const capture=repaired(fixed(R.span(n,X),set))
    return {capture,weak:{points:new WeakRef(set.points),ref:new WeakRef(refs.at(-1))}}
}
if (import.meta.main) {
    const held=released()
    assert.deepEqual(await survivors(held.weak),{points:0,ref:1})
    held.capture=undefined
    assert.deepEqual(await survivors(held.weak),{points:0,ref:0})
    console.log(JSON.stringify(patterns()))
}
