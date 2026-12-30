// D26. Distinct leading gaps through copy, expansion, ranking and repair.
// Only this experiment knows the clauses. Scatter sees shared blocks.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"
import * as R from "../../src/array/rope.js"
import { contribution } from "../../src/array/evidence.js"
import { LIMIT } from "../../src/array/coordinates.js"

const E=contribution(1,"E")
// Inject the competing *cache*, leaving the descent and partial proofs
// identical. Keep no switch or counters in the candidate.
let trace
globalThis.startTrace=() => trace
const insert = (site,extra) => [site,site+"\n"+extra]
const instrument=instrumentRuntime([["array/start-union.js",[
    insert("function startUnion(inputs) {","const trace=globalThis.startTrace()"),
    insert("const t = nodes[0]","trace?.touch('visits')"),
    insert("for (const block of nodes) {","trace?.touch('proofs')"),
    insert("for (const {block,ref} of inputs) {","trace?.touch('sources')"),
    ["const left = [], right = [], mid = t.left.length",
        "const key=lo===0 && hi===t.length && trace?.key(nodes)\n"+
        "if(key && trace.memo.has(key)) {trace.touch('hits');return Math.min(cap,trace.memo.get(key))}\n"+
        "const left = [], right = [], mid = t.left.length"],
    ["return a+b","if(key && a+b<cap) trace.save(key,a+b)\nreturn a+b"]
]]])
const S=await import("../../src/array/scatter.js")
instrument("aligned count comparison")
function track(work,share) {
    const memo=new Map(), ids=new Map()
    return {
        memo,
        touch(k) { work[k]++ },
        save(k,n) { memo.set(k,n); work.kept=memo.size },
        key(nodes) {
            if (!share) return
            let key=""
            for (const node of nodes) {
                let id=ids.get(node)
                if (id===undefined) ids.set(node,id=ids.size)
                key+=id+","
            }
            work.keys+=nodes.length
            return key
        }
    }
}
const X={present:true,value:"X"}
const zero=R.span(1,X), one={...zero, set:S.loss(undefined,1,E,0,0)}
const range = n => Array.from({length:n},(_,i) => i)
const counters = () => ({visits:0,proofs:0,hits:0,keys:0,kept:0,sources:0})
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
const bits = d => range(d).map(i => [[i,1]])

// Independent count. Stop a branch as soon as a mask matches. Branch
// low-bit first, the opposite order to index descent.
function unmarked(d,clauses) {
    const last = range(d).map(() => [])
    for (const pairs of clauses) {
        let want=0,mask=0,high=0
        for (const [i,v] of pairs) {
            want |= v<<i
            mask |= 1<<i
            high=Math.max(i,high)
        }
        last[high].push([mask,want])
    }
    function branch(i,b) {
        if (i===d) return 1
        let result=0
        for (const k of [b,b|1<<i]) {
            if (!last[i].some(([mask,value]) => (k & mask)===value)) result+=branch(i+1,k)
        }
        return result
    }
    return branch(0,0)
}

function build(d,clauses,width) {
    let joins=0,tiles=0
    const pair = (a,b) => { joins++; return S.pair(a,b) }
    const children=mask => {
        tiles++
        let columns=0
        for (let i=0;i<width;i++) {
            const child=mask & 1<<i ? one : zero
            assert.equal(child.length,1)
            if (child.set) columns |= 1<<i
        }
        return S.tile(width,columns)
    }
    const empty=[children(0)]
    for (let i=1;i<=d;i++) empty.push(pair(empty.at(-1),empty.at(-1)))
    const n = width*2**d, inputs=[]
    let body=R.span(width,X)
    for (let i=0;i<d;i++) body=R.join(body,body)
    for (const pairs of clauses) {
        let block=children(1<<(width>1?inputs.length:0))
        const fields=new Map(pairs)
        for (let i=0;i<d;i++) {
            const bit=fields.get(i)
            block=pair(bit===1 ? empty[i] : block,bit===0 ? empty[i] : block)
        }
        // Fused when every child emits one cell. Old gaps survive the
        // overwrite. Prefix projection and expansion have identity offsets.
        assert.equal(body.length,block.length)
        assert(body.length+block.length<=LIMIT)
        inputs.push({block,ref:E})
    }
    return {inputs,n,joins,tiles,body}
}

function measure(d,clauses,width,expected,share,walk) {
    const {inputs,n,joins,tiles,body}=build(d,clauses,width)
    const work=counters()
    trace=track(work,share)
    const range=S.aligned(inputs)
    trace=undefined
    const order=range(n)
    const first=order.group(0,true)
    assert.equal(first.refs,E)
    assert.equal(order.count(n+1,1),1)
    assert.equal(order.ordinal(first.gap),0)
    assert.equal(work.visits,0)
    const start=performance.now()
    const k=order.count()
    assert.equal(k,expected)
    const ms=+(performance.now()-start).toFixed(2)
    const cold={...work,ms}
    assert.equal(order.count(),k)
    const repeated=work.visits-cold.visits
    // Reuse only the completed answer on the same immutable capture.
    const cache=new WeakMap()
    cache.set(order,k)
    const before=work.visits
    assert.equal(cache.get(order) ?? order.count(),k)
    assert.equal(work.visits,before)
    const sample=[]
    if (walk) {
        let j=0
        for (let i=0;i<n;i++) {
            const b=Math.floor(i/width)
            const yes=clauses.some((c,col) => (width===1 || col===i%width) && c.every(([p,v]) => (b>>p & 1)===v))
            if (yes) {
                assert.equal(order.count(i),j)
                sample.push(i)
                j++
            }
        }
        assert.equal(j,k)
    }
    if (width>1 || walk) {
        const t=Math.floor(k/2), holes=LIMIT-n-t
        assert.equal(Math.min(k,LIMIT-(n+holes)),t)
        const split=order.group(t-1).gap
        const residual=range(n+t,split+1,n,t)
        assert.equal(residual.count(),k-t)
        function cell(view,r,limit) {
            const read=view.item(r,limit,true)
            return read.report ? read.report.refs : read.index
        }
        function test(r,expected) {
            const value=cell(order,r,k)
            const restored=cell(residual,r,k-t)
            assert.equal(restored===E ? E : cell(order,restored,t),value)
            assert.equal(value,expected)
            if (value!==E) assert.equal(R.at(body,value),X)
        }
        if (walk) {
            const full=[],partial=[],restored=[]
            order.visitCells(k,(r,i,ref) => full[r]=ref ?? i)
            order.visitCells(t,(r,i,ref) => partial[r]=ref ?? i)
            residual.visitCells(k-t,(r,i,ref) => restored[r]=ref ?? partial[i])
            assert.deepEqual(restored,full)
            assert.equal(full.length,n+k)
            let j=0
            for (let i=0;i<n;i++) {
                if (sample[j]===i) assert.equal(full[i+j++],E)
                assert.equal(full[i+j],i)
            }
            for (const r of [0,1,split+t-1,split+t,n+k-2,n+k-1])
                test(r,full[r])
        } else {
            // Arithmetic prefix independent of the block implementation.
            const prefix = i => {
                const b=Math.floor(i/d),rest=i%d
                let sum=0
                for (let j=0;j<d;j++) {
                    const half=2**j
                    sum+=Math.floor(b/(2*half))*half+Math.max(0,b%(2*half)-half)
                    if (j<rest && b & half) sum++
                }
                return sum
            }
            for (const i of [0,d,d+1,split,split+1,n/2,n-2,n-1]) {
                const j=prefix(i)
                if (prefix(i+1)>j) test(i+j,E)
                test(i+prefix(i+1),i)
            }
            // pattern-spans.mjs drives the repaired layout through the
            // evaluator, including publication and edits of this suffix.
        }
    }
    return {d,n,k,share,joins,tiles,cold,repeated,all:work}
}

export function small() {
    for (const [a,b,text] of [[11,11,"EXEXXEX"],[11,13,"EXEXEXEX"],[0,0,"XXXX"]]) {
        const order=S.aligned([a,b].map(columns => ({block:S.tile(4,columns),ref:E})))(4)
        assert.equal(order.count()+4,text.length)
        assert.equal(range(text.length).map(r => order.item(r,Infinity,true).report?.refs.source ?? "X").join(""),text)
    }
    let u=S.loss(undefined,0,E)
    for (let i=0;i<53;i++) {
        u=S.expand([{length:0,set:u},{length:0,set:u}],0)
        assert.equal(S.order(u,0).count(),1)
        assert.equal(S.order(u,0).group(0,true).refs,E)
        assert.equal(u.points.present,1)
        assert.equal(u.head,undefined)
    }
    let doubled=S.expand([{length:0,set:u},{length:1},{length:0,set:u}],1)
    for (let i=0;i<=31;i++) {
        const n=2**i
        const q=S.order(doubled,n)
        assert.equal(q.count(),n+1)
        assert.equal(q.item(2*n,Infinity,true).report.refs,E)
        if (i===31) {
            assert.equal(q.count()+n,LIMIT+2)
            assert.equal(q.count(n+1,LIMIT-n),n-1)
            assert.equal(q.group(n-2).gap,n-2)
            const {stored,left}=S.repair(doubled,n,LIMIT)
            assert.equal(stored,n-1)
            assert.equal(S.order(left,LIMIT).count(),2)
            assert.equal(S.order(left,LIMIT).group(1).gap,LIMIT)
        }
        if (i===10 || i===11) for (let r=0;r<=2*n;r++) {
            const v=q.item(r,n+1,true)
            if (r%2) assert.equal(v.index,(r-1)/2)
            else assert.equal(v.report.gap,r/2)
        }
        const p={length:n,set:doubled}
        if (i<31) doubled=S.expand([p,p],n*2)
    }
}

export function patterns() {
    small()
    const rows=[]
    for (const d of [2,4,8,12,26]) rows.push(measure(d,bits(d),d,d*2**(d-1),false,d<=12))
    for (const d of [4,8,12,14,18,22,26,30]) {
        for (const formula of d<14 || d===30 ? [paired,bits,irregular] : [irregular]) {
            const clauses=formula(d), count=formula===paired ? 2**(d/2) : formula===bits ? 1 : unmarked(d,clauses)
            if (d>=14 && formula===irregular) assert.equal(count,[100,194,722,1422,10434][(d-14)/4])
            for (const shared of [false,true]) {
                const row=measure(d,clauses,1,2**d-count,shared,d<=12)
                rows.push({formula:formula.name,...row})
                if (process.argv.includes("--progress")) console.error(d,formula.name,shared,row.cold)
            }
        }
    }
    return rows
}
function released(share) {
    const {inputs,n}=build(14,irregular(14),1)
    trace=track(counters(),share)
    const order=S.aligned(inputs)(n)
    const refs={input:new WeakRef(inputs.at(-1).block),memo:new WeakRef(trace.memo)}
    trace=undefined
    assert.equal(order.count(),n-100)
    return {order,refs}
}
if (import.meta.main) {
    for (const share of [false,true]) {
        const held=released(share)
        assert.deepEqual(await survivors(held.refs),{input:1,memo:1})
        held.order=undefined
        assert.deepEqual(await survivors(held.refs),{input:0,memo:0})
    }
    console.log(JSON.stringify(patterns()))
}
