import { Sequence } from './data.mjs'

// Failure evidence belongs to a use. A visible diagnostic is an observation of
// the use, not its type, authority, original contributions or producer.
export const ANY = 0, NUMBER = 1, STRING = 2, BOOLEAN = 3, ARRAY = 4, OTHER = 5

export class Leaf {
    constructor(source, kind, ...cause) {
        this.source = source
        this.kind = kind
        if (cause.length) this.cause = cause[0]
    }
}

export class Compound {
    constructor(errors) {
        this.name = 'CompoundPoisonError'
        this.kind = errors.every(e => e.kind === errors[0].kind) ? errors[0].kind : 'Multiple'
        this.source = errors.every(e => Object.is(e.source,errors[0].source)) ? errors[0].source : undefined
        this.errors = errors
    }
}

// One D32 value in a completed world. Its .error is the untyped diagnostic
// representative. A transformation can change the use while preserving that
// representative. Compare worlds to ask which facts still need a selector.
export class Failure {
    constructor(error, domain = ANY, skip = false, origins = leaves(error)) {
        this.error = error
        this.domain = domain
        this.skip = skip
        this.origins = origins
    }
}

export const failed = x => x instanceof Failure
export const bad = (source, kind = 'OperationInputFailed', ...cause) => new Failure(new Leaf(source, kind, ...cause))
export const leaves = e => e instanceof Compound ? e.errors : [e]
export const sources = use => failed(use) ? leaves(use.error).map(e => e.source).sort() : []
export const sameOrigin = (a, b) => a.length === b.length && a.every(x => b.includes(x))
export function agrees(a, b) {
    return Object.is(a, b) || (failed(a) && failed(b) && a.domain === b.domain &&
        a.skip === b.skip && a.error === b.error && sameOrigin(a.origins, b.origins))
}

export function sameLeaf(a, b) {
    return a === b || (Object.hasOwn(a,'cause') && Object.hasOwn(b,'cause') &&
        (a.cause === b.cause || Object.is(a.cause,b.cause)) && a.kind === b.kind && Object.is(a.source,b.source))
}

export function typeOf(value) {
    if (failed(value)) return value.domain
    if (value instanceof Sequence) return ARRAY
    switch (typeof value) {
    case 'number': return NUMBER
    case 'string': return STRING
    case 'boolean': return BOOLEAN
    default: return OTHER
    }
}

export function scalar(value) {
    return [NUMBER, STRING, BOOLEAN].includes(typeOf(value))
}

export function disjoint(a, b) {
    const x = typeOf(a), y = typeOf(b)
    return x !== ANY && y !== ANY && x !== y
}

export function asUse(failure, domain, skip = failure.skip) {
    return new Failure(failure.error, domain, skip, failure.origins)
}

// Permission and origins are folded before the independent reporting rule.
// Reuse of a complete diagnostic says nothing about the resulting use.
function reduceFailures(inputs, domain, allowSkip, producer, output) {
    const uses = inputs.filter(failed)
    if (!uses.length) return null
    const skip = allowSkip && uses.every(use => use.skip)
    if (uses.length === 1) return asUse(uses[0], domain, skip)
    const origins = new Set(), distinct = []
    for (const use of uses) {
        for (const e of use.origins) origins.add(e)
        for (const e of leaves(use.error)) {
            if (!distinct.some(d => sameLeaf(d, e))) distinct.push(e)
        }
    }
    const complete = uses.find(u => leaves(u.error).length === distinct.length)
    const error = distinct.length === 1 ? distinct[0] :
        complete?.error ?? producer?.compound(distinct,output) ?? new Compound(distinct)
    return new Failure(error, domain, skip, [...origins])
}

export const combine = (inputs, domain = ANY, producer) => reduceFailures(inputs,domain,true,producer)
export const report = (inputs, producer, output) => reduceFailures(inputs,ANY,false,producer,output)

// Each replay of one issue has its own actions and the same diagnostic
// producers. A different issue gets a different Site, even at the same source.
export class Site {
    constructor(source, replay) {
        this.source = source
        this.checks = replay?.checks ?? new Map()
        this.compounds = replay?.compounds ?? new Map()
        this.actions = []
    }
    replay() {
        return new Site(this.source, this)
    }
    compound(errors, output) {
        // A fresh combination belongs to one result or written occurrence.
        // Keep separate outputs distinct, even with identical contributors.
        const prior = this.compounds.get(output)
        const known = prior?.find(c => sameOrigin(c.errors,errors))
        if (known) return known
        const result = new Compound(errors)
        if (prior) prior.push(result)
        else this.compounds.set(output,[result])
        return result
    }
    failure(kind, reason = kind) {
        if (!this.checks.has(reason)) {
            const value = bad(this.source, kind)
            if (reason.startsWith('bounds:')) {
                value.error.address = reason.slice(7)
                value.error.advice = 'Use resize!, growTo! or push!'
            }
            if (reason === 'read-only length') value.error.advice = 'Array length is read-only. Use a.resize!(n)'
            this.checks.set(reason, value)
        }
        return this.checks.get(reason)
    }
}

// This models the compiler's three trusted scalar filters. An object (including
// a native Error) is never converted with user hooks. Custom filters lack these
// guarantees. Default syntax is checked separately from evaluation.
const contracts = {
    int: [NUMBER, Number.isSafeInteger],
    number: [NUMBER, v => typeof v === 'number'],
    string: [STRING, v => typeof v === 'string']
}
export function checkDefault(name, args) {
    return args.length === 0 || (args.length === 1 && args[0].literal === true &&
        contracts[name][1](args[0].value))
}

export function filter(name, value, ...fallback) {
    if (!checkDefault(name, fallback.map(v => ({ literal: true, value: v })))) {
        throw new TypeError('Invalid literal default')
    }
    const [domain, accepts] = contracts[name]
    if (accepts(value)) return value
    if (name === 'number') {
        if (typeof value === 'boolean') return Number(value)
        if (typeof value === 'string' && value.trim() && !Number.isNaN(Number(value))) return Number(value)
    }
    if (name === 'string' && ['number', 'bigint', 'boolean'].includes(typeof value)) return String(value)
    if (fallback.length) return fallback[0]
    return asUse(failed(value) ? value : bad(name, 'ScalarConversionFailed'), domain, true)
}

export function extract(value, site = new Site('expression')) {
    if (failed(value)) return value
    if (value instanceof Sequence && value.status) return value.status
    if (['bigint','string','number','boolean'].includes(typeof value)) return value
    return site.failure('InvalidExpressionValue')
}

// Enumerate only the issued use. Derive a domain, disposition and actual
// representative independently, before any reduction to reported leaves.
export function facts(values, producerCanFail = false) {
    const types = [...new Set(values.map(typeOf))]
    const failures = values.filter(failed)
    const certain = failures.length === values.length
    const first = values[0]
    return {
        domains:types, scalar:values.every(scalar),
        guaranteed:!producerCanFail && !failures.length,
        expected:!producerCanFail && failures.every(f => f.skip),
        certain,
        permission:certain && failures.every(f => f.skip === first.skip) ? first.skip : undefined,
        representative:certain && failures.every(f => f.error === first.error) ? first.error : undefined,
        common:values.every(v => agrees(v, first))
    }
}

// Only the arithmetic and text operator fragment from the finite grammar.
export function operator(language, op, x, y, site = new Site(op)) {
    const a = typeOf(x), b = typeOf(y)
    const text = op === '~' || (op === '+' && (a === STRING || b === STRING) &&
        (language === 'template' || a === b))
    const domain = text ? STRING : a === NUMBER && b === NUMBER ? NUMBER : ANY
    if (failed(x) || failed(y)) return combine([x, y], domain, site)
    if (text) return String(x) + String(y)
    if (domain === ANY) return site.failure('IncompatibleOperands')
    const result = op === '+' ? x + y : op === '-' ? x - y : x * y
    return Number.isNaN(result) ? asUse(site.failure('NaNResult'), NUMBER) : result
}
