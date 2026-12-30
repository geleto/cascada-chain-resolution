// E6. A suffix of fixed-width insertions in final indexed coordinates.
// Each present position is still available to the predecessor. A gap in
// this rope is occupied by a newer insertion. No cell or cursor is retained.
import { span, join, restrict, presentAt } from "./rope.js"

const open={present:true}
export function remaining(n) {
    const slots=span(n,open)
    return {early:slots,late:slots}
}

function reserve(slots,start,width) {
    const from=presentAt(slots,start).offset
    const end=width===1 ? from+1 : presentAt(slots,start+width-1).offset+1
    return join(join(restrict(slots,0,from),span(end-from)),restrict(slots,end,slots.length))
}

// Newest first. Inserting as late as possible gives each preceding
// occurrence its earliest position. This order is preserved across moves.
export function predecessor({early,late},{lo,hi,width}) {
    const left=reserve(early,hi,width)
    return {early:left,late:early===late && lo===hi ? left : reserve(late,lo,width)}
}

export function bounds({early,late},lo,hi=lo) {
    const first=presentAt(early,lo).offset
    const last=lo===hi && early===late ? first : presentAt(late,hi).offset
    return {lo:first,hi:last}
}

// The local interval can cross later insertions. Return only the initial
// contiguous run that is fixed at the same positions under both bounds.
export function contiguous(state,first,count) {
    const start=bounds(state,first)
    if (start.lo!==start.hi) return 0
    let low=1,high=count
    while (low<high) {
        const mid=Math.ceil((low+high)/2)
        if (bounds(state,first+mid-1).hi===start.lo+mid-1) low=mid
        else high=mid-1
    }
    return low
}
