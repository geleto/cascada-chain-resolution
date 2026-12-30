import assert from "node:assert/strict"
import { setImmediate as turn } from "node:timers/promises"
import { install } from "./typed-factory.mjs"
import { survivors } from "./gc.mjs"
import * as U from "../../src/array/facts.js"
import { find } from "./typed.mjs"
import * as L from "../../src/array/lower.js"
import { bad,held,e,f,k,p,array,apply,edit,copy,shape,exact,read,slot,cell,refs,contents,
    WAIT,ORDERED,COMPLETE } from "./fixture.mjs"

let work
const reset=()=>work={children:0,combine:0,attribution:0,register:0,unregister:0}
reset()
globalThis.countHandoff=(key,n)=>{work[key]+=n}
const receipt=install()
const {Chain,Execution,run,assignPath,lookupPath,lookupPathForExpression,hasError,getErrors,
    export:exportValue,combineErrors,createPoisonError,ERROR_KIND}=await import("../../src/index.js")
const {runOperation,runManagedOperation,returnExpressionResult}=await import("../../src/operation-result.js")
const {resultEvidence,certainPoison,supplyErrorEvidence}=await import("../../src/error-evidence.js")
const {failAs,useOf,diagnostic}=await import("../../src/error.js")
const {externalState}=await import("../../src/index.js")
const {verifyLiveness}=await import("../verify-parents.js")
const {OrderedThenable}=await import("../ordered-thenable.js")
receipt("D32 handoff")
const context=(errorContext="use",execution=new Execution())=>({execution,errorContext})
const make=(ctx,x)=>createPoisonError(x,ctx,ERROR_KIND.OperationInputFailed)
const constant=x=>()=>x
const normal=U.failed(e,U.ANY,U.ORDINARY)
const numeric=U.expected(normal,U.NUMBER)
const typed=constant(numeric)
const convert=xs=>U.failures(xs,U.STRING).result
const transfer=(ctx,x)=>useOf(x,ctx)?.() ?? normal
const receive=(ctx,promise)=>ctx.execution._pendingErrorEvidence?.get(promise)?.use
const outside=control=>read(copy(array("A"),"slice",0,control),1)

// This is the ordinary receiving and fatal boundary. The delivery object
// is internal to it. A consumer gets exactly one result, never the ledger.
function produce(ctx,value,use,expression) {
    function attach(delivery) {
        const evidence=resultEvidence(delivery)
        evidence.use=use
        if (U.failure(use())) supplyErrorEvidence(evidence,certainPoison)
        return value
    }
    if (expression) {
        const carrier={}
        return runOperation(ctx,()=>attach(carrier),[],returnExpressionResult,carrier)
    }
    return runManagedOperation(ctx,delivery=>{
        delivery.carriesEvidence=true
        return attach(delivery)
    },[])
}

function filters() {
    const ctx=context(),E=make(ctx,new Error("E")),F=make(ctx,new Error("F"))
    const t=failAs(E,typed,ctx),u=failAs(t,constant(U.expected(numeric,U.STRING)),ctx)
    const repeated=failAs(t,typed,ctx)
    assert.notEqual(repeated,t)
    assert.equal(repeated.errors,t.errors)
    assert.equal(u.errors,t.errors)
    assert.equal(t.errors[0],E)
    assert.equal(t.errors.length,1)
    assert.equal(diagnostic(u),E)
    assert.equal(transfer(ctx,t).domain,U.NUMBER)
    assert.equal(transfer(ctx,u).domain,U.STRING)
    assert.equal(make(context(),u),E)
    assert.equal(U.permission(transfer(ctx,E)),false)
    assert(Object.isFrozen(t) && Object.isFrozen(E) && Object.isFrozen(t.errors))
    const full=combineErrors([E,F]),other=failAs(full,typed,ctx)
    assert.equal(other.errors,full.errors)
    for (const group of [[t],[t,t],[t,u,E],[other],[other,t],[t,other]]) {
        const expected=group.includes(other)?full:E
        assert.equal(combineErrors(group),expected)
        const chain=new Chain(group,ctx)
        assert.equal(hasError(chain,[],ctx),true)
        assert.equal(getErrors(chain,[],ctx),expected)
        assert.equal(exportValue(chain,[],ctx),expected)
        assert.equal(lookupPath(chain,[0],ctx),group[0])
    }
    const a=new Chain({record:{typed:t,raw:E,second:u}},ctx)
    const b=lookupPath(a,["record"],ctx)
    assignPath(a,["record"],{},ctx)
    const saved=new Chain(b,ctx)
    for (const [name,value] of [["typed",t],["raw",E],["second",u]]) {
        assert.equal(lookupPath(saved,[name],ctx),value)
        assert.equal(lookupPathForExpression(saved,[name],ctx).error,value)
        assert.equal(getErrors(saved,[name,"further"],ctx),E)
        assert.equal(getErrors(saved,[name],ctx),E)
    }
    // Both the old selection and a later re-entry see the stored use.
    const supplied={t,ordinary:E}
    const receiver=new Chain(supplied,ctx)
    assignPath(receiver,[],{},ctx)
    const reentered=new Chain(supplied,ctx)
    assert.equal(lookupPath(reentered,["t"],ctx),t)
    assert.equal(getErrors(reentered,[],ctx),E)
    const splice=x=>apply(array("B"),"splice",[transfer(ctx,x),0,"Y"]).next
    assert.deepEqual(contents(edit(splice(t),L.repair)),["B"])
    assert.deepEqual(contents(edit(splice(getErrors(reentered,[],ctx)),L.repair)),["B","<E>"])
    return {transforms:4,groups:6,fields:3}
}

function attribution() {
    const ctx=context("src"),cause=new Error("E")
    const missing={execution:ctx.execution},E=make(ctx,cause),F=make(context("other",ctx.execution),cause)
    const no=make(missing,cause)
    const decision={read:typed}
    const use=()=>decision.read()
    const direct=failAs(no,use,ctx)
    const entered=make(ctx,direct)
    assert.equal(diagnostic(entered).errorContext,"src")
    assert.equal(useOf(entered,ctx),use)
    assert.equal(make(missing,direct),direct)
    const reduced=make(ctx,failAs(combineErrors([E,no]),use,ctx))
    assert.equal(diagnostic(reduced),E)
    assert.equal(useOf(reduced,ctx),use)
    const mixed=make(ctx,failAs(combineErrors([F,no]),use,ctx))
    assert.deepEqual(diagnostic(mixed).errors.map(x=>x.errorContext),["other","src"])
    decision.read=constant(normal)
    for (const t of [direct,entered,reduced,mixed]) assert.equal(U.permission(transfer(ctx,t)),false)
    const other=context("elsewhere")
    assert.equal(make(other,entered),diagnostic(entered))
    assert.equal(useOf(make(other,entered),other),undefined)
    const duplicate=make(ctx,cause)
    assert.notEqual(duplicate,E)
    for (const [a,b] of [[E,duplicate],[duplicate,E]]) {
        const t=failAs(combineErrors([a,b]),typed,ctx)
        assert.equal(diagnostic(t),a)
        assert.equal(getErrors(new Chain([t],ctx),[],ctx),a)
    }
    return {direct:1,compound:2,opposite:2,foreign:1}
}

function large(n) {
    const ctx=context()
    const leaves=Array.from({length:n},(_,i)=>make(context(i%2,ctx.execution),new Error()))
    reset()
    const d=combineErrors(leaves), construction=work
    assert.equal(construction.combine,n)
    assert.equal(construction.children,n)
    reset()
    let t=d
    for (let i=0;i<n;i++) {
        t=make(ctx,failAs(t,typed,ctx))
        assert.equal(t.errors,d.errors)
        assert.equal(diagnostic(t),d)
    }
    assert.equal(work.attribution+work.children+work.combine,0)
    return {n,construction,filters:work}
}

async function snapshot(route,fault) {
    const ctx=context(),a=new Chain([1,3],ctx),p=Promise.withResolvers()
    reset()
    const result=run(a,[],"fill",[1,p.promise],ctx,{mutationScopeDepth:0,repair:false})
    assert.equal(result.constructor,Promise)
    assert.equal(Promise.resolve(result),result)
    assert.equal(work.register,1)
    const R=fault?{then:(...args)=>result.then(...args)}:result
    let saved
    if (route==="await") saved=(async()=>new Chain(await R,ctx))()
    else saved=(route==="resolve" ? Promise.resolve(R):R).then(value=>new Chain(value,ctx))
    let writes=0
    R.then(()=>queueMicrotask(()=>{assignPath(a,[0],2,ctx);writes++}))
    p.resolve(0)
    const holder=await saved
    await turn()
    assert.equal(writes,1)
    assert.equal(work.unregister,1)
    assert.deepEqual(exportValue(a,[],ctx),[2,1])
    const copy=exportValue(holder,[],ctx)
    const expected=fault && route!=="then" ? [2,1]:[1,1]
    assert.deepEqual(copy,expected)
    return {route,fault,copy}
}

async function crossings(expression,route) {
    const ctx=context(),E=make(ctx,new Error("E"))
    const t=failAs(E,typed,ctx)
    const source=Promise.withResolvers()
    reset()
    const result=produce(ctx,source.promise,typed,expression)
    const initial=receive(ctx,result)
    assert.equal(initial,typed)
    assert.equal(Promise.resolve(result),result)
    assert.equal(work.register,1)
    const identity=x=>x
    const forward=result.then(identity,identity)
    const reject=result.then(x=>{throw x},x=>{throw x})
    const nested=result.then(x=>[x],x=>[x])
    const mixed=result.then(x=>[x,E],x=>[x,E])
    for (const input of [forward,reject,nested,mixed]) {
        assert(!receive(ctx,input))
        assert.equal(outside(held(k,U.OK|U.ORDINARY|U.SKIP)),WAIT)
    }
    const observed=x=>{
        assert.equal(x,t)
        assert.equal(diagnostic(x),E)
        assert.equal(receive(ctx,result),undefined)
        assert.equal(transfer(ctx,x),initial())
        return x
    }
    const later=route==="await" ? (async()=>{
        let value
        try {value=await result} catch (error) {assert(expression);return observed(error)}
        assert(!expression)
        return observed(value)
    })() : (route==="then"?result:Promise.resolve(result)).then(value=>{
        assert(!expression)
        return observed(value)
    },error=>{
        assert(expression)
        return observed(error)
    })
    const stored=new Chain([forward,reject,nested,mixed],ctx)
    source.resolve(t)
    assert.equal(await later,t)
    assert.equal(work.unregister,1)
    for (const path of [[0],[1],[2,0],[3,0]]) {
        const value=await lookupPath(stored,path,ctx)
        assert.equal(value,t)
        assert.equal(outside(transfer(ctx,value)),"<E>")
    }
    const [only,extra]=[2,3].map(i=>[transfer(ctx,lookupPath(stored,[i,0],ctx))])
    extra.push(transfer(ctx,lookupPath(stored,[3,1],ctx)))
    assert.equal(outside(convert(only)),"<E>")
    assert.equal(outside(convert(extra)),undefined)
    assert.equal(outside(held()),undefined)
    assert.equal(outside(normal),undefined)
    assert.equal(read(copy(array("A"),"slice",1,held(k,U.OK|U.ORDINARY|U.SKIP)),1),undefined)
    const ready=produce(ctx,t,typed,expression)
    if (expression) {
        assert.equal(ready.error,t)
        await assert.rejects(Promise.resolve(ready),x=>x===t)
    } else assert.equal(await Promise.resolve(ready),t)
    return {expression,route}
}
function choice(end) {
    const limit=U.expected(cell(end),U.NUMBER,cell(0))
    const edited=edit(array(numeric,normal),"copyWithin",0,1,limit)
    return find(array(7),slot(edited,0).cell,true)
}

async function twoWaits(endFirst,end,fails,expression) {
    const ctx=context(),E=make(ctx,new Error("E")),F=make(ctx,new Error("F"))
    const exact=Promise.withResolvers()
    const decision={now:choice(held())}
    const permission=()=>decision.now
    const q=failAs(E,permission,ctx)
    const retained=new Chain({q},ctx)
    assert.equal(getErrors(retained,[],ctx),E)
    assert.equal(find(array("text"),transfer(ctx,q)).value,false)
    assert.equal(shape(copy(array(),"concat",transfer(ctx,q))).length,1)
    const input={now:U.expected(held(p),U.NUMBER)}
    const use=()=>convert([transfer(ctx,q),input.now])
    reset()
    const r=produce(ctx,exact.promise,use,expression)
    const receiver=receive(ctx,r)
    const proof=ctx.execution._pendingErrorEvidence.get(r)
    assert.equal(proof.inspect,certainPoison)
    assert(U.failure(receiver()))
    assert.equal(refs(receiver()),WAIT)
    assert.equal(U.permission(receiver()),WAIT)
    assert.equal(find(array(42),receiver()).value,false)
    assert.equal(U.expected(receiver(),U.NUMBER,cell(0)).value,0)
    const d=fails ? combineErrors([E,F]) : E
    const t=failAs(d,use,ctx)
    let observed
    const delivery=(async()=>{
        try {observed=await r;assert(!expression)}
        catch (x) {assert(expression);observed=x}
        assert.equal(receive(ctx,r),undefined)
        assert.equal(observed,t)
        assert.equal(diagnostic(observed),d)
        const holder=new Chain([observed],ctx)
        assert.equal(lookupPath(holder,[0],ctx),t)
        assert.equal(getErrors(holder,[],ctx),d)
    })()
    function select() {
        decision.now=choice(end)
        assert.equal(U.permission(receiver()),end===0)
        assert.equal(U.permission(transfer(ctx,q)),end===0)
        const step=apply(array("A"),"splice",[receiver(),0,"X"])
        assert.equal(!!step.next.frames[0].gaps,end!==0)
        assert.equal(shape(step.next,COMPLETE).admission,end===0)
        if (!end) assert.equal(shape(step.next,ORDERED).count,2)
    }
    function finish() {
        input.now=U.expected(fails ? bad(f) : cell(1),U.NUMBER)
        exact.resolve(t)
        return delivery
    }
    if (endFirst) {
        select()
        assert.equal(observed,undefined)
        assert.equal(refs(receiver()),WAIT)
        assert.equal(work.unregister,0)
        await finish()
    } else {
        await finish()
        assert.equal(U.permission(transfer(ctx,observed)),WAIT)
        assert.equal(U.permission(receiver()),WAIT)
        select()
    }
    assert.equal(work.register,1)
    assert.equal(work.unregister,1)
    assert.equal(proof.use,undefined)
    assert.equal(transfer(ctx,observed).domain,U.STRING)
    assert.equal(U.permission(transfer(ctx,observed)),end===0)
    assert.equal(U.permission(transfer(ctx,lookupPath(retained,["q"],ctx))),end===0)
    assert.deepEqual(refs(receiver()),fails ? ["E","F"] : ["E"])
}

async function refinements() {
    let orders=0
    for (const first of [true,false]) for (const end of [0,2]) for (const failed of [true,false])
        for (const expr of [true,false]) {
            await twoWaits(first,end,failed,expr)
            orders++
        }
    const ctx=context(),E=make(ctx,new Error("E"))
    const p=Promise.withResolvers()
    const string=constant(U.expected(normal,U.STRING))
    const a=produce(ctx,p.promise.then(x=>failAs(x,typed,ctx)),typed,false)
    const b=produce(ctx,p.promise.then(x=>failAs(x,string,ctx)),string,false)
    assert.notEqual(a,b)
    assert.equal(receive(ctx,a)().domain,U.NUMBER)
    assert.equal(receive(ctx,b)().domain,U.STRING)
    p.resolve(E)
    assert.equal(transfer(ctx,await a).domain,U.NUMBER)
    assert.equal(transfer(ctx,await b).domain,U.STRING)
    assert.equal(diagnostic(await a),diagnostic(await b))
    // The producer's checked default excludes a needle failure. Only
    // the unfiltered failure at 2 can obstruct the unsuccessful search.
    const ordinary=U.held(k,U.NUMBER,U.OK|U.ORDINARY)
    assert.equal(outside(ordinary),undefined)
    for (const x of [0,1,42,bad(f)]) {
        const answer=find(array(0,1,normal),U.expected(cell(x),U.NUMBER,cell(9)),true)
        assert.equal(U.permission(answer),false)
        assert.equal(outside(answer),undefined)
    }
    const sync={then(resolve){resolve(failAs(E,typed,ctx))}}
    const saved=new Chain(sync,ctx)
    const value=lookupPath(saved,[],ctx)
    assert.equal(transfer(ctx,value),numeric)
    assert.equal(getErrors(saved,[],ctx),E)
    return {orders,transformations:2,sync:1}
}

// Supply ordinary fields. The pending decision lives on the selected use,
// not the host Record, its diagnostic, or the ephemeral Promise receipt.
// The consumers below are still pure. Public Array dispatch is Gate A.
function reentry(reverse,end) {
    const ctx=context(),E=make(ctx,new Error("E"))
    const typedValue=failAs(E,typed,ctx)
    const decision=x=>{
        const b=edit(array(numeric,normal),"copyWithin",0,1,U.expected(cell(x),U.NUMBER,cell(0)))
        return apply(array("A","B"),"splice",[numeric,slot(b,0).cell,"X"]).direct.root
    }
    const limit=new OrderedThenable()
    let selected=decision(held())
    limit.then(x=>{selected=decision(x)})
    const result=failAs(E,()=>selected,ctx)
    const fields={typed:typedValue,ordinary:E,r:result}
    const keys=Object.keys(fields)
    if (reverse) keys.reverse()
    function inspect(holder,open) {
        for (const name of keys) {
            const x=lookupPath(holder,[name],ctx)
            assert.equal(x,fields[name])
            assert.equal(getErrors(holder,[name],ctx),E)
            const use=transfer(ctx,x)
            const skip=name==="r" ? (open ? WAIT : end===0) : name==="typed"
            assert.equal(U.permission(use),skip)
            if (name==="typed") assert.equal(find(array("text"),use).value,false)
            if (name==="ordinary") assert.deepEqual(refs(find(array("text"),use)),["E"])
            const next=edit(array("B"),"splice",use,0,"Y")
            assert.deepEqual(exact(copy(next,"slice")),skip===WAIT ? WAIT : skip ? [] : ["E"])
            assert.deepEqual(contents(edit(next,L.repair)),skip===WAIT ? WAIT : skip ? ["B"] : ["B","<E>"])
        }
        assert.equal(getErrors(holder,[],ctx),E)
    }
    const stored=new Chain({},ctx)
    for (const name of keys) assignPath(stored,[name],fields[name],ctx)
    inspect(stored,true)
    let inspections=0
    const input=new Proxy(fields,{ownKeys(target) {inspections++;return Reflect.ownKeys(target)}})
    const provider=new Chain(externalState({get(){return input}}),ctx)
    const receive=()=>new Chain(run(provider,[],"get",[],ctx,{}),ctx)
    const first=receive()
    assert.equal(inspections,1)
    inspect(first,true)
    assignPath(first,[],null,ctx)
    verifyLiveness(ctx,[input],new Set())
    const before=inspections
    const again=receive()
    assert.equal(inspections,before)
    verifyLiveness(ctx,[input],new Set([input]))
    inspect(again,true)
    limit.resolve(end)
    limit.flush()
    inspect(stored,false)
    inspect(again,false)
    const untyped=new Chain({typed:E,ordinary:E,r:E},ctx)
    for (const name of keys) assert.equal(useOf(lookupPath(untyped,[name],ctx),ctx),undefined)
    assignPath(again,[],null,ctx)
    verifyLiveness(ctx,[input],new Set())
    assert.equal(limit.subscriptions,1)
    return {reverse,end,first:1,reentry:0,subscriptions:limit.subscriptions}
}

function handoffUses(n) {
    const ctx=context(),d=make(ctx,new Error("original"))
    let v=failAs(d,typed,ctx),other
    const spent=[],results=[],uses=[]
    for (let i=0;i<n;i++) {
        const fresh=make(ctx,d.cause)
        const next=failAs(combineErrors([v,fresh]),typed,ctx)
        assert.equal(diagnostic(next),d)
        if (i%100===0) {
            spent.push(new WeakRef(fresh))
            results.push(new WeakRef(v))
        }
        if (i===n/2) other=v
        v=next
        const reader=constant(choice(held()))
        uses.push(new WeakRef(failAs(d,reader,ctx)))
    }
    return {v,d,other,refs:{spent,results,uses}}
}

async function lifetime(n) {
    const state=handoffUses(n)
    const before=await survivors(state.refs)
    assert.deepEqual(before,{spent:0,results:1,uses:0})
    assert.equal(diagnostic(state.other),state.d)
    state.other=undefined
    const after=await survivors(state.refs)
    assert.deepEqual(after,{spent:0,results:0,uses:0})
    assert.equal(diagnostic(state.v),state.d)
    return {n,before,after}
}

const snapshots=[],received=[]
for (const route of ["then","await","resolve"]) for (const flag of [false,true]) {
    snapshots.push(await snapshot(route,flag))
    received.push(await crossings(flag,route))
}
console.log(JSON.stringify({snapshots,received,filters:filters(),attribution:attribution(),
    records:[false,true].flatMap(reverse=>[0,2].map(end=>reentry(reverse,end))),
    measurements:[5000,10000].map(large),live:await refinements(),
    gc:[await lifetime(5000),await lifetime(10000)]}))
