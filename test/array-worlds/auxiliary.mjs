// Separate comparison populations. These are archived samples, not more
// members of the 1,853-ID public catalogue. A timing sample is not a bound.
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { createHash } from 'node:crypto'
import { receipt, options } from './reports.mjs'
import { workloadCases } from '../reference/array-worlds/kernel/workloads.mjs'
import { companionCases } from '../reference/array-worlds/kernel/companion.mjs'
import { readEvidence, revision, original } from '../array-cases/evidence.mjs'

const file=new URL('auxiliary.json',import.meta.url)
const add=(o,k) => o[k]=(o[k] ?? 0)+1
const normalized=v => v?.failed ? {failed:v.failed} : v
const workKey=(...keys) => row => keys.map(k => row[k]).join('/')
const historic=workKey('id','name'), physical=workKey('method','form','mode'), healthy=workKey('name','form','mode','n')
const filters=['D32 trusted filters','script-int-string-ready','script-int-override-ready','compiler 8–9',
    'Bind the intrinsic before generic rejection. Validate literal defaults at compile time. Apply exact extraction, safe integer checks and ordinary primitive conversion.']
const errors=['Error kinds and D32 overrides','script-int-override-reject-held','script-int-override-held','compiler 8–9',
    'An ordinary override retains call and failure behavior. Attribute rejection, invocation and iterator failures at their respective boundaries.']
const causes={
    filters,errors,
    gate:['D23, D33, §5.2','append/producer/Complete/4','append/producer/Scatter/4','4–6',
        'Known identity and an appended tail do not depend on resolving the preceding length. Admission affects traversal only.'],
    bound:['D30, §5.9','overwrite/producer/Scatter/4','overwrite/payload/Scatter/4','4–6',
        'A nonempty input permits the hit. When the prefix can be empty, point zero can be absent, even with 9 ready.'],
    history:['§5.6, D17','probe40-none/Complete','probe40-shift/Unordered','4–6',
        'The next impossible index is absent immediately, including after count failure. The preceding position can vary.'],
    broken:['D20, D30, §5.9','probe29-path/Unordered','probe29-ready/Unordered',6,
        'A failed prefix cannot grow the Array. Point repair leaves the receiver rejection in place. Compare exact repair of an in-range flagged hole.']
}

function expected(row) {
    switch (row.group) {
    case 'physical': return {valuesChecked:row.valuesChecked,changed:row.changed}
    case 'healthy': return {pending:row.pending,publication:row.publication,
        prescribedWrites:row.prescribedWrites}
    case 'historical': {
        const {id,group,name,timing,...observation}=row
        return observation
    }
    case 'expressions': return {before:row.before,answer:row.answer,calls:row.calls}
    case 'loops': return {output:row.output,calls:row.calls,pulls:row.pulls,metadata:row.metadata,otherwise:row.otherwise}
    case 'controls': return {output:row.output,returned:row.returned}
    }
}
function recorded(row,r) {
    switch (row.group) {
    case 'physical':
        for (const stage of [r.issued,r.settled]) {
            assert.equal(stage.keys.length,128)
            assert.match(stage.keys,/^[01]+$/)
            assert.equal(stage.total,stage.keys.split('').reduce((n,x) => n+Number(x),0))
            for (const i of row.exclude) assert.equal(stage.keys[i],'0')
        }
        return {changed:r.changed,valuesChecked:r.valuesChecked}
    case 'healthy':
        return {pending:r.counters.pending,publication:r.publication,
            prescribedWrites:r.prescribedWrites}
    case 'historical': {
        const {id,name,...observation}=r
        return observation
    }
    case 'expressions': return {before:{...r.before,answer:normalized(r.before.answer)},answer:normalized(r.answer),calls:r.calls}
    case 'loops': return {output:normalized(r.output),calls:r.calls,pulls:r.pulls,
        metadata:row.metadata ? r.seen.filter(Array.isArray).sort((a,b) => a[1]-b[1]) : undefined,
        otherwise:r.seen.includes('else')}
    case 'controls': return {output:r.output,returned:r.before.returned}
    }
}
function reason(row) {
    switch (row.group) {
    case 'historical': return row.id==='probe29-path' ? 'broken' : 'history'
    case 'healthy': return row.name==='overwrite' && row.mode!=='Complete' ? 'bound' : 'gate'
    case 'expressions': return /override|propagation|complete-reject/.test(row.id) ? 'errors' : 'filters'
    case 'loops': return 'errors'
    default: assert.fail('unadjudicated '+JSON.stringify(row))
    }
}
export function collect() {
    const subjects=[...workloadCases(),...companionCases()]
    const sibling=readEvidence('companion.json')
    const old=new Map()
    const insert=(id,row) => {assert(!old.has(id));old.set(id,row)}
    for (const r of readEvidence('reference.jsonl')) insert(historic(r),r)
    for (const r of readEvidence('physical.json')) insert(physical(r),r)
    for (const {samples,...common} of readEvidence('healthy.json').rows) {
        for (const sample of samples) insert(healthy({...common,...sample}),{...common,...sample})
    }
    for (const group of ['expressions','loops','controls']) for (const r of sibling[group]) insert(r.id,r)
    const cases=subjects.map(row => {
        const id=row.group==='historical' ? historic(row) : row.group==='physical' ? physical(row)
            : row.group==='healthy' ? healthy(row) : row.id
        const seen=old.get(id)
        assert(seen,id)
        const target=expected(row)
        const observed=recorded(row,seen)
        const mismatch=Object.keys(target).filter(key => !isDeepStrictEqual(target[key],observed[key]))
        const discrepancy=mismatch.length ? reason(row) : null
        const work=row.group==='healthy' ? {inputs:row.inputs,counters:seen.counters,micros:seen.micros,bytes:seen.bytes} :
            row.group==='physical' ? {issued:seen.issued,settled:seen.settled,excluded:row.exclude} : undefined
        return {id,group:row.group,observed,target,mismatch,discrepancy,work,
            questions:row.timing ?? row.answers ?? row.progress,code:seen.code}
    })
    assert.deepEqual(cases.map(r => r.id).sort(),[...old.keys()].sort())
    return {cases,sibling:sibling.revision}
}
export function review(write=false) {
    const {cases,sibling}=collect()
    const totals={},differences={}
    for (const {id,group,observed,target,discrepancy:key} of cases) {
        add(totals,group)
        if (!key) continue
        const [clause,witness,control,phase,decision]=causes[key]
        for (const name of [witness,control]) assert(cases.some(r => r.id===name),name)
        const g=differences[key]??={clause,witness,control,phase,decision,ids:[]}
        g.ids.push(id)
        if (!g.example || id===witness) g.example={id,observed,target}
    }
    for (const [key,g] of Object.entries(differences)) {
        assert(g.ids.includes(g.witness),key+' lacks its named difference '+g.witness)
    }
    const result={revision,original,sibling,totals,differences,
        digest:createHash('sha256').update(JSON.stringify(cases)).digest('hex')}
    return receipt(file,result,write)
}
if (import.meta.main) {
    const [arg,id]=options({'--case':1,'--rows':[0,1]})
    if (arg==='--rows' || arg==='--case') {
        const {cases}=collect()
        if (id) assert(cases.some(r => r.id===id || arg==='--rows' && r.discrepancy===id),'unknown case or group '+id)
        for (const row of cases) if (!id || id===row.id || id===row.discrepancy) console.log(JSON.stringify(row))
    } else {
        const {totals,differences}=review(arg==='--write')
        console.log(totals,Object.fromEntries(Object.entries(differences).map(([k,g]) => [k,g.ids.length])))
    }
}
