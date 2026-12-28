// Compare the pure sparse/cyclic interpreter to the frozen child receipts.
// Run L0 itself in a bounded child. Never rerun a crashing incumbent here.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { receipt, options, discrepancies } from './reports.mjs'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { groups, limits, hazardous } from '../array-cases/limits.mjs'
import { validate } from '../array-cases/catalogue.mjs'
import { readEvidence, revision } from '../array-cases/evidence.mjs'
import { views } from '../array-cases/cursor.mjs'
import { isolated } from '../reference/array-worlds/program/isolated.mjs'
import { REQUIRED, UNSAFE } from '../reference/array-worlds/index.mjs'
import { inputOf, modeFor, declarations } from './ordinary.mjs'
import { projection } from './controls.mjs'
import { compareModel, observations } from './comparisons.mjs'

const file=new URL('isolated.json',import.meta.url)
const add=(o,k,n=1) => o[k]=(o[k] ?? 0)+n
const programs=groups.flatMap(group => Array.from(limits(group),p => ({group,p:validate(p)})))
const reasons={
    depth:['D11, D12, §5.6 finite cyclic expansion','flat-2-held-error','flat-2-held-value','4, then 6',
        'Count every retained marker or scalar. Do not lose the root on membership loss.'],
    cycle:['D12, §5.6 native cycles','native-cycle-two-1e+300','native-cycle-one-1e+300','4, then 6',
        'The finite branching cycle crosses M. Report at the producer even if no cells are requested.'],
    resource:['§5.6, E10, cyclic flat','flat-92680-ready-error','flat-53-ready-error','4, then 5',
        'A stopped process supplies no observation. Count explicitly at the model limit or by bounded arithmetic.'],
    selected:['D12, §5.6 committed footer','footer-held-full','footer-ready-full','3 group 7, then 6',
        'A held prefix cannot block the footer. Preserve earlier receipts. Fresh demands see any proved overflow.'],
    independent:['D9, D12, §5.6 distinct export uses','independent-full-never','independent-room-never','6',
        'A cut loses its private P duty on proof. A separate use still participates in exact collection.'],
    write:['D25, D30, §5.6 maximum address','write-room-4294967294','write-room-4294967293','4, then 6',
        'A canonical miss rejects without growing. An invalid key at M marks each candidate. Length is already known.'],
    resize:['D12, §5.6 full push','resize-full','resize-room','4, then 6',
        'The empty push writes length. The next can publish status. Clear it to recover the pre-push baseline.'],
    splice:['D12, §5.6 independent splice results','splice!-held-reject-full','splice!-held-remove-full','4, then 6',
        'Apply count recovery at its original cut. Overflow adds C to each owed E. Repair before proof never clears a later C.'],
    copy:['D12, §5.6 copy versus mutation','toSpliced-held-reject-full','toSpliced-held-reject-room','4, then 6',
        'Only the copy can fail. The issued handle precedes a held count, and its own diagnostic includes required controls.'],
    deferred:['D12, D23, §5.6 provisional writes','deferred-point-full','deferred-reset-full','4, then 6',
        'Preserve the delivered x, independent reset and earlier placement. Drop the dependent point and distinguish a stored value.'],
    scope:['D12, §5.6 explicit broad authority','scope-full-0-held','scope-full-0-sync','6',
        'Only proof before the sibling commit blocks it. Repair affected scopes separately. The narrow control affects the child alone.'],
    feedback:['D12, §5.2 feedback through a fixed selection','feedback-absent','feedback-overflow','3 group 7, then 6',
        'Use local shape to prove fit through the cycle. Keep the outside input. An already committed export stands.'],
    service:['D12, §6 queued and started calls','service-full-K','started-full-P','6',
        'Start the ready first call once. A queued call that lost its producer cannot start, including when a later argument might fit.']
}
function cause({p},model) {
    if (model.pattern==='depth' && p.initial.a.value[1]?.alias) return 'cycle'
    if (model.pattern==='selected' && p.controls.P) return 'independent'
    if (model.pattern==='splice' && p.commands.some(c => c[1]==='toSpliced')) return 'copy'
    return model.pattern
}
let byGroup
export function replay(entry,mode,route) {
    const {p,group}=entry
    const input=inputOf(p)
    const model=isolated(input,views[mode],route)
    const declared=declarations(p,model)
    assert.deepEqual(declared.errors,[],p.id)
    assert.deepEqual(declared.subscriptions,[],p.id)
    let reduced
    if (p.model) {
        const small=isolated(input,views[mode],route,p.model.limit)
        assert.deepEqual(declarations({...p,checks:p.model.checks},small).errors,[])
        reduced={limit:p.model.limit,timeline:small.timeline}
    }
    byGroup??=new Map(readEvidence('limits.jsonl').map(r => [r.group,r]))
    const incumbent=byGroup.get(group)
    assert.equal(incumbent.binding.revision,revision)
    const variant=p.id+'/'+mode+'/'+route
    const old=incumbent.runs.find(r => r.id===variant)?.trace
    const status=old ? 'completed' : incumbent.unfinished===variant ? 'stopped' :
        hazardous(group) && route!=='direct' ? 'out of old child matrix' : 'unrun after stop'
    const row={id:p.id,variant,mode,route,status,input,model,reduced,proposals:declared.checks.length,old}
    if (!old) {
        assert(incumbent.status!==0)
        if (status==='stopped') row.exit={status:incumbent.status,diagnostic:incumbent.diagnostic}
        return row
    }
    const report=compareModel(model,old)
    const reason=cause(entry,model)
    for (const d of report.differences) d.reason=reason
    if (model.pattern==='feedback') {
        // Distinct from a feedback release by the comparison harness. K
        // is supplied with an actual reference to t, possibly still pending.
        const initial=Object.assign({},...old.slice(0,old.findIndex(x => x[0]==='K')).map(x => x[1]))
        row.feedback=initial.copy?.$==='pending' ? 'held copy supplied pending reference' : 'copy available'
        assert.equal(model.timeline[0].values.copy.timing,REQUIRED)
        assert.deepEqual(model.timeline[0].values.copy.value,['A'])
    }
    return {...row,...report}
}
export function review({write=false,stream,observe}={}) {
    const hash=createHash('sha256')
    const groups=discrepancies(reasons,new Set(programs.map(e => e.p.id)),stream)
    const total={programs:programs.length,l0:0,variants:{},checkpoints:0,proposals:0,reduced:0,
        feedback:{},questions:{},comparisons:{},recordedFields:{},callbackTraces:0}
    const stopped=[],unrun={}
    for (const entry of programs) {
        for (const mode of entry.p.modes) for (const route of entry.p.routes) {
            const row=replay(entry,mode,route)
            if (observe) observe(row)
            add(total.variants,row.status)
            total.l0++
            total.proposals+=row.proposals
            if (row.reduced) total.reduced++
            for (const t of row.model.timeline) {
                for (const v of Object.values(t.values)) {
                    assert(v.clause && (v.timing!==UNSAFE || v.pair || v.obligation))
                    add(total.questions,v.timing)
                }
            }
            hash.update(observations([row.variant,row.input,row.model,row.reduced,row.status,row.differences]))
            if (row.old) {
                total.checkpoints+=row.checkpoints
                for (const [k,v] of Object.entries(row.fields)) add(total.recordedFields,k,v)
                total.callbackTraces+=Number(Object.keys(row.extra).some(k => k.startsWith('sync.')))
                if (row.feedback) add(total.feedback,row.feedback)
                for (const [k,v] of Object.entries(row.counts)) add(total.comparisons,k,v)
                for (const d of row.differences) groups.add(row,d)
            } else if (row.exit) {
                stopped.push({variant:row.variant,...row.exit})
                const values=row.model.timeline[0].values
                groups.add(row,{when:'issue',q:'count',reason:'resource',comparison:'stopped',seen:row.exit,point:values.count})
            } else {
                const missing=unrun[row.id]??={}
                const list=missing[row.status]??=[]
                list.push(mode+'/'+route)
            }
        }
    }
    total.differingOrStoppedPrograms=groups.ids.size
    assert.equal(total.variants.completed,Array.from(byGroup.values()).reduce((n,g) => n+g.runs.length,0))
    assert.equal(stopped.length,Array.from(byGroup.values()).filter(g => g.unfinished).length)
    const differences=groups.finish()
    const result={revision,total,digest:hash.digest('hex'),stopped,unrun,differences}
    return receipt(file,result,write)
}
if (import.meta.main) {
    const args=process.argv.slice(2)
    if (args[0]!=='child') {
        const child=spawnSync(process.execPath,['--unhandled-rejections=strict','--max-old-space-size=192',
            fileURLToPath(import.meta.url),'child',...args],{stdio:'inherit',windowsHide:true})
        if (child.error) throw child.error
        process.exitCode=child.status ?? 1
    } else {
        const [arg,id,policy='ordered',route='direct']=options({'--case':[1,3],'--rows':[0,1],'--index':0},args.slice(1))
        if (arg==='--case') {
            const entry=programs.find(e => e.p.id===id)
            assert(entry && modeFor(policy) && entry.p.routes.includes(route),'unknown program or variant')
            console.log(JSON.stringify(replay(entry,modeFor(policy),route)))
        } else {
            const observe=arg==='--index' ? row => console.log(JSON.stringify({id:row.id,status:row.status,variant:row.variant,
                proposals:row.proposals,checkpoints:row.model.timeline.map(t => t.when),feedback:row.feedback,
                primary:row.mode==='Scatter' && row.route==='direct' ? projection(row.model) : undefined,
                questions:row.model.timeline.reduce((n,t) => n+Object.keys(t.values).length,0),
                effects:row.model.timeline.reduce((n,t) => n+Object.keys(t.effects).length,0),
                differences:row.differences?.length,pattern:row.model.pattern})) : null
            const report=review({write:arg==='--write',stream:arg==='--rows' ? id ?? 'all' : null,observe})
            if (arg!=='--rows' && !observe) console.log(report.total)
        }
    }
}
