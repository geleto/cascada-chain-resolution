// Join the published --phases output to executed models. Nothing in that
// map supplies a result. The ordinary and isolated passes also verify their
// full digests. --rows exposes the per-program inputs and open kernel steps.
import assert from 'node:assert/strict'
import { receipt, options } from './reports.mjs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { catalogue, validate } from '../array-cases/catalogue.mjs'
import { limits, groups } from '../array-cases/limits.mjs'
import { targets } from '../array-cases/targets.mjs'
import { coverage } from '../array-cases/phases.mjs'
import { revision } from '../array-cases/evidence.mjs'
import { future } from './future.mjs'
import { boundaryRows } from './boundary.mjs'
import { review, replay } from './replay.mjs'
import { inputOf, derive } from './ordinary.mjs'
import { comparisons, projection, classify, insertionControl } from './controls.mjs'
import { port } from './port.mjs'

const file=new URL('phases.json',import.meta.url)
const launch=(path,...args) => execFileSync(process.execPath,['--unhandled-rejections=strict',
    fileURLToPath(new URL(path,import.meta.url)),...args],{encoding:'utf8',maxBuffer:16*1024*1024,windowsHide:true})
const add=(o,k,n=1) => o[k]=(o[k] ?? 0)+n
const sum=(values,fn) => values.reduce((n,x) => n+fn(x),0)
const unique=values => [...new Set(values)]
const byId=cases => new Map(cases.map(p => [p.id,p]))
// The six full columns are not additional pilot groups. A case can be in
// both maps with two different claims and two different deadlines.
const acceptance=[
    'Both edges, bounded neighbor, exact collection, direct result and earlier snapshot',
    'Sparse reverse and dense copy on fresh slices, then flat(0), join and clipped reads',
    'Erasure, correlation, overlaps, self-copy and work on the same captured version',
    'All receiver and saved-view pairs on each start outcome. Keep both outputs and old owner',
    'Both mixed directions, independent readers, exact versus fresh Promise, seal and release',
    'All filters, retained suffix and marker, gap and payload controls before and after correction'
]
function active(p,kind) {
    return {id:p.id,kind,source:p.source,clause:p.clause,unavailable:p.unavailable,variants:0,questions:0,
        effects:0,comparisons:0,differences:0,opposing:[],feedback:{},observed:{},kernel:[]}
}
function checkProgram(stats,p) {
    assert.equal(stats.variants,p.modes.length*p.routes.length,p.id+' incomplete matrix')
    assert(stats.questions && stats.comparisons,p.id)
    assert.equal(sum(Object.values(stats.observed),n => n),stats.variants)
}
function groupSummary(rows) {
    const ids=rows.map(r => r.id)
    const byKind={},firstLive={}
    for (const r of rows) {
        add(byKind,r.kind)
        add(firstLive,r.firstLive)
    }
    const sums=name => sum(rows,r => r[name] || 0)
    const noChecks=rows.filter(r => r.kind==='future' && !r.stated).map(r => r.id)
    return {ids:ids.length,byKind,noChecks,modeled:sums('variants'),questionVisits:sums('questions'),
        distinctQuestions:sum(rows,r => r.distinctQuestions ?? r.questions),
        effects:sums('effects'),comparisons:sums('comparisons'),openDeadlines:sums('openDeadlines'),
        commandLists:rows.filter(r => r.kernel.some(step => step.steps.commands)).length,
        probeRecipes:rows.filter(r => r.kernel.some(step => typeof step.steps==='string')).length,
        firstLive,
        missingL0:rows.filter(r => !r.variants || !r.questions || !r.opposing.length).map(r => r.id)}
}
export async function reconciliation({one,stream=false,write=false}={}) {
    const ordinary=catalogue(), sparse=groups.flatMap(g => Array.from(limits(g),p => validate(p))), later=targets()
    const targetsBook=await future()
    const kernel=Array.from(boundaryRows())
    const programs=byId([...ordinary,...sparse,...later])
    const ids=[...programs.keys(),...kernel.filter(t => !t.id.startsWith('release-')).map(t => t.id),
        ...kernel.filter(t => t.id.startsWith('release-')).map(t => t.id)]
    assert.equal(ids.length,1853)
    assert.equal(new Set(ids).size,ids.length)
    const phases=JSON.parse(launch('../array-cases/run.mjs','--phases'))
    const expected=coverage(ids)
    const sorted=table => Object.fromEntries(Object.entries(table).map(([k,rs]) =>
        [k,rs.map(g => ({...g,cases:g.cases.toSorted()}))]))
    assert.deepEqual(sorted(phases),sorted(expected))
    if (one) assert(ids.includes(one),'unknown case '+one)
    assert.deepEqual(targetsBook.differences,[])
    const gate=new Map(phases.gate.flatMap(g => g.cases.map(id => [id,g.group])))
    const table=new Map()
    const selected=id => !one || one===id
    const snapshots=new Map(),classified={ordinary:{},isolated:{}}
    const controls=new Map([...comparisons(ordinary),...comparisons(sparse)])
    for (const p of ordinary.filter(p => selected(p.id))) {
        const row=active(p,'ordinary')
        const {opposing,variants}=controls.get(p.id)
        row.opposing=opposing
        if (variants.length) row.equivalent=variants
        row.stated=p.checks.length
        row.controls=Object.keys(p.controls)
        row.program=p.family
        table.set(p.id,row)
    }
    const observe=r => {
        const row=table.get(r.id)
        add(row,'openDeadlines',r.deadlines)
        row.variants++
        if (!row.checkpoints) row.checkpoints=r.model.timeline.map(t => t.when)
        const direct=sum(r.model.timeline,t => Object.keys(t.values).length)
        row.questions+=direct
        row.distinctQuestions=(row.distinctQuestions ?? 0)+direct
        for (const paths of Object.values(r.model.readers)) {
            const distinct=new Set()
            for (const path of paths) for (const [when,values] of path) for (const q of Object.keys(values)) {
                row.questions++
                distinct.add(when+' / '+q)
            }
            row.distinctQuestions+=distinct.size
        }
        if (r.mode==='Scatter' && r.route==='direct') {
            snapshots.set(r.id,projection(r.model))
            if (r.id.startsWith('zero-splice-')) row.insertion=insertionControl(programs.get(r.id),r.model,derive)
        }
        row.effects+=sum(r.model.timeline,t => Object.keys(t.effects).length)
        row.comparisons+=r.declared+r.delivery.length
        if (r.subscriptions) add(row,'subscriptionChecks',r.subscriptions)
        row.differences+=r.differences.length
        add(row.observed,'completed')
        for (const release of r.releases) add(row.feedback,release.observed)
    }
    if (!one) review(ordinary,{observe,write})
    else if (table.has(one)) {
        const p=programs.get(one)
        for (const mode of p.modes) for (const route of p.routes) observe(replay(p,mode,route))
        for (const id of table.get(one).opposing) snapshots.set(id,projection(derive(programs.get(id),'Scatter','direct')))
    }
    for (const r of table.values()) checkProgram(r,programs.get(r.id))
    const isolated=sparse.filter(p => selected(p.id))
    if (isolated.length) {
        const runs=launch('isolated.mjs','--index').trim().split(/\r?\n/).map(x => JSON.parse(x))
        for (const r of runs) if (r.primary) snapshots.set(r.id,r.primary)
        for (const p of isolated) {
            const row=active(p,'isolated')
            row.stated=p.checks.length
            row.controls=Object.keys(p.controls)
            for (const r of runs.filter(r => r.id===p.id)) {
                row.variants++
                row.questions+=r.questions
                row.effects+=r.effects
                row.comparisons+=r.proposals
                row.differences+=r.differences ?? 0
                row.program=r.pattern
                row.checkpoints??=r.checkpoints
                add(row.observed,r.status)
                if (r.feedback) add(row.feedback,r.feedback)
            }
            row.opposing=controls.get(p.id).opposing
            checkProgram(row,p)
            table.set(p.id,row)
        }
    }
    for (const t of targetsBook.results.filter(t => selected(t.id))) {
        const p=programs.get(t.id),row=active(p,'future')
        const tests=targetsBook.book.get(t.id)
        row.stated=t.stated
        row.variants=t.variants
        row.refinements=t.refinements
        row.questions=t.modeled+t.questions
        row.comparisons=t.comparisons
        row.observed={'no old interface':t.variants}
        row.opposing=unique(tests.flatMap(test => test.controls.map(c => c.when+' '+c.question)))
        row.checkpoints=unique(tests.flatMap(test => test.checks.map(c => c.when)))
        for (const test of tests) assert.deepEqual(test.kernel,tests[0].kernel)
        row.kernel=tests[0].kernel
        row.controls=t.controls
        row.program=p.setup ?? inputOf(p)
        if (p.phase===3 || gate.has(p.id)) assert(row.kernel.some(r => r.phase===3),p.id+' missing pilot instructions')
        table.set(p.id,row)
    }
    for (const {id,trial,comparisons} of kernel.filter(t => selected(t.id))) {
        const row=active({id},id.startsWith('release-') ? 'release' : 'boundary')
        row.variants=1
        row.questions=trial.checks.length
        row.opposing=trial.controls.map(c => c.when+' '+c.question)
        row.comparisons=comparisons.filter(r => r.comparison!=='separate probe').length
        row.differences=comparisons.filter(r => r.reason).length
        row.observed={completed:1}
        row.kernel=trial.kernel
        row.checkpoints=unique(trial.checks.map(c => c.when))
        row.source=id.startsWith('release-') ? 'release.mjs' : /^(origins|markers)-/.test(id) ? 'probes.mjs' : 'boundaries.mjs'
        table.set(id,row)
    }
    const complete=Array.from(table.values())
    const all=Object.values(phases).flatMap(rows => rows.flatMap(g => g.cases))
    const unmapped=complete.filter(r => !all.includes(r.id))
    const signature=createHash('sha256')
    for (const row of complete) {
        const id=row.id
        const groups=phases.boundaries.filter(g => g.cases.includes(id))
        const accept=phases.acceptance.filter(g => g.cases.includes(id))
        row.gate=gate.get(id)
        row.boundaries=groups.map(g => g.id)
        row.acceptance=accept.map(g => g.id)
        const pilot=phases.gate.find(g => g.group===row.gate)
        row.boundaryClaims=groups.map(({id,clause,required,control,phases}) => ({id,clause,required,control,phases}))
        row.clause??=unique(groups.map(g => g.clause)).join(', ')
        assert(row.clause,id)
        row.fullPrograms=accept.map(g => ({id:g.id,required:acceptance[g.id-1],phases:g.phases}))
        if (pilot) row.pilot={scope:pilot.scope,lines:pilot.lines}
        // Prototype comparisons and work counters have their own phase.
        // A public boundary shared with the pilot does not by itself add
        // the program to Gate A. Keep separately specified kernel runs.
        row.firstLive=pilot || row.kernel.some(r => r.phase===3) ? 3 : 6
        if ((pilot || groups.length || accept.length) && !row.kernel.some(r => r.phase===row.firstLive)) {
            const p=programs.get(id)
            assert((row.kind==='ordinary' || row.kind==='isolated') && p?.commands?.length,
                id+' requires explicit instructions for phase '+row.firstLive)
            row.kernel=[{phase:row.firstLive,steps:inputOf(p),modes:p.modes,routes:p.routes,
                checkpoint:row.checkpoints,control:row.opposing},...row.kernel]
        }
        if (all.includes(id)) {
            assert(row.kernel.some(r => r.phase===row.firstLive),id)
            for (const step of row.kernel) assert(step.steps && step.checkpoint && step.control,id)
        }
        assert(row.questions && row.variants && row.opposing.length && row.checkpoints.length,id)
        if (row.kind==='ordinary' || row.kind==='isolated') {
            row.links=classify(id,row.opposing,snapshots)
            for (const link of row.links) add(classified[row.kind],link.kind)
            for (const ref of [...row.opposing,...row.equivalent ?? []]) {
                assert(ref!==id && programs.has(ref),ref)
                if (!one) assert(table.get(ref)?.questions,'Missing control run '+ref)
            }
        }
        signature.update(JSON.stringify(row))
        // This map describes responsibilities. Keep the historical
        // signature independent of design and execution status.
        row.design=port(row,programs.get(id))
        if (id==='body-shift') assert(row.design.rules.some(link=>link.endsWith('#method-shift')))
        if (stream || one) console.log(JSON.stringify(row))
    }
    if (one) return table.get(one)
    assert.equal(table.size,ids.length)
    const subsets=Object.fromEntries(Object.entries(phases).map(([k,rs]) =>
        [k,rs.map(g => ({group:g.group ?? g.id,...groupSummary(g.cases.map(id => table.get(id)))}))]))
    const gateRows=complete.filter(r => r.gate)
    const futureAtGate=gateRows.filter(r => r.kind==='future')
    assert.equal(gateRows.length,250)
    assert.equal(futureAtGate.length,51)
    assert.equal(futureAtGate.filter(r => !r.stated).length,26)
    assert.equal(sum(subsets.gate,g => g.commandLists+g.probeRecipes),gateRows.length)
    assert.equal(subsets.acceptance.length,acceptance.length)
    const opposite=xs => sum(xs,p => controls.get(p.id).opposing.length)
    const joined={revision,digest:signature.digest('hex'),all:groupSummary(complete),inMap:unique(all).length,
        controlLinks:{ordinary:opposite(ordinary),isolated:opposite(sparse),classified,
            insertionContrasts:complete.filter(r => r.insertion).length},
        outsideMap:groupSummary(unmapped),gate:groupSummary(gateRows),future:targetsBook.totals,sections:subsets}
    return receipt(file,joined,write)
}
if (import.meta.main) {
    const [arg,id]=options({'--case':1,'--rows':0})
    const summary=await reconciliation({one:arg==='--case' ? id : null,stream:arg==='--rows',write:arg==='--write'})
    if (!['--case','--rows'].includes(arg)) {
        const short=g => ({...g,noChecks:g.noChecks.length})
        console.log({all:short(summary.all),mapped:summary.inMap,gate:short(summary.gate)})
    }
}
