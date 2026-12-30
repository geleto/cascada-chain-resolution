// D5, D10 and D32. Compare actual import attribution, complete singleton
// delivery, and agreement on still-live origins separately.
import assert from "node:assert/strict"
import { setImmediate as turn } from "node:timers/promises"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"
let work
const reset=()=>work={choices:0,agreement:0,intersections:0,joins:0,proofs:0,diagnostics:0,
    scans:0,typing:0,comparisons:0,spans:0}
reset()
globalThis.agreementWork=key=>{work[key]++}
const tick=(s,key)=>[s,s+"\n    globalThis.agreementWork('"+key+"')"]
const receipt=instrumentRuntime([
    ["array/facts.js",[tick("function agrees(a,b) {","agreement"),tick("function choice(a,b,selector) {","choices"),
        tick("function compare(cell,needle,strict=false) {","comparisons"),
        tick("function expected(input,domain,fallback) {","typing")]],
    ["array/rope.js",[tick("function span(length, placement) {","spans"),
        tick("function read(part, rear) {","scans")]],
    ["array/evidence.js",[tick("function common(a, b) {","intersections"),
        tick("function union(a, b, cache) {","joins"),tick("function identities(group) {","proofs")]],
    ["error.js",[tick("function addLeaf(error) {","diagnostics")]]
])
const F=await import("../../src/array/facts.js")
const R=await import("../../src/array/rope.js")
const L=await import("../../src/array/lower.js")
const E=await import("../../src/array/evaluate.js")
const D=await import("../../src/array/describe.js")
const {common,union,identities}=await import("../../src/array/evidence.js")
const {source,cell,e,f,k,p,w,apply,edit,copy,read,part,slot,array,node,bad,held,tree,contents,shape,
    exact,bound,HOLE,WAIT,ORDERED,COMPLETE}=await import("./fixture.mjs")
const runtime=await import("../../src/index.js")
const {combineErrors,createPoisonError,ERROR_KIND}=runtime
receipt("D5")
const numeric=x=>F.expected(x,F.NUMBER)
const prep=(n,control)=>copy(node(R.span(n,cell(1))),"slice",0,control)
const withTail=(n,tail,control=held())=>edit(prep(n,control),"push",...tail)
const consume=x=>apply(array("B"),"splice",[x,0,"Y"])
const rejected=a=>a.frames.every(x=>!!x.rejection || !!x.certainRejection)
const same=(a,b)=>assert(F.agrees(a,b))

function relevance() {
    const run=x=>apply(array("A","B"),"splice",[x,numeric(bad(e)),"X"])
    const {next,direct}=run(held())
    assert.equal(shape(next,ORDERED).count,3)
    assert.equal(shape(next,COMPLETE).admission,true)
    assert.equal(shape(next).length,WAIT)
    assert.deepEqual([read(next,0),read(next,1)],["A","B"])
    assert.equal(direct.root.blockers,k)
    assert.deepEqual(contents(run(cell(2)).next),["A","B","X"])
    assert.deepEqual(exact(run(cell(2)).next),[])
    assert(rejected(run(cell(1)).next))
    assert(rejected(run(bad(w)).next))
    assert(rejected(run({...held(),maximum:1}).next))
}

function control() {
    let checks=0
    const x=numeric(bad(e))
    for (const y of [x,bad(e),F.expected(bad(e),F.STRING),F.failed(e,F.NUMBER,F.ORDINARY)]) {
        for (const K of [held(),cell(0),cell(1),bad(w),bad(e)]) {
            const a=withTail(1,[x,y],K),c=copy(a,"slice",1,2)
            const taken=K.value===0 ? y : x
            const uncertain=!!K.blockers && !F.agrees(x,y)
            assert.equal(shape(c,COMPLETE).admission,true)
            for (const r of [slot(a,1),slot(c,0),slot(edit(a,"reverse"),-2)]) {
                assert.equal(r.cell.origins,e)
                assert.equal(r.cell.blockers,undefined)
                if (uncertain) assert.equal(r.use,WAIT)
                else same(r.use,taken)
                const after=consume(r.cell).next
                if (uncertain && !F.veto(y)) {
                    assert.equal(F.permission(r.cell),WAIT)
                    assert.equal(shape(after,COMPLETE).admission,WAIT)
                } else {
                    assert.equal(F.permission(r.cell),F.veto(taken))
                    assert.equal(rejected(after),F.veto(taken))
                    assert.deepEqual(exact(copy(after,"slice")),F.veto(taken) ? [] : ["E"])
                    assert.deepEqual(contents(edit(after,L.repair)),F.veto(taken) ? ["B"] : ["B","<E>"])
                }
                assert.equal(F.compare(r.cell,cell("text")),
                    uncertain && F.keyOf(y)&F.STRING ? WAIT : F.keyOf(taken)&F.STRING ? e : false)
                checks++
            }
            if (K.origins===w) assert.deepEqual(exact(a),["E","W"])
            assert.deepEqual(contents(edit(a,"fill",1)),K.blockers ? WAIT : Array(shape(a).length).fill(1))
            assert.deepEqual(exact(c),["E"])
        }
    }
    for (const fallback of [false,true]) {
        const use=F.expected(held(p),F.NUMBER,fallback ? cell(0) : undefined)
        const c=copy(withTail(1,[use,use]),"slice",1,2)
        assert.equal(slot(c,0).use,use)
        assert.equal(slot(c,0).blockers,p)
        assert.equal(bound(c).has,fallback ? false : WAIT)
        assert.equal(F.compare(slot(c,0).cell,cell("s")),false)
    }
    const producer={proof:true}
    assert.equal(F.selected(F.choice(x,{...x,producer},k)),WAIT)
    return checks
}

const entry=(leaf,id)=>F.failed(source(id,leaf),F.ANY,F.ORDINARY,leaf)
function combine(uses) {
    const selected=F.failures(uses,F.STRING).result
    const diagnostic=combineErrors(uses.map(x=>x.diagnostic))
    const ids=diagnostic.errors ? selected.origins : uses.find(x=>x.diagnostic===diagnostic).origins
    return F.delivered(selected,diagnostic,ids)
}

async function attributed(first) {
    const execution=new runtime.Execution(),ctx=errorContext=>({execution,errorContext})
    const delayed=Promise.withResolvers(),left=Promise.withResolvers(),right=Promise.withResolvers()
    const shared={right:right.promise},host=new Error("equivalent")
    const a=new runtime.Chain(runtime.import({left:left.promise,late:delayed.promise},ctx("A")),ctx("read"))
    const second=()=>new runtime.Chain(runtime.import(shared,ctx("B")),ctx("read"))
    let b=first==="B" ? second() : undefined
    delayed.resolve(shared)
    await turn()
    b ??= second()
    left.reject(host)
    right.reject(host)
    const [l,r]=await Promise.all([runtime.lookupPath(a,["left"],ctx("read")),
        runtime.lookupPath(b,["right"],ctx("read"))])
    assert.notEqual(l,r)
    assert.equal(l.errorContext,"A")
    assert.equal(r.errorContext,first)
    assert.equal(l.cause,r.cause)
    const u=entry(l,0),v=entry(r,1)
    const x=numeric(u),y=numeric(combine([u,v])),z=numeric(combine([v,u]))
    same(x,numeric(combine([u,u])))
    assert(!F.agrees(x,y))
    assert(!F.agrees(y,z))
    if (first==="A") {
        assert.equal(y.diagnostic,l)
        assert.equal(z.diagnostic,r)
        assert.equal(y.original.size,2)
        assert.equal(y.origins.size,1)
    } else assert.deepEqual(y.diagnostic.errors,[l,r])
    for (const pair of [[x,y],[y,z]]) for (const K of [held(),cell(0),cell(1),bad(w)]) {
        const a=withTail(1,pair,K)
        const c=copy(a,"slice",1,2)
        for (const selected of [slot(a,1),slot(c,0),slot(edit(a,"reverse"),-2)]) {
            assert.equal(F.compare(selected.cell,cell("text")),false)
            assert.equal(F.permission(selected.cell),true)
            assert(rejected(consume(selected.cell).next))
            if (K.blockers) {
                assert.equal(selected.use,WAIT)
                if (x===pair[0] && first==="A") {
                    assert.equal(selected.cell.diagnostic,l)
                    assert.equal(selected.cell.blockers,undefined)
                }
            } else {
                const expected=K.value===0 ? pair[1] : pair[0]
                same(selected.use,expected)
                assert.equal(selected.use.diagnostic,expected.diagnostic)
            }
        }
    }
    return {first,leaves:y.diagnostic.errors?.length ?? 1}
}

function proofLaw() {
    const sets=Array.from({length:256},(_,mask)=>{
        let group
        for (let i=0;i<8;i++) if (mask&1<<i) group=union(group,source(i,i))
        return identities(group)
    })
    const size=x=>x?.size ?? 0
    for (let a=0;a<256;a++) for (let b=0;b<256;b++) {
        const result=union(sets[a],sets[b])
        assert.equal(size(result),size(sets[a|b]))
        assert.equal(size(common(sets[a],sets[b])),size(sets[a&b]))
        assert.equal(size(common(result,sets[a|b])),size(result))
    }
    return sets.length**2
}

function equivalent(i,ctx,host) {
    return entry(createPoisonError(host,ctx,ERROR_KIND.OperationInputFailed),i)
}
function rolling(n,save) {
    const host=new Error("same"),ctx={errorContext:"same"}
    const spent=[],old=[]
    let v=equivalent(0,ctx,host),saved
    const first=v.diagnostic
    for (let i=1;i<=n;i++) {
        const x=equivalent(i,ctx,host)
        if (i%100===0) spent.push(new WeakRef(x.diagnostic))
        if (i===n/2 && save) saved=v
        if (i%100===0) old.push(new WeakRef(v))
        v=combine([v,x])
        assert.equal(v.diagnostic,first)
        assert.equal(v.original.size,i+1)
    }
    const count=node=>node.left ? 1+count(node.left)+count(node.right) : 1
    const nodes=count(v.original)
    assert(nodes<=2*Math.ceil(Math.log2(n))+1)
    return {v,saved,nodes,refs:{spent,old}}
}

async function retention(n) {
    const result=[]
    for (const save of [true,false]) {
        reset()
        const state=rolling(n,save)
        const before=await survivors(state.refs)
        assert.deepEqual(before,{spent:0,old:Number(save)})
        if (save) assert.equal(state.saved.original.size,n/2)
        state.saved=undefined
        const after=await survivors(state.refs)
        assert.deepEqual(after,{spent:0,old:0})
        assert.equal(state.v.original.size,n+1)
        result.push({n,save,nodes:state.nodes,before,after,...work})
    }
    return result
}

function candidates() {
    const rows=[]
    const ctx={errorContext:"identical"},host=new Error("same")
    const origin=i=>equivalent(i,ctx,host)
    const a=origin(1000),b=origin(1001),c=origin(1002)
    const join=x=>numeric(combine([a,x]))
    const x=join(b),zero=cell(0),object=cell({shared:true})
    const written=f=>Array.from({length:65},(_,i)=>f(i))
    for (const [label,make,wait] of [
        ["filled",()=>Array(65).fill(zero)],
        ["written",()=>written(()=>cell(0))],
        ["changed",()=>written(i=>cell(+(i===32))),true],
        ["signed",()=>written(i=>cell(i===32 ? -0 : 0)),true],
        ["NaN",()=>written(()=>cell(NaN))],
        ["sparse",()=>written(i=>i===32 ? HOLE : cell(undefined))],
        ["managed",()=>Array(65).fill(object)],
        ["shared",()=>Array(65).fill(x)],
        ["independent",()=>written(()=>join(b))],
        ["origin",()=>written(i=>join(i===32 ? c : b)),true],
        ["diagnostic",()=>written(i=>i===32 ? numeric(combine([b,a])) : x),true],
        ["domain",()=>written(i=>i===32 ? F.expected(x,F.STRING) : x),true],
        ["permission",()=>written(i=>i===32 ? {...x,outcomes:F.ORDINARY} : x),true]
    ]) {
        reset()
        const values=make()
        const tail=label==="filled" ? edit(node(R.span(65,HOLE)),"fill",zero) : node(tree(values))
        const result=copy(prep(64,held()),"concat",part(tail))
        const build=work
        reset()
        const {cell:supplier,use}=slot(result,64)
        const point=work
        reset()
        assert.equal(point.diagnostics,0)
        assert.equal(use===WAIT,!!wait)
        if (!wait) same(use,values[0])
        if (label==="sparse") {
            assert.equal(supplier.present,undefined)
            assert.equal(use.value,undefined)
        }
        if (label==="permission") assert.equal(F.permission(supplier),WAIT)
        if (label==="domain") assert.equal(F.compare(supplier,cell("text")),WAIT)
        if (label==="origin") {
            assert.equal(supplier.diagnostic,a.diagnostic)
            assert.equal(supplier.blockers,undefined)
            assert.equal(F.permission(supplier),true)
        }
        reset()
        const clipped=copy(result,"slice",64,65),backward=edit(result,"reverse")
        assert.equal(shape(clipped,COMPLETE).admission,true)
        const frozen=E.snapshot(clipped,F.ORDERED)
        const q={kind:D.RANGE,from:0}
        const certified=E.evaluate(frozen,q)
        assert.equal(certified.cell.present,supplier.present)
        assert.equal(certified.use===WAIT,!!wait)
        assert.equal(slot(backward,-65).use===WAIT,!!wait)
        rows.push({label,build,point,copy:work})
        for (let i=0;i<=64;i++) {
            const selected=copy(prep(64,cell(i)),"concat",part(tail))
            const actual=slot(selected,64)
            same(actual.use,values[64-i])
            assert.equal(actual.cell.present,values[64-i].present)
        }
    }
    const long=copy(prep(64,held()),"concat",part(node(R.span(10**9,x))))
    reset()
    same(slot(long,10**8).use,x)
    assert(work.scans<=1)
    return {rows,long:work}
}

function captured(change) {
    const token=source(42,{held:true}),value=numeric(bad(e))
    const list=Array(65).fill(value)
    if (change) list[28]=bad(e)
    const a=withTail(64,list,held(token))
    return {kept:copy(a,"slice",64,65),ref:new WeakRef(token.source)}
}
async function released() {
    const same=captured(false),different=captured(true)
    const refs={same:same.ref,different:different.ref}
    const before=await survivors(refs)
    assert.deepEqual(before,{same:0,different:1})
    assert.equal(slot(different.kept,0).use,WAIT)
    different.kept=undefined
    const after=await survivors(refs)
    assert.deepEqual(after,{same:0,different:0})
    assert.equal(slot(same.kept,0).use.origins,e)
    return {before,after}
}

relevance()
console.log(JSON.stringify({compositions:proofLaw(),control:control(),
    projection:candidates(),release:await released(),
    attribution:[await attributed("A"),await attributed("B")],rolling:[await retention(5000),await retention(10000)]}))
