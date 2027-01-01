// D10. Immutable source sets within one duty. The provider supplies
// execution-local ordinals for captured origins (including pending ranges).
// Equal diagnostic leaves need not be the same origin. No host comparisons.
export function contribution(id, source) {
    return { id, source, bit: 0, size: 1 }
}

// Highest differing digit in two nonnegative safe integers. Compressed
// radix paths have bounded depth, including arbitrarily deep union histories.
function split(a, b) {
    const high = Math.floor(a / 2 ** 32) ^ Math.floor(b / 2 ** 32)
    return high ? 2 ** (63 - Math.clz32(high)) : a !== b ? 2 ** (31 - Math.clz32(a ^ b)) : 0
}

function branch(bit, left, right) {
    if (left.ids && right.ids && left.size + right.size === 2 * bit)
        return { id:left.id, bit, size:2 * bit, ids:true }
    return { id: left.id, bit, left, right, size: left.size + right.size }
}

// D5 still compares original membership when D10 has discarded equivalent
// diagnostics. Keep only ordinals for that comparison, folding a full
// radix interval into one node. No diagnostic can be collected from it.
export function identities(group) {
    if (!group || group.ids) return group
    const { id, bit, size }=group
    if (!bit || size===2*bit) return { id, bit, size, ids:true }
    return branch(bit,identities(group.left),identities(group.right))
}

function covers(cache, a, b) {
    return a.size >= b.size && cache.get(a)?.has(b)
}

function remember(cache, result, input) {
    if (result === input || !input.bit) return
    let group = cache.get(result)
    if (!group) cache.set(result, group = new WeakSet())
    group.add(input)
}

// A conditional occurrence can occupy a gap before its own diagnostic
// exists. Keep the watch on that occurrence, so a projection excluding
// it also drops the wait. Watch keys never enter the radix set.
const OPEN = -2
export function unresolved(known, blockers) {
    if (!blockers) return known
    if (known?.bit===OPEN) return {bit:OPEN,known:known.known,blockers:block(known.blockers,blockers)}
    return {bit:OPEN,known,blockers}
}
const confirmed = group => group?.bit===OPEN ? group.known : group

export function union(a, b, cache) {
    if (!a || a === b) return b
    if (!b) return a
    if (a.bit===OPEN || b.bit===OPEN)
        return unresolved(union(confirmed(a),confirmed(b),cache),block(a.blockers,b.blockers))
    if (cache) {
        if (covers(cache, a, b)) return a
        if (covers(cache, b, a)) return b
    }
    const bit = split(a.id, b.id)
    if (bit > Math.max(a.bit, b.bit))
        return a.id < b.id ? branch(bit, a, b) : branch(bit, b, a)
    if (b.bit > a.bit) return union(b, a, cache)
    if (!a.left) return a
    if (a.bit===b.bit && !b.left) return b
    let left = a.left, right = a.right
    if (a.bit === b.bit) {
        left = union(left, b.left, cache)
        right = union(right, b.right, cache)
    } else if (bit === a.bit) right = union(right, b, cache)
    else left = union(left, b, cache)
    const result = left === a.left && right === a.right ? a :
        left === b.left && right === b.right ? b : branch(a.bit, left, right)
    if (cache) {
        remember(cache, result, a)
        remember(cache, result, b)
    }
    return result
}

export function common(a, b) {
    if (a === b) return a
    if (!a || !b) return
    if (a.bit===OPEN || b.bit===OPEN) return common(confirmed(a),confirmed(b))
    const bit = split(a.id, b.id)
    if (bit > Math.max(a.bit, b.bit)) return
    if (b.bit > a.bit) return common(b, a)
    if (!a.left) return b
    if (a.bit===b.bit && !b.left) return a
    if (a.bit > b.bit) return common(bit === a.bit ? a.right : a.left, b)
    const left = common(a.left, b.left), right = common(a.right, b.right)
    if (!left || !right) return left || right
    if (left === a.left && right === a.right) return a
    if (left === b.left && right === b.right) return b
    return branch(a.bit, left, right)
}

// A watch needs enumeration, never membership, intersection or a count.
// Adding one input to a set is bounded. Merging two independently built
// prefixes at each join of a choice graph can instead revisit the entire
// history. Keep both edges and read shared subgraphs once at attachment.
const PENDING = -1
export function block(a,b) {
    if (!a || a===b) return b
    if (!b) return a
    if (a.bit!==PENDING && b.bit!==PENDING && (!a.bit || !b.bit)) return union(a,b)
    return {bit:PENDING,left:a,right:b}
}

// Read a shared group once per collection, even across non-nested uses.
// The frontier belongs to the consumer and can be dropped on early exit.
export function visitEvidence(group, take, seen) {
    group=confirmed(group)
    if (!group) return true
    if (group.bit===PENDING) seen ??= new Set()
    const todo = [group]
    while (todo.length) {
        const next = todo.pop()
        if (seen) {
            if (seen.has(next)) continue
            seen.add(next)
        }
        if (next.bit) todo.push(next.right, next.left)
        else if (take(next.source, next.id) === false) return false
    }
    return true
}

// A decision supplies only facts already proved about this role. The same
// reference can later be narrowed by a blocker without replaying a cut.
// The final diagnostic and its deduplication still belong to the kernel.
export function evidence(certain, possible = certain, blockers) {
    if (certain?.bit===OPEN || possible?.bit===OPEN) {
        blockers=block(blockers,block(certain?.blockers,possible?.blockers))
        certain=confirmed(certain)
        possible=confirmed(possible)
    }
    return { certain, possible, blockers }
}

export function combine(a, b) {
    if (!a || !b) return a || b
    const certain = union(a.certain, b.certain)
    const possible = a.certain === a.possible && b.certain === b.possible ?
        certain : union(a.possible, b.possible)
    return evidence(certain, possible, block(a.blockers, b.blockers))
}

export function alternative(a, b, choice) {
    if (a === b) return a
    const certain = common(a?.certain, b?.certain)
    const possible = union(a?.possible, b?.possible)
    if (certain?.size === possible?.size && !a?.blockers && !b?.blockers)
        return evidence(certain)
    return evidence(certain, possible, block(choice, block(a?.blockers, b?.blockers)))
}
