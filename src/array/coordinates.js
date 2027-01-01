// Controls here are already converted. Gap direction observes *strict*
// overruns, even when no cell exists. -0 is a front coordinate.
export const LIMIT = 2 ** 32 - 1

// A producer still needs the raw upper bound to prove overflow. A
// successful Array observation can never depend on that excess.
export const successfulUpper = hi => Math.min(hi, LIMIT)

export function position(n, index) {
    return index < 0 ? n + index : index
}

export function boundary(n, value) {
    return value < 0 ? Math.max(n + value, 0) : Math.min(value, n)
}

function after(n, value) {
    return value < 0 ? value >= -n : value > n
}

export function selection(n, start = 0, end = Infinity) {
    const i = boundary(n, start), j = boundary(n, end)
    return { i, j: Math.max(i, j), first: i + after(n, start), last: j - !after(n, end) }
}

export function counted(n, start, count) {
    const i = boundary(n, start), right = after(n, start)
    const d = Math.max(0, count), room = n - i
    const j = i + Math.min(d, room)
    return { i, j, first: i + right, last: j - !(right || d > room) }
}

// Normalize the source before clipping it to the destination. Both the
// forward and backward transfer use the same displacement, even on overlap.
export function coupled(n, target, cut) {
    const to = boundary(n, target)
    return { from: cut.i, to, length: Math.min(cut.j - cut.i, n - to) }
}

// A cumulative shift is exact on a whole block if each prefix has
// already paid for its front drop. Keep the maximum pre-drop extent too.
// An overflow *inside* the block is observable even after restriction.
export function translations(a, b) {
    return {
        drop: a.drop + b.drop,
        lo: a.lo + b.lo,
        hi: a.hi + b.hi,
        need: Math.max(a.need, b.need - a.lo),
        peakLo: Math.max(a.peakLo, a.lo + b.peakLo),
        peakHi: Math.max(a.peakHi, a.hi + b.peakHi)
    }
}

export function translation(lo, hi, drop = 0) {
    return { drop, lo: lo - drop, hi: hi - drop, need: Math.max(0, drop - lo), peakLo: lo, peakHi: hi }
}
