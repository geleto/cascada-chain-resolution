// Ordinary host preparation must project a supplied failed use to its
// diagnostic at the selected blocking scope. Exercise the real walk, export,
// publication, ordering and repair in the isolated failed-use experiment.
import assert from "node:assert/strict"
import { setImmediate as turn } from "node:timers/promises"
import { install } from "./typed-factory.mjs"
import { expected, permission, NUMBER } from "../../src/array/facts.js"
import { e, bad, cell } from "./fixture.mjs"

globalThis.countHandoff=()=>{}
const installed=install()
const r=await import("../../src/index.js")
const {failAs,useOf}=await import("../../src/error.js")
installed("host preparation")
const selected=expected(bad(e),NUMBER)
const fallback=expected(bad(e),NUMBER,cell(0))
const supplied=()=>selected

function fixture(external,broad=false) {
    const ctx={execution:new r.Execution(),errorContext:"host"}
    const failure=message=>r.createPoisonError(new Error(message),ctx,r.ERROR_KIND.OperationInputFailed)
    const E=failure("E"),F=failure("F"),T=failAs(E,supplied,ctx)
    const events=[]
    const service={
        value:-1,
        save(arg) {events.push(arg);this.value=arg;return arg},
        read(arg) {events.push(arg);return arg},
    }
    const path=broad?["o","service"]:["service"],sel=path.slice(0,1)
    const a=external ? new r.ContextChain({service:r.externalState(service),side:0},ctx,{service:{}}) :
        new r.Chain(r.import(broad?{o:{service},side:0}:{service,side:0},ctx),ctx)
    const save=(...args)=>r.run(a,path,"save",args,ctx,{mutationScopeDepth:1})
    const check=()=>{
        assert.equal(permission(useOf(T,ctx)()),true)
        assert.equal(useOf(E,ctx),undefined)
        assert.equal(ctx.execution.fatalError,null)
    }
    return {ctx,E,F,T,events,a,path,sel,save,service,check}
}

async function sequence(external,broad,value,order) {
    const {ctx,E,F,T,events,a,path,sel,save,service,check}=fixture(external,broad)
    const defaulted=value===3
    const input=[T,[T],E,fallback.value][value]
    const p=Promise.withResolvers(),q=Promise.withResolvers()
    const observe=r.run(a,path,"read",[T],ctx,{})
    assert.equal(observe,E)
    assert.equal(r.isPoisoned(a,sel,ctx),false)
    const direct=order ? save(p.promise,q.promise) : save(input)
    // Nothing consumes the direct result before the retry or the repair.
    const old=r.getErrors(a,sel,ctx)
    const whole=r.hasError(a,sel,ctx)
    const poison=r.isPoisoned(a,sel,ctx)
    const retry=save(7)
    const repaired=r.repairPath(a,sel,ctx)
    const final=save(7)
    const after=r.getErrors(a,sel,ctx)
    r.assignPath(a,["side"],9,ctx)
    assert.equal(r.lookupPath(a,["side"],ctx),9)
    if (order) {
        assert(direct instanceof Promise && old instanceof Promise && final instanceof Promise)
        const first=()=>p.resolve(input),second=()=>q.resolve(F)
        ;(order===1 ? first:second)()
        await turn()
        assert.deepEqual(events,[])
        ;(order===1 ? second:first)()
    } else {
        assert.equal(direct,defaulted?0:E)
        assert.equal(old,defaulted?null:E)
    }
    assert.equal(await final,7)
    assert.equal(await repaired,undefined)
    assert.equal(await after,null)
    const previous=await old, result=await direct
    assert.equal(await whole,!defaulted)
    assert.equal(await poison,!defaulted)
    assert.equal(await retry,defaulted?7:previous)
    if (!defaulted) {
        assert.equal(result,previous)
        assert.equal(useOf(previous,ctx),undefined)
        if (order) assert.deepEqual(new Set(previous.errors),new Set([E,F]))
        else assert.equal(previous,E)
    }
    assert.deepEqual(events,defaulted?[0,7,7]:[7])
    assert.equal(r.lookupPath(a,[...path,"value"],ctx),7)
    assert.equal(service.value,external?7:-1)
    check()
}

function aliases(mode) {
    const {ctx,E,T,events,service,check}=fixture(false)
    const a=new r.Chain(r.import([service,service],ctx),ctx,mode)
    const call=(i,x)=>r.run(a,[i],"save",[x],ctx,{mutationScopeDepth:1})
    assert.equal(call(0,T),E)
    assert.equal(r.isPoisoned(a,[],ctx),false)
    assert.equal(r.isPoisoned(a,[0],ctx),true)
    assert.equal(r.isPoisoned(a,[1],ctx),false)
    assert.equal(r.getErrors(a,[],ctx),E)
    assert.equal(r.repairPath(a,[],ctx),undefined)
    assert.equal(r.lookupPath(a,[0],ctx),E)
    assert.equal(call(1,8),8)
    assert.equal(r.repairPath(a,[0],ctx),undefined)
    assert.equal(r.lookupPath(a,[0,"value"],ctx),-1)
    assert.equal(r.lookupPath(a,[1,"value"],ctx),8)
    assert.deepEqual(events,[8])
    check()
}

async function preflight(deferred) {
    const {a,ctx,sel,save,E,F,T,events,check}=fixture(true)
    assert.equal(save(F),F)
    const q=Promise.withResolvers()
    const invalid=r.run(a,[...sel,deferred?q.promise:{}],"save",[T],ctx,
        {repair:true,mutationScopeDepth:1,firstDynamicSegment:1})
    const prior=r.getErrors(a,sel,ctx)
    if (deferred) {
        assert(prior instanceof Promise)
        q.resolve({})
    }
    assert.equal((await invalid).kind,r.ERROR_KIND.InvalidPathSegment)
    assert.equal(await prior,F)
    assert.equal(save(7),F)
    const fresh=r.run(a,sel,"save",[T],ctx,{repair:true,mutationScopeDepth:1})
    assert.equal(fresh,E)
    assert.equal(r.getErrors(a,sel,ctx),E)
    assert.equal(r.repairPath(a,sel,ctx),undefined)
    assert.equal(save(7),7)
    assert.deepEqual(events,[7])
    check()
}

let sequences=0
for (const [external,broad] of [[true,false],[false,false],[false,true]]) {
    for (const value of [0,1,2,3]) for (const order of (value===3?[0]:[0,1,2])) {
        await sequence(external,broad,value,order)
        sequences++
    }
}
for (const mode of [r.CHAIN_MODE.Scatter,r.CHAIN_MODE.Stream,r.CHAIN_MODE.Complete]) aliases(mode)
for (const deferred of [false,true]) await preflight(deferred)
console.log(JSON.stringify({sequences,aliases:3,preflight:2}))
