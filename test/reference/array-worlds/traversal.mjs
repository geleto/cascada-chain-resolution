import { NUMBER, asUse, failed, report } from './uses.mjs'
import { members, visible } from './data.mjs'

function positions(length, index) {
    if (index === undefined) return { length, index0: undefined, index: undefined,
        first: undefined, last: undefined, revindex: undefined, revindex0: undefined }
    return { length, index0: index, index: index + 1, first: index === 0, last: index === length - 1,
        revindex: length - index, revindex0: length - index - 1 }
}

export function lossEvidence(a, {site} = {}) {
    return report([...a.cells.map(c => c.loss), ...a.tokens.flatMap(t => t.causes)],site)
}

function firstGap(a) {
    return a.tokens.reduce((first,t)=>Math.min(first,t.gap),Infinity)
}

export function loopLength(a, options) {
    if (failed(a) || a.status) return a.status || a
    if (a.policy === 'complete') {
        const loss = lossEvidence(a,options)
        if (loss) return asUse(loss, NUMBER)
    }
    if (a.policy === 'prefix') {
        const marker = a.cells.findIndex(c => c.loss)
        const first = Math.min(marker < 0 ? Infinity : marker,firstGap(a))
        if (first < Infinity) return first + 1
    }
    return a.length + Number(!!(a.tokens.length || a.rejects.length))
}

function indexed(c, index, length) {
    return { cell: c, tag: c.tag, get value() { return visible(c) },
        source: { ...positions(length, index), present: c.present, errorPosition: undefined } }
}
function synthetic(length, errorPosition, get) {
    let value
    return { get value() { return value ??= get() },
        source: { ...positions(length), present: undefined, errorPosition } }
}

// Walk once to establish the ordered list. No effect or metadata demand forces
// collection of a prefix terminal's omitted members.
export function traversal(a) {
    const items = []
    const blocked = failed(a) ? a : a.status
    if (blocked) return { items, refused: blocked }
    if (a.policy === 'complete') {
        const refused = lossEvidence(a)
        if (refused) return { items, refused }
    }
    const n = a.length
    if (a.policy === 'prefix') {
        const limit = Math.min(n,firstGap(a))
        let i = 0
        while (i < limit && !a.cells[i].loss) {
            items.push(indexed(a.cells[i], i, n))
            i++
        }
        if (i < n || a.tokens.length || a.rejects.length) {
            items.push(synthetic(n, undefined, () => report([
                ...a.rejects, ...a.tokens.flatMap(t => t.causes),
                ...a.cells.slice(i).flatMap(c => [c.loss, ...members(visible(c), 'prefix')])
            ])))
        }
    } else {
        a.cells.forEach((c, i) => items.push(indexed(c, i, n)))
        if (a.tokens.length || a.rejects.length) {
            const position = a.tokens.length ? firstGap(a) : undefined
            items.push(synthetic(n, position, () => report([
                ...a.tokens.flatMap(t => t.causes), ...a.rejects
            ])))
        }
    }
    items.forEach((item, rank) => {
        item.loop = { ...positions(items.length, rank), structuralError: !item.cell }
    })
    return { items, refused: null }
}

// Application decisions are replayed in logical order after legal scheduling.
// A break at logical rank 0 suppresses the effect of a later item delivered first.
export function effects(sequence, { breakAt, returnAt } = {}) {
    const { items, refused } = sequence
    if (refused) return { bodies: [], otherwise: false, targets: [refused], returned: false }
    const bodies = []
    for (const item of items) {
        bodies.push(item.value)
        if (item.loop.index0 === breakAt || item.loop.index0 === returnAt) break
    }
    return { bodies, otherwise: !items.length, targets: [], returned: returnAt === bodies.length - 1 }
}

// Match moving occurrences by identity. If none of a slot's occupants
// can move, bind the slot instead. Check the full selections for movement,
// even outside credit. Only the original, in-credit items can be offered.
function indexedOffers(selections, lists) {
    const position = new Map()
    for (const items of selections) {
        let slot = 0
        for (const {cell,tag} of items) {
            if (!cell) continue
            if (!position.has(tag)) position.set(tag,slot)
            else if (position.get(tag) !== slot) position.set(tag,undefined)
            slot++
        }
    }
    const indexed = lists.map(list => {
        const available = new Map()
        for (const item of list) if (item.cell) {
            // Slots are numbers and occurrence tags are strings.
            available.set(position.get(item.tag) ?? item.tag,item)
        }
        return available
    })
    const offers = []
    for (const key of indexed[0].keys()) {
        const binding = indexed.map(row => row.get(key))
        if (binding.every(Boolean)) offers.push(binding)
    }
    return offers
}

// Each row is a real completion. Cross out delivered ranks and the certified
// prefix on *each list*. No interval formulas, matching by cause or tie-break.
// The caller supplies the currently live row ids at each request.
export class Cursor {
    constructor(arrays) {
        this.rows = arrays.map((a, id) => ({ id, policy: a.policy, ...traversal(a), used: new Set() }))
        this.closed = false
        this.pending = false
        this.first = 0
        this.end = Infinity
    }
    refine(keep) {
        this.rows = this.rows.filter(row => keep(row.id))
    }
    grant(first, end) {
        this.first = first
        this.end = end
        for (const row of this.rows) {
            for (const item of row.items.slice(0, first)) row.used.add(item)
        }
        return this
    }
    get refused() { return this.rows.every(row => row.refused) }
    // A failed root has no view. A parked request that later selects a
    // healthy prefix must have the same choices as a fresh request.
    get prefix() { return this.rows.every(row => row.policy === 'prefix') }
    get exhausted() {
        return this.rows.every(row => !row.refused && row.items.length === row.used.size)
    }
    offers() {
        if ((this.closed && !this.pending) || this.rows.some(row => row.refused)) return []
        const lists = this.rows.map(row => {
            const available = row.items.filter(o => !row.used.has(o) && o.loop.index0 < this.end)
            return row.policy === 'prefix' ? available.slice(0,1) : available
        })
        if (lists.some(l => !l.length)) return []
        if (this.prefix) {
            const next = lists.map(l => l[0])
            return next.every(i => Boolean(i.cell) === Boolean(next[0].cell) &&
                i.loop.index0 === next[0].loop.index0) ? [next] : []
        }
        let offers = indexedOffers(this.rows.map(row => row.items), lists)
        if (!offers.length && this.rows.some(row => row.used.size)) {
            // Crossing out moving survivors can expose more fixed slots.
            // Reuse the same test without renumbering ranks or widening credit.
            const remaining = this.rows.map(row => row.items.filter(item => !row.used.has(item)))
            offers = indexedOffers(remaining, lists)
        }
        const report = lists.map(l => l.find(o => !o.cell))
        if (report.every(Boolean)) offers.unshift(report)
        return offers
    }
    request(choose = offers => offers[0]) {
        if (this.closed && !this.pending) return { done: true }
        const offers = this.offers()
        if (!offers.length) {
            if (this.refused || this.exhausted) {
                this.pending = false
                return this.refused ? { failures: this.rows.map(r => r.refused) } : { done: true }
            }
            this.pending = true
            return null
        }
        const binding = choose(offers)
        if (!offers.includes(binding)) throw Error('illegal order or credit')
        return this.bind(binding)
    }
    // A branch of the public interpreter already holds an enumerated
    // offer. Its copied cursor shares the same items with fresh used sets.
    bind(binding) {
        this.rows.forEach((row, i) => row.used.add(binding[i]))
        this.pending = false
        return { byWorld: new Map(this.rows.map((row, i) => [row.id, binding[i]])) }
    }
    close() { this.closed = true }
}
