// Questions for the finite grammar. The concrete program and choice of
// schedule are separate inputs. Returning an issued Array, comparing it
// with its predecessor, and exporting its contents are three questions.
import { Cursor, Sequence, failed, leaves, mutators, read, typeOf, sameValue, sameReport, sameGraph, sameOrigin,
    agrees, query, nativeExport, loopLength, traversal, effects, isDeepStrictEqual, agreement, deadline, evidence, specified, REQUIRED, UNSAFE, SAMPLE, rules } from './index.mjs'
import { jointCopy, jointSearch, deeperCount, depthLimits, depthWait } from './progress.mjs'
import { copies } from './grammar.mjs'

const receiver = Symbol('issued receiver')
const batch = Symbol('removed batch')
const created = Symbol('constructed result')
const outside = Symbol('outside indexed input')
const unaffected = Symbol('no failed use')

function direct(method, o) {
    if (!(o.result instanceof Sequence)) return o.result
    if (method === 'splice') return batch
    if (copies.has(method)) return created
    if (o.result === o.after && mutators.has(method)) return receiver
    return o.result
}

function directRule(method) {
    switch (method) {
    case 'length': case 'assign': case 'delete': return 'assignment'
    case 'sort': case 'toSorted': return 'sort'
    case 'growTo': case 'growBy': case 'trimTo': case 'trimBy':
    case 'setAt': case 'deleteAt': case 'lengthAtLeast': return 'resize'
    case 'includes': case 'indexOf': case 'lastIndexOf': case 'lastOffsetOf': return 'member'
    case 'loopLength': return 'count'
    case 'at': case 'shift': case 'pop': return 'use'
    case 'concat': case 'flat': return 'expansion'
    case 'join': case 'toString': return 'type'
    default: return 'relevance'
    }
}

// The same projections serve confirmed worlds and the independence check.
// Only the former owe complete traversal/effect receipts.
class Observations {
    constructor({action,owner},method) {
        this.owner=owner
        this.action=action
        this.method=method
    }
    get before() { return this.action.before }
    get after() { return this.action.after }
    get result() { return this.action.result }
    get changed() { return this.action.changed }
    get writes() { return this.action.writes }
    get actions() { return this.action.actions }
    get veto() { return this.action.veto }
    get own() { return failed(this.owner) ? this.owner : this.owner.status }
    get indexed() { return this.own || this.owner.length }
    get direct() { return direct(this.method,this.action) }
    get batchWidth() { return failed(this.result) ? this.result : this.result.length }
    get removed() { return this.batch ??= nativeExport(this.result) }
    get diagnostic() {
        if (this.error===undefined) this.error=query(this.owner)
        return this.error
    }
    get export() { return this.data ??= nativeExport(this.owner) }
    get count() { return this.length ??= loopLength(this.owner) }
}

export function prepare(rows,method) {
    for (const {result:r} of rows) {
        const o = r.o = new Observations(r,method)
        const loop=o.loop=traversal(r.owner)
        o.refusal=loop.refused
        o.effects=effects(loop)
        o.fields=loop.items.map(x => [x.source,x.loop])
    }
}

// A scalar representative can be known while its reuse still depends on
// the selector. Ask the same four questions at a result and at each cell.
function useQuestions(base,read,project,index) {
    const name=key => index===undefined ? key==='use' ? 'directUse' : key :
        'point'+key[0].toUpperCase()+key.slice(1)+'.'+index
    base[name('type')]=['type',r => typeOf(read(r))]
    base[name('permission')]=['type',r => {
        const v=read(r)
        return failed(v) ? v.skip : unaffected
    }]
    base[name('origins')]=['use',r => {
        const v=read(r)
        return failed(v) ? v.origins : []
    },sameOrigin]
    base[name('use')]=['use',project,agrees]
}

function copiedAt(rows) {
    const {trace}=rows[0].result
    for (let i=trace.length-1;i>=0;i--) {
        const {method}=trace[i]
        if (['copyWithin','copyWithinCount','fill','fillCount'].includes(method) &&
            rows.every(r => !r.result.trace[i].action.changed)) continue
        if (method==='copyWithin' || method==='copyWithinCount') return i
        if (['slice','sliceCount','toReversed','reverse'].includes(method)) continue
        if (copies.has(method) || mutators.has(method)) break
    }
    return -1
}

// Each question names its witness. A whole-set coincidence that lacks
// an eligible match or a copy-survival proof has a separate timing rule.
export function questions(method,rows,{history = false} = {}) {
    const scalar = sameValue
    const base = {
        indexed: ['bounds', r => r.o.indexed,scalar],
        direct: [directRule(method), r => r.o.direct,['at','pop','shift'].includes(method) ? scalar : sameReport],
        changed: ['identity', r => r.o.changed],
        writes: ['identity', r => r.o.writes],
        actions: ['sort', r => r.o.actions,sameGraph],
        count: ['count', r => r.o.count,sameReport],
        has: ['error', r => Boolean(r.o.diagnostic)],
        diagnostic: ['error', r => r.o.diagnostic,sameReport],
        export: ['copy', r => r.o.export,sameGraph]
    }
    if (method==='flat') {
        base.indexed[3] = [deeperCount,'optionalDepth']
        base.count[3] = [deeperCount,'optionalDepth']
    }
    if (method==='includes') base.direct[3] = [jointSearch,'optionalSearch']
    // A report owed solely by the same joint count can also wait.
    let copy
    if (rows[0].result.trace) {
        const i=copiedAt(rows)
        if (i>=0) copy=ops => jointCopy(ops.filter(o => o.trace).map(o =>
            ({action:o.trace[i].action,owner:o.owner})))
    } else if (method==='copyWithin' || method==='copyWithinCount') copy=jointCopy
    if (copy) for (const q of ['has','diagnostic','export']) base[q][3]=[copy,'optionalCopy']
    if (method==='splice') {
        base.batchWidth = ['bounds', r => r.o.batchWidth,scalar]
        base.batchExport = ['copy', r => r.o.removed,sameGraph]
    }
    if (history) return base
    useQuestions(base,r => r.o.result,r => failed(r.o.result) ? r.o.result : r.o.direct)
    Object.assign(base,{
        own: ['role', r => r.o.own,scalar],
        veto: ['type', r => r.o.veto],
        rejected: ['assignment', r => Boolean(r.owner.rejects?.length)],
        refusal: ['role', r => Boolean(r.o.refusal)],
        exactRefusal: ['role', r => r.o.refusal,sameReport],
        otherwise: ['role', r => r.o.effects.otherwise],
        bodyCount: ['count', r => r.o.effects.bodies.length],
        // Full-run order is a comparison on the plan. It never gives
        // permission to perform an individual effect (see admission).
        logical: ['credit', r => r.o.effects.bodies,(a,b) => a.length===b.length && a.every((v,i) => sameValue(v,b[i]))],
        targets: ['role', r => r.o.effects.targets,sameGraph]
    })
    // Ask about every coordinate, including the first guaranteed miss.
    const max = Math.max(...rows.map(r => r.result.owner.length ?? 0))
    for (let i=0;i<=max;i++) {
        const at = r => r.o.own || r.owner.cells[i]
        const value=r => read(r.owner,i)
        base['point.'+i] = ['relevance',value,scalar]
        useQuestions(base,value,value,i)
        base['has.'+i] = ['error',r => Boolean(query(read(r.owner,i)))]
        base['present.'+i] = ['role',r => r.o.own || (at(r)?.present ?? outside),scalar]
        base['status.'+i] = ['held',r => r.o.own || at(r)?.flag || null,scalar]
        base['loss.'+i] = ['role',r => r.o.own || at(r)?.loss || null,scalar]
        base['origin.'+i] = ['held',r => r.o.own || at(r)?.source || outside,scalar]
    }
    return base
}

// A single-step test written outside the enumerators must present the
// independent receiver / argument combinations it claims. This is a
// sufficient test. Missing combinations cannot supply a deadline.
function completeGrid(rows) {
    if (!rows.every(r => r.result?.action && r.result.args)) return false
    const columns=rows.map(({result:{action,args}}) => [action.before,...args])
    const choices=columns[0].map(() => [])
    const tuples=new Set()
    for (const row of columns) {
        const ids=row.map((v,i) => {
            const old=choices[i].findIndex(x => Object.is(x,v) || i===0 && sameGraph(x,v,sameValue))
            return old<0 ? choices[i].push(v)-1 : old
        })
        tuples.add(ids.join(','))
    }
    return tuples.size===choices.reduce((n,c) => n*c.length,1)
}

// The relaxed comparison also covers the exception predicates. It can
// prevent promotion of an agreed answer, never change the answer itself.
function progress(rows,projections,answers) {
    const {independent,o}=rows[0].result ?? {}
    const method=o?.method
    if (!independent && !completeGrid(rows)) return () => undefined
    const operations=rows.map(r => r.result)
    const misses=new Set()
    const relevant=(q,value) => {
        const exception=projections[q][3]
        return exception && (value===true || typeof value==='number' || exception[1]==='optionalCopy' && failed(value))
    }
    if (independent) {
        const needed=Object.keys(answers).filter(q => {
            if (answers[q].pair) return false
            if (q==='actions') return method==='sort' || method==='toSorted'
            if (q==='writes' || q==='changed') return mutators.has(method)
            return true
        })
        const exceptions=needed.some(q => relevant(q,answers[q].value))
        if (needed.length) for (const r of independent(rows)) {
            // Only project observations still capable of acquiring a
            // deadline. Disagreement in one projection leaves others live.
            r.o=new Observations(r,method)
            for (let i=needed.length-1;i>=0;i--) {
                const q=needed[i]
                const [,read,same = isDeepStrictEqual]=projections[q]
                if (same(answers[q].value,read(r))) continue
                misses.add(q)
                needed.splice(i,1)
            }
            if (!needed.length) break
            if (exceptions) operations.push(r)
        }
    }
    return (q,value) => {
        if (misses.has(q)) return 'optionalArguments'
        const [basis,,,exception]=projections[q]
        if (relevant(q,value) && exception[0](operations)) {
            return exception[1]
        }
        return basis
    }
}

// The finite experiment can require a result without proving it for
// arbitrary input. Only lift facts that follow without using the sampled
// values. Keep a distinguishing pair available in either interpretation.
function independentOfDomain(method,q) {
    if (!method) return false
    const assignment=method==='assign' || method==='delete' || method==='length'
    if (q==='direct') return assignment
    if (q==='actions') return method!=='sort' && method!=='toSorted'
    return (q==='writes' || q==='changed') && !assignment && !mutators.has(method)
}

export function decide(rows,projections,settled = rows.length===1) {
    const answers={}
    for (const [q,[,read,same = isDeepStrictEqual]] of Object.entries(projections)) {
        const point = agreement(rows,read,same)
        // A counterexample pair can contain two successes even though a
        // third completion fails. Include every row for this question alone.
        if (failed(point.value) || point.timing===UNSAFE) {
            const facts=evidence(rows,read)
            if (facts.possible.length) point.evidence=facts
        }
        answers[q] = point
    }
    const method=rows[0].result?.o?.method
    const justify=settled ? () => 'settled' : progress(rows,projections,answers)
    for (const [q,point] of Object.entries(answers)) {
        if (point.pair) continue
        deadline(point,justify(q,point.value))
        if (!settled && !independentOfDomain(method,q)) point.coverage=SAMPLE
    }
    return answers
}

// A binding must be a joint choice across all rows before projecting
// rank, value or metadata. The caller can ask independently for any grant.
export function admission(rows,first=0,end=Infinity) {
    const grade=point => {
        if (rows.length>1 && point.timing!==UNSAFE) point.coverage=SAMPLE
        return point
    }
    const cursor = new Cursor(rows.map(r => r.result.owner)).grant(first,end)
    if (cursor.refused) return grade({
        timing:REQUIRED, clause:rules.role, refuse:true, body:false, otherwise:false,
        diagnostic:grade(specified(rows,r => r.o.refusal,'role',sameReport)),
        evidence:evidence(rows,r => r.o.refusal)
    })
    if (cursor.exhausted) return grade({timing:REQUIRED,clause:rules.credit,done:true})
    const offers = cursor.offers()
    if (!offers.length) return {
        timing:UNSAFE, clause:rules.credit,
        obligation:cursor.rows.some(row => row.refused) ? 'admission can change' :
            'no surviving indexed occurrence or next report is proved in this grant'
    }
    const limits=rows[0].result.o?.method==='flat' && depthLimits(rows.map(r => r.result))
    const deliveries=offers.map(items => {
        const wait=limits && depthWait(limits,items,end)
        const selected = items.map((result,i) => ({...rows[i],result}))
        const values = {
            ...grade(deadline({},wait && wait() ? 'optionalDepth' : 'credit')),
            value:grade(specified(selected,item => item.value,wait && wait() ? 'optionalDepth' : 'use',
                items[0].cell ? sameValue : sameReport)),
            evidence:evidence(selected,item => item.value)
        }
        for (const key of ['source','loop']) for (const field of Object.keys(items[0][key])) {
            const rule=wait && wait(field) ? 'optionalDepth' : 'field'
            values[key+'.'+field] = grade(specified(selected,item => item[key][field],rule))
        }
        return values
    })
    const due=deliveries.some(v => v.timing===REQUIRED)
    return grade({...deadline({},due ? 'credit' : 'optionalDepth'), offers:deliveries})
}

export function serial(key,x) {
    if (Array.isArray(this) && !Object.hasOwn(this,key)) return {$:'hole'}
    if (x===undefined) return {$:'undefined'}
    if (typeof x==='symbol') return {$:x.description}
    if (typeof x==='number' && (!Number.isFinite(x) || Object.is(x,-0))) return {$:Object.is(x,-0) ? '-0' : String(x)}
    if (failed(x)) return {errors:leaves(x.error),permission:x.skip,type:x.domain,origins:x.origins.map(e=>e.source)}
    if (x instanceof Sequence) return {policy:x.policy,cells:x.cells.map(c=>c.present ? c.data : {$:'hole'}),
        tokens:x.tokens,rejections:x.rejects,status:x.status}
    return x
}
