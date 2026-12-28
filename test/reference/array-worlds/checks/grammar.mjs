// Full Cartesian method words and argument-role coverage. The matrix counts
// concrete evaluations, never the number of schedules of the same evaluation.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { methods, views, failed, leaves, Sequence, query, sources, sameLeaf, sameMembership,
    schedules, checkpoints, UNSAFE, REQUIRED, OPTIONAL, rules, isDeepStrictEqual } from '../index.mjs'
import { cases, commands, evaluate, inputKind, roles, words } from '../grammar.mjs'
import { prepare, questions, decide, admission, serial } from '../questions.mjs'

const matrix=new Map()
const total={programs:0,worlds:0,phaseVisits:0,checkpoints:0,settled:0,writes:0,actions:0,bodies:0,
    timings:{},sampleOnly:0,bindings:0,parked:0,refused:0,exhausted:0,refinements:0,
    errors:{possible:0,certain:0,confirmed:0,certainWithoutCommon:0,exact:0}}
const modeSchedules=[...schedules(['K','P'])]
const kinds=['other','reject','typed','skip','symbol','throw']
const subset=(a,b) => a.every(e => b.some(f => sameLeaf(e,f)))
function checkEvidence({evidence:e,value,timing}) {
    if (!e) return assert(!failed(value))
    assert(e.possible.length && subset(e.confirmed,e.possible))
    if (e.confirmed.length) assert(e.certain)
    total.errors.possible++
    if (e.certain) total.errors.certain++
    if (e.confirmed.length) total.errors.confirmed++
    else if (e.certain) total.errors.certainWithoutCommon++
    if (timing!==UNSAFE) {
        assert(e.certain && failed(value))
        assert(sameMembership(e.confirmed,e.possible))
        assert(sameMembership(e.confirmed,leaves(value.error)))
        total.errors.exact++
    }
}
function checkPoint(owner,o,method) {
    assert.equal(o.changed,o.before!==o.after)
    assert.equal(o.changed,Boolean(o.writes.length))
    if (['assign','delete','length'].includes(method)) assert.equal(o.result,undefined)
    else if (o.veto) assert(failed(o.result))
    if (!(owner instanceof Sequence) || owner.status) {
        assert(o.refusal && failed(o.count))
        assert.deepEqual(o.effects.bodies,[])
        return
    }
    assert.equal(o.indexed,owner.cells.length)
    assert.equal(o.fields.length,o.effects.bodies.length)
    if (o.refusal) {
        assert.equal(owner.policy,'complete')
        assert(failed(o.count))
        assert.equal(o.effects.otherwise,false)
        assert.deepEqual(sources(o.refusal),sources(o.count))
    } else {
        assert.equal(o.fields.length,o.count)
        assert.equal(o.effects.otherwise,!o.count)
    }
    assert.equal(failed(o.export),Boolean(o.diagnostic))
    if (o.diagnostic) assert.deepEqual(sources(o.export),sources(o.diagnostic))
    o.fields.forEach(([source,loop],i) => {
        assert.equal(source.length,o.indexed)
        assert.equal(loop.index0,i)
        assert.equal(loop.last,i===o.fields.length-1)
        if (source.index0!==undefined) assert.equal(source.present,owner.cells[source.index0].present)
    })
}
function matrixRun() {
    assert.deepEqual(Object.keys(roles).sort(),[...commands].sort())
    for (const test of cases()) {
        const {id,method,policy}=test
        const key=method+'/'+policy
        const stats=matrix.get(key) || {method,policy,roles:0,worlds:0,
            ...Object.fromEntries(kinds.map(kind => [kind,0])),
            direct:0,veto:0,blocked:0,structural:0,rejection:0,member:0,diagnostics:{}}
        matrix.set(key,stats)
        stats.roles++
        total.programs++
        const rows=evaluate(test)
        prepare(rows,method)
        const projections=questions(method,rows)
        for (const {controls,result} of rows) {
            const o=result.o
            checkPoint(result.owner,o,method)
            stats.worlds++
            stats[inputKind(controls.K)]++
            stats.direct+=Number(failed(o.result))
            stats.veto+=Number(o.veto)
            stats.blocked+=Number(Boolean(o.own))
            if (result.owner instanceof Sequence) {
                stats.structural+=Number(Boolean(result.owner.tokens.length || result.owner.cells.some(c => c.loss)))
                stats.rejection+=Number(Boolean(result.owner.rejects.length))
                stats.member+=Number(Boolean(result.owner.cells.some(c => query(c.data))))
            }
            const receipts=new Set()
            for (const x of [o.diagnostic,query(o.result)]) {
                if (failed(x)) for (const leaf of leaves(x.error)) receipts.add(leaf.kind)
            }
            for (const kind of receipts) stats.diagnostics[kind]=(stats.diagnostics[kind]||0)+1
            total.worlds++
            total.writes+=o.writes.length
            total.actions+=o.actions.length
            total.bodies+=o.effects.bodies.length
        }
        // Identical knowledge has identical obligations. Cover every order,
        // reusing only this finite set of independently enumerated rows.
        const phases=new Map(),edges=new Set()
        for (const row of rows) for (const timing of modeSchedules) {
            let previous
            for (const state of checkpoints(rows,row,timing)) {
                total.phaseVisits++
                const key=state.rows.map(r => r.id).join(',')
                if (!phases.has(key)) {
                    total.checkpoints++
                    const settled=Object.keys(state.known).length===2
                    if (settled) total.settled++
                    const facts=decide(state.rows,projections,settled)
                    for (const [q,v] of Object.entries(facts)) {
                        assert(v.clause)
                        checkEvidence(v)
                        if (settled) assert.equal(v.timing,REQUIRED,id+' '+q)
                        if (v.timing===UNSAFE) assert(v.pair.length===2)
                        if (v.coverage) total.sampleOnly++
                        total.timings[v.timing]=(total.timings[v.timing] ?? 0)+1
                    }
                    for (const end of [1,Infinity]) {
                        const next=admission(state.rows,0,end)
                        if (next.timing===UNSAFE) {
                            assert(next.obligation && !settled,id)
                            total.parked++
                        } else if (next.done) total.exhausted++
                        else if (next.refuse) {
                            assert(next.evidence.certain && !next.body && !next.otherwise)
                            total.refused++
                        } else {
                            total.bindings+=next.offers.length
                            for (const offer of next.offers) if (end===1) {
                                assert.equal(offer['loop.index0'].value,0)
                            }
                        }
                    }
                    phases.set(key,facts)
                }
                if (previous && previous!==key && !edges.has(previous+'>'+key)) {
                    edges.add(previous+'>'+key)
                    total.refinements++
                    for (const [q,v] of Object.entries(phases.get(previous))) {
                        const next=phases.get(key)[q]
                        if (v.evidence || next.evidence) {
                            assert(!v.evidence?.certain || next.evidence?.certain,id+' lost certainty '+q)
                            assert(subset(v.evidence?.confirmed ?? [],next.evidence?.confirmed ?? []),id+' lost cause '+q)
                            assert(subset(next.evidence?.possible ?? [],v.evidence?.possible ?? []),id+' new cause '+q)
                        }
                        if (v.timing===UNSAFE) continue
                        const same=projections[q][2] ?? isDeepStrictEqual
                        assert(next.timing!==UNSAFE && same(v.value,next.value),id+' retracted '+q)
                    }
                }
                previous=key
            }
        }
        assert.equal(phases.size,(test.domains.K.length+1)*(test.domains.P.length+1))
    }
    assert.equal(matrix.size,commands.length*views.length)
    for (const r of matrix.values()) {
        assert.equal(r.worlds,kinds.reduce((s,k) => s+r[k],0))
        assert(r.reject && r.typed && r.skip && r.symbol)
    }
    return {schedules:modeSchedules.length,...total,matrix:[...matrix.values()]}
}

// All words use the same labelled input domain. Enumerate the live sets
// induced by all schedules once. Evaluate the questions of *each prefix*
// at each of those live sets, before extending to the next call.
function partition(rows) {
    let visits=0
    const distinct=new Map()
    for (const row of rows) for (const timing of modeSchedules) {
        for (const state of checkpoints(rows,row,timing)) {
            visits++
            const ids=state.rows.map(r => r.id)
            distinct.set(ids.join(','),ids)
        }
    }
    return {visits,sets:[...distinct.values()],controls:rows.map(r => r.controls)}
}
function exhaustive(depth=3) {
    const metrics={programs:0,worlds:0,writes:0,actions:0,bodies:0,refusals:0,
        phaseVisits:0,checkpoints:0,timings:{},sampleOnly:0,permissions:{}}
    const counts=Array(depth+1).fill(0)
    let schedules
    for (const {policy,program,rows} of words(depth)) {
        counts[program.length]++
        schedules??=partition(rows)
        const method=program.at(-1)
        prepare(rows,method)
        for (const {id,controls,result} of rows) {
            const {K,P}=schedules.controls[id]
            assert(Object.is(K,controls.K) && Object.is(P,controls.P))
            const o=result.o
            checkPoint(result.owner,o,method)
            if (result.owner instanceof Sequence) assert.equal(result.owner.policy,policy)
            if (result.trace.length!==program.length) assert.fail('lost operation')
            metrics.writes+=o.writes.length
            metrics.actions+=o.actions.length
            metrics.bodies+=o.effects.bodies.length
            metrics.refusals+=Number(Boolean(o.refusal))
            metrics.worlds++
        }
        metrics.phaseVisits+=schedules.visits
        const projections=questions(method,rows,{history:true})
        for (const ids of schedules.sets) {
            const live=ids.map(i=>rows[i])
            const answers=decide(live,projections)
            metrics.checkpoints++
            for (const v of Object.values(answers)) {
                if (live.length===1) assert.equal(v.timing,REQUIRED)
                if (v.timing===UNSAFE) assert(v.pair?.length===2)
                if (v.coverage) metrics.sampleOnly++
                metrics.timings[v.timing]=(metrics.timings[v.timing] ?? 0)+1
                if (v.timing===OPTIONAL) {
                    const rule=Object.keys(rules).find(k => rules[k]===v.clause)
                    assert(rule?.startsWith('optional'),program.join('/')+' needs a proof')
                    metrics.permissions[rule]=(metrics.permissions[rule] ?? 0)+1
                }
            }
        }
        metrics.programs++
    }
    for (let d=1;d<=depth;d++) assert.equal(counts[d],views.length*methods.length**d)
    return {counts:counts.slice(1),...metrics}
}
function explain(id,k='?',p='?',first=0,end=Infinity,only) {
    const test=Array.from(cases()).find(t => t.id===id)
    assert(test,'Use method/policy/length/role from --list')
    const all=evaluate(test)
    prepare(all,test.method)
    const choice={K:k,P:p}
    const live=all.filter(r => Object.entries(choice).every(([name,index]) =>
        index==='?' || Object.is(r.controls[name],test.domains[name][Number(index)]) &&
            Object.hasOwn(test.domains[name],index)))
    assert(live.length,'Choose K or P by its zero-based index or use ? for a held input')
    const projections=questions(test.method,all)
    if (only) assert(Object.hasOwn(projections,only),'Unknown projection '+only)
    const outputs=decide(live,only ? {[only]:projections[only]} : projections)
    const cursor=admission(live,+first,+end)
    console.log(JSON.stringify({id,input:'open language use including filtered veto',domains:test.domains,choice,live:live.length,outputs,cursor},serial,2))
}
if (import.meta.main) {
    const [arg,...params]=process.argv.slice(2)
    if (arg==='--list') for (const test of cases()) console.log(test.id)
    else if (arg==='--case') explain(...params)
    else if (arg==='--words') {
        const report=exhaustive()
        if (params.includes('--write')) writeFileSync(new URL('../words.json',import.meta.url),JSON.stringify(report,null,2)+'\n')
        else assert.deepEqual(report,(await import('../words.json',{with:{type:'json'}})).default)
        console.log(JSON.stringify(report))
    }
    else {
        const report=matrixRun()
        const text=JSON.stringify(report,null,2)+'\n'
        if (process.argv.includes('--write')) {
            writeFileSync(new URL('../coverage.json',import.meta.url),text)
        } else {
            const stored=(await import('../coverage.json',{with:{type:'json'}})).default
            assert.deepEqual(report,stored)
        }
        console.log({...report,matrix:report.matrix.length})
    }
}
