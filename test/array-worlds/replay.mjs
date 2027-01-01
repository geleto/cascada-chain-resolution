// Reproduce any discrepancy from the public input and the untouched
// incumbent deltas. Only after derivation, join proposals and receipts.
import assert from 'node:assert/strict'
import { receipt, options, discrepancies } from './reports.mjs'
import { createHash } from 'node:crypto'
import { catalogue } from '../array-cases/catalogue.mjs'
import { readEvidence, revision } from '../array-cases/evidence.mjs'
import { expand } from '../array-cases/record.mjs'
import { derive, modeFor, declarations, inputOf } from './ordinary.mjs'
import { membership } from './delivery.mjs'
import { cause, reasons } from './reasons.mjs'
import { projection } from './controls.mjs'
import { compareModel, observations } from './comparisons.mjs'
import { REQUIRED, UNSAFE } from '../reference/array-worlds/index.mjs'
import { Peers } from './relations.mjs'

const file=new URL('ordinary.json',import.meta.url)
const add=(o,k,n=1) => o[k]=(o[k] ?? 0)+n
const all=(xs,f) => xs.reduce((sum,x) => sum+f(x),0)
const modeNames=['Scatter','Stream','Complete']

// Independent overrides of Phase 0 proposals. A program with a changed
// construction precondition still runs the original, ordered-root control.
function adjudicate(p,model,issue) {
    const {when,q,model:actual}=issue
    if (p.id.startsWith('length-edit-') && q==='write' && when==='issue') {
        assert.equal(actual.timing,UNSAFE)
        assert.deepEqual(actual.pair.map(w=>w.answer.kind ?? w.answer.$),['managed','InvalidArrayLength'])
        return 'resize method result'
    }
    if (when==='issue' && ((p.id.startsWith('key-delete-') && p.id!=='key-delete-syncError' && q==='identity') ||
        (p.id==='failed-delete-empty' && q==='a.has'))) {
        assert.equal(actual.timing,UNSAFE)
        const same=q==='identity'
        assert.deepEqual(actual.pair.map(w=>[w.controls.K,w.answer]),[[0,same],['length',!same]])
        return 'pending read-only name'
    }
    assert.equal(actual?.timing,REQUIRED,p.id+': '+q)
    if (/^delete-length-(empty|present)-/.test(p.id) && ['blocked','bad','same'].includes(q)) {
        assert.equal(actual.value,q==='bad')
        return 'non-blocking deletion rejection'
    }
    if (['key-delete-failure','key-delete-syncError','fill-after-delete'].includes(p.id)) {
        const cause={error:'E',kind:'OperationInputFailed',source:'leaf:E'}
        if (p.id==='fill-after-delete') {
            assert.deepEqual([when,q,actual.value],['issue','whole',cause])
        } else if (q==='identity') {
            assert.equal(when,p.id==='key-delete-syncError' ? 'issue' : 'K')
            assert.equal(actual.value,false)
        } else {
            assert.deepEqual([when,q],['order','r.logical'])
            assert.deepEqual(actual.value,[cause,cause,'T',cause])
        }
        return 'failed deletion can address a read-only name'
    }
    if (p.id==='nested-length-literal' && when==='J' && ['n','has'].includes(q)) {
        assert.equal(actual.value,q==='n' ? 2 : true)
        return 'read-only length'
    }
    if (/^moving-(set|delete)-0-[01]-J$/.test(p.id) && model.policy==='ordered' &&
        ['J','J.drained'].includes(when) && /^(one|two|fresh)\.0(\.index0?)?$/.test(q)) {
        assert.equal(actual.value,q==='one.0' ? 'bound' : 0)
        return 'fixed indexed rank'
    }
    if (p.id==='key-set-invalid' || p.id==='key-delete-invalid') {
        const write=p.id==='key-set-invalid'
        const cells=[write ? 7 : 'A','B','T']
        const expected={first:'A',second:'B','old.data':['A','B'],'old.errors':null,'old.has':false,
            'a.data':cells,'a.errors':null,'a.has':false,'repaired.data':cells,'repaired.errors':null,
            'repaired.has':false,'r.logical':write ? [...cells,{kind:'PropertyValidation',source:'edit'}] : cells}
        assert(Object.hasOwn(expected,q))
        assert.equal(when,q==='r.logical' ? 'order' : 'K')
        assert.deepEqual(actual.value,expected[q])
        return 'known non-index name'
    }
    // A structural repair never renumbers the existing slots. Keep
    // these comparisons against the original published requests.
    let revised
    if (p.id==='tie--1' && when==='issue' && q==='point') revised='M'
    if (/^child-damage-(flag|clean)-[PJ]$/.test(p.id) && when==='P')
        revised=({cell1:9,cell2:null})[q]
    if (/^repeat-cut--?1-bad$/.test(p.id) && when==='K.issue' && q==='healed') revised=null
    if (/^sort-gap-(sort!|toSorted)-(numeric|throw)-(span|tail)$/.test(p.id) && when==='issue')
        revised=({left:p.id.includes('sort!-numeric') ? 1 : 2,right:null})[q]
    if (revised!==undefined) {
        assert.deepEqual(actual.value,revised ?? {error:'E',kind:'OperationInputFailed',source:'leaf:E'})
        return 'appended repair'
    }
    if (p.id==='far-splice-bad' && when==='K' && q==='n') {
        assert.equal(actual.value,1)
        return 'compression'
    }
    if (p.id.startsWith('save-') && model.policy==='prefix' && q==='sibling') {
        assert.equal(actual.value,true)
        return 'selection'
    }
    if (p.id==='singleton-backedge' && model.policy!=='ordered' && q==='all') {
        assert.deepEqual(actual.value,{a:[[{reference:2}],7],old:[{reference:2}],f:[{reference:2}],b:[[]]})
        return 'cycles'
    }
    assert.fail('unadjudicated: '+JSON.stringify([p.id,model.policy,model.route,issue]))
}

let receipts
export function replay(p,mode,route) {
    const model=derive(p,mode,route)
    const proposals=declarations(p,model)
    assert.deepEqual(proposals.ungraded,[],p.id+' '+mode+' '+route+' missing open-input deadline')
    const revisions=proposals.errors.map(issue => ({...issue,cause:adjudicate(p,model,issue)}))
    const delivery=membership(p,model)
    assert.deepEqual(delivery.filter(x => x.failures),[],p.id+' '+mode)
    for (const {at,name,revision} of delivery) if (revision) revisions.push({when:at,q:name+'.0',cause:revision})
    receipts??=new Map(readEvidence('traces.jsonl').map(p => [p.id,p]))
    const row=receipts.get(p.id)
    assert.equal(row.binding.revision,revision)
    const old=expand(row,mode+'/'+route)
    for (const {when,q,timing,answer} of proposals.subscriptions) {
        const callback=old.find(([name]) => name===when)?.[1]
        assert.equal(timing,'must-progress')
        assert.deepEqual([callback?.[q]],answer,p.id+' '+when+' '+q)
    }
    const report=compareModel(model,old,p)
    assert(report.releases.every(x => x.graded && x.owed),p.id+' feedback lacks a proven release')
    for (const diff of report.differences) diff.reason=cause(p,diff,model)
    return {id:p.id,input:inputOf(p),mode,route,model,old,revisions,declared:proposals.checks.length,subscriptions:proposals.subscriptions.length,
        delivery,deadlines:proposals.deadlines,...report}
}
export function review(programs,{write=false,stream,observe}={}) {
    const across={},seen={},overrides=[],effectTiming={},timing={}
    const hashes=createHash('sha256')
    const peers=new Peers()
    const feedback={answer:0,'manual rescue':0,ungraded:0}
    const groups=discrepancies(reasons,new Set(programs.map(p => p.id)),stream)
    // Only the named runs are needed for the contrast in each group.
    // The full set of navigation links is audited separately in phases.
    const probes=new Map()
    for (const [,witness,control,,,contrast] of Object.values(reasons)) {
        probes.set((contrast.witnessMode ?? 'Scatter')+'/'+witness,null)
        probes.set('Scatter/'+control,null)
    }
    const total={programs:programs.length,runs:0,worlds:0,checkpoints:0,proposals:0,
        subscriptionProposals:0,membershipProposals:0,openDeadlines:0,paths:0,deliveriesCompared:0,newFieldChecks:0,
        feedback,inspectionTraces:0,callbackTraces:0,recordedFields:{},questions:timing,effects:effectTiming,comparisons:across,
        runtime:{},sampled:{questions:0,effects:0},counterexamples:0}
    for (const p of programs) {
        const input=inputOf(p)
        const recorded=p.modes.length*p.routes.length
        let ran=0
        for (const mode of modeNames) for (const route of p.routes) {
            assert(p.modes.includes(mode))
            const row=replay(p,mode,route)
            peers.observe(p,mode,route,row.model)
            const key=mode+'/'+p.id
            if (route==='direct' && probes.has(key)) probes.set(key,projection(row.model))
            if (observe) observe(row)
            ran++
            total.runs++
            total.worlds+=row.model.worlds
            total.proposals+=row.declared
            total.openDeadlines+=row.deadlines
            total.subscriptionProposals+=row.subscriptions
            total.membershipProposals+=row.delivery.length
            total.deliveriesCompared+=all(row.delivery,x => x.paths)
            total.checkpoints+=row.checkpoints
            for (const [k,v] of Object.entries(row.fields)) add(total.recordedFields,k,v)
            total.paths+=all(Object.values(row.model.readers),a => a.length)
            total.newFieldChecks+=all(Object.values(row.untested),x => x)
            total.inspectionTraces+=Number(Object.keys(row.extra).some(k => k.startsWith('probe.')))
            total.callbackTraces+=Number(Object.keys(row.extra).some(k => k.startsWith('sync.')))
            for (const t of row.model.timeline) {
                for (const point of Object.values(t.values)) {
                    add(timing,point.timing)
                    if (point.coverage) total.sampled.questions++
                }
                for (const outcome of Object.values(t.effects)) {
                    for (const point of Object.values(outcome)) {
                        add(effectTiming,point.timing)
                        if (point.coverage) total.sampled.effects++
                    }
                }
            }
            total.counterexamples+=row.model.counterexamples.length
            for (const [k,v] of Object.entries(row.runtime)) add(total.runtime,k,v)
            for (const r of row.releases) {
                feedback[r.observed]++
                if (!r.graded) feedback.ungraded++
            }
            for (const [k,v] of Object.entries(row.counts)) add(across,k,v)
            for (const rev of row.revisions) {
                overrides.push([p.id,mode,route,rev.when,rev.q,rev.cause])
            }
            for (const diff of row.differences) groups.add(row,diff)
            hashes.update(observations([p.id,input,mode,route,row.model,row.counts,row.paths,row.differences,row.releases]))
            add(seen,p.id)
        }
        assert.equal(ran,recorded)
    }
    total.differingPrograms=groups.ids.size
    total.routes=peers.finish()
    total.declarationRevisions=overrides.length
    total.unrun=programs.reduce((n,p) => n+p.modes.length*p.routes.length-seen[p.id],0)
    const differences=groups.finish()
    for (const [name,group] of Object.entries(differences)) {
        const {witness,control,contrast}=group
        const {at,controlAt=at,witnessMode='Scatter'}=contrast
        const left=probes.get(witnessMode+'/'+witness)?.[at]
        const right=probes.get('Scatter/'+control)?.[controlAt]
        assert(left,name+' missing '+witness+' / '+at)
        assert(right,name+' missing '+control+' / '+controlAt)
        assert.notEqual(left,right,name+' no contrast between '+witness+' and '+control)
    }
    const result={revision,total,comparisonsDigest:hashes.digest('hex'),overrides,differences}
    return receipt(file,result,write)
}
if (import.meta.main) {
    const [arg,id,policy='ordered',route='direct']=options({'--case':[1,3],'--rows':[0,1]})
    const scripts=catalogue()
    if (arg==='--case') {
        const p=scripts.find(p => p.id===id)
        assert(p,'unknown ID '+id)
        assert(modeFor(policy) && p.routes.includes(route))
        console.log(JSON.stringify(replay(p,modeFor(policy),route)))
    } else {
        const result=review(scripts,{write:arg==='--write',stream:arg==='--rows' ? id ?? 'all' : null})
        if (arg!=='--rows') console.log(result.total)
    }
}
