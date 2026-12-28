// Public evidence is a comparator input. Real measurements, including a
// legacy reference still live after forced GC, never establish L0 deadlines.
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { receipt, options, discrepancies } from './reports.mjs'
import { observations } from './comparisons.mjs'
import { createHash } from 'node:crypto'
import { evidenceCases } from '../reference/array-worlds/kernel/evidence.mjs'
import { boundaryCases } from '../reference/array-worlds/kernel/boundary.mjs'
import { issuerCases } from '../reference/array-worlds/kernel/issuer.mjs'
import { OPTIONAL, UNSAFE } from '../reference/array-worlds/index.mjs'
import { readEvidence, revision } from '../array-cases/evidence.mjs'

const file=new URL('boundary.json',import.meta.url)
const reasons={
    origins:['D5, D32, agreement on a failed use','origins-Scatter-repeat-0','origins-Scatter-A-0',3,
        'Certain failure suffices for hasError. Forward the same representative now. Retain the selector for distinct representatives.'],
    markers:['D11, D33, all indexed items','markers-0','markers-1',6,
        'Supply one body per ordered position. The old skip batch retires. Complete selection on the marker source owes all structural leaves.'],
    issuer:['D11, D14, D33, open producer','issuer-Complete-append-first-payload','issuer-Complete-append-seal',6,
        'Bound ordinary points independently of admission. A producer able to emit loss can block Complete traversal until expenditure or seal.'],
    loss:['D11, D33, missing position','issuer-Complete-nested-missing-seal','issuer-Complete-nested-append-seal',6,
        'The indexed marker spends one position. Complete can refuse without failing indexed reads, the outer holder or a later append.'],
    alias:['D21, §5.6 held prefix','alias-during','alias-after',3,
        'Select the established rear child immediately. Re-entry and independent mutation keep their own probes.'],
    release:['§5.8, Gate A group 5','release-argument-Complete-replace-unused-ok','release-argument-Complete-replace-saved-ok',3,
        'Commit the correction independently of K. No collection conclusion follows from an uncommitted replacement.'],
    live:['§5.8, Gate A group 5','release-argument-Scatter-overwrite-unused-ok','release-argument-Scatter-overwrite-saved-ok',3,
        'The argument loses its last use when corrected without another capture. Measure collection while both outputs remain active.'],
    backing:['§5.8, Gate A group 5','release-backing-Scatter-overwrite-unused-ok','release-backing-Scatter-overwrite-saved-ok',3,
        'The same logical last use applies. Measure the physical masked backing separately. A surviving reference is a retention observation, not proof of a permanent leak.']
}
const add=(o,k) => o[k]=(o[k] ?? 0)+1
function ordered(x) {
    return {...x, leaves:x.leaves.toSorted((a,b) => a.id.localeCompare(b.id))}
}
// Match the setup and check physical observations against the public probe
// that produced them. Raw trap counts are evidence about the pinned run.
// A requirement to reach a payload does not prescribe an inspection count.
function evidence(t,old) {
    const fields={}
    const kind=t.id.split('-')[0]
    function take(q,when,category='comparison') {
        const row=when ? old[when] : old
        if (!Object.hasOwn(row,q)) return
        fields[when ? when+'.'+q : q]=category
        return row[q]
    }
    const probe=q => take(q,null,'physical')
    for (const [k,v] of Object.entries(t.setup ?? {})) {
        assert.deepEqual(take(k,null,'input'),v,t.id+' '+k)
    }
    if (kind==='release') assert.equal(take('id',null,'input'),t.id)
    if (kind==='handoff') {
        assert.equal(probe('native'),true,t.id)
        const forward=t.id==='handoff-forward'
        assert.equal(probe('fault'),forward,t.id)
        // The extra forwarding turn deliberately forfeits the handoff guarantee.
        if (forward) take('snapshot',null,'sensitivity control')
    }
    if (kind==='cursor') {
        const before=probe('before'), total=probe('probes')
        assert(Number.isSafeInteger(total) && total>=1 && before>=0 && before<=total,t.id)
    }
    if (kind==='getErrors' || kind==='hasError') assert.equal(probe('scans'),1,t.id)
    if (kind==='snapshot') {
        const before=probe('before')
        assert.equal(before,Number(t.id==='snapshot-true'),t.id)
        assert.equal(probe('subscriptions'),before,t.id)
    }
    function finish() {
        for (const [k,value] of Object.entries(old)) {
            if (Object.hasOwn(fields,k)) continue
            assert(kind==='issuer' || kind==='authority' && k==='before',t.id+' unexamined '+k)
            for (const q of Object.keys(value)) assert(fields[k+'.'+q],t.id+' unexamined '+k+'.'+q)
        }
        return fields
    }
    return {take,finish}
}
function oldValue(t,old,when,q,take) {
    if (t.id.startsWith('issuer-')) {
        // The native reaction has no binding receipt yet at issue.
        if (when==='issue' && q==='binding') {
            assert.equal(take(q,when,'reaction'),'pending')
            return
        }
        return take(q,when)
    }
    if (t.id.startsWith('origins-')) {
        if (q==='count' && when==='issue') return
        if (q==='selected') return ordered(take(q))
        if (q==='joins') return take(q).map(ordered)
        if (q==='exact' && old.pending) return 'pending'
    }
    if (t.id.startsWith('markers-')) {
        if (q==='skipped') return take('batches').reduce((n,x) => {
            assert.equal(x.start,n)
            assert.equal(x.end,x.start+x.count)
            assert.deepEqual(x.causes.toSorted(),['E','F'])
            return x.end
        },0)
        if (q==='complete') return [take(q)]
    }
    if (t.id.startsWith('descriptor-') && q==='reached second payload') return take('inspections')>0
    if (t.id.startsWith('handoff-') && q==='result' && old.native) return 'pending'
    if (t.id.startsWith('authority-') && when==='before') return take(q,when)
    if (when==='issue' && q==='answer' && old.immediate===false) return 'pending'
    if (t.id.startsWith('release-') && when==='issue' && q==='direct') return
    return take(q)
}
function reason(t,old,q) {
    if (t.id.startsWith('issuer-') && /missing|first/.test(t.id) && ['spent','between','final'].includes(q.when)) return 'loss'
    if (t.id.startsWith('release-') && ['live','after'].includes(q.question)) {
        if (q.question==='live' && !old.committed) return 'release'
        return t.id.startsWith('release-backing') ? 'backing' : 'live'
    }
    return t.id.split('-')[0]
}
function compare(t,old) {
    const comparisons=[]
    const {take,finish}=evidence(t,old)
    for (const point of t.checks) {
        const {question:q,when}=point
        const seen=oldValue(t,old,when,q,take)
        if (seen===undefined) {
            comparisons.push({point,comparison:'separate probe'})
            continue
        }
        const value=seen?.kind ? {kind:seen.kind,at:seen.at ?? seen.source} : seen
        const different=!isDeepStrictEqual(value,point.value)
        let comparison=point.timing===UNSAFE ? seen==='pending' ? 'wait' : 'early' :
            seen==='pending' ? point.timing===OPTIONAL ? 'optional wait' : 'late' : different ? 'changed' : 'same'
        if (t.id.startsWith('release-') && q==='live' && !old.committed) comparison='uncommitted'
        else if (t.id.startsWith('release-') && (q==='live' || q==='after') && different) comparison='retained in sample'
        const row={point,seen,comparison}
        if (!['same','wait','optional wait'].includes(comparison)) row.reason=reason(t,old,point)
        comparisons.push(row)
    }
    return {comparisons,fields:finish()}
}
export function* boundaryRows() {
    const work=[...evidenceCases(),...boundaryCases(),...issuerCases()]
    const old={...readEvidence('boundaries.json'),...Object.fromEntries(readEvidence('release.jsonl').map(p => [p.id,p]))}
    assert.deepEqual(work.map(t => t.id).sort(),Object.keys(old).sort())
    for (const t of work) {
        assert(t.checks.length && t.controls.length && t.kernel.length,t.id)
        const r=old[t.id]
        yield {id:t.id,trial:t,old:r,...compare(t,r)}
    }
}
export function review({write=false,stream}={}) {
    const digest=createHash('sha256')
    const cases=Array.from(boundaryRows())
    const groups=discrepancies(reasons,new Set(cases.map(t => t.id)),stream)
    const totals={boundaries:0,release:0,checks:0,controls:0,outstanding:{},comparisons:{},recordedFields:{}}
    for (const row of cases) {
        const {id,trial:t,comparisons}=row
        digest.update(observations(row))
        totals[id.startsWith('release-') ? 'release' : 'boundaries']++
        totals.checks+=t.checks.length
        totals.controls+=t.controls.length
        for (const category of Object.values(row.fields)) add(totals.recordedFields,category)
        for (const probe of t.kernel) add(totals.outstanding,probe.phase)
        for (const diff of comparisons) {
            const {reason:key,comparison}=diff
            add(totals.comparisons,comparison)
            if (key) groups.add(row,diff)
        }
    }
    totals.differingOrUncommitted=groups.ids.size
    const differences=groups.finish()
    const out={revision,totals,digest:digest.digest('hex'),differences}
    return receipt(file,out,write)
}
if (import.meta.main) {
    const [arg,id]=options({'--case':1,'--rows':[0,1]})
    if (arg==='--case') {
        const row=Array.from(boundaryRows()).find(t => t.id===id)
        assert(row,'unknown boundary '+id)
        console.log(JSON.stringify(row))
    } else {
        const report=review({write:arg==='--write',stream:arg==='--rows' ? id ?? 'all' : null})
        if (arg!=='--rows') console.log(report.totals)
    }
}
