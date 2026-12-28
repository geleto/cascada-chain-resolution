// L0: one explicit, bounded world at a time. This module has no scheduling,
// ownership, transition machinery, code under src/ or incumbent expectations.
import { ANY, ARRAY, BOOLEAN, NUMBER, STRING, Site, asUse, combine, failed, report } from './uses.mjs'
import { M, Sequence, issuedLabels, repair, version } from './data.mjs'
import { endpoint, point, resize } from './points.mjs'
import { selectRange, fixedRange } from './selection.mjs'
import { expand } from './expand.mjs'
import { scalarResult, search, sort } from './scalars.mjs'
import { loopLength } from './traversal.mjs'

export * from './uses.mjs'
export * from './data.mjs'
export * from './scalars.mjs'
export * from './expand.mjs'
export * from './traversal.mjs'
export * from './tokens.mjs'
export * from './choices.mjs'
export * from './worlds.mjs'
export * from './boundary.mjs'
export * from './proofs.mjs'
export * from './paths.mjs'
export * from './open.mjs'

export const original = [
    'push','pop','shift','unshift','splice','reverse','fill','copyWithin','sort',
    'at','slice','concat','flat','with','toReversed','toSpliced','toSorted',
    'includes','indexOf','lastIndexOf','join','toString'
]
export const additions = [
    'growTo','trimTo','growBy','trimBy','setAt','deleteAt','fillCount','copyWithinCount',
    'hasOwnAt','lengthAtLeast','lastOffsetOf','sliceCount'
]
export const methods = [...original, ...additions, 'loopLength']
export const mutators = new Set([...original.slice(0, 9), ...additions.slice(0, 8)])
const commands = new Set(['length', 'assign', 'delete', 'deleteLength'])
const receiver = Symbol('published receiver')

export function signature(name) {
    if (['at','shift','pop'].includes(name) || commands.has(name)) return ANY
    if (['join','toString'].includes(name)) return STRING
    if (['indexOf','lastIndexOf','lastOffsetOf','push','unshift','loopLength'].includes(name)) return NUMBER
    if (['includes','hasOwnAt','lengthAtLeast'].includes(name)) return BOOLEAN
    return ARRAY
}

export function run(a, name, args = [], options = {}) {
    const { limit = M, source = name, site = new Site(source),
        bang = mutators.has(name) || commands.has(name) || name === 'repair' } = options
    const ack = commands.has(name)
    const domain = signature(name)
    function outcome(after, result, writes = [], veto = false, fault = null) {
        return { before: a, after, result: ack ? undefined : result, writes,
            changed: a !== after, actions: site.actions, veto, fault }
    }
    function answer(value, required) {
        if (value instanceof Sequence && value.length > limit) return overflow(required)
        return outcome(a, value)
    }
    function failure(errors) {
        return combine(errors, domain, site) || receiver
    }
    function block(cause, type = domain) {
        const status = report([cause])
        const result = asUse(status, type)
        return bang ? outcome(version(a, { status, baseline:a }), result, ['status'], false, status) : answer(result)
    }
    function overflow(other) {
        const capacity = site.failure('ArrayCapacityExceeded')
        return block(report([capacity, other],site))
    }
    function veto(errors) {
        const result = failure(errors)
        return bang ? outcome(version(a, { rejects: [...a.rejects, report([result])] }), result, ['rejection'], true)
            : outcome(a, result, [], true)
    }
    function publish(patch, writes, ...direct) {
        const result = direct.length ? direct[0] : receiver
        if (patch.cells?.length > limit) return overflow(failed(result) ? result : null)
        const after = writes.length ? version(a, patch) : a
        const fault = failed(result) && name !== 'pop' && name !== 'shift' ? result : null
        return outcome(after, result === receiver ? after : result, writes, false, fault)
    }
    if (failed(a)) return outcome(a, name === 'repair' ? undefined : a)
    if (name === 'repair') {
        const before = a.status ? a.baseline : a
        const after = repair(a, limit, options)
        const writes = []
        if (a.status) writes.push('status')
        if (before.rejects.length) writes.push('clear-rejection')
        if (after.length !== before.length) writes.push('store:' + (after.length - before.length))
        return outcome(after, undefined, writes)
    }
    if (a.status) return outcome(a, a.status)
    if (!ack && bang !== mutators.has(name)) {
        const cause = site.failure(bang ? 'ObservationCalledAsMutation' : 'MutationCalledAsObservation')
        cause.error.advice = 'Call ' + name + (bang ? '()' : '!()')
        return block(cause, ANY)
    }
    const label = issuedLabels(a, source, options.ordinal)
    const ctx = { a, name, args, site, label, limit, answer, publish, failure, veto, block, overflow }
    switch (name) {
    case 'loopLength': return answer(loopLength(a,ctx))
    case 'pop': case 'shift': case 'push': case 'unshift': case 'reverse': case 'toReversed':
        return endpoint(ctx)
    case 'length': case 'growTo': case 'growBy': case 'trimTo': case 'trimBy':
        return resize(ctx)
    case 'deleteLength': return block(site.failure('PropertyValidation'))
    case 'assign': case 'delete': case 'at': case 'with': case 'setAt': case 'deleteAt': case 'hasOwnAt':
        return point(ctx)
    case 'fill': case 'fillCount': case 'copyWithin': case 'copyWithinCount':
        return fixedRange(ctx)
    case 'slice': case 'sliceCount': case 'splice': case 'toSpliced':
        return selectRange(ctx)
    case 'concat': case 'flat': return expand(ctx)
    case 'sort': case 'toSorted': return sort(ctx)
    case 'includes': case 'indexOf': case 'lastIndexOf': case 'lastOffsetOf': return search(ctx)
    case 'join': case 'toString': case 'lengthAtLeast': return scalarResult(ctx)
    default: throw Error('Outside finite language: ' + name)
    }
}

export const call = (a, name, ...args) => run(a, name, args).result
export const edit = (a, name, ...args) => run(a, name, args).after
