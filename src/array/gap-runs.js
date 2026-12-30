// One history of whole-support additions. Each gap belongs to the suffix
// [birth,end) of that history. A split does not duplicate an addition.
// Never compare births from different histories.
export function run(length, birth) {
    return { length, low: birth, high: birth, height: 1 }
}

// Repeated prefixes can share every interior run. The next expansion
// starts a fresh interval of additions with the same relative births.
export function offset(t, k) {
    if (!k) return t
    if (!t.left) return run(t.length,t.low+k)
    return {...t,low:t.low+k,high:t.high+k,offset:(t.offset ?? 0)+k}
}

function limit(node, end) {
    if (node.high <= end) return node
    if (node.low >= end) return run(node.length, end)
    return { ...node, high: end }
}

export function reflect(t) {
    return t.left ? { ...t, left: t.right, right: t.left, flip: !t.flip, order:-t.order } : t
}

function child(t, right) {
    const node = limit(offset(right ? t.right : t.left,t.offset), t.high)
    return t.flip ? reflect(node) : node
}

function branch(a, b) {
    if (a.low === b.high && b.low === a.high) return run(a.length + b.length, a.low)
    const order = a.high<=b.low && (!a.left || a.order>0) && (!b.left || b.order>0) ? 1 :
        a.low>=b.high && (!a.left || a.order<0) && (!b.left || b.order<0) ? -1 : 0
    return { left: a, right: b, length: a.length + b.length, height: 1 + Math.max(a.height,b.height),
        flip: false, order, low: Math.min(a.low,b.low), high: Math.max(a.high,b.high) }
}

// Balancing has the same height law as indexed spans. Branch construction,
// orientation and lazy restriction have different invariants and costs.
function balance(a,b) {
    if (a.height > b.height + 1) {
        const left = child(a,false), right = child(a,true)
        if (right.height > left.height)
            return branch(branch(left, child(right,false)), branch(child(right,true),b))
        return branch(left,branch(right,b))
    }
    if (b.height > a.height + 1) {
        const left = child(b,false), right = child(b,true)
        if (left.height > right.height)
            return branch(branch(a,child(left,false)),branch(child(left,true),right))
        return branch(branch(a,left),right)
    }
    return branch(a,b)
}

export function concat(a,b) {
    if (!a?.length || !b?.length) return a?.length ? a : b
    if (a.height > b.height + 1) return balance(child(a,false),concat(child(a,true),b))
    if (b.height > a.height + 1) return balance(concat(a,child(b,false)),child(b,true))
    return branch(a,b)
}

export function portion(t, lo, hi) {
    if (lo >= hi) return
    if (lo === 0 && hi === t.length) return t
    if (!t.left) return run(hi-lo,t.low)
    const mid = t.left.length
    if (hi <= mid) return portion(child(t,false),lo,hi)
    if (lo >= mid) return portion(child(t,true),lo-mid,hi-mid)
    return concat(portion(child(t,false),lo,mid),portion(child(t,true),0,hi-mid))
}

// Both occurrences and local uses move through the same gap map. At a
// seam keep the union of the retained suffixes from this history only.
export function map(t,end,n,pieces) {
    let runs
    for (const {lo,hi,at,repeat} of pieces) {
        if (hi<=lo) continue
        const part=repeat ? run(repeat,minimum(t,lo,hi)) : portion(t,lo,hi)
        const cursor=runs?.length ?? 0
        if (at>cursor) runs=concat(runs,run(at-cursor,end))
        if (at<cursor) {
            const birth=Math.min(minimum(runs,at,at+1),part.low)
            runs=concat(portion(runs,0,at),run(1,birth))
        } else runs=concat(runs,part)
    }
    if (!runs || runs.low>=end) return
    return runs.length<=n ? concat(runs,run(n+1-runs.length,end)) : runs
}

// g can be the image of any surviving gap at or after g. Share whole
// monotone regions, including the arithmetic runs of repeated expansions.
export function prefixes(t,n,end) {
    function suffix(part,m) {
        if (part.low>=m) return run(part.length,m)
        if (!part.left || part.order>0) return limit(part,m)
        if (part.order<0) return run(part.length,part.low)
        const right=suffix(child(part,true),m)
        return concat(suffix(child(part,false),right.low),right)
    }
    if (t.length<=n) return concat(suffix(t,end),run(n+1-t.length,end))
    const last=minimum(t,n,t.length)
    return n ? concat(suffix(portion(t,0,n),last),run(1,last)) : run(1,last)
}

export function minimum(t,lo,hi) {
    if (lo >= hi) return Infinity
    if (!t.left || lo === 0 && hi === t.length) return t.low
    const mid = t.left.length
    let value = Infinity
    if (lo < mid) value = minimum(child(t,false),lo,Math.min(mid,hi))
    if (hi > mid) value = Math.min(value,minimum(child(t,true),Math.max(0,lo-mid),hi-mid))
    return value
}

// Descend to the earliest occupied gap in this orientation. A summary
// minimum at or above the live ceiling skips an entire empty subtree.
export function first(t,end) {
    let at=0
    while (t.left) {
        const left=child(t,false)
        if (left.low<end) t=left
        else {
            at+=left.length
            t=child(t,true)
        }
    }
    return at
}
