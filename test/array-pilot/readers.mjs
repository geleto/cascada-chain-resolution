// Test driver for every legal tie break. Feed each choice to a separate
// reader history. Other readers use the same immutable input timeline.
import assert from 'node:assert/strict'
import { WAIT } from '../../src/array/facts.js'
import { diagnosis, valueOf } from './program.mjs'

const encode=x=>x===undefined ? {$:'undefined'} : x
export const allFields=["index0","index","revindex0","revindex","length","first","last","structuralError"]

function alternatives(view,state) {
    if (state.done || !state.pending) return [state]
    const {lo,hi,sent}=state
    if (view===WAIT) return [state]
    if (view.refused) return [{...state,done:true,refusal:true,pending:0}]
    const choices=[]
    view.offer(lo,hi,sent,x=>choices.push(x.binding))
    if (choices.length) return choices.map(binding=>({...state,sent:[...sent,binding],pending:state.pending-1}))
    if (view.count!==WAIT && lo+sent.filter(b=>view.inspect(b).end>=lo).length>=view.count)
        return [{...state,done:true,pending:0}]
    return [state]
}

function fields(view,name,state,instant,when) {
    const out={}
    if (!state.open) return out
    out[name+'.grant']=[state.lo,state.hi]
    if (state.close) out[state.close]=instant && when===state.when ? WAIT : true
    const pending=name+'.'+state.sent.length
    if (state.refusal) {
        const evidence=view.evidence()
        out[pending]=evidence===WAIT ? WAIT : {rejected:diagnosis(evidence)}
        out[name+'.refusal']=true
    } else if (state.done) out[pending]='done'
    else if (state.pending) out[pending]=WAIT
    for (const [j,b] of state.sent.entries()) {
        const hit=view.inspect(b)
        assert(hit,'lost binding '+name+' '+JSON.stringify(b)+' at '+when)
        const k=name+'.'+j
        out[k]='bound'
        out[k+'.value']=valueOf(hit.value())
        state.sent[j]=hit.binding
        out[k+'.index']=hit.loop.index0
        for (const field of state.fields)
            out[k+'.'+(field==='index' ? 'metadata.index' : field)]=encode(hit.loop[field])
        for (const [field,value] of Object.entries(hit.source)) out[k+'.source.'+field]=encode(value)
    }
    return out
}

function copy(answers,name,state) {
    const keys=state.sent.slice(0,state.retained).map((_,i)=>name+'.'+i)
    const ranks=keys.map(k=>[answers[k+'.index'],k])
    if (ranks.some(([r])=>r===WAIT)) return {}
    ranks.sort((a,b)=>a[0]-b[0])
    assert.equal(new Set(ranks.map(x=>x[0])).size,keys.length)
    return {[name+'.byRank']:ranks,[name+'.logical']:ranks.map(([,k])=>
        answers[k+'.value']===WAIT ? {$:'pending'} : answers[k+'.value'])}
}

export function* histories(name,timeline) {
    let states=[{sent:[],pending:0,path:[]}]
    for (const [index,t] of timeline.entries()) {
        if (t.when.startsWith('callback.')) continue
        const reader=t.readers.get(name)?.target
        const view=reader?.h.cursor()
        const instant=t.when==='issue' || t.when.endsWith('.issue')
        const current=[]
        for (const prior of states) {
            let state=prior
            for (const [key,op,id,a,b] of t.commands ?? []) {
                if (key===name && op==='open') state={...state,open:true,lo:0,hi:a?.end ?? Number.MAX_SAFE_INTEGER,
                    fields:a?.fields ?? ['index0','length','last']}
                if (id!==name) continue
                if (op==='grant') state={...state,lo:a,hi:b}
                if (op==='pull' && !state.done)
                    state=state.close ? {...state,done:true} : {...state,pending:a ?? 1}
                if (op==='close') state={...state,when:t.when,close:key,retained:state.sent.length,
                    pending:Math.min(state.pending,1)}
            }
            const pending=[state]
            while (pending.length) {
                const active=pending.pop()
                const steps=instant ? [active] : alternatives(view,active)
                for (const step of steps) {
                    if (step!==active && step.pending) {
                        pending.push(step)
                        continue
                    }
                    // Accept the refined receipts on this path only.
                    const advanced={...step,sent:step.sent.slice()}
                    const answers=fields(view,name,advanced,instant,t.when)
                    const path=[...step.path,[t.when,answers]]
                    if (index===timeline.length-1) yield [...path,['order',copy(answers,name,step)]]
                    else current.push({...advanced,path})
                }
            }
        }
        states=current
    }
}
