// The selection experiment's own-index test and distinct hole/outside atoms
// are retained here. Each world has a *complete* occupant per logical slot.
import { NUMBER, STRING, Failure, Site, asUse, bad, combine, failed, report } from './uses.mjs'
import { firstGroups } from './tokens.mjs'

export const M = 0xffffffff
export const outside = Symbol('outside')
export const hole = Symbol('hole')
export const views = ['ordered', 'prefix', 'complete']

// Handwritten inputs can also contain ordinary host data. Only enumerable
// data placements participate, regardless of the native object’s methods.
export function placementAt(value,key) {
    const d = Object.getOwnPropertyDescriptor(value,key)
    if (d?.enumerable && Object.hasOwn(d,'value')) return d
}

export function entries(value) {
    const out = []
    for (const k of Object.keys(value)) {
        if (Array.isArray(value) && !(Number.isInteger(+k) && +k>=0 && +k<M && String(+k)===k)) continue
        const d = placementAt(value,k)
        if (d) out.push([k,d.value])
    }
    return out
}

export function nativeSlot(a, back, rank) {
    if (rank < 0 || rank >= a.length) return outside
    const index = back ? a.length - rank - 1 : rank
    const d = placementAt(a,index)
    return d ? d.value : hole
}

export function cell(value, source, tag = source, flag = null, loss = null) {
    return { data: value === hole ? undefined : value, present: value !== hole, source, tag, flag, loss }
}
export const visible = c => c?.flag ?? (c?.data instanceof Sequence && c.data.status || c?.data)
export const occupied = c => c.present || Boolean(c.flag)
export const dense = c => c.present ? c : { ...c, present: true }
export const marker = (loss, source, data = loss) => cell(data, source, source, null, loss)

export class Sequence {
    constructor(cells, { tokens = [], rejects = [], policy = 'ordered', status = null, step = 0,
        baseline = null } = {}) {
        this.cells = cells
        this.tokens = tokens
        this.rejects = rejects
        this.policy = policy
        this.status = status
        if (status) this.baseline = baseline
        this.step = step
    }
    get length() { return this.cells.length }
}

// The explicit grammar has ordinary records, native data Arrays, cycles and
// aliases. A supplied managed reference is a handoff, never a new import.
export function literal(input, name = 'a', seen = new Map()) {
    if (!Array.isArray(input)) return input
    if (seen.has(input)) return seen.get(input)
    const a = new Sequence([])
    seen.set(input, a)
    for (let i = 0; i < input.length; i++) {
        const label = name + '.' + i
        a.cells.push(cell(literal(nativeSlot(input, false, i), label, seen), label))
    }
    return a
}

export function version(a, patch = {}) {
    return new Sequence(patch.cells || a.cells, { ...a, ...patch, step: a.step + 1 })
}
export function copy(a, cells, tokens = [], rejects = []) {
    return new Sequence(cells, { policy: a.policy, tokens, rejects, step: a.step + 1 })
}
export function view(a, policy) {
    if (failed(a)) return a
    if (!(a instanceof Sequence)) return bad(policy, 'InvalidArrayOperation')
    return a.status || (a.policy === policy ? a : version(a, { policy }))
}

export function read(a, index, limit = M) {
    if (failed(a)) return a
    if (a.status) return a.status
    return index >= 0 && index < limit ? visible(a.cells[index]) : undefined
}

export function dataArray(a) {
    const out = Array(a.length)
    for (let i = 0; i < a.length; i++) if (a.cells[i].present) out[i] = visible(a.cells[i])
    return out
}

export class Inspection {
    constructor(cause) { this.cause = cause }
}
export class Masked {
    constructor(data, flag, present = true) {
        this.data = data
        this.flag = flag
        this.present = present
    }
}

// Member collection ends only the inaccessible branch. A query's own failure
// instead replaces the collection. Inspect only the requested omitted range.
export function members(value, source = 'query', seen = new Set(), inspection) {
    if (inspection?.failure) return []
    if (failed(value)) return [value]
    if (value instanceof Masked) return [value.flag]
    if (value === null || typeof value !== 'object' || seen.has(value)) return []
    seen.add(value)
    if (value instanceof Inspection) {
        const failure = bad(source, 'QueryReflectionFailed', value.cause)
        if (inspection) inspection.failure = failure
        return [failure]
    }
    const visit = v => members(v, source, seen, inspection)
    if (!(value instanceof Sequence)) return entries(value).flatMap(([,v]) => visit(v))
    if (value.status) return [value.status]
    return [...value.rejects, ...value.tokens.flatMap(t => t.causes),
        ...value.cells.flatMap(c => [c.loss, ...visit(visible(c))].filter(Boolean))]
}

// Internal reports can still owe distinct original contributions. The
// diagnostic returned by collection has just the retained leaves of its own.
function collected(uses, site) {
    const result = report(uses,site)
    return result && new Failure(result.error)
}

export function query(value, source = 'query', site) {
    const inspection = {}
    const uses = members(value, source, new Set(), inspection)
    return inspection.failure || collected(uses,site)
}

export function nativeExport(value, {site} = {}) {
    return collected(members(value, 'export'),site) || detached(value,new Map())
}

function detached(value, seen) {
    if (seen.has(value)) return seen.get(value)
    if (!value || typeof value !== 'object' || value instanceof Error) return value
    const out = value instanceof Sequence || Array.isArray(value) ? Array(value.length) : {}
    seen.set(value, out)
    if (value instanceof Sequence) {
        for (const [i, c] of value.cells.entries()) if (c.present) out[i] = detached(c.data, seen)
    } else {
        for (const [k, child] of entries(value)) {
            Object.defineProperty(out, k, { value:detached(child, seen), enumerable:true, writable:true, configurable:true })
        }
    }
    return out
}

// Host actions are observable. The pure boundary records whether a call
// would run and the detached inputs it could receive.
export function hostCall(...inputs) {
    return prepareHost(undefined, inputs)
}

export function prepareHost(managed, inputs) {
    // Independent copy domains, one complete failure frontier. An external
    // receiver is opaque and does not participate in either export.
    const receiver = nativeExport(managed)
    const args = nativeExport(literal(inputs))
    const result = report([receiver, args])
    if (result) return { actions: [], result }
    const action = { call: 'host', args }
    if (managed !== undefined) action.receiver = receiver
    return { actions: [action] }
}

// Ordinary recovery charges D9 independently of the D33 structural duty.
// Passing structural=true loses membership. A fixed failure can retain loss
// evidence belonging to a candidate but adds none merely for a bad control.
export function damage(controls, candidates, source, structural, site) {
    const prior = candidates.filter(Boolean)
    const loss = report([...structural ? controls : [], ...prior.map(c => c.loss)],site,source+'.loss')
    const data = report([...controls, ...prior.flatMap(c => {
        // D9 destroys both a placement status and the value it masks.
        // Inspect only that underlying value, keeping deeper masks intact.
        const status = c.data instanceof Sequence && c.data.status
        return [c.flag, c.loss, status, ...members(status ? c.data.baseline : c.data, site.source)]
    })],site,source)
    return cell(data, source, source, null, loss)
}

// Count issued actions, including no-ops, when matching occurrences
// across worlds. A report stored by repair has its own write ordinal.
export function issuedLabels(a, source, ordinal = a.step + 1) {
    return (role, i = 0) => source + '#' + ordinal + ':' + role + '.' + i
}

export function repair(a, limit = M, { source = 'repair', ordinal, site } = {}) {
    if (!(a instanceof Sequence)) return a
    // Own status belongs to the placement. Repairing only that status
    // separates its parent, preserving the underlying Array's identity.
    const label = issuedLabels(a, source, ordinal)
    if (a.status) a = a.baseline
    let cells = a.cells, tokens = a.tokens
    // Re-scan the remaining explicit list after each materialization.
    while (tokens.length && cells.length < limit) {
        const first = firstGroups(tokens)[0]
        const tag = label('store', cells.length - a.length)
        const item = cell(report(first.causes,site,tag),tag)
        cells = cells.toSpliced(first.gap, 0, item)
        tokens = tokens.filter(t => !first.ids.includes(t.id))
            .map(t => t.gap < first.gap ? t : { ...t, gap: t.gap + 1 })
    }
    return cells === a.cells && !a.rejects.length ? a
        : version(a, { cells, tokens, rejects: [], status: null })
}

export function textOf(v, site, active = new Set()) {
    if (failed(v)) return v
    if (v instanceof Sequence) return join(v, undefined, site, active)
    if (typeof v === 'symbol' || (v && typeof v === 'object' && Object.getPrototypeOf(v) === null)) {
        return site.failure('ScalarConversionFailed', 'text:' + typeof v)
    }
    if (v && (typeof v === 'object' || typeof v === 'function')) return '[object Object]'
    return String(v)
}

export function join(a, sep, site = new Site('join'), active = new Set()) {
    if (a.status) return a.status
    if (active.has(a)) return ''
    const separator = a.length > 1 && sep !== undefined ? textOf(sep, site, active) : ','
    if (failed(separator)) return asUse(separator, STRING)
    active.add(a)
    const parts = a.cells.map(c => visible(c) == null ? '' : textOf(visible(c), site, active))
    active.delete(a)
    const gaps = report(a.tokens.flatMap(t => t.causes),site)
    return combine([...parts, gaps], STRING, site) || parts.join(separator)
}

export function numeric(value, site) {
    if (failed(value)) return value
    if (typeof value === 'symbol' || typeof value === 'bigint') {
        return site.failure('ScalarConversionFailed', 'numeric:' + typeof value)
    }
    const primitive = value && ['object', 'function'].includes(typeof value) ? textOf(value, site) : value
    return failed(primitive) ? asUse(primitive, NUMBER) : Number(primitive)
}

// ErrorBound observes positions independently of member multiplicity. A flag
// masks the occupant. The extra structural and rejection terms are Boolean.
export function errorCount(a, cap, point) {
    if (failed(a) || a.status) return cap
    if (point !== undefined) return Math.min(cap, Number(Boolean(query(read(a, point)))))
    let count = Number(a.tokens.length > 0) + Number(a.rejects.length > 0)
    for (const c of a.cells) count += Number(Boolean(c.loss || query(visible(c))))
    return Math.min(cap, count)
}

// Evaluate the actual selected output first, so that a slice or a removed
// batch consumes only its own rejections, cells and projected gaps.
export function errorBound(rows, cap, select = x => x, point) {
    const counts = rows.map(r => errorCount(select(r.result), cap, point))
    return [Math.min(...counts), Math.max(...counts)]
}
