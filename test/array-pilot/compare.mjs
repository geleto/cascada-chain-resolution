// L0 comes in only at the comparison boundary. A separate pilot run
// constructs its own legal histories before either order is inspected.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { readFileSync } from "node:fs"
import { catalogue } from "../array-cases/catalogue.mjs"
import { inputOf,derive,declarations } from "../array-worlds/ordinary.mjs"
import { REQUIRED,UNSAFE,OPTIONAL,sameEncoding,forRuntime } from "../reference/array-worlds/index.mjs"
import { WAIT } from "../../src/array/facts.js"
import { simulate } from "./program.mjs"
import { histories } from "./readers.mjs"

export function pilots() {
    const source=fileURLToPath(new URL("../array-cases/run.mjs",import.meta.url))
    const {gate}=JSON.parse(execFileSync(process.execPath,[source,"--phases"],{
        encoding:"utf8",windowsHide:true,maxBuffer:16*1024*1024
    }))
    return new Map(gate.flatMap(g=>g.cases.map(id=>[id,g.group])))
}

export function classify(got,point) {
    const {timing}=forRuntime(point)
    if (got===undefined) return "missing"
    if (got===WAIT) {
        if (timing===REQUIRED) return "late"
        if (timing===UNSAFE) return "requiredWait"
        return timing===OPTIONAL ? "conservative" : "sampleWait"
    }
    if (point.timing===UNSAFE || !sameEncoding(got,point.value)) return "unsound"
    return timing===REQUIRED ? "exact" : timing===OPTIONAL ? "optional" : "sampleMatch"
}

// Only a join key. Compare every field at every point, including all
// pre-close bindings. The final rank (or the moving receipt while held)
// identifies the permutation. No order is supplied to the evaluator.
function signature(path,name,reference) {
    const out=[], final=path.at(-2)[1]
    for (let j=0;final[name+"."+j+".index"]!==undefined;j++) {
        const get=field=>{
            const v=final[name+"."+j+"."+field]
            return reference ? v.value : v
        }
        const rank=get("index")
        out.push(rank===WAIT || rank===undefined ? get("value") : rank)
    }
    return JSON.stringify(out)
}

const increment=(obj,key)=>obj[key]=(obj[key]??0)+1

export function check(p,mode,route,stats,ledger) {
    const {timeline}=simulate(inputOf(p),mode,route)
    const readers=new Map()
    for (const name of timeline.at(-1).readers.keys()) {
        const orders=new Map()
        for (const path of histories(name,timeline)) {
            const key=signature(path,name,false)
            assert(!orders.has(key),p.id+" duplicate candidate "+name+" "+key)
            orders.set(key,path)
        }
        readers.set(name,orders)
    }
    const model=derive(p,mode,route)
    const {deadlines,ungraded,subscriptions}=declarations(p,model)
    assert.deepEqual(ungraded,[],p.id+" ungraded open-input deadline")
    stats.open+=deadlines
    stats.receipts+=subscriptions.length
    stats.variants++
    const questions=ledger && new Map()
    function verify(when,key,x,value,effect=false) {
        const status=classify(value,x)
        if (status==="missing" || status==="unsound" || status==="late") {
            const issue={id:p.id,mode,route,when,key,status,point:x,actual:value}
            assert.fail(JSON.stringify(issue))
        }
        increment(effect ? stats.effectFields : stats.questions,status)
        if (ledger) {
            const id=when+" "+key
            if (!questions.has(id)) questions.set(id,{})
            increment(questions.get(id),status)
        }
    }
    assert.equal(timeline.length,model.timeline.length)
    for (const [j,{when,values,effects}] of model.timeline.entries()) {
        const stage=timeline[j]
        assert.equal(stage.when,when,p.id)
        for (const [k,x] of Object.entries(values)) verify(when,k,x,stage.values[k])
        for (const [k,body] of Object.entries(effects)) {
            stats.effects++
            for (const [field,x] of Object.entries(body))
                verify(when,k+"."+field,x,stage.effects[k]?.[field],true)
        }
    }
    for (const [name,paths] of Object.entries(model.readers)) {
        const options=readers.get(name)
        for (const path of paths) {
            stats.orders++
            const order=signature(path,name,true)
            const matched=options?.get(order)
            assert(matched,p.id+" "+mode+" "+route+" "+name+" missing order "+order)
            options.delete(order)
            assert.equal(path.length,matched.length)
            for (const [i,[when,points]] of path.entries()) {
                const [time,answers]=matched[i]
                assert.equal(when,time)
                for (const [k,x] of Object.entries(points)) verify(when,k,x,answers[k])
                for (const k in answers) assert(Object.hasOwn(points,k),p.id+" unrequested "+when+" "+k)
            }
        }
        assert.equal(options.size,0,p.id+" additional reader orders")
        readers.delete(name)
    }
    assert.equal(readers.size,0)
    if (ledger) ledger({id:p.id,mode,route,deadlines,verdicts:Object.fromEntries(questions)})
}

export function stats() {
    return {ids:0,variants:0,orders:0,open:0,receipts:0,effects:0,questions:{},effectFields:{}}
}

export function compare({one,ledger}={}) {
    const map=pilots()
    const summary=stats()
    const groups={}
    for (const p of catalogue()) {
        if (!map.has(p.id) || one && p.id!==one) continue
        const key=map.get(p.id),group=groups[key] ??= stats()
        group.ids++
        for (const mode of p.modes) for (const route of p.routes) check(p,mode,route,group,ledger)
    }
    for (const group of Object.values(groups)) for (const [k,v] of Object.entries(group)) {
        if (typeof v==="number") summary[k]+=v
        else for (const [q,n] of Object.entries(v)) summary[k][q]=(summary[k][q]??0)+n
    }
    const {gate}=JSON.parse(readFileSync(new URL("../array-worlds/phases.json",import.meta.url)))
    if (!one) {
        assert.equal(map.size,gate.ids)
        assert.equal(summary.ids,gate.byKind.ordinary)
        assert.equal(summary.open,gate.openDeadlines)
    } else assert.equal(summary.ids,1)
    return {summary,groups}
}

if (import.meta.main) {
    const ledger=process.argv.includes("--ledger") ? x=>console.log(JSON.stringify(x)) : undefined
    console.log(JSON.stringify(compare({one:process.argv.slice(2).find(x=>x!=="--ledger"),ledger})))
}
