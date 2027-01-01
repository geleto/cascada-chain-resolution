// Join the pure public interpreter to the reviewed catalogue. Nothing
// resembling a candidate answer is passed to the interpreter.
import assert from 'node:assert/strict'
import { catalogue } from '../array-cases/catalogue.mjs'
import { agrees } from '../array-cases/record.mjs'
import { comparisonPolicy, views as analogous } from '../array-cases/cursor.mjs'
import { oracle } from '../reference/array-worlds/program/index.mjs'
import { unresolved } from '../reference/array-worlds/program/inputs.mjs'
import { REQUIRED, UNSAFE, OPTIONAL, forRuntime } from '../reference/array-worlds/index.mjs'

export function inputOf(p) {
    const { initial, parked, before, after, schedule, imported, inspect, discard }=p
    // The frozen catalogue uses literal length assignments to construct
    // resize histories. Migrate that setup here, outside the interpreters.
    // Keep computed paths and the nested spelling probes as assignments.
    const commands=p.clause ? p.commands.map(cmd => {
        const [id,op,owner,key,n]=cmd
        return op==='set' && key==='length' ? [id,'resize!',owner,n] : cmd
    }) : p.commands
    const controls=Object.fromEntries(Object.entries(p.controls).map(([k,{delivery,value,choices,domain}]) =>
        [k,{delivery,value,...(choices && {choices}),...(domain && {domain})}]))
    return {initial,commands,parked,before,after,controls,schedule,imported,inspect,discard,
        actions:p.clause==='E8' || Boolean(p.actions)}
}
export const modeFor=policy => Object.keys(analogous).find(k => analogous[k]===policy)
export const derive=(p,mode,route) => oracle(inputOf(p),analogous[mode],route)
// Project only what the incumbent trace exposes, including inside
// exports and logical reader copies. L0 retains the selected identities.
export function readable(v) {
    if (!v || typeof v!=='object') return v
    if (v.$==='managed') return {$:'managed'}
    if (v.$==='symbol') return {symbol:v.name}
    if (Array.isArray(v)) return v.map(readable)
    return Object.fromEntries(Object.entries(v).map(([k,x]) => [k,readable(x)]))
}
const verdicts={[REQUIRED]:'must-progress',[UNSAFE]:'must-wait',[OPTIONAL]:'may-wait'}

// A declaration can be about a particular permitted delivery. Keep all
// earlier answers on that reader when looking for such a delivery.
export function declarations(p,model) {
    const mode=modeFor(model.policy)
    const readers=new Map(Object.entries(model.readers))
    const checks=[],errors=[],subscriptions=[],ungraded=[]
    const open=new Set(Object.keys(p.controls).filter(k => unresolved(p.controls[k])))
    const held=new Set()
    for (const {when} of model.timeline) {
        open.delete(when)
        if (open.size) held.add(when)
    }
    // The logical copy is a reader-only checkpoint after the timeline.
    if (open.size) held.add('order')
    let deadlines=0
    for (const [when,q,timing,...answer] of p.checks) {
        // Callback counts describe a particular host subscription. Replay
        // checks them against the receipt at that exact callback only.
        if (q.startsWith('sync.')) {
            subscriptions.push({when,q,timing,answer})
            continue
        }
        const name=q.split('.')[0]
        const choices=readers.get(name)
        if (choices && p.cursor && comparisonPolicy(p.cursor,name,mode)===null) continue
        const direct=model.timeline.find(t => t.when===when)?.values[q]
        const question=path => direct ?? path?.find(([k]) => k===when)?.[1][q]
        // Audit open-input coverage independently of the declaration's
        // proposed value and of which legal order happens to match it.
        // The old length command acknowledged issuance. A method result
        // has a new deadline. A deferred delete can now reject a
        // read-only name. Replay checks both outcomes in each case.
        const resize=p.id?.startsWith('length-edit-') && q==='write' && when==='issue'
        const reserved=when==='issue' && ((p.id?.startsWith('key-delete-') && q==='identity') ||
            (p.id==='failed-delete-empty' && q==='a.has'))
        if (timing==='must-progress' && held.has(when) && !resize && !reserved) {
            deadlines++
            const points=direct ? [direct] : model.readers[name]?.map(question)
            if (!points?.length || points.some(v => !v || forRuntime(v).timing!==REQUIRED)) ungraded.push({when,q})
        }
        const valid=point => point && verdicts[point.timing]===timing &&
            (!answer.length || agrees(answer[0],readable(point.value)))
        const ok=choices && !direct ? choices.filter(path => valid(question(path))) : []
        const match=ok.length>0 || valid(direct)
        if (ok.length) readers.set(name,ok)
        checks.push({when,q,match})
        if (!match) errors.push({when,q,timing,answer,model:question(choices?.[0])})
    }
    return {checks,errors,subscriptions,deadlines,ungraded}
}

if (import.meta.main) {
    const [arg,policy='ordered',route='direct']=process.argv.slice(2)
    const scripts=catalogue()
    if (arg && arg!=='--declarations') {
        const p=scripts.find(p => p.id===arg)
        assert(p,'unknown program '+arg)
        const model=derive(p,modeFor(policy),route)
        const {errors,subscriptions}=declarations(p,model)
        console.log(JSON.stringify({id:p.id,input:inputOf(p),model,subscriptions,disagreements:errors}))
    } else {
        const issues=[],counts={runs:0,worlds:0,checks:0,subscriptions:0,questions:0,legalPaths:0,disagreements:0}
        for (const p of scripts) {
            const model=derive(p,modeFor(policy),route)
            const {checks,errors,subscriptions}=declarations(p,model)
            counts.runs++
            counts.worlds+=model.worlds
            counts.checks+=checks.length
            counts.subscriptions+=subscriptions.length
            counts.disagreements+=errors.length
            counts.questions+=model.timeline.reduce((n,f) => n+Object.keys(f.values).length,0)
            counts.legalPaths+=Object.values(model.readers).reduce((n,v) => n+v.length,0)
            if (errors.length) issues.push({id:p.id,errors})
        }
        console.log(JSON.stringify({counts,issues}))
    }
}
