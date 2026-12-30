// An independent tree per reader. Avoid multiplying unrelated readers' legal
// tie breaks. Each path fixes all previous offers before asking for the next.
import assert from 'node:assert/strict'
import { depthLimits, depthWait } from '../progress.mjs'
import { Cursor, REQUIRED, OPTIONAL, UNSAFE, rules, specified, sameEncoding } from '../index.mjs'
import { observe, question, now, pending, result } from './observations.mjs'

const prefixKey=(id,n) => id+'.'+n
function branch(state) {
    const {cursor}=state
    const copy=Object.assign(new Cursor([]),cursor,{
        rows:cursor.rows.map(r => ({...r,used:new Set(r.used)}))
    })
    return {...state,cursor:copy,bound:state.bound.slice()}
}
// next() is issued immediately. Its receipt, and thus the next request
// in a multi-pull, belongs to a later drain. Closing during that interval
// stops the continuation without retracting the outstanding request.
function* send(state) {
    const choices=state.cursor.offers()
    if (!choices.length) {
        // A new pull after close is final even when the sampled source
        // only appears exhausted. A pending pre-close pull still owns its receipt.
        state.sent=state.cursor.closed && !state.cursor.pending ? {closed:true} : state.cursor.request()
        yield state
        return
    }
    for (const choice of choices) {
        const s=branch(state)
        s.sent=s.cursor.bind(choice)
        s.sent.first=s.cursor.first
        s.sent.end=s.cursor.end
        yield s
    }
}
function* advance(state) {
    if (!state.count) {
        yield state
        return
    }
    for (const s of state.sent ? [state] : send(state)) {
        const step=s.sent
        if (!step) yield s
        else if (!step.byWorld) {
            // A post-close request has its own receipt. Refining a
            // sampled earlier pull can change the number of bindings.
            if (step.closed) s.closedPull=s.bound.length
            else {
                s.end=step.done ? 'done' : 'refused'
                s.remaining=s.count
            }
            s.sent=null
            s.count=0
            yield s
        } else {
            s.bound.push(step)
            s.sent=null
            if (--s.count && s.cursor.closed) s.count=0
            yield* advance(s)
        }
    }
}

// An unsampled input supplies new rows instead of narrowing the old
// table. Replay each earlier offer against *both* tables at its original
// credit. This includes fixed slots, certified jumps and the single terminal report.
// A sampled prediction is not a commitment. If it no longer holds, leave
// the unmatched requests outstanding for the actual delivery.
function refine(state,live,name) {
    const {cursor,bound}=state
    const ids=new Set(live.map(r => r.id))
    if (cursor.rows.some(row => ids.has(row.id))) {
        cursor.refine(id => ids.has(id))
        return
    }
    const replay=new Cursor(live.map(r => r.result.readers.get(name)))
    const fresh=replay.rows
    fresh.forEach((row,i) => { row.id=live[i].id })
    const old=cursor.rows.map(row => ({...row,used:new Set()}))
    replay.rows=[...old,...fresh]
    let kept=0
    for (const {byWorld,first,end} of bound) {
        const choices=replay.grant(first,end).offers()
        const same=choices.find(items => old.every(({id},i) => items[i]===byWorld.get(id)))
        if (!same) break
        const updated=new Map()
        for (const [i,row] of replay.rows.entries()) {
            row.used.add(same[i])
            if (ids.has(row.id)) updated.set(row.id,same[i])
        }
        bound[kept++]={byWorld:updated,first,end}
    }
    cursor.rows=fresh
    cursor.grant(cursor.first,cursor.end)
    if (kept<bound.length || state.end==='done' && !cursor.exhausted ||
        state.end==='refused' && !cursor.refused) {
        state.count=bound.length-kept+(state.remaining ?? state.count)
        state.end=state.remaining=undefined
        bound.length=kept
        if (state.close) {
            state.count=Math.min(state.count,1)
            state.retained=Math.min(state.retained,kept)
        }
        cursor.pending=Boolean(state.count)
    }
}
function questions(name,state,live,instant,fields,phase) {
    const {cursor,count,bound,end}=state
    const answers={}
    const project=(get,rule='field') => result(specified(live,(w,r) => get(r.id,w),rule,sameEncoding))
    answers[name+'.grant']=now([cursor.first,cursor.end],'credit')
    if (state.close) answers[state.close]=instant && state.closeAt===phase ?
        pending('return receipt after drain') : now(true,'credit')
    const index=prefixKey(name,bound.length)
    if (state.closedPull!==undefined) answers[prefixKey(name,state.closedPull)]=now('done','credit')
    if (end==='done') answers[index]=now('done','credit')
    else if (end==='refused') {
        answers[index]=project(id => ({rejected:observe(cursor.rows.find(x => x.id===id).refused)}),'role')
        answers[name+'.refusal']=now(true,'role')
    } else if (count) {
        const waits=instant ? 'pull receipt after drain' :
            cursor.rows.some(row => row.refused) ? 'admission differs across live completions' :
            'no fixed slot, survivor or terminal established in credit'
        answers[index]=pending(waits)
    }
    for (const [j,{byWorld:items}] of bound.entries()) {
        const key=prefixKey(name,j)
        answers[key]=now('bound','credit')
        const get=fn => project(id => observe(fn(items.get(id))))
        // Use the same identity projection as an ordinary lookup. An
        // opaque receipt alone cannot establish which child was selected.
        answers[key+'.value']=project((id,w) => {
            const value=items.get(id).value
            return question({value,identity:w.names.get(value)},w.names)
        })
        answers[key+'.index']=get(i => i.loop.index0)
        for (const f of fields) answers[key+'.'+(f==='index' ? 'metadata.index' : f)]=get(i => i.loop[f])
        for (const f of Object.keys(items.values().next().value.source)) answers[key+'.source.'+f]=get(i => i.source[f])
    }
    return answers
}
function ordered(name,state,answers) {
    // A pull already issued survives close for disposal. Only bindings
    // received before close enter the retained logical copy.
    const keys=state.bound.slice(0,state.retained).map((_,j) => prefixKey(name,j))
    const index=k => answers[k+'.index']
    if (keys.some(k => index(k).timing===UNSAFE)) return {}
    const sorted=keys.sort((a,b) => index(a).value-index(b).value)
    const ranks=sorted.map(k => [index(k).value,k])
    assert.equal(ranks.length,new Set(ranks.map(r => r[0])).size,'no duplicate bindings')
    const items=sorted.map(k => answers[k+'.value'])
    // Compose the fields already demanded on this reader. A held
    // payload contributes a pending receipt. A guessed end, in contrast,
    // can still change which items belong to the copy.
    const positions=keys.flatMap(k => [answers[k],index(k)])
    if (!state.close && state.end)
        positions.push(answers[name+'.refusal'] ?? answers[prefixKey(name,state.bound.length)])
    function projection(value,rule,inputs) {
        const point=now(value,rule)
        const wait=inputs.find(x => x.timing===OPTIONAL)
        if (wait) Object.assign(point,{timing:OPTIONAL,clause:wait.clause})
        const sample=inputs.find(x => x.coverage)
        if (sample) point.coverage=sample.coverage
        return point
    }
    return {
        [name+'.byRank']:projection(ranks,'field',positions),
        [name+'.logical']:projection(items.map(x => x.timing===UNSAFE ? {$:'pending'} : x.value),
            'credit',[...positions,...items])
    }
}
function dependsOnDepth(q,point,waits) {
    const [,pull,...field]=q.split('.')
    if (!field.length && point.value==='done') return true
    return waits[pull]?.(field.at(-1))
}

export function* deliveries(name,all,stages) {
    const cursor=new Cursor(all.map(r => r.result.readers.get(name)))
    function* next(i,state,history,fields) {
        const {live,step:{when,commands},scope}=stages[i]
        refine(state,live,name)
        function* issue(j,state) {
            if (j===commands.length) { yield state; return }
            const [id,op,source,a,b]=commands[j]
            if (id===name && op==='open') {
                state.issued=true
                state.cursor.grant(0,a?.end ?? Number.MAX_SAFE_INTEGER)
                fields=a?.fields ?? ['index0','length','last']
            }
            if (source!==name) return yield* issue(j+1,state)
            if (op==='pull') {
                assert(!state.count)
                if (!state.end) {
                    state.count=a ?? 1
                    for (const s of send(state)) yield* issue(j+1,s)
                    return
                }
            }
            if (op==='grant') state.cursor.grant(a,b)
            if (op==='close') {
                state.cursor.close()
                state.close=id
                state.closeAt=i
                state.retained=state.bound.length
                if (state.count) state.count=1
            }
            yield* issue(j+1,state)
        }
        const instant=when==='issue' || when.endsWith('.issue')
        for (const current of issue(0,state)) for (const final of instant ? [current] : advance(current)) {
            const out=final.issued ? questions(name,final,live,instant,fields,i) : {}
            const log=[...history,[when,out]]
            const last=i===stages.length-1
            const {coverage,readers,depth}=scope(name)
            const limits=depth && depthLimits(live.map(r => r.result.points.get(depth).operation))
            const waits=limits && final.bound.map(({byWorld,end}) =>
                depthWait(limits,live.map(r => byWorld.get(r.id)),end))
            if (coverage || waits) {
                const proofs=readers?.map(reader => reader(out,final.bound))
                for (const [q,point] of Object.entries(out)) {
                    if (final.closedPull!==undefined && q===prefixKey(name,final.closedPull)) continue
                    if (point.timing!==REQUIRED || q===name+'.grant' || q===final.close) continue
                    if (waits && dependsOnDepth(q,point,waits)) {
                        point.timing=OPTIONAL
                        point.clause=rules.optionalDepth
                    }
                    if (coverage && !proofs?.every(proved => proved(q.slice(name.length+1)))) point.coverage=coverage
                }
            }
            if (last) log.push(['order',ordered(name,final,out)])
            // A refinement can invalidate sampled guesses, never an
            // established binding or one of its already delivered fields.
            if (i && live!==stages[i-1].live) for (const [q,prior] of Object.entries(history.at(-1)[1])) {
                if (q===name+'.grant' || prior.coverage || prior.timing!==REQUIRED) continue
                const updated=out[q]
                assert(updated && updated.timing!==UNSAFE && sameEncoding(prior.value,updated.value),
                    q+' cannot be withdrawn at '+when)
            }
            if (last) yield log
            else yield* next(i+1,final,log,fields)
        }
    }
    yield* next(0,{cursor,bound:[],count:0},[])
}
