// Singleton occurrences use one placement per occupied gap. The ordinary
// indexed rope supplies offsets, sharing, reversal and prefix counts.
// An image at more than one gap leaves this representation as one use.
import * as R from "./rope.js"
import { union } from "./evidence.js"

const measure = {run: cell => cell?.refs, combine: union}
const placement = refs => refs && {present:true,refs}
const take = (t,i,j) => R.restrict(t,i,j)

export function range(t, i, j) {
    if (i < j && R.occupied(t,i) < R.occupied(t,j)) return R.fold(take(t,i,j),measure)
}

function put(t,start,end,part) {
    return R.join(R.join(take(t,0,start),part),take(t,end,t.length))
}

export function singleton(length,i,refs) {
    return R.join(R.span(i),R.join(R.span(1,placement(refs)),R.span(length-i-1)))
}

// Coalesce a common seam. Overlapping interiors can encode independent
// patterns on a shared rope. Keep those as separate blocks, since a
// position-wise merge could visit every output gap.
export function merge(a,b,cache) {
    if (!a?.present || a === b) return b
    if (!b?.present) return a
    const start = Math.max(R.presentAt(a,0).offset,R.presentAt(b,0).offset)
    const end = 1 + Math.min(R.presentAt(a,a.present-1).offset,R.presentAt(b,b.present-1).offset)
    if (start+1<end) return
    if (start >= end) {
        if (R.occupied(b,end)) [a,b]=[b,a]
        return R.join(take(a,0,end),take(b,end,b.length))
    }
    if (b.present > a.present) [a,b]=[b,a]
    if (!b.left) {
        if (!a.left) return R.span(a.length,placement(union(a.placement.refs,b.placement.refs,cache)))
        ;[a,b]=[b,a]
    }
    const cut = b.left.length
    return R.join(merge(take(a,0,cut),take(b,0,cut),cache),merge(take(a,cut,a.length),take(b,cut,b.length),cache))
}

// Repeating an expanding child separates consecutive outer gaps by
// the child's emitted width. Pad the shared pattern, including empty runs.
function dilate(t,stride) {
    const data=R.fold(t,{
        run:(p,k)=>p ? R.repeat(R.join(R.span(1,p),R.span(stride-1)),k) : R.span(stride*k),
        combine:R.join
    })
    return take(data,0,stride*(t.length-1)+1)
}

export function map(t,n,pieces,split) {
    // The repeated domains of contraction, sorting and empty insertion
    // have a common image. Do not turn one old start into several.
    let previous
    for (const p of pieces) {
        if (p.hi<=p.lo) continue
        const hi=p.repeat>1 ? p.hi : Math.min(p.hi,previous?.hi ?? 0)
        if (p.lo<hi) {
            const ref=range(t,p.lo,hi)
            if (ref) {
                split(t.length,p.lo,hi-1,ref)
                t=put(t,p.lo,hi,R.span(hi-p.lo))
            }
        }
        previous=p
    }
    let out=R.span(0)
    for (const {lo,hi,at,repeat,stride=1} of pieces) {
        if (hi<=lo || repeat>1) continue
        let part=repeat ? R.span(1,placement(range(t,lo,hi))) : take(t,lo,hi)
        if (stride>1) part=dilate(part,stride)
        if (at>=out.length) out=R.join(R.join(out,R.span(at-out.length)),part)
        else {
            const ref=union(R.at(out,at)?.refs,R.at(part,0)?.refs)
            out=put(out,at,at+1,R.span(1,placement(ref)))
            if (part.length>1) out=R.join(out,take(part,1,part.length))
        }
    }
    if (out.present) return R.join(out,R.span(n+1-out.length))
}
