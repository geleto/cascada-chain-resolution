import assert from "node:assert/strict"
import { futureCases } from "../reference/array-worlds/cases/index.mjs"
import { classify } from "./compare.mjs"
import { policies } from "./fixture.mjs"

const key=(when,question,subcase)=>[subcase,when,question].join("/")
export function encode(x) {
    if (x===undefined) return {$:"undefined"}
    if (typeof x==="number" && (!Number.isFinite(x) || Object.is(x,-0))) return {$:Object.is(x,-0) ? "-0" : String(x)}
    if (Array.isArray(x)) return Array.from({length:x.length},(_,i)=>Object.hasOwn(x,i) ? encode(x[i]) : {$:"hole"})
    return x
}

export function observations() {
    const rows=new Map()
    function add(when,question,x,part) {
        const id=key(when,question,part)
        assert(!rows.has(id),"duplicate observation "+id)
        rows.set(id,encode(x))
    }
    function group(part) {
        return (when,question,x)=>add(when,question,x,part)
    }
    return {rows,add,group}
}

// Cases supply their own inputs. A driver sees the variant name and view,
// never a model value, control or deadline.
export async function compareTrials(drivers,{only,ledger,book=futureCases()}={}) {
    const results={}
    for (const [id,trials] of book) {
        if (only && !id.startsWith(only)) continue
        const driver=drivers.find(d=>d.covers(id))
        if (!driver) continue
        const row=results[id]={variants:0,checks:0,controls:0}
        for (const trial of trials) {
            const {policy,variant}=trial
            const output=observations()
            const refinements=await driver.run({id,policy:policies[policy],variant,...output})
            row.variants++
            function verify(when,question,subcase,got,x) {
                // Trial expressions may expose their isolated Leaf class.
                // Compare its public identity fields. Origin and diagnostic
                // object identity have separate within-run assertions.
                const point=x.value?.constructor?.name==="Leaf" ? {...x,value:{...x.value}} : x
                const status=classify(got,point)
                if (status==="missing" || status==="late" || status==="unsound") {
                    assert.fail(JSON.stringify({id,variant,policy,when,question,subcase,status,actual:got,
                        timing:x.timing,expected:x.value}))
                }
                row[status]=(row[status]??0)+1
                if (ledger) ledger({id,policy,variant,when,question,subcase,status})
            }
            for (const name of ["checks","controls"]) for (const x of trial[name]) {
                const {when,question,subcase}=x
                const k=key(when,question,subcase)
                verify(when,question,subcase,output.rows.get(k),x)
                output.rows.delete(k)
                row[name]++
            }
            assert(!output.rows.size,id+" extra "+[...output.rows.keys()])
            for (const refinement of trial.refinements ?? []) {
                const input=refinements.get(refinement.delivery)
                assert.equal(input.size,refinement.stages.length)
                for (const stage of refinement.stages) {
                    const result=input.get(stage.when)
                    for (const [question,x] of Object.entries(stage.answers)) {
                        verify(stage.when,question,refinement.delivery,encode(result[question]),x)
                        row.refined=(row.refined??0)+1
                    }
                }
            }
        }
    }
    assert(Object.keys(results).length)
    return results
}
