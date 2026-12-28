// D26 small-world representation. One token per occupied gap per occurrence.
// A token's causes travel together at this location, not at every other image.
// The cells can be anything, including distinct labels for two equal payloads.
export const front = { i: 0, after: false }
export const end = n => ({ i: n, after: true })

export function integer(x) {
    return Math.trunc(Number(x)) || 0
}

export function anchor(n, raw) {
    const k = integer(raw)
    if (k < -n) return front
    if (k > n) return end(n)
    if (k < 0) return { i: n + k, after: true }
    return { i: k, after: false }
}

export function cuts(n, name, args) {
    // All conversions have already succeeded in this world. Retain omission.
    if (name === 'lastIndexOf' || name === 'lastOffsetOf') {
        if (!args.length || name === 'lastOffsetOf') return [front, end(n)]
        const b = integer(args[0])
        // An inclusive scan ends after cell b, even if the request precedes cell 0.
        const last = b < 0 ? n + b : b
        return [front, last >= n ? end(n) : { i: last + 1, after: b < 0 }]
    }
    const a = anchor(n, args[0])
    if (name === 'slice') {
        return [a, args[1] === undefined ? end(n) : anchor(n, args[1])]
    }
    if (name === 'includes' || name === 'indexOf') return [a, end(n)]
    if (name !== 'sliceCount' && args.length === 1) return [a, end(n)]
    const requested = Math.max(0, integer(args[1]))
    const b = requested > n - a.i ? end(n) : { i: a.i + requested, after: a.after }
    return [a, b]
}

export function places(tokens) {
    return tokens.toSorted((a, b) => a.gap - b.gap)
}

export function occurrence(id, cause, ...gaps) {
    return gaps.map(gap => ({ id, gap, causes: [cause] }))
}

export function walk(cells, tokens, visitCell, visitGap) {
    const ordered = places(tokens)
    let next = 0
    for (let i = 0; i <= cells.length; i++) {
        while (next < ordered.length && ordered[next].gap === i) visitGap(ordered[next++], i)
        if (i < cells.length) visitCell(cells[i], i)
    }
    if (next !== ordered.length) throw Error('token outside explicit list')
}

function precedes(t, cut) {
    return t.gap === cut.i ? cut.after : t.gap < cut.i
}

// Split the *old* interleaved list, then concatenate the complement and insert.
// Recording emitted widths also works for zero cells, reversed and tied cuts.
export function partition(cells, tokens, [left, right], inserted = []) {
    const keep = [], moved = [], outside = [], inside = []
    let insertedYet = false
    function insert() {
        if (insertedYet) return
        keep.push(...inserted)
        insertedYet = true
    }
    walk(cells, tokens, (c, i) => {
        if (i < left.i) keep.push(c)
        else {
            insert()
            if (i < right.i) moved.push(c)
            else keep.push(c)
        }
    }, t => {
        if (precedes(t, left)) outside.push({ ...t, gap: keep.length })
        else {
            insert()
            if (precedes(t, right)) inside.push({ ...t, gap: moved.length })
            else outside.push({ ...t, gap: keep.length })
        }
    })
    insert()
    return { keep, moved, outside, inside }
}

// A scalar removal or directional trim walks past *all* old tokens.
// For compression replace the run by one cell. Interior tokens touch both edges.
export function contract(cells, tokens, first, limit, marker) {
    const keep = [], outside = []
    walk(cells, tokens, (c, i) => {
        if (i < first || i >= limit) keep.push(c)
        else if (i === first && marker) keep.push(marker)
    }, (t, i) => {
        if (marker && i > first && i < limit) outside.push({ ...t, gap: keep.length - 1 })
        outside.push({ ...t, gap: keep.length })
    })
    return { keep, outside: union(outside) }
}

// Each output gap names the uses that can survive there. A split remains one
// occurrence. Local diagnostics can differ between fragments of that occurrence.
export function union(tokens) {
    const byId = new Map(), result = []
    for (const t of tokens) {
        if (!byId.has(t.id)) byId.set(t.id, new Map())
        const byGap = byId.get(t.id)
        if (!byGap.has(t.gap)) {
            const copy = { ...t, causes: [] }
            byGap.set(t.gap, copy)
            result.push(copy)
        }
        const group = byGap.get(t.gap)
        for (const cause of t.causes) if (!group.causes.includes(cause)) group.causes.push(cause)
    }
    return places(result)
}

export function redistribute(tokens, n) {
    return union(tokens.flatMap(t => Array.from({ length: n + 1 }, (_, gap) => ({ ...t, gap }))))
}

export function resizeTokens(tokens, length) {
    return tokens.filter(t => t.gap < length)
}

export function firstGroups(tokens) {
    const heads = new Map()
    const seen = new Map()
    for (const t of places(tokens)) {
        if (!seen.has(t.id)) {
            if (!heads.has(t.gap)) heads.set(t.gap, { gap: t.gap, ids: [], causes: [] })
            const group = heads.get(t.gap)
            seen.set(t.id, group)
            group.ids.push(t.id)
        }
        // Later local causes are owed by this first appearance.
        seen.get(t.id).causes.push(...t.causes)
    }
    return [...heads.values()]
}
