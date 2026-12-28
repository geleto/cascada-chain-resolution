// Pure inputs, with no dependency on the Phase 0 test generators. Each
// yielded trial has both a positive run and an opposing control.
import assert from 'node:assert/strict'
import { views } from '../index.mjs'
import { typedPrograms } from './typed.mjs'
import { common } from './uses.mjs'
import { scalarPrograms } from './scalar.mjs'
import { additional } from './additional.mjs'
import { relations, evidencePrograms } from './relations.mjs'
import { selections } from './views.mjs'
import { points } from './points.mjs'
import { moving, pacing } from './moving.mjs'
import { boundaries } from './boundaries.mjs'

export function* programs() {
    yield* typedPrograms()
    for (const policy of views) {
        yield* common(policy,'main')
        yield* scalarPrograms(policy)
        yield* additional(policy)
        yield* relations(policy)
        yield* evidencePrograms(policy)
        yield* points(policy)
        yield* selections(policy)
        yield* moving(policy)
        yield* pacing(policy)
        yield* boundaries(policy)
    }
}
export function futureCases() {
    const out=new Map()
    for (const trial of programs()) {
        const {id,policy,variant,checks,controls}=trial
        assert(checks.length && controls.length,id+' needs a check and an opposing control')
        if (!out.has(id)) out.set(id,[])
        const bucket=out.get(id)
        assert(!bucket.some(t => t.policy===policy && t.variant===variant),id+' duplicate variant')
        bucket.push(trial)
    }
    for (const [id,trials] of out) {
        assert.deepEqual(new Set(trials.map(t => t.policy)),new Set(views),id)
    }
    return out
}
if (import.meta.main) {
    const result=futureCases()
    const trials=[...result.values()].flat()
    console.log({ids:result.size,trials:trials.length,checks:trials.flatMap(t => t.checks).length,
        controls:trials.flatMap(t => t.controls).length})
}
