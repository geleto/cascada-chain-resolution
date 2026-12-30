// Balanced indexed spans. Only the immutable placement identity and the
// stable structural fields enter the tree. Settlement belongs to the version.
// A caller checks produced width *before* handing an output to storage.
export function span(length, placement) {
    return { length, placement, height: 1,
        marked: placement?.structural ? length : 0,
        present: placement?.present ? length : 0 }
}

const empty = span(0)

function branch(left, right) {
    if (!left.left && !right.left && left.placement === right.placement)
        return span(left.length + right.length, left.placement)
    return { left, right, length: left.length + right.length,
        height: 1 + Math.max(left.height, right.height), reversed: false,
        marked: left.marked + right.marked, present: left.present + right.present }
}

export function reverse(node) {
    if (!node.left) return node
    return { left: node.right, right: node.left, length: node.length, height: node.height,
        reversed: !node.reversed, marked: node.marked, present: node.present }
}

const first = node => node.reversed ? reverse(node.left) : node.left
const last = node => node.reversed ? reverse(node.right) : node.right

function balanced(a, b) {
    if (a.height > b.height + 1) {
        const l = first(a), r = last(a)
        if (r.height > l.height) return branch(branch(l, first(r)), branch(last(r), b))
        return branch(l, branch(r, b))
    }
    if (b.height > a.height + 1) {
        const l = first(b), r = last(b)
        if (l.height > r.height) return branch(branch(a, first(l)), branch(last(l), r))
        return branch(branch(a, l), r)
    }
    return branch(a, b)
}

export function join(a, b) {
    if (!a.length || !b.length) return a.length ? a : b
    if (a.height > b.height + 1) return balanced(first(a), join(last(a), b))
    if (b.height > a.height + 1) return balanced(join(a, first(b)), last(b))
    return branch(a, b)
}

export class Builder {
    parts = []
    append(node) {
        if (!node.length) return
        const p = this.parts
        while (p.length && p[p.length - 1].height <= node.height) node = join(p.pop(), node)
        p.push(node)
    }
    finish() {
        const p = this.parts
        let value = empty
        while (p.length) value = join(p.pop(), value)
        return value
    }
}

// Only balanced spans reach storage. The depth of a cut is bounded by
// the indexed width, including after any number of structural appends.
export function restrict(node, start, end) {
    if (start===0 && end===node.length) return node
    if (start>=end) return empty
    if (!node.left) return span(end-start,node.placement)
    const mid=node.left.length
    if (end<=mid) return restrict(first(node),start,end)
    if (start>=mid) return restrict(last(node),start-mid,end-mid)
    return join(restrict(first(node),start,mid),restrict(last(node),0,end-mid))
}

export function at(node, index, rear = false) {
    while (node.left) {
        const a=rear ? node.right : node.left, b=rear ? node.left : node.right
        rear=rear!==node.reversed
        if (index<a.length) node=a
        else { index-=a.length; node=b }
    }
    return node.placement
}

// Distance to the next possible change of supplier in this orientation.
export function remaining(node,index,rear=false) {
    while (node.left && index<node.length) {
        const a=rear ? node.right : node.left, b=rear ? node.left : node.right
        rear=rear!==node.reversed
        if (index<a.length) node=a
        else {index-=a.length;node=b}
    }
    return index>=node.length ? Infinity : node.length-index
}

// The prefix terminal is a rank, including on a repeated DAG. A distant
// interruption costs one descent, not a walk of all the healthy leaves.
export function firstMarked(node,rear=false) {
    if (!node?.marked) return Infinity
    let offset=0
    while (node.left) {
        const a=rear ? node.right : node.left, b=rear ? node.left : node.right
        rear=rear!==node.reversed
        if (a.marked) node=a
        else {offset+=a.length;node=b}
    }
    return offset
}

// Count and locate present placements without visiting intervening holes.
// Both operations respect reversal and include each expansion separately.
export function occupied(node, end) {
    let count = 0, rear = false
    while (end > 0 && node.present) {
        if (end >= node.length) return count + node.present
        if (!node.left) return count + end
        const a = rear ? node.right : node.left, b = rear ? node.left : node.right
        rear = rear !== node.reversed
        if (end <= a.length) node = a
        else {
            count += a.present
            end -= a.length
            node = b
        }
    }
    return count
}

export function presentAt(node, index) {
    let offset = 0, rear = false
    if (index >= node.present) return
    while (node.left) {
        const a = rear ? node.right : node.left, b = rear ? node.left : node.right
        rear = rear !== node.reversed
        if (index < a.present) node = a
        else {
            offset += a.length
            index -= a.present
            node = b
        }
    }
    return {offset:offset+index, placement:node.placement}
}

export function visitRuns(node,take,offset=0,rear=false) {
    if (!node.length) return true
    if (!node.left) return take(node.placement,node.length,offset)!==false
    const a=rear ? node.right : node.left, b=rear ? node.left : node.right
    const back=rear!==node.reversed
    return visitRuns(a,take,offset,back) && visitRuns(b,take,offset+a.length,back)
}

// Only for pure, position-independent measures. A provider can reuse
// subranges at a fixed binding and measure. Each use of a summary still
// contributes at its own position, including on a repeated DAG.

export function fold(node, measure, forward = new Map(), backward = new Map()) {
    function read(part, rear) {
        const memo=rear ? backward : forward
        if (memo.has(part)) return memo.get(part)
        let result
        if (!part.length) result=measure.empty
        else if (part.left) {
            const back=rear!==part.reversed
            result=measure.combine(read(rear ? part.right : part.left,back),
                read(rear ? part.left : part.right,back))
        } else result = measure.run(part.placement, part.length)
        memo.set(part,result)
        return result
    }
    return read(node,false)
}

export function opaque(node) {
    return {
        length: node.length,
        visitRuns: take => visitRuns(node, take),
        fold: measure => fold(node, measure)
    }
}
