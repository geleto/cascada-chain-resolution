import assert from "node:assert/strict"
import * as F from "../../src/array/facts.js"
import * as E from "../../src/array/evaluate.js"
import * as R from "../../src/array/rope.js"
import * as D from "../../src/array/describe.js"
import * as L from "../../src/array/lower.js"
import { refineCount } from "../../src/array/recovery.js"
import { compose } from "../../src/array/layout.js"
import { version } from "../../src/array/transfer.js"
import { project } from "../../src/array/traversal.js"
import { source,e,bad,held,array,edit,apply,read,exported,exact,contents,pull,WAIT } from "./fixture.mjs"
import { survivors } from "./gc.mjs"
import { compareTrials } from "./decisions.mjs"
import { pilots } from "./compare.mjs"
import { boundaryCases } from "../reference/array-worlds/kernel/boundary.mjs"
import { evidenceCases } from "../reference/array-worlds/kernel/evidence.mjs"

const at=(kind,at)=>({kind,at})
const spliceError=source(34,at("OperationInputFailed","splice"))
function receipt(v) {
    const status=exact(v)
    if (status===WAIT) return WAIT
    return status[0] ?? exported(v)
}

function pending(source,mode,save,policy) {
    const argument=source==="argument",big={id:83}
    const value=array(argument ? 1 : big,2,3)
    const args=argument ? [F.payload(0),held(),F.payload(big)] : [F.payload(1),held()]
    const {output,result}=E.issue(L.lower("splice",args.length),E.snapshot(value,policy),args)
    assert.equal(output.issued.description,result.issued.description)
    const after=E.read(output).value,batch=E.read(result).value
    const batchCut=batch.frames[0]
    const owner=mode==="replace" ? 0 : edit(after,L.assignment,0,0)
    const old=read(after,0)===big
    const saved=save && after
    const retained=save && read(saved,0)===big
    const usesBig=R.fold(batchCut.cut.selected,{run:x=>x.value===big,combine:(a,b)=>a||b})
    const uses=[!!owner && read(owner,0)===big,usesBig,retained]
    assert.equal(read(after,0),big)
    const weak=new WeakRef(big)
    const physical=new WeakRef(value.frames[0].data)
    return {owner,saved,batch,weak,physical,old,uses}
}

function settle(value,input,batch=false) {
    const v=value.frames[0]
    if (batch && F.failure(input)) return version([],undefined,input)
    if (batch) return version([refineCount(v,input)])
    return version([compose(v.terms.map(x=>x.cut ? refineCount(x,input) : x))])
}

function release({id,policy,add}) {
    const [,source,,mode,when,outcome]=id.split("-")
    const state=pending(source,mode,when==="saved",policy)
    const {uses,old,batch,owner,saved}=state
    const current=x=>x && read(x,0)
    add("issue","ready",current(owner)===0)
    add("drained","committed",current(owner)===0)
    add("drained","uses",uses)
    add("drained","live",uses.some(Boolean))
    add("issue","direct",receipt(batch))
    add("issue","old use",old)
    add("issue","without saved use",uses[0] || uses[1])
    const key=outcome==="ok" ? F.payload(1) : bad(spliceError)
    const result=settle(batch,key,true)
    const changed=owner && settle(owner,key)
    add("K","direct",receipt(result))
    add("K","current",current(changed))
    if (saved) add("K","saved",receipt(settle(saved,key)))
    const cells=result.root ? [] : contents(result)
    add("released","after",cells.includes(state.weak.deref()) || current(changed)===state.weak.deref())
}

function shared({policy,add}) {
    const first=pending("argument","overwrite",true,policy)
    const control=pending("argument","replace",false,policy)
    add("overwrite","old argument unreachable",first.uses.slice(0,2))
    add("replacement","removed alone",control.uses[1])
    add("capture","still needed",first.uses[2])
    add("issue","removed result",receipt(first.batch))
    const count=F.payload(1)
    add("K=1","batch",receipt(settle(first.batch,count,true)))
    const failed=bad(e)
    add("rejection","direct",settle(first.batch,failed,true).root.origins===e)
    add("rejection","current",read(settle(first.owner,failed),0))
    const second=project(settle(first.saved,count),policy)
    add("K=1","second reader",pull(second,[],1).value().value===first.weak.deref())
}
export const lifetimes={covers:id=>id==="shared-gc",run:shared}

export async function gcTest(ids=pilots()) {
    const entries=[]
    const refs={unused:[],saved:[],excludedBacking:[],eligibleSource:[]}
    for (const id of ids.keys()) if (/^release-(argument|backing)-/.test(id)) {
        const [,source,policy,mode,when]=id.split("-")
        const item=pending(source,mode,when==="saved",{Scatter:F.ORDERED,Stream:F.PREFIX,Complete:F.COMPLETE}[policy])
        refs[when].push(item.weak)
        // A cut at 0 still owes the entire original [1,2,3] to the
        // batch. At 1 it owes only [2,3], excluding the old first slot.
        refs[source==="argument" ? "eligibleSource" : "excludedBacking"].push(item.physical)
        entries.push(item)
    }
    assert.equal(entries.length,48)
    const before=await survivors(refs)
    assert.deepEqual(before,{unused:0,saved:24,excludedBacking:0,eligibleSource:24})
    for (const entry of entries) entry.saved=undefined
    const after=await survivors(refs)
    assert.deepEqual(after,{unused:0,saved:0,excludedBacking:0,eligibleSource:24})
    // Keep both remaining outputs strongly live through the second job.
    for (const {owner,batch} of entries) {
        if (owner) assert.equal(read(owner,0),0)
        assert.equal(receipt(batch),WAIT)
    }
    return {entries:entries.length,before,after}
}

function handoff({id,add}) {
    const a=array(1,3),inputs=[1,held()]
    add("issue","result",exported(apply(a,"fill",inputs).direct))
    const {direct,next}=apply(a,"fill",[1,0])
    const current=edit(next,L.assignment,0,2)
    add("K","same as owner",direct===next)
    if (id!=="handoff-forward") add("write","snapshot",exported(direct))
    add("write","current",exported(current))
    add("write","fresh lookup",read(current,0))
    add("write","captured earlier",read(direct,0))
}

function descriptor({id,add}) {
    const early=id.endsWith("early"),needle=F.payload(early ? "a" : "absent")
    function search(fault) {
        let reached=false
        const slots=array("a","b")
        const provider={...E.scan,slot(x) {
            if (x.value==="b") {
                reached=true
                if (fault) return bad(fault)
            }
            return x
        }}
        let answer=false
        E.ask(slots,{kind:D.RANGE,from:0,to:2,ordered:true},provider,undefined,(i,span)=>{
            span.visitRuns(x=>{
                const test=F.compare(x,needle)
                answer=test===true || test===false ? test : test.source
            })
            return !answer
        })
        return {answer,reached}
    }
    const test=search(source(51,at("InvocationFailed","reflection.required")))
    add("issue","answer",test.answer)
    add("issue","reached second payload",test.reached)
    add("issue","healthy second",search().answer)
}

function authority({id,add}) {
    // Gate on the supplied preflight before looking at a descendant.
    function run(broad,key) {
        const group={api:{registered:true},ok:{result:7}}
        let calls=0,answer=WAIT
        if (broad && group.api.registered) answer=at("PropertyValidation","scope")
        else if (key!==WAIT) { answer=group[key].result;calls++ }
        return {answer,calls}
    }
    const broad=id.endsWith("true"),a=run(broad,WAIT),b=run(broad,"ok")
    add("before","value",a.answer)
    add("before","calls",a.calls)
    add("K","answer",b.answer)
    add("K","calls",b.calls)
    add("K","toggle authority",run(!broad,"ok").calls)
}

function host({id,add}) {
    const service={calls:[]}
    function invoke(input) {
        if (service.status) return service.status
        const cause=Array.isArray(input) ? boundCause(input) : input.origins
        if (cause) return service.status=at("OperationInputFailed",cause.source)
        service.calls.push(input.value)
    }
    const boundCause=items=>E.ask(array(...items),{kind:D.ERROR_BOUND}).exact
    const start=bad(e)
    const answer=invoke(id.endsWith("nested") ? [start] : start)
    const captured=service.status
    add("issue","direct",answer)
    add("retry","first",invoke(F.payload(7)))
    add("retry","blocked",!!service.status)
    service.status=undefined
    invoke(F.payload(7))
    add("repair","calls",service.calls.slice())
    add("repair","captured",captured)
    service.calls=[]
    invoke(F.expected(start,F.NUMBER,F.payload(0)))
    add("issue","defaulted",service.calls.map(x=>[x]))
}

export async function boundaries(ledger) {
    const book=new Map(),ids=pilots()
    for (const trial of [...evidenceCases(),...boundaryCases()])
        if (ids.has(trial.id)) book.set(trial.id,[trial])
    assert.equal(book.size,64)
    const drivers={release,descriptor,authority,host,handoff}
    return compareTrials([{covers:()=>true,run:x=>drivers[x.id.split("-")[0]](x)}],{book,ledger})
}
if (import.meta.main) {
    console.log(JSON.stringify(await compareTrials([lifetimes])))
    console.log(Object.keys(await boundaries()).length)
    console.log(await gcTest())
}
