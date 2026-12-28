// Join after deriving the book. Never import the phase map, declarations,
// receipts or incumbent in the oracle.
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { futureCases } from '../reference/array-worlds/cases/index.mjs'
import { REQUIRED, UNSAFE, OPTIONAL, views } from '../reference/array-worlds/index.mjs'

const timings=new Map([[REQUIRED,'must-progress'],[UNSAFE,'must-wait'],[OPTIONAL,'may-wait']])
function published(trial,program,scenario) {
    if (!program.scenarios) return true
    if (program.id.startsWith('typed-ordinary-start-')) return scenario.schedule.join(',')===trial.variant
    return scenario.delivery===trial.variant
}
function match(trial,when,question) {
    // Cursor rank and index0 are the same zero-based logical coordinate.
    const q=question.replace(/\.(index|index0)$/,'.rank')
    const find=(w,name) => {
        const matches=trial.checks.filter(c => c.when===w && c.question===name)
        assert(matches.length<=1,[trial.id,trial.variant,w,name,'requires an explicit subcase'].join('/'))
        return matches[0]
    }
    const point=find(when,q)
    if (point) return point
    const pull=/^(one|two|fresh)\.(\d+)$/.exec(q)
    if (pull) {
        const count=find(when,pull[1]+'.bound')
        if (count && count.value<=Number(pull[2])) return {timing:UNSAFE,clause:count.clause}
    }
}
export async function future() {
    const book=futureCases()
    const {targets}=await import('../array-cases/targets.mjs')
    const declarations=targets()
    assert.deepEqual(new Set(book.keys()),new Set(declarations.map(p => p.id)))
    const results=[],differences=[]
    let compared=0
    for (const program of declarations) {
        const {id}=program
        const trials=book.get(id)
        const scenarios=program.scenarios || [program]
        const stated=scenarios.reduce((n,s) => n+(s.checks?.length || 0),0)
        const counts={id,stated,variants:trials.length,modeled:0,controls:0,comparisons:0,
            refinements:0,checkpoints:0,questions:0}
        const schedules=program.schedules ?? (program.delivery?.length>1 ? program.delivery : undefined)
        if (schedules) for (const trial of trials) {
            assert.deepEqual(trial.refinements?.map(r => r.delivery),schedules,id)
            for (const trace of trial.refinements) {
                counts.refinements++
                counts.checkpoints+=trace.stages.length
                for (const t of trace.stages) counts.questions+=Object.keys(t.answers).length
            }
        }
        for (const s of scenarios) {
            const run=trials.filter(t => published(t,program,s))
            assert.deepEqual(new Set(run.map(t => t.policy)),new Set(views),id)
            for (const trial of run) {
                counts.modeled+=trial.checks.length
                counts.controls+=trial.controls.length
                // The moving cursor proposals explicitly select two views.
                // The independent prefix schedule has a different deadline.
                if (program.cursor && !program.cursor.views.includes(trial.policy)) continue
                for (const [when,question,timing,...answer] of s.checks || []) {
                    const point=match(trial,when,question)
                    counts.comparisons++
                    compared++
                    if (point && timings.get(point.timing)===timing &&
                        (!answer.length || isDeepStrictEqual(point.value,answer[0]))) continue
                    differences.push({id,variant:trial.variant,policy:trial.policy,when,question,timing,answer,point})
                }
            }
        }
        results.push(counts)
    }
    const ids=results.length
    const sum=key => results.reduce((n,r) => n+r[key],0)
    const totals={ids,noChecks:results.filter(r => !r.stated).length,stated:sum('stated'),compared,
        trials:sum('variants'),questions:sum('modeled'),controls:sum('controls'),differences:differences.length,
        refinements:sum('refinements'),refinedCheckpoints:sum('checkpoints'),refinedQuestions:sum('questions')}
    return {book,results,totals,differences}
}

if (import.meta.main) {
    const {book,totals,differences}=await future()
    const [id,policy='ordered',variant]=process.argv.slice(2)
    if (id) {
        assert(book.has(id),id)
        for (const trial of book.get(id)) {
            if (trial.policy===policy && (!variant || variant===trial.variant)) console.log(JSON.stringify(trial))
        }
    } else console.log(totals)
    if (differences.length) {
        console.log(differences.slice(0,4))
        process.exitCode=1
    }
}
