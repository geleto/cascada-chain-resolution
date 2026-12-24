import path from 'node:path'
import {pathToFileURL} from 'node:url'

const checkout = path.resolve(process.argv[2])
const load = file => import(pathToFileURL(path.join(checkout, file)))
const r = await load('src/index.js')
const {OrderedThenable} = await load('test/ordered-thenable.js')
const MAX = 0xffffffff
function watch(input) {
    const state = {done: false}
    Promise.resolve(input).then(value => Object.assign(state, {done: true, value}))
    return state
}
function issue(over, kind, failures, reverse, mode) {
    const ctx = {execution: new r.Execution(), errorContext: 'concat reader release'}
    const wrap = (v, m) => new r.Chain(v, ctx, m)
    const source = wrap(new Array(MAX - Number(!over)), r.CHAIN_MODE.Complete)
    const gates = Array.from({length: 2}, () => kind === 'native' ? Promise.withResolvers() : new OrderedThenable())
    const leaves = Array.from({length: failures}, (_, n) =>
        r.validationError('required contribution ' + n, {...ctx, errorContext: 'part ' + n}, r.ERROR_KIND.OperationInputFailed))
    const direct = r.run(source, [], 'concat', [['X'], ...gates.map(x => x.promise ?? x)], ctx, {})
    const output = wrap(direct, mode)
    const exact = watch(r.getErrors(output, [], ctx))
    const status = watch(direct)
    const actions = []
    let releaseSource
    function supply(actor) {
        if (releaseSource) return
        releaseSource = actor
        for (const i of reverse ? [1, 0] : [0, 1]) gates[i].resolve(leaves[i] ?? [])
    }
    const host = new r.ContextChain({out: r.externalState({release(value) {
        actions.push(value)
        if (value) supply('host')
        return value
    }})}, ctx, {out: {}})
    const effect = watch(r.run(host, ['out'], 'release', [r.hasError(output, [], ctx)], ctx, {mutationScopeDepth: 1}))
    return {over, kind, failures, reverse, mode, leaves, exact, status, actions, effect,
        restore: () => supply('control'), who: () => releaseSource}
}
const programs = []
for (const over of [true, false]) for (const kind of ['native', 'ordered'])
for (const failures of [0, 1, 2]) for (const reverse of [false, true])
for (const mode of Object.values(r.CHAIN_MODE)) programs.push(issue(over, kind, failures, reverse, mode))

// No timer, polling budget or active I/O can prevent Node reaching quiescence.
await new Promise(resolve => process.once('beforeExit', resolve))
for (const p of programs) {
    p.atIdle = {actor: p.who(), exact: p.exact.done, direct: p.status.done, effects: p.actions.slice()}
    p.restore()
}
await new Promise(resolve => setImmediate(resolve))
function exactOutcome(p) {
    const {leaves, failures, exact, status} = p
    if (!status.done || !exact.done) return false
    if (!failures) return p.over ? status.value?.kind === r.ERROR_KIND.InvalidArrayLength && exact.value === status.value :
        exact.value === null && !r.isPoisonError(status.value)
    if (failures === 1) return exact.value === leaves[0] && status.value === leaves[0]
    const both = result => result?.errors?.length === 2 && leaves.every(e => result.errors.includes(e))
    return both(status.value) && both(exact.value)
}
function summarize(group, expected, check, area) {
    const failed = group.filter(p => !check(p))
    return {area, expected, actual: JSON.stringify({cases: group.length,
        selfCompleted: group.filter(p => p.atIdle.actor === 'host' && p.atIdle.direct && p.atIdle.exact && p.atIdle.effects.length === 1).length,
        requiredExternalRelease: group.filter(p => !p.atIdle.actor).length,
        failures: failed.length, examples: failed.slice(0,4).map(p => ({kind:p.kind, over:p.over, failures:p.failures,
            cause:p.status.value?.kind, details:p.exact.value?.errors?.map(e=>e.message), atIdle:p.atIdle}))}), pass: !failed.length}
}
console.log(JSON.stringify({checkout, points: {
    'exact-leaves-after-host-or-control-release': summarize(programs.filter(p=>p.over),
        'Observe whether the host completes the program unaided at Node quiescence. After host or control supplies both parts, the exact result preserves zero, one or both original classification Errors and the host runs once.',
        p=>exactOutcome(p) && p.effect.done && p.effect.value === true && p.actions.length === 1 && p.actions[0] === true, 'ordering and repair'),
    'possible-output-needs-external-release': summarize(programs.filter(p=>!p.over),
        'With one fewer prefix slot the host cannot supply its own two prerequisites. No effect or exact result is available at idle. Supplying both inputs independently preserves their exact outcomes and allows one host call.',
        p=>!p.atIdle.actor && !p.atIdle.direct && !p.atIdle.exact && !p.atIdle.effects.length && exactOutcome(p) &&
            p.effect.done && p.effect.value === !!p.failures && p.actions.length === 1 && p.actions[0] === !!p.failures, 'progress')
}}))
