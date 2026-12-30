import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import * as r from "../../src/index.js"
import { capturePlacement } from "../../src/property-versions.js"
import { runGraphTransition } from "../../src/ownership.js"
import { physicalProbes } from "../array-cases/probes.mjs"
import * as D from "../../src/array/describe.js"
import * as R from "../../src/array/rope.js"
import * as E from "../../src/array/evaluate.js"
import * as Edit from "../../src/array/edit.js"
import { lower } from "../../src/array/lower.js"
import { destinations } from "../../src/array/transfer.js"
import { counted,selection } from "../../src/array/coordinates.js"
import { array,apply,held,bad,e,k,p,shape,contents,read,slot,WAIT } from "./fixture.mjs"

const context=()=>({execution:new r.Execution(),errorContext:"physical"})
const limit={splice:128,toSpliced:64,with:127,copyWithin:128,toReversed:128}

function inputs(n) {
    const calls={descriptors:0,keys:0,length:0}
    const probes=new Uint8Array(n)
    const data=Array.from({length:n},(_,i)=>i)
    const source=new Proxy(data,{
        getOwnPropertyDescriptor(target,key) {
            if (typeof key==="string" && /^\d+$/.test(key)) {
                probes[key]++
                calls.descriptors++
            }
            return Reflect.getOwnPropertyDescriptor(target,key)
        },
        ownKeys(target) {calls.keys++;return Reflect.ownKeys(target)},
        get(target,key,receiver) {
            if (key==="length") calls.length++
            return Reflect.get(target,key,receiver)
        }
    })
    const ctx=context(),holder=new r.Chain(r.import(source,ctx),ctx)
    const physical=r.lookupPath(holder,[],ctx)
    calls.descriptors=calls.keys=calls.length=0
    probes.fill(0)
    return {ctx,holder,data,calls,probes,get:i=>capturePlacement(physical,String(i),ctx)}
}

// The caller requests the full source range. Only the physical owner
// inspects descriptors. Both pure passes receive immutable uses.
function proxy(n) {
    const {ctx,holder,calls,get,probes}=inputs(n)
    const buffer=new R.Builder()
    runGraphTransition(ctx,()=>{
        for (let i=0;i<n;i++) buffer.append(R.span(1,get(i)))
    })
    const input=E.literal(buffer.finish()),work=E.counters()
    function drain(w) {
        let steps=0
        const result=E.evaluate(input,{kind:D.RANGE,to:n},E.scan,w,(start,range)=>{
            assert.equal(start,steps)
            range.visitRuns((x,k)=>{
                assert.equal(k,1)
                assert.equal(x.value,steps++)
            })
        })
        assert(!result.blockers)
        assert.equal(steps,n)
    }
    drain(work)
    assert.equal(work.questions[D.RANGE],1)
    assert.equal(work.parts,n)
    assert.equal(work.nodes[D.ROPE],1)
    assert.deepEqual(calls,{descriptors:n,keys:0,length:0})
    const observed={...calls}
    drain()
    assert.deepEqual(calls,observed)
    assert(probes.every(n=>n===1))
    assert.equal(r.lookupPath(holder,["length"],ctx),n)
    return {n,...observed,work}
}

function route(name,args,n=128) {
    const {ctx,get,probes,calls,data}=inputs(n)
    const desc=lower(name,args.length)
    const cut=name==="copyWithin" ? selection(n,args[1],args[2]) :
        counted(n,args[0] ?? 0,name==="with" ? 1 : args[1] ?? 0)
    const items=name==="with" ? args.slice(1) : name==="copyWithin" ? [] : args.slice(2)
    const plan=destinations(desc,n,cut,items.length,args[0])
    const receiver=[],removed=[]
    let positions=0
    runGraphTransition(ctx,()=>{
        for (const {from,end,targets} of plan.spans) for (let i=from;i<end;i++) {
            const placement=get(i)
            for (const span of targets) {
                const destination=span.batch ? removed : receiver
                destination[plan.index(span,i)]=placement.value
                positions++
            }
        }
        for (const span of plan.inputs) for (let j=span.from;j<span.end;j++)
            receiver[plan.index(span,j)]=items[j]
    })
    const expected=data.slice(),direct=expected[name](...args)
    const step=apply(array(...data),name,args)
    assert.deepEqual(receiver,desc.port===D.RESULT ? direct : expected)
    assert.deepEqual(receiver,contents(desc.port===D.RESULT ? step.direct : step.next))
    if (plan.batch) {
        assert.deepEqual(removed,direct)
        assert.deepEqual(removed,contents(step.direct))
    }
    assert(probes.every(n=>n<=1))
    assert(calls.descriptors<=limit[name])
    if (name==="with") assert.equal(probes[40],0)
    if (name==="toSpliced") assert(!probes.slice(32,96).some(Boolean))
    return {name,spans:plan.spans.length,positions,...calls}
}

function pair() {
    const input=array(7,8)
    const ready=apply(input,"splice",[1,1,9])
    assert.deepEqual(contents(ready.next),[7,9])
    assert.deepEqual(contents(ready.direct),[8])
    assert.deepEqual(contents(input),[7,8])
    const before=R.at(input.frames[0].data,1)
    assert.equal(slot(ready.direct,0).cell,before)
    assert.deepEqual(Edit.inverse(ready.plan.removed,0),{input:Edit.SOURCE,index:1})
    const argument=apply(input,"splice",[1,1,held(p)])
    assert(!argument.direct.selector)
    assert.deepEqual(contents(argument.direct),[8])
    assert.equal(read(argument.next,0),7)
    assert.equal(read(argument.next,1),WAIT)
    const control=apply(input,"splice",[held(k),0,9])
    assert.equal(shape(control.next).length,WAIT)
    assert.equal(control.direct.root.blockers,k)
    assert.equal(control.direct.frames[0].hi,0)
    assert.equal(apply(input,"splice",[bad(e),0,9]).direct.root.origins,e)
    const removed=apply(array(held(p)),"splice",[0,1])
    assert.equal(shape(removed.next).length,0)
    assert.equal(shape(removed.direct).length,1)
    assert.equal(read(removed.direct,0),WAIT)
    return 4
}

async function at(pending) {
    const ctx=context(),hold=Promise.withResolvers()
    let lengths=0,enabled=false
    const a=new Proxy([pending ? hold.promise : 1,2],{
        get(t,key,receiver) {
            if (enabled && key==="length") {lengths++;throw Error("unavailable length")}
            return Reflect.get(t,key,receiver)
        }
    })
    const x=new r.Chain(a,ctx)
    enabled=true
    const first=r.run(x,[],"at",[0],ctx,{})
    assert.equal(first instanceof Promise,pending)
    for (const i of [7,Infinity]) assert.equal(r.run(x,[],"at",[i],ctx,{}),undefined)
    hold.resolve(1)
    assert.equal(await first,1)
    assert.equal(lengths,0)
    return {pending,lengths}
}

if (process.argv.includes("--hook")) console.log(JSON.stringify(await physicalProbes()))
else {
    const baseline=await physicalProbes()
    const experiment=JSON.parse(execFileSync(process.execPath,["--unhandled-rejections=strict",
        "--import",new URL("./descriptor.mjs",import.meta.url).href,
        fileURLToPath(import.meta.url),"--hook"],{windowsHide:true,encoding:"utf8"}))
    assert.deepEqual(experiment,baseline)
    assert.equal(experiment.length,51)
    for (const {method,form,settled} of experiment)
        if (form!=="start" && form!=="count") assert(settled.total<=limit[method])
    const plans=Object.entries({splice:[32,64,"x"],toSpliced:[32,64,"x"],with:[40,33],
        toReversed:[],copyWithin:[1,0,127]}).map(([key,args])=>route(key,args))
    console.log(JSON.stringify({receipts:experiment.length,plans,pairs:pair(),
        at:[await at(false),await at(true)],proxy:[1000,5000,10000].map(proxy)}))
}
