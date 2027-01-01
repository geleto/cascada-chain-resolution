import { isDeepStrictEqual, inspect } from 'node:util'
import { product } from './choices.mjs'
import { failed, leaves, sameLeaf, agrees, sources } from './uses.mjs'

export const REQUIRED = 'required now'
export const OPTIONAL = 'correct now, allowed to wait'
export const UNSAFE = 'incorrect now'

// The proof is supplied by the observation contract. Never promote unanimity
// (or feedback) to a deadline. An unsafe proposal retains its counterexample.
export const rules = Object.freeze({
    settled: '§5.16 rule 1, all required inputs settled',
    relevance: 'D17, unaffected observation across all relevant failure layouts',
    bounds: '§5.2, captured bounds or established endpoint',
    held: '§5.9, selected predecessor at issuance',
    member: 'D19, an eligible guaranteed occurrence',
    copy: '§5.6, point, span, copy-survival or erasure',
    role: 'D33, structural admission or established cut',
    count: 'D28, logical count inside each layout',
    credit: 'D33, fixed slot, survivor or terminal in credit',
    field: 'D33, independent captured field',
    authority: 'D24, known method mode before conversion',
    host: '§5.9, ordered host actions and D12 commitment',
    assignment: 'D20/D25/D30, acknowledgment or captured bounds',
    identity: 'D23, prescribed write or nonwriting selection',
    type: 'D32, domain, contribution or disposition',
    use: 'D5, agreed captured use including original failure contributions',
    error: 'D9/D10, retained evidence or proved obstruction',
    expansion: 'D11, classified part or known boundary',
    capacity: 'D12, no hypothetical capacity barrier',
    resize: 'D31, one-sided width or signed eligibility',
    sort: 'D6/D7, comparison demand or whole-result failure',
    optionalCopy: 'declined-optimizations, copyWithin joint counting',
    optionalSearch: 'Search completion, joint comparison only',
    optionalSort: 'D6/D7, later work behind an undecided whole sort',
    optionalDepth: 'declined-optimizations, beyond two-level flat bound',
    optionalClamps: 'declined-optimizations, multiple signed clamps',
    optionalArguments: 'declined-optimizations, independent argument positions',
    optionalEntry: 'declined-optimizations, discarded entry completion',
    coincidence: '§5.16 rule 4, no shared proof'
})
export function sameMembership(a, b) {
    return a.length === b.length && a.every(e => b.some(f => sameLeaf(e, f)))
}

// A lookup forwards the chosen representative. Only an independently
// collected diagnostic may compare two completed compounds by membership.
export function sameValue(a, b) {
    return Object.is(a,b) || (failed(a) && failed(b) && a.error === b.error)
}

export function sameReport(a, b) {
    if (failed(a) || failed(b)) {
        if (!failed(a) || !failed(b)) return false
        // At singleton lookup, the actual representative is observable.
        if (leaves(a.error).length === 1) return a.error === b.error
        return sameMembership(leaves(a.error), leaves(b.error))
    }
    return Object.is(a, b)
}

function sameEntries(a,b,match) {
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false
    if (Array.isArray(a) && a.length !== b.length) return false
    const keys = Object.keys(a), other = Object.keys(b)
    return keys.length === other.length && keys.every((k,i) => k === other[i] && match(a[k],b[k]))
}

// Encoded inputs and receipts use explicit references for aliases. A
// builder can reuse the same literal token, e.g. two copies of { $:'hole' }.
export function sameEncoding(a,b) {
    return Object.is(a,b) || Boolean(a && b && typeof a==='object' && typeof b==='object' &&
        sameEntries(a,b,sameEncoding))
}

// Compare an entire detached snapshot, including own-key order, holes, cycles and aliases.
// Matching in both directions also rejects a duplicated shared child.
export function sameGraph(left,right,compareFailure = sameReport) {
    const forward = new Map(), reverse = new Map()
    function match(a,b) {
        if (failed(a) || failed(b)) return compareFailure(a,b)
        if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return Object.is(a,b)
        if (forward.has(a) || reverse.has(b)) return forward.get(a) === b && reverse.get(b) === a
        if (a instanceof Error && !isDeepStrictEqual(a,b)) return false
        forward.set(a,b)
        reverse.set(b,a)
        return sameEntries(a,b,match)
    }
    return match(left,right)
}

function summary(value) {
    return failed(value) ? { causes: sources(value), kind: value.error.kind, skip: value.skip, type: value.domain }
        : inspect(value, { depth: 2, compact: true, breakLength: Infinity })
}

// Concrete rows always make one consistent choice per control. A positive
// proof may need a *wider* test (e.g. independent argument positions).
// Run it only on agreement. It cannot turn a counterexample into progress.
export function agreement(rows, observation, same = sameValue) {
    if (!rows.length) throw Error('Empty possible-world domain')
    const value = observation(rows[0].result, rows[0])
    for (const row of rows.slice(1)) {
        const second = observation(row.result, row)
        if (!same(value, second)) return {
            timing: UNSAFE, clause: '§5.16 rule 4, differing live completions',
            pair: [{ controls: rows[0].controls, answer: value }, { controls: row.controls, answer: second }]
        }
    }
    return {value}
}

export function deadline(point,proof = 'coincidence') {
    if (point.pair) return point
    if (!Object.hasOwn(rules, proof)) throw Error('Unspecified progress clause: ' + proof)
    point.timing = proof.startsWith('optional') || proof === 'coincidence' ? OPTIONAL : REQUIRED
    point.clause = rules[proof]
    return point
}

export function verdict(rows, observation, prove, same = sameValue, settled = false) {
    const point = agreement(rows,observation,same)
    return point.pair ? point : deadline(point,settled ? 'settled' : prove?.(rows,point.value))
}

// Hand-derived deadlines, including a table of independently specified
// observations. A generated question must instead supply its proof above.
export function specified(rows, observation, clause, same, settled) {
    return verdict(rows,observation,() => clause,same,settled)
}

// A disagreement in any feasible subset refutes an unconditional delivery.
// Agreement in an open sample gives no positive runtime verdict, even when
// the corresponding closed experiment has an explicit deadline.
export const SAMPLE = 'sample only'
export function forRuntime(point) {
    return point.coverage===SAMPLE ? {coverage:SAMPLE,sample:point} : point
}

export function diagnostic(v) {
    return { timing: v.timing, clause: v.clause, ...(v.coverage && {coverage:v.coverage}), ...(v.pair
        ? { pair: v.pair.map(p => ({ controls: summary(p.controls), answer: summary(p.answer) })) }
        : { answer: summary(v.value) }) }
}

export function legal(v, delivered, value, same = sameValue) {
    if (v.coverage===SAMPLE) throw Error('Incomplete coverage cannot decide runtime timing')
    return delivered ? v.timing !== UNSAFE && same(value, v.value) : v.timing !== REQUIRED
}

export function evidence(rows, observation) {
    const sets = rows.map(r => {
        const result = observation(r.result, r)
        return failed(result) ? leaves(result.error) : []
    })
    const possible = [], confirmed = []
    for (const leaf of sets.flat()) {
        if (possible.some(e => sameLeaf(e, leaf))) continue
        possible.push(leaf)
        if (sets.every(set => set.some(e => sameLeaf(e, leaf)))) confirmed.push(leaf)
    }
    return { certain: sets.every(s => s.length > 0), possible, confirmed }
}

export function extrema(rows, count) {
    const values = rows.map(r => count(r.result))
    return [Math.min(...values), Math.max(...values)]
}

export function worlds(domains, program) {
    const names = Object.keys(domains)
    return product(Object.values(domains)).map((values, id) => {
        const controls = Object.fromEntries(names.map((name, i) => [name, values[i]]))
        return { id, controls, result: program(controls) }
    })
}

export function restrict(rows, settled) {
    return rows.filter(r => Object.entries(settled).every(([k, v]) => Object.is(r.controls[k], v)))
}

function permutations(keys) {
    if (keys.length === 0) return [[]]
    return keys.flatMap(k => permutations(keys.filter(l => k !== l)).map(p => [k, ...p]))
}

// Ready, synchronous thenable, delivered later, and indefinitely parked are
// independent dimensions. Failure/success is in the choice, not in this order.
export function* schedules(keys) {
    for (const modes of product(keys.map(() => ['ready', 'sync', 'later', 'never']))) {
        const mode = Object.fromEntries(keys.map((k, i) => [k, modes[i]]))
        for (const order of permutations(keys.filter(k => mode[k] === 'later'))) yield { mode, order }
    }
}

export function* checkpoints(rows, selected, { mode, order }) {
    const known = {}
    const current = name => ({ name, rows: restrict(rows, known), known: { ...known } })
    for (const [k, timing] of Object.entries(mode)) {
        if (timing === 'ready') known[k] = selected.controls[k]
    }
    for (const [k, timing] of Object.entries(mode)) if (timing === 'sync') {
        known[k] = selected.controls[k]
        yield current('callback.' + k)
    }
    yield current('issue')
    yield current('drained')
    for (const k of order) {
        known[k] = selected.controls[k]
        yield current(k)
        yield current(k + '.drained')
    }
}

// One choice per shared control. A candidate is a complete leaf tied to its
// outcome. Callers may ask about its data, presence, role or use independently.
export function candidates(rows, cellAt) {
    return rows.map(({ id, controls, result }) => ({ id, controls, result: cellAt(result) }))
}

// Each observation has its own deadline. A completed answer cannot change
// when a synchronous callback or subsequent settlement narrows the rows.
export function* replay(rows, observations) {
    const keys = Object.keys(rows[0].controls)
    for (const selected of rows) for (const schedule of schedules(keys)) {
        const given = new Map()
        for (const phase of checkpoints(rows, selected, schedule)) {
            const settled = keys.every(k => Object.hasOwn(phase.known, k))
            const answers = {}
            for (const [name, [read, rule, same = isDeepStrictEqual]] of Object.entries(observations)) {
                const v = specified(phase.rows, read, rule, same, settled)
                if (given.has(name) && !legal(v, true, given.get(name), same)) {
                    throw Error('retracted ' + name + ' at ' + phase.name + ': ' + JSON.stringify(diagnostic(v)))
                }
                if (v.timing === REQUIRED) given.set(name, v.value)
                if (settled && !given.has(name)) throw Error('unsettled ' + name + ' after quiescence')
                answers[name] = v
            }
            yield { ...phase, answers, schedule, selected, settled }
        }
    }
}
export { agrees, isDeepStrictEqual }
