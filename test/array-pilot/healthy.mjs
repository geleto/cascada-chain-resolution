// Run the public healthy control separately using array-cases/run.mjs
// --healthy. Timings below include the pilot's entire graph construction,
// both checkpoint evaluations on held inputs and the asserted effects.
import assert from "node:assert/strict"
import { Session } from "node:inspector/promises"
import { setImmediate as turn } from "node:timers/promises"
import { cpus } from "node:os"
import { instrumentRuntime } from "../runtime-transform.js"
import baseline from "./baseline.json" with {type:"json"}
import { budget,median,ratio } from "./budgets.mjs"

const instrumented=process.argv.includes("--counts")
let work
const reset=()=>work={spans:0,joins:0,steps:0,links:0,reads:0,points:0,shapes:0,questions:0,
    blockers:0,alternatives:0,projections:0,markers:0,sets:0,causes:0,storage:0,
    views:0,cursors:0,monitors:0,subscriptions:0}
reset()
globalThis.healthyCost=k=>work[k]++
const tick=(s,k)=>[s,s+"\n    globalThis.healthyCost('"+k+"')"]
const hooked=instrumented && instrumentRuntime([
    ["array/rope.js",[tick("function span(length, placement) {","spans"),
        tick("function branch(left, right) {","joins"),tick("function at(node, index, rear = false) {","reads")]],
    ["array/describe.js",[tick("function link(issued) {","links")]],
    ["array/evaluate.js",[tick("function ask(v,q,provider=scan,work,take) {","questions"),
        tick("function at(v,i,rear,provider,work) {","points")]],
    ["array/observe.js",[tick("function shape(v,policy,threshold) {","shapes"),
        tick("function traversal(part,policy) {","views")]],
    ["array/traversal.js",[tick("function project(v,view,lookup=occurrence) {","cursors")]],
    ["array/container.js",[tick("function make([head,...rest],points,blocks) {","sets")]],
    ["array/evidence.js",[tick("function branch(bit, left, right) {","causes"),
        tick("function contribution(id, source) {","storage")]],
    ["array/facts.js",[tick("function choice(a,b,selector) {","alternatives"),
        tick("function marker(origins,role,structural=origins) {","markers"),
        tick("function held(blockers,domain=ANY,outcomes=OK|ORDINARY|SKIP) {","blockers")]],
    ["array/refine.js",[tick("function park(node,reader) {","subscriptions")]],
    ["array/transfer.js",[tick("function transfer(source,desc,inputs,ctx={},summary) {","steps"),
        tick("if (additional || local) {","monitors"),
        tick("function update(frame,desc,inputs,ctx,split,summary) {","projections")]]
])
const D=await import("../../src/array/describe.js")
const F=await import("../../src/array/facts.js")
const E=await import("../../src/array/evaluate.js")
const L=await import("../../src/array/lower.js")
const R=await import("../../src/array/rope.js")
const {contribution}=await import("../../src/array/evidence.js")
await import("../../src/array/traversal.js")
await import("../../src/array/refine.js")
if (hooked) hooked("Healthy work")

function run(name,n,form,check) {
    const window=form==="producer"
    const pending=form!=="ready" && F.held(contribution(0,0),F.ANY,F.OK|F.ORDINARY)
    const ready=F.payload(window ? n : 0)
    const resolve=input=>input===pending ? ready : input
    const provider={...E.scan,slot:resolve,use:resolve}
    const items=new R.Builder()
    for (let i=0;i<n;i++) items.append(R.span(1,!i && form==="payload" ? pending : F.payload(i)))
    let a=E.literal(items.finish())
    if (window) a=E.issue(L.lower("slice",2),a,[F.payload(0),pending]).output
    let out=a,index=0,value=0,length=n
    switch(name) {
    case "point": break
    case "slice":
        out=E.issue(L.lower("slice",2),a,[F.payload(0),F.payload(2)]).output
        length=2
        break
    case "overwrite":
        out=E.issue(L.assignment,a,[F.payload(0),F.payload(9)]).output
        value=9
        break
    case "append":
        out=E.issue(L.lower("push",1),a,[F.payload(9)]).output
        index=n
        length++
        value=9
        break
    case "dense":
        out=E.issue(L.lower("toReversed",0),a,[]).output
        value=n-1
    }
    const point={kind:D.RANGE,from:index},size={kind:D.SHAPE}
    function read(p,early) {
        const step=E.read(out,p)
        const item=E.ask(step.value,point,p),result=item.use
        const width=name!=="point" ? E.ask(step.value,size,p).length : undefined
        const wait=result===F.WAIT || !!result.blockers
        if (check && early) {
            check.wait={value:wait,length:width===F.WAIT,
                ack:name==="append" && width===F.WAIT}
            const before=E.read(a,p).value
            const after=name==="append" || name==="overwrite" ? step.value : before
            const tail=E.ask(after,{kind:D.RANGE,rear:true},p).use
            check.rear=tail===F.WAIT || tail.blockers ? null : tail.value
            check.write=step.write?.changed ?? false
        }
        if (early && wait) return
        assert(!wait)
        assert.equal(result.value,value)
        if (name!=="point" && (!early || width!==F.WAIT)) assert.equal(width,length)
        if (name==="overwrite" || name==="append") assert.equal(step.write.changed,true)
        assert(!step.value.producer)
    }
    read(E.scan,true)
    if (pending) read(provider,false)
}

function counts(name,n,form) {
    reset()
    run(name,n,form)
    const cost=work
    const controls={}
    reset()
    run(name,n,form,controls)
    for (const key of ["markers","sets","views","cursors","monitors","subscriptions"])
        assert.equal(cost[key],0,name+" "+key)
    if (form==="ready") {
        for (const key of ["blockers","alternatives","causes","storage"]) assert.equal(cost[key],0)
        assert.deepEqual(controls.wait,{value:false,length:false,ack:false})
    }
    return {name,n,form,cost,controls}
}

async function measure(session,name,n,form) {
    const {count,repeats,samplingInterval}=baseline
    const batch=()=>{
        for (let i=0;i<count;i++) run(name,n,form)
    }
    const micros=[],bytes=[]
    for (let j=0;j<3;j++) batch()
    for (let j=0;j<repeats;j++) {
        await turn()
        const t=performance.now()
        batch()
        micros.push(Math.round((performance.now()-t)*1e4/count)/10)
    }
    for (let j=0;j<3;j++) {
        await turn()
        await session.post("HeapProfiler.startSampling",{samplingInterval,
            includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true})
        batch()
        const {profile}=await session.post("HeapProfiler.stopSampling")
        bytes.push(Math.round(profile.samples.reduce((n,s)=>n+s.size,0)/count))
    }
    const limit=budget(name,form,n),us=median(micros),allocated=median(bytes)
    return {n,micros,bytes,us,allocated,limit,relative:[ratio(us,limit.us),ratio(allocated,limit.bytes)],
        over:us>limit.maxUs || allocated>limit.maxBytes}
}

const session=new Session(),rows=[]
try {
    if (!instrumented) session.connect()
    for (const name of Object.keys(baseline.fixtures)) for (const form of ["ready","payload","producer"]) {
        global.gc()
        const samples=[]
        for (const n of baseline.sizes)
            samples.push(instrumented ? counts(name,n,form) : await measure(session,name,n,form))
        const growth=instrumented ? undefined : ["us","allocated"].map(key=>ratio(samples[2][key],samples[0][key]))
        rows.push({name,form,samples,growth})
    }
} finally {
    if (!instrumented) session.disconnect()
}
console.log(JSON.stringify({node:process.version,cpu:cpus()[0].model.trim(),rows}))
