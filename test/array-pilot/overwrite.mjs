// The independent model tags each possible write by source occurrence.
// The pilot works on intervals and compressed runs.
import assert from "node:assert/strict"
import * as L0 from "../reference/array-worlds/index.mjs"
import { cells, E, F, G } from "../reference/array-worlds/checks/helpers.mjs"
import { instrumentRuntime } from "../runtime-transform.js"

let work
globalThis.overwriteWork=x=>{work[x]++}
const tick=(s,key)=>[s,s+"\n    globalThis.overwriteWork('"+key+"')"]
const receipt=instrumentRuntime([
    ["array/overwrite.js",[tick("for (let i=lo;i<hi;) {","sweeps")]],
    ["array/rope.js",[tick("function span(length, placement) {","spans"),
        tick("function read(part, rear, offset) {","visits")]]
])
work={sweeps:0,spans:0,visits:0}
const R=await import("../../src/array/rope.js")
const U=await import("../../src/array/facts.js")
const {mayCover,copyIntersection}=await import("../../src/array/overwrite.js")
const {find}=await import("./typed.mjs")
const {bad,held,e,k,f,g,array,apply,edit,node,shape,slot,exact,read,source,
    WAIT,HOLE,COMPLETE,cell,bound,names}=await import("./fixture.mjs")
receipt("copy intervals")
const values=new Map([[L0.hole,HOLE],[E,bad(e)],[F,bad(f)],[G,bad(g)]])
const asCell=x=>values.get(x) ?? x
const point=(a,i)=>bound(a,{from:i,to:i+1,gaps:false,whole:false})
function check(data,op,inputs,candidate=array(...data.map(asCell))) {
    const a=L0.literal(data)
    const expected=L0.run(a,op,inputs), step=apply(candidate,op,inputs.map(asCell))
    const actual=step.next
    const label=[data.map(x=>values.get(x)?.origins?.source ?? (x===L0.hole?"_":x)).join(""),op,
        inputs.map(x=>L0.failed(x)?"E":String(x)).join(",")].join(" ")
    const accepted=cells(expected.after)
    const got=Array.from({length:data.length},(_,i)=>slot(actual,i).cell.present ? read(actual,i):L0.hole)
    assert.deepEqual(got,accepted,label)
    assert.equal(step.write.changed,expected.changed,label)
    const {from,end,spans}=step.write
    const writes=[]
    for (const [lo,hi] of spans ?? [[from,end]]) for (let i=lo;i<hi;i++) writes.push("slot:"+i)
    assert.deepEqual(writes,expected.writes,label)
    assert.equal(step.next!==candidate,expected.changed,label)
    assert.equal(!!step.direct.root,L0.failed(expected.result),label)
    if (step.direct.root) assert.deepEqual(exact(step.direct),L0.sources(expected.result),label)
    assert.equal(shape(actual,COMPLETE).admission,true)
}

function small() {
    let trials=0
    for (let n=0;n<=5;n++) for (let mask=0;mask<2**n;mask++) {
        const data=Array.from({length:n},(_,i)=>mask>>i&1 ? [F,"x",G,"y","x"][i] : L0.hole)
        const anchors=[...new Set([0,1,n-1,n,-1,-n-1,Infinity,2**53+1])]
        for (const op of ["fill","fillCount","copyWithin","copyWithinCount"]) {
            const fill=op.startsWith("fill")
            for (const i of anchors) for (const j of anchors) {
                const controls=fill ? [[G,i,j],[G,E,j],[G,i,E]] :
                    [[E,i,j],[i,E,j],[i,j,E],[i,j,n],[i,j,1],[i,j,0]]
                for (const args of controls) {
                    check(data,op,args)
                    trials++
                }
            }
        }
    }
    return trials
}

// The same logical values can arrive as individual placements or one
// stamped span. Move the span next to a hole and an Error, in either
// direction. Both layouts owe the model's writes, even on a failed cut.
function compressed() {
    let pairs=0
    for (let width=2;width<=6;width++) for (const border of [0,1]) {
        const n=width+2*border
        const base=Array(n).fill(L0.hole)
        if (border) base[n-1]=F
        const filled=apply(array(...base.map(asCell)),"fill",["x",border,n-border],{token:1}).next
        base.fill("x",border,n-border)
        for (const reverse of [false,true]) {
            const data=reverse ? base.toReversed() : base
            const run=reverse ? edit(filled,"reverse") : filled
            const separate=array(...data.map(asCell))
            for (const op of ["copyWithin","copyWithinCount"]) {
                for (let i=0;i<=n;i++) for (let j=0;j<=n;j++) {
                    for (const args of [[E,i,j],[i,E,j],[i,j,E],[i,j,n]]) {
                        check(data,op,args,separate)
                        check(data,op,args,run)
                        pairs++
                    }
                }
            }
        }
    }
    return pairs
}

function unresolved() {
    const A="A",B="B",Z="Z"
    for (const op of ["copyWithin","copyWithinCount"]) {
        const copied=edit(array(A,bad(e),B),op,0,1,held())
        assert.equal(bound(copied).has,true)
        assert.equal(point(copied,0).has,WAIT)
        assert.equal(point(copied,1).has,WAIT)
        const moved=edit(array(A,"X",B),op,0,1,U.expected(held(),U.NUMBER))
        assert.equal(find(moved,"X").value,true)
        assert.equal(find(moved,"X",true),WAIT)
        assert.equal(find(edit(array(A,"X",B),op,0,1,held()),"X"),WAIT)
        const x=edit(array(A,bad(e),bad(f),Z),op,1,0,held())
        assert.equal(point(x,2).has,true)
        assert.equal(bound(x,{cap:1}).has,true)
        assert.equal(bound(edit(array(A,bad(e),Z),op,1,0,held())).has,WAIT)
        const b=edit(array(B,B),op,1,0,held())
        assert.equal(read(b,1),WAIT)
        assert.equal(read(edit(array(B,B),op,1,0,bad(e)),1),"<E>")
        assert.equal(read(edit(array(B,B),op,1,0,held(k,U.OK)),1),B)
    }
    for (const key of [held(),bad(e),0,1,-1]) {
        const x=apply(array(A,B),"copyWithin",[0,key,1])
        assert.equal(x.write.changed,false)
        assert(!x.direct.root)
    }
    const unknown=edit(array(bad(e),A,bad(f)),"copyWithin",held(),1,3)
    assert.equal(bound(unknown).has,WAIT)
    const diagnostics=[]
    for (const x of [0,1,2,3,E]) {
        const independent=L0.edit(L0.literal([E,A,F]),"copyWithin",x,1,3)
        assert(L0.query(independent))
        diagnostics.push(L0.sources(L0.query(independent)))
    }
    assert.equal(bound(apply(array(bad(e),bad(f)),"with",[held(),0],{miss:g}).direct,{cap:1}).has,true)
    assert.equal(bound(apply(array(bad(e),0),"with",[held(),0],{miss:g}).direct,{cap:1}).has,WAIT)
    return {joint:diagnostics,production:"allowed wait"}
}

// Dense, distinct slots make every non-self write observable. Try
// every normalized position for an unknown control and every width
// inside the interval. Use native clipping independently of the pilot.
function intervals() {
    const keys=[-Infinity,-6,-3,-1,0,1,2,4,6,Infinity,undefined]
    const positions=Array.from({length:7},(_,i)=>i)
    const control=x=>x===undefined ? held() : cell(x)
    const choices=x=>x===undefined ? positions : [x]
    let checks=0
    for (const fill of [true,false]) for (const count of [true,false])
        for (const a of fill ? [0] : keys) for (const b of keys) for (const c of keys) {
            const inputs=[a,b,c].map(control)
            const definite=!fill && ![a,b,c].includes(undefined)
            const writes=[]
            const effects=positions.map(n=>{
                const data=positions.slice(0,n)
                for (const target of choices(a)) for (const start of choices(b)) for (const stop of choices(c)) {
                    const end=count ? n-data.slice(start).length+Math.max(stop,0) : stop
                    const after=data.slice()
                    if (fill) after.fill(-1,start,end)
                    else after.copyWithin(target,start,end)
                    if (definite) writes.push(after.map((x,i)=>x!==i))
                    if (after.some((x,i)=>x!==i)) return true
                }
                return false
            })
            for (const lo of positions) for (let hi=lo;hi<=6;hi++) {
                assert.equal(mayCover(lo,hi,inputs,fill,count),effects.slice(lo,hi+1).some(Boolean),
                    [fill,count,a,b,c,lo,hi].join("/"))
                const range=definite && copyIntersection(lo,hi,inputs,count)
                if (range) for (let n=lo;n<=hi;n++) {
                    assert(effects[n])
                    for (let i=range.lo;i<range.hi;i++) assert(writes[n][i])
                }
                checks++
            }
        }
    return checks
}

function bulk(n,marker) {
    const old=marker ? U.marker(e,U.LOST) : bad(e)
    const data=R.join(R.span(n,old),R.span(1,cell("B")))
    work={sweeps:0,spans:0,visits:0}
    const next=edit(node(data),"copyWithin",0,held(),n)
    assert.equal(point(next,0).has,true)
    assert.equal(read(next,n),"B")
    assert.equal(bound(next,{cap:1}).has,true)
    assert(work.sweeps<=4)
    return {n,marker,...work}
}

function overlap() {
    const uses=Array.from({length:128},(_,i)=>bad(source(100+i,i)))
    const x=edit(array(...uses),"copyWithinCount",bad(e),0,64)
    for (let i=64;i<128;i++) {
        const all=names(slot(x,i).cell.origins)
        assert.equal(all.length,66)
        assert(all.includes(i))
        assert(all.includes("E"))
    }
    assert.equal(exact(x).length,129)
    return {affected:64,union:129,listed:66*64}
}

console.log(JSON.stringify({trials:small(),intervals:intervals(),pairs:compressed(),proofs:unresolved(),overlap:overlap(),
    bulk:[1,1e3,1e6,1e9].flatMap(n=>[bulk(n,false),bulk(n,true)])}))
