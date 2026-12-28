// Public-program entry point. Inputs and observation rules are independent
// of candidate answers, catalogue checks and incumbent traces.
import assert from 'node:assert/strict'
import { agreement, worlds, restrict, product, REQUIRED, UNSAFE, SAMPLE, sameEncoding } from '../index.mjs'
import { domains, emissions, steps, select, unresolved } from './inputs.mjs'
import { concrete, issuance } from './concrete.mjs'
import { provenance } from './knowledge.mjs'
import { atPhase, callbacks, question } from './observations.mjs'
import { deliveries } from './readers.mjs'

// Widen only repeated argument positions in the question's own lineage.
// These extra evaluations are proof tests and do not enter the live worlds.
function independent(live,axes,run) {
    const cache=new Map()
    return positions => {
        if (!positions.length) return live
        const key=positions.map(p => p.position).join(',')
        if (cache.has(key)) return cache.get(key)
        const rows=live.slice()
        for (const tuple of product(positions.map(p => axes[p.control]))) {
            for (const {controls} of live) {
                const variants=new Map()
                for (const [j,p] of positions.entries()) {
                    if (!Object.is(tuple[j],controls[p.control])) variants.set(p,tuple[j])
                }
                if (variants.size) rows.push({result:run(controls,variants)})
            }
        }
        cache.set(key,rows)
        return rows
    }
}

export function oracle(input,policy='ordered',route='direct') {
    let axes=domains(input)
    const plan=steps(input)
    const bindings=issuance(input,plan)
    const issuers=bindings.plan.filter(item => item.issuer)
    if (issuers.length) {
        input={...input,controls:{...input.controls}}
        for (const {issuer} of issuers) {
            input.controls[issuer.control]={delivery:'held',value:null}
            axes[issuer.control]=emissions(issuer)
        }
    }
    const history=provenance(input,bindings,policy,axes)
    let nextId=0
    const run=(c,variants) => concrete(input,plan,c,policy,route,bindings,variants)
    const evaluate=() => worlds(axes,run).map(row => ({...row,id:nextId++}))
    const rows=evaluate()
    const timeline=[], states=[], counterexamples=[]
    const known=new Set(Object.keys(input.controls).filter(k => !unresolved(input.controls[k])))
    const committed=new Map(), samples=new Map()
    const controlCount=Object.keys(input.controls).length
    let live=rows, scope=history.at(new Set(known)), expand=independent(live,axes,run)
    // A prescribed effect is as irrevocable as a public answer.
    // Sample agreement, in either channel, can still be disproved.
    function track(q,point,step,channel) {
        // Command names can include dots, even "w.identity".
        const key=channel+'.'+q
        const prior=committed.get(key)
        if (prior) assert(point.timing!==UNSAFE && sameEncoding(point.value,prior.value),q+' cannot be withdrawn')
        if (point.timing===REQUIRED && !point.coverage) committed.set(key,point)
        if (samples.has(key)) {
            const old=samples.get(key)
            const witness=point.pair?.find(r => !sameEncoding(r.answer,old.value)) ??
                (point.timing!==UNSAFE && !sameEncoding(point.value,old.value) &&
                    {controls:live[0].controls,answer:point.value})
            if (witness) {
                counterexamples.push({q,channel,when:step.when,pair:[{controls:old.controls,answer:old.value},witness]})
                samples.delete(key)
            }
        }
        if (point.coverage===SAMPLE && !samples.has(key)) samples.set(key,{controls:live[0].controls,value:point.value})
        if (known.size===controlCount && !step.when.endsWith('issue')) {
            assert.notEqual(point.timing,UNSAFE,'unsettled question '+q)
        }
    }
    function settle(name) {
        const control=input.controls[name], index=select(axes,name,control)
        // Earlier reader proofs are evaluated after the schedule. Keep
        // their original domains intact when narrowing the live choices.
        axes={...axes,[name]:[index<0 ? control.value : axes[name][index]]}
        known.add(name)
        // Only a previously unsampled delivery needs fresh rows.
        live=index<0 ? evaluate() : restrict(live,{[name]:axes[name][0]})
        assert(live.length>0)
        scope=history.at(new Set(known))
        expand=independent(live,axes,run)
    }
    function signalReady({id,command}) {
        const signal=command[5]
        if (signal?.control) return known.has(signal.control)
        if (!signal?.from) return true
        // Awaiting a captured lookup consumes precisely that value.
        // Its siblings can stay pending and its owner can be replaced.
        const q=id+'.signal'
        const {seal}=history.get(q)
        if (seal && !known.has(seal)) return false
        const {coverage,answer}=scope(q)
        return (!coverage || answer) &&
            !agreement(live,w => question(w.signals.get(id),w.names),sameEncoding).pair
    }
    for (const [i,step] of plan.entries()) {
        if (step.settle) settle(step.settle)
        // Even a ready signal crosses await. An earlier seal in this
        // drain can supply a later callback's captured signal.
        for (const item of issuers) {
            const name=item.issuer.control
            if (i>item.phase && !known.has(name) && signalReady(item)) settle(name)
        }
        const {values,effects}=atPhase(input,i,history,live,known,scope,expand)
        for (const [q,point] of Object.entries(values)) {
            if (q==='host.count') continue
            track(q,point,step,'values')
        }
        for (const [id,parts] of Object.entries(effects)) {
            for (const [key,point] of Object.entries(parts)) track(id+'.'+key,point,step,'effects')
        }
        timeline.push(...callbacks(bindings,i,values,effects))
        timeline.push({when:step.when,worlds:live.length,values,effects})
        states.push({live,step,scope})
    }
    const readers={}
    for (const name of rows[0].result.readers.keys()) {
        readers[name]=Array.from(deliveries(name,rows,states))
        assert(readers[name].length>0,'no legal sequence for '+name)
    }
    return {policy,route,worlds:nextId,timeline,readers,counterexamples}
}
