// Public questions are separate projections. They do not consume pending
// descendants of a managed value. A successful export does consume them.
import { bracket } from '../points.mjs'
import { M, numeric, Site, failed, leaves, agreement, verdict, sameEncoding, rules, REQUIRED, UNSAFE } from '../index.mjs'
import { deeperCount, jointCopy, jointSearch, losesBoolean } from '../progress.mjs'

const compare=(a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b),'en')
export function observe(x,deep=false,names,seen=new Map()) {
    if (failed(x)) {
        const causes=leaves(x.error).map(e => ({
            ...(e.source.startsWith('leaf:') ? {error:e.source.slice(5)} : {}),
            ...(e.source.startsWith('leaf:') && Object.hasOwn(e,'cause') && e.cause!==e.source.slice(5) ? {identity:e.cause} : {}),
            kind:e.kind,source:e.source
        })).sort(compare)
        return causes.length===1 ? causes[0] : {causes}
    }
    if (x===undefined) return {$:'undefined'}
    if (typeof x==='symbol') return names?.has(x) ?
        {$:'symbol',name:x.description,identity:names.get(x)} : {symbol:x.description}
    if (typeof x==='number' && (!Number.isFinite(x) || Object.is(x,-0))) return {number:Object.is(x,-0) ? '-0' : String(x)}
    if (!x || typeof x!=='object') return x
    if (!deep) return {$:'managed'}
    if (seen.has(x)) return {reference:seen.get(x)}
    seen.set(x,seen.size)
    if (Array.isArray(x)) return Array.from({length:x.length},(_,i) =>
        Object.hasOwn(x,i) ? observe(x[i],true,names,seen) : {$:'hole'})
    return Object.fromEntries(Object.entries(x).map(([k,v]) => [k,observe(v,true,names,seen)]))
}
export function question(point,names) {
    if (!point) return {$:'unissued'}
    const value=observe(point.value,point.kind==='export',names)
    return point.identity ? {...value,identity:point.identity} : value
}
export function result(v) {
    if (v.timing===UNSAFE) return {timing:v.timing,clause:v.clause,pair:v.pair}
    return {timing:v.timing,clause:v.clause,value:v.value}
}
export const now=(value,proof) => ({value,timing:REQUIRED,clause:rules[proof]})
export const pending=obligation => ({timing:UNSAFE,clause:rules.credit,obligation})

export function callbacks({plan,subscriptions},phase,values,effects) {
    const data=[]
    for (const {name,phase:stage,cut} of subscriptions) {
        if (phase!==stage) continue
        const before={},prior={}
        for (const {id,ordinal} of plan) {
            if (ordinal>=cut) break
            if (values[id]) before[id]=values[id]
            if (effects[id]) prior[id]=effects[id]
            if (values['move.'+id]) before['move.'+id]=values['move.'+id]
        }
        // If this callback occurs, these earlier results still stand.
        // Subscription counts (including zero) are physical evidence.
        data.push({when:'callback.'+name+'.1',values:before,effects:prior})
    }
    return data
}

// The exceptions are properties of the issued operations, never lookup by
// case name, expected value or old timing. A proof by a shared member needs
// one common eligible occurrence, not just a true Boolean in every row.
function justification(q,history,rows,point) {
    const {op,args,cuts,computed,depth,copy,point:selected}=history.get(q) ?? {}
    const operations=id => rows.map(r => r.result.points.get(id)?.operation)
    if (op==='includes' && point.value===true && jointSearch(operations(q))) return 'optionalSearch'
    if (computed && ['read','has','errors','poisoned','export'].includes(op) &&
        rows.some(r => r.result.points.get(computed).computed!==rows[0].result.points.get(computed).computed)) {
        return 'optionalArguments'
    }
    if (depth && (op==='read' && args[0]==='length' || op==='loopLength') &&
        deeperCount(operations(depth))) return 'optionalDepth'
    if (cuts?.length>=2 && op==='has' && (!args.length || !selected && args.length===1)) {
        const chains=rows.map(({result:{points}}) => {
            const steps=cuts.map(id => points.get(id).operation)
            if (!selected && !args.length) return {steps}
            const key=points.get(selected ?? q).operation.args[0]
            const signed=history.get(selected)?.op==='at'
            const site=new Site('point')
            const n=signed ? numeric(key,site) : bracket(key,M,site)
            const point=failed(n) ? n : Math.trunc(n) || 0
            return {steps,point}
        })
        if (losesBoolean(chains,point.value)) return 'optionalClamps'
    }
    if (copy && !selected && !args.length && (op==='has' && point.value===true ||
        (op==='errors' || op==='export') && failed(point.value))) {
        for (let i=copy.length-1;i>=0;i--) {
            const id=copy[i]
            const selectedCopies=rows.map(({result}) => ({
                action:result.writes.get(id).operation.action,
                owner:result.points.get(q).operation.owner
            }))
            if (selectedCopies.every(r => !r.action.changed)) continue
            if (history.get(id).op.startsWith('copyWithin') && jointCopy(selectedCopies)) return 'optionalCopy'
            break
        }
    }
    return point.proof
}

// Validate the proof against independent positions only after concrete
// agreement. A relaxed outcome is never a witness against a legal answer.
function project(rows,scope,expand,read,justify,proved=scope.answer) {
    const prove=(live,value) => {
        const choices=expand(scope.positions)
        for (let i=live.length;i<choices.length;i++) {
            if (!sameEncoding(read(choices[i].result),value)) return 'optionalArguments'
        }
        return justify(choices)
    }
    const point=verdict(rows,read,prove,sameEncoding,scope.settled)
    if (scope.coverage && !proved && !point.pair) point.coverage=scope.coverage
    return point
}

function questionAt(q,rows,history,known,scope,expand) {
    const point=rows[0].result.points.get(q)
    const {seal,op,key,finalRepair}=history.get(q) ?? {}
    // Issuance acknowledgement never consumes the path or its payload.
    // Publication remains a separate question with its own inputs.
    if (op==='set' || op==='delete' || finalRepair || !op && point.proof==='assignment')
        return now(observe(undefined),'assignment')
    if (key) {
        const length=agreement(rows,w => observe(w.points.get(key).prerequisite),sameEncoding)
        if (length.pair) return {...result(length),obligation:'computed key consumes the exact length'}
    }
    if (seal && !known.has(seal)) {
        return {...pending('entry body has not sealed'),clause:rules.held}
    }
    return project(rows,scope,expand,w => question(w.points.get(q),w.names),
        choices => justification(q,history,choices,point))
}

function commonActions(live,phase) {
    const calls=[]
    // Compare the detached argument graphs with the same cross-world
    // Symbol identities as an export. Each world creates fresh host values.
    const action=({result}) => {
        const call=result.actions[calls.length]
        return call && {...call,args:observe(call.args,true,result.names)}
    }
    for (const item of live[0].result.actions) {
        if (item.phase>phase) break
        const first=action(live[0])
        if (live.some((row,i) => i>0 && !sameEncoding(action(row),first))) break
        calls.push(first)
    }
    return calls
}
export function atPhase(p,phase,history,live,known,scope,expand) {
    const values={},effects={}
    const base=live[0].result
    const calls=commonActions(live,phase)
    for (const [q,point] of base.points) {
        if (point.phase>phase) continue
        if (point.kind==='reserved') {
            const parent=q.slice(0,-'.reserved'.length)
            if (!known.has(history.get(parent).seal)) continue
        }
        values[q]=questionAt(q,live,history,known,scope(q),expand)
        if (values[q].timing!==UNSAFE && live.some(r => r.result.points.get(q).action>calls.length)) {
            values[q]={...pending('comparator effect has not occurred'),clause:rules.sort}
        }
        // Settlement and distinguishing witnesses explain the timing.
        // Preserve the operation rule independently for value comparisons.
        if (values[q].clause!==rules[point.proof]) values[q].basis=rules[point.proof]
    }
    for (const [q,point] of base.writes) {
        if (point.phase>phase) continue
        const {change}=history.get(q)
        const fact=scope(q)
        const part=(name,proof,proved,deps=fact) =>
            project(live,deps,expand,w => w.writes.get(q)[name],() => proof,Boolean(proved))
        effects[q]={
            identity:part('changed','identity',!change && fact.publication,change ? scope(change) : fact),
            writes:part('prescribed','relevance',change || fact.effect),
            owner:part('root','identity',fact.publication)
        }
    }
    if (p.actions || calls.length) {
        // Only issued comparator and host calls can affect this prefix.
        const open=history.hosts.find(item => item.phase<=phase && scope(item.id).coverage && !scope(item.id).quiet)
        values['host.count']=now(calls.length,'sort')
        if (open) values['host.count'].coverage=scope(open.id).coverage
        for (const [i,call] of calls.entries()) {
            const point=now(call.args,'sort')
            if (open && open.ordinal<=call.ordinal) point.coverage=scope(open.id).coverage
            values['host.'+(i+1)]=point
        }
    }
    return {values,effects}
}
