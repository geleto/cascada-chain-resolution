// Use a fresh, heap-limited process even for the pure comparison.
// A timeout, signal or OOM must fail the parent, never lose the row.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import * as O from "../reference/array-worlds/index.mjs"
import { E } from "../reference/array-worlds/checks/helpers.mjs"
import * as r from "../../src/index.js"
import { finiteShape } from "../../src/array/flat.js"
import { LIMIT as M } from "../../src/array/coordinates.js"
import { array,part,apply,edit,copy,held,bad,source,e,p,shape,list,
    ORDERED,PREFIX,COMPLETE,HOLE } from "./fixture.mjs"

const ctx=()=>({execution:new r.Execution(),errorContext:"cycle"})
const modes=Object.values(r.CHAIN_MODE)
const depths=[0,1,2,53,92680,92681,1e5,1e6,2147483646,2147483647,1e300]
const clipped=n=>Math.min(M+1,n)
const lost=d=>clipped(d*Math.max(0,d-1)/2)
const expected=d=>clipped(1+(d+1)*(d+2)/2)
const graph=value=>{
    const a=[],b=[]
    a.push(a,b)
    b.push(b,value)
    return a
}

// Each shared placement is read through the live import boundary. Supply
// its outcome to the pilot. Never ask the incumbent for a hazardous flat.
function imported(a,mode,context) {
    const root=new r.Chain(r.import(a,context),context,mode)
    const seen=new Map()
    const read=path=>r.lookupPath(root,path,context)
    function capture(path) {
        const value=read(path)
        if (value instanceof Promise) return held(p)
        if (r.isPoisonError(value)) return bad(e)
        if (!Array.isArray(value)) return value
        if (seen.has(value)) return part(seen.get(value))
        const row={}
        seen.set(value,row)
        const cells=[]
        for (let i=0;i<read([...path,"length"]);i++)
            cells.push(Object.hasOwn(value,i) ? capture([...path,i]) : HOLE)
        Object.assign(row,array(...cells))
        return part(row)
    }
    return {root,read,snapshot:()=>{
        seen.clear()
        return capture([]).array
    }}
}

function measure(v,d,limit=M) {
    const work={bits:0,products:0}
    const result=finiteShape(v.frames[0],d,limit,work)
    assert(work.bits<=1+Math.log2(Math.max(1,d)))
    assert(work.products<=32*(work.bits+1))
    return {...result,work}
}

async function polynomial() {
    let comparisons=0,partial=0
    const results=[]
    for (const [index,mode] of modes.entries()) for (const late of [false,true,"sync"]) {
        for (const failure of [true,false]) {
            const pending=Promise.withResolvers()
            const context=ctx()
            const value=failure ? r.createPoisonError(new Error("E"),context,r.ERROR_KIND.OperationInputFailed) : 1
            let delivered=0
            const sync={then(ok,fail) {
                delivered++
                if (failure) fail(value)
                else ok(value)
            }}
            const source=graph(late==="sync" ? sync : late ? pending.promise : value)
            const data=imported(source,mode,context)
            const model=O.view(O.literal(graph(failure ? E : 1)),O.views[index])
            if (late===true) {
                const old=data.snapshot()
                for (const d of depths) {
                    const early=measure(old,d)
                    // All boundary P's are present. Every earlier P
                    // could still be an empty expansion.
                    assert.equal(early.lo,clipped(2*d+2))
                    assert.equal(early.hi,d<=1 ? expected(d) : M+1)
                    assert.equal(early.overflow,2*d+2>M)
                    assert.equal(early.marked,0)
                    partial++
                }
                const answer=data.read([1,1])
                if (failure) pending.reject(value)
                else pending.resolve(value)
                assert.equal(r.isPoisonError(await answer),failure)
            }
            const known=data.snapshot()
            for (const d of depths) {
                const result=measure(known,d)
                const oracle=O.flatWidth(model,d,M+1)
                assert.equal(result.lo,oracle)
                assert.equal(result.hi,expected(d))
                assert.equal(result.marked,failure ? lost(d) : 0)
                assert.equal(result.overflow,d>=92681)
                assert.equal(!!result.structural,failure && d>1)
                assert(!result.blockers)
                if (d<=2) {
                    const explicit=copy(known,"flat",d)
                    const native=O.call(model,"flat",d)
                    assert.equal(shape(explicit).length,native.length)
                    assert.equal(shape(explicit,COMPLETE).admission,!result.marked)
                    assert.equal(explicit.frames[0].data.marked,result.marked)
                }
                if (mode===modes[0] && late===false && failure)
                    results.push({d,output:result.lo,marked:result.marked,...result.work})
                comparisons++
            }
            if (late==="sync") assert.equal(delivered,1)
        }
    }
    return {comparisons,partial,results}
}

async function other(mode) {
    const A=[],B=[]
    A.push(B)
    B.push(A,A)
    const x=imported(A,mode,ctx()).snapshot()
    const counts=measure(x,53)
    assert.equal(counts.lo,134217728)
    assert.equal(counts.lo,O.flatWidth(O.literal(A),53))
    assert.equal(counts.marked,0)
    for (const n of [1,2]) {
        const ring=[]
        ring.push(ring)
        if (n===2) ring.push(ring)
        const old=imported(ring,mode,ctx()).snapshot()
        const output=measure(old,1e300)
        assert.equal(output.overflow,n===2)
        if (n===1) {
            assert.equal(output.lo,1)
            const [[{cell},count]]=output.emitted
            assert.equal(count,1)
            assert.equal(cell.array,old)
        }
    }
    // An empty exit must not be counted as a cell merely because its
    // symbol existed at a higher level.
    const base=[]
    base.push(base,[])
    assert.equal(measure(imported(base,mode,ctx()).snapshot(),1e300).lo,2)
    for (const v of [new Error("E"),1]) {
        const C=[],h=Promise.withResolvers()
        C.push(C,h.promise,1)
        const info=imported(C,mode,ctx())
        const q=measure(info.snapshot(),1,4)
        assert.deepEqual([q.lo,q.hi,q.overflow],[4,5,false])
        const read=info.read([1])
        if (v instanceof Error) h.reject(v)
        else h.resolve(v)
        await read
        const next=info.snapshot(),known=measure(next,1,4)
        assert.deepEqual([known.lo,known.hi,known.overflow],[5,5,true])
        assert.equal(known.marked,Number(v instanceof Error))
        assert.equal(shape(copy(next,"flat",1)).length,5)
    }
    const c=["X"]
    c.push(c)
    const captured=imported(["A",c,"B"],mode,ctx()).snapshot()
    const cycle=source(10,"cycle")
    const out=apply(captured,"flat",[Infinity],{cycle}).direct
    assert.deepEqual(list(out),["A","X","<cycle>","B"])
    assert.deepEqual(list(out,PREFIX),["A","X","<cycle>"])
    assert.deepEqual(list(out,COMPLETE),["cycle"])
    const original=array("X")
    const made=edit(original,"push",part(original))
    const done=copy(array("A",part(made),"B"),"flat",Infinity)
    for (const policy of [ORDERED,PREFIX,COMPLETE]) assert.deepEqual(list(done,policy),["A","X","X","B"])
    return counts.work
}

async function cow(mode) {
    const root=[],context=ctx()
    root.push(root)
    const a=new r.Chain(r.import({a:root,b:[]},context),context,mode)
    const at=key=>r.lookupPath(a,[key],context)
    const push=(key,x)=>r.run(a,[key],"push",[x],context,{mutationScopeDepth:1})
    const h=Promise.withResolvers()
    r.assignPath(a,["old"],at("a"),context)
    r.assignPath(a,["f"],r.run(a,["old"],"flat",[h.promise],context,{}),context)
    const count=push("a",7)
    assert.equal(push("b",at("b")),1)
    const b=new r.Chain(r.run(a,["b"],"flat",[1e300],context,{}),context,mode)
    h.resolve(4)
    assert.equal(await count,2)
    const out=await r.export(a,[],context)
    assert.deepEqual(await r.export(b,[],context),[])
    assert.equal(out.a[0],out.old)
    assert.equal(out.old[0],out.old)
    assert.notEqual(out.a[0],out.a)
    assert.equal(out.f[0],out.old)
    assert.deepEqual(out.b,[[]])
    assert.equal(root.length,1)
    return true
}

if (process.argv.includes("--isolated")) {
    console.log(JSON.stringify({polynomial:await polynomial(),other:await Promise.all(modes.map(other)),
        cow:await Promise.all(modes.map(cow))}))
} else {
    const output=execFileSync(process.execPath,["--unhandled-rejections=strict","--max-old-space-size=128",
        fileURLToPath(import.meta.url),"--isolated"],{timeout:12000,windowsHide:true,encoding:"utf8"})
    console.log(output.trim())
}
