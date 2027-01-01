// Compare Phase 0 delivery proposals to complete, feasible L0 paths. A
// proposal may describe a subset of a window. A pull cannot choose a new
// branch retrospectively after learning a rank.
import { readerChecks } from '../array-cases/cursor.mjs'
import { readerVerdict } from '../array-cases/record.mjs'
import { REQUIRED } from '../reference/array-worlds/index.mjs'
import { modeFor, readable } from './ordinary.mjs'

const get=point => point?.timing===REQUIRED ? readable(point.value) : {$:'pending'}
const entries=(path,at) => path.find(([when]) => when===at)?.[1]
function state({name,at,pulls},path) {
    const order=at==='order'
    const values=order ? path.at(-2)[1] : entries(path,at)
    if (!values) return {missing:true}
    const state=Object.fromEntries(Object.entries(values).map(([k,v]) => [k,get(v)]))
    let ids
    if (order) {
        // A step issued before close still has a receipt. Only the items
        // retained before close participate in the final ordered copy.
        const ranks=entries(path,at)[name+'.byRank']
        const logical=entries(path,at)[name+'.logical']
        if (ranks || logical) {
            if (ranks?.timing!==REQUIRED || logical?.timing!==REQUIRED) return {missing:true}
            if (ranks.coverage || logical.coverage) return {ungraded:true}
            state[name+'.byRank']=ranks.value
            ids=new Set(ranks.value.map(([,id]) => id))
            state[name+'.logical']=logical.value.map(readable)
        }
    }
    // Require a runtime proof for the actual receipts used by the
    // membership check. Ignore later pulls solely for disposal.
    for (let i=0;i<pulls;i++) {
        const key=name+'.'+i
        if (ids && state[key]==='bound' && !ids.has(key)) {
            delete state[key]
            continue
        }
        if (values[key]?.coverage || state[key]==='bound' &&
            ['value','index','index0'].some(f => values[key+'.'+f]?.coverage)) return {ungraded:true}
    }
    return state
}
function check(plan,state) {
    if (state.missing) return 'unobserved'
    if (state.ungraded) return 'ungraded'
    const verdict=readerVerdict(plan,state)
    return verdict==='match' ? null : verdict
}
// Translate only the affected historical grants. Construct the revised
// candidates from the original inputs, independently of the L0 receipts.
function revisedGrant(id,plan) {
    const {at}=plan
    if (at==='order' && id==='key-delete-failure' ||
        id==='key-delete-syncError' && (at==='drained' || at==='order')) {
        plan.minimum=4
        plan.candidates=[...plan.candidates,{occurrence:3,label:'rejection',value:{error:'E'},ranks:[3]}]
        return 'failed deletion can address a read-only name'
    }
    if (at==='order' && (id==='key-set-invalid' || id==='key-delete-invalid')) {
        const cells=id==='key-set-invalid' ? [7,'B','T',{kind:'PropertyValidation',source:'edit'}] : ['A','B','T']
        plan.candidates=cells.map((value,i)=>({occurrence:i,label:value,value,ranks:[i]}))
        return 'known non-index name'
    }
    if (plan.policy!=='ordered') return
    if (/^moving-(set|delete)-0-[01]-J$/.test(id) && ['J','J.drained'].includes(at)) {
        plan.minimum=1
        plan.candidates=[{occurrence:0,label:'slot0',ranks:[0],
            value:id.startsWith('moving-set-') ? 1 : {$:'undefined'}}]
        return 'fixed indexed rank'
    }
    const surround=/^surround-([12])-(ordinary|reject|ok)$/.exec(id)
    if (at==='drained' && (id==='fixed-1' || surround && surround[2]!=='ordinary')) {
        const base=id==='fixed-1' ? 2 : 3
        plan.candidates=plan.candidates.map((c,i) => i===plan.candidates.length-1 ?
            {...c,ranks:[base,base+Number(surround?.[1] ?? 1)]} : c)
        return 'moving indexed footer'
    }
    let cells
    if (id==='loss-insert') cells=['A','B','C']
    if (surround && (surround[2]==='ordinary' || at==='order' && surround[2]==='reject'))
        cells=['H','A','B','T']
    if (at==='order' && /^fixed-[12]$/.test(id)) cells=[7,8,'X']
    if (at==='order' && id==='grant-fail') cells=['A','B']
    if (!cells) return
    plan.candidates=[...cells,{error:'E'}].slice(plan.first,plan.end)
        .map((value,i)=>({occurrence:i,label:value,value,ranks:[plan.first+i]}))
    return 'terminal after indexed items'
}
export function membership(p,model) {
    const captures=[]
    for (const proposal of readerChecks(p,modeFor(model.policy))) {
        const plan={...proposal}
        const revision=revisedGrant(p.id,plan)
        const paths=model.readers[plan.name]
        // Phase 0 required surviving values only. These ordered flat
        // examples also establish fixed positions within two levels.
        // For holes the original 3 can move, but index 0 is fixed.
        // flat-deep-held is the opposing, permitted delay.
        const fixed=plan.policy==='ordered' && plan.at==='drained' &&
            /^flat-(child|hidden|leaf|two|holes)-held$/.test(p.id)
        if (fixed) {
            const slots=p.id==='flat-two-held' ? [0,1] : [0]
            plan.minimum+=slots.length
            plan.candidates=[...plan.candidates,...slots.map(i => ({value:{$:'pending'},ranks:[i]}))]
        }
        const observations=paths.map(path => state(plan,path))
        const mismatch=observations.map(s => check(plan,s))
        const example=mismatch.findIndex(Boolean)
        captures.push({name:plan.name,at:plan.at,paths:paths.length,failures:mismatch.filter(Boolean).length,
            ...(fixed && {revision:'fixed indexed positions'}),
            ...(revision && {revision}),
            ...(example<0 ? {} : {reason:mismatch[example],plan,actual:observations[example]})})
    }
    return captures
}
