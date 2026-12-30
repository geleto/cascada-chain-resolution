// A compressed block of independent singleton starts. A tile summarizes
// up to 32 consecutive positions. Align equal-length child expansions before
// using the column mask as a disjointness proof. An unset bit proves absence,
// a set bit in two inputs says only that further descent may be necessary.
import { union } from "./evidence.js"

function population(bits) {
    let k = 0
    while (bits) { bits &= bits-1; k++ }
    return k
}

export function tile(length, columns) {
    return { length, columns, count:population(columns),
        first:columns ? 31-Math.clz32(columns & -columns) : Infinity }
}

export function pair(left,right) {
    return { left,right,length:left.length+right.length, columns:left.columns|right.columns,
        count:left.count+right.count, first:Math.min(left.first,left.length+right.first) }
}

function has(t,i) {
    while (t.left) {
        if (i<t.left.length) t=t.left
        else { i-=t.left.length; t=t.right }
    }
    return !!(t.columns & 1<<i)
}

function partial(t,lo,hi) {
    if (!t.count || lo>=hi) return 0
    if (lo<=0 && hi>=t.length) return t.count
    if (!t.left) return population(t.columns & (-1<<lo) & (hi>=32 ? -1 : 2**hi-1))
    const mid = t.left.length
    return partial(t.left,lo,Math.min(hi,mid)) + partial(t.right,Math.max(0,lo-mid),hi-mid)
}

// Descend only to prove the requested prefix. The owner can reuse the
// completed count, without keeping an index of intermediate overlaps.
export function startUnion(inputs) {
    const roots = inputs.map(layer => layer.block).filter(t => t.count)
    const length = inputs[0].block.length
    const first = roots.reduce((x,t) => Math.min(x,t.first),Infinity)
    function total(nodes,lo,hi,cap) {
        if (!nodes.length || lo>=hi || !cap) return 0
        const t = nodes[0]
        let columns = 0, separate = true
        for (const block of nodes) {
            if (block.count===block.length) return Math.min(cap,hi-lo)
            if (block.columns & columns) separate=false
            columns |= block.columns
        }
        if (!t.left) return Math.min(cap,population(columns & (-1<<lo) & (hi>=32 ? -1 : 2**hi-1)))
        if (separate) {
            let k=0
            for (const node of nodes) {
                k+=partial(node,lo,hi)
                if (k>=cap) return cap
            }
            return k
        }
        const left = [], right = [], mid = t.left.length
        let equal = true
        for (const node of nodes) {
            if (node.left.count) left.push(node.left)
            if (node.right.count) right.push(node.right)
            equal &&= node.left===node.right
        }
        const a = total(left,lo,Math.min(hi,mid),cap)
        const b = equal && lo===0 && hi===t.length ? Math.min(cap-a,a) :
            total(right,Math.max(0,lo-mid),hi-mid,cap-a)
        return a+b
    }

    function count(lo=0,hi=length,cap=Infinity) {
        if (lo>=hi || first>=hi) return 0
        if (first>=lo && cap===1) return 1
        return total(roots,lo,Math.min(length,hi),cap)
    }
    function refs(i) {
        let selected
        for (const {block,ref} of inputs) {
            if (has(block,i)) selected=union(selected,ref)
        }
        return selected
    }
    function summary(lo,hi) {
        let selected
        for (const {block,ref} of inputs)
            if (partial(block,lo,hi)) selected=union(selected,ref)
        return selected
    }
    function clip(lo,hi) {
        return startUnion(inputs.filter(x=>partial(x.block,lo,hi)))
    }
    return {count,refs,first,length,summary,clip}
}
