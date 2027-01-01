// Fixed-slot writes. Work in destination order on the pre-edit tree.
// A source interval represents eligible occurrences, including a clean
// hole copied over a present slot. Self-only copies have no effect.
import * as R from "./rope.js"
import * as Edit from "./edit.js"
import { boundary, selection, counted } from "./coordinates.js"
import { HOLE, OK, ORDINARY, choice, options, failures, failure, sources, sourceBlockers, occupied, unnamed } from "./facts.js"
import { union, block } from "./evidence.js"

const open=x=>x && (x.blockers || failure(x))

function either(a,b) {
    if (a===true || b===true) return true
    if (!a || !b) return a || b
    return block(a,b)
}

export function occupiedSlots(data) {
    return data.present>0 || R.fold(data,{run:occupied,combine:either})
}

function bounds(n,x,otherwise) {
    if (open(x)) return {lo:0,hi:n}
    const i=boundary(n,x?.value ?? otherwise)
    return {lo:i,hi:i}
}

// Clipping a count first avoids adding large input magnitudes. The
// upper source frontier advances until its end, or the count, is hit.
function coverage(n,inputs,fill,byCount) {
    const [a,b,c]=inputs
    const s=bounds(n,b,0),t=fill ? s : bounds(n,a,0)
    const end=byCount ? n : bounds(n,c,n).hi
    const cap=byCount && !open(c) ? Math.min(n,Math.max(0,c?.value ?? 0)) : n
    const max=Math.min(cap,end-s.lo)
    if (max<=0 || t.lo===n) return
    if (!fill && s.lo===t.lo && Math.min(s.hi,end-1)===t.lo && Math.min(t.hi,n-1)===t.lo) return
    // At the last possible source a fixed target equal to the
    // minimum start leaves only a self-copy, even on one repeated run.
    const limit=!fill && t.lo===t.hi && s.lo===t.lo ? end-1 : n
    const hi=Math.min(limit,t.hi+max,fill ? end : n)
    return {s,t,end,cap,lo:t.lo,hi,max}
}

// A nonempty range stays possible as width grows, except where a
// rear start reaches a fixed front end. At the largest feasible width
// a copy can still vanish by coincidence of its two anchors. Different
// anchors cross once or coincide on an initial prefix, so one preceding
// width decides whether that coincidence excludes every possible copy.
export function mayCover(lo,hi,inputs,fill,byCount) {
    const [,start,end]=inputs
    if (!byCount && !open(start) && start?.value<0 && !open(end) && end?.value>=0)
        hi=Math.min(hi,end.value-start.value-1)
    if (hi<lo || hi<=0) return false
    return !!(coverage(hi,inputs,fill,byCount) || !fill && hi>lo && coverage(hi-1,inputs,fill,byCount))
}

// With decided controls and no holes, a nonempty copy that stays
// on the same side of its source at both width extremes always writes.
// Opposite anchors can cross at most once (see mayCover).
export function copyIntersection(lo,hi,inputs,byCount) {
    if (inputs.some(open)) return
    const a=coverage(lo,inputs,false,byCount)
    const b=coverage(hi,inputs,false,byCount)
    if (a && b && (a.t.lo<a.s.lo)===(b.t.lo<b.s.lo))
        return {lo:Math.max(a.lo,b.lo),hi:Math.min(a.hi,b.hi)}
}

function summaries(key,undecided) {
    const forward=new WeakMap(),backward=new WeakMap()
    function summary(cell,active,pending) {
        return {cell,active,pending,all:sources(cell),
            loss:cell.structural,marked:cell.marked,mayMark:cell.mayMark}
    }
    function combine(a,b) {
        const cell=choice(a.cell,b.cell,key),active=either(a.active,b.active)
        const pending=block(a.pending,b.pending)
        // A failed control consumes all eligible sources, but an
        // outstanding control can still narrow that interval. Only
        // common roles and causes survive every such selection.
        if (undecided) return summary(cell,active,block(key,pending))
        return {cell,active,all:union(a.all,b.all),loss:union(a.loss,b.loss),
            marked:a.marked || b.marked,mayMark:a.mayMark || b.mayMark,pending}
    }
    const measure={run:(cell=HOLE)=>summary(cell,occupied(cell),sourceBlockers(cell)),combine}
    return data=>R.fold(data,measure,forward,backward)
}

// Leave holes copied onto holes and self-only destinations out of the
// effect. A dense run needs only the two ordinary range endpoints.
function written() {
    let lo,hi,spans,pending,required=false
    return {
        add(i,end,active=true) {
            if (!active) return
            if (active===true) required=true
            else pending=block(pending,active)
            if (lo===undefined) lo=i
            else if (i!==hi) {
                spans ??= [[lo,hi]]
                spans.push([i,end])
            } else if (spans) spans.at(-1)[1]=end
            hi=end
        },
        finish(tree) {
            if (lo!==undefined) return pending ? {tree,lo,hi,pending,required} : {tree,lo,hi,spans}
        }
    }
}

// Zip pre- and post-edit runs once. A successful sort writes the
// union of present indexes. Reversal and copying also move own status.
function* destinations(before,after,active) {
    for (let i=0;i<before.length;) {
        const size=Math.min(R.remaining(before,i),R.remaining(after,i))
        const use=either(active(R.at(before,i)),active(R.at(after,i)))
        if (use) yield [i,i+size,use]
        i+=size
    }
}

// A reversal can prove identity without expanding a repeated sparse
// sequence. Only a client requesting its destinations pays for that list.
export function writtenSlots(before,after=before,middle=-1,active=occupied) {
    const n=before.length
    if (before.present===n) return middle<0 ? undefined : [[0,middle],[middle+1,n]]
    return {
        *[Symbol.iterator]() {
            for (const [i,end] of destinations(before,after,active)) {
                if (middle<i || middle>=end) yield [i,end]
                else {
                    if (i<middle) yield [i,middle]
                    if (middle+1<end) yield [middle+1,end]
                }
            }
        }
    }
}

function interval(data,area,fill,i,rear=false) {
    const {s,t,end,cap}=area
    const run=j=>R.remaining(data,rear ? data.length-1-j : j,rear)
    let size=run(i)
    if (fill) return {size}
    const first=s.lo+Math.max(0,i-t.hi)
    const last=Math.min(end-1,s.hi+Math.min(i-t.lo,cap-1))
    // Follow the two clipped source frontiers to the next change of
    // supplier. A saturated frontier stays in its current run.
    if (rear) {
        if (first-run(first)>=s.lo) size=Math.min(size,run(first))
        if (last-run(last)>=s.hi) size=Math.min(size,i-t.lo-last+s.hi+run(last))
    } else {
        size=Math.min(size,Math.max(0,t.hi-i)+run(first))
        const next=last+run(last)
        if (next<Math.min(end,s.hi+cap)) size=Math.min(size,next-last)
    }
    if (first===last && t.hi!==t.lo) {
        const delta=rear ? i-first : first-i
        if (delta>=0) size=Math.min(size,delta || 1)
    }
    return {size,first,last}
}

function conditional(data,area,fill,value,key,result,undecided,token) {
    const summarize=summaries(key,undecided)
    const supplied=fill && summarize(R.span(1,value))
    function sweep(lo,hi,effect) {
        const out=new R.Builder()
        for (let i=lo;i<hi;) {
            const old=R.at(data,i) ?? HOLE
            const range=interval(data,area,fill,i)
            const {first,last}=range
            const size=Math.min(hi-i,range.size)
            const supply=fill ? supplied : first!==i || last!==i ? summarize(R.restrict(data,first,last+1)) : undefined
            let cell=old
            const active=supply && (fill || either(occupied(old),supply.active))
            if (active) {
                effect?.add(i,i+size,active)
                const selector=active===true ? key : block(key,active)
                const lost=options(result)&ORDINARY && Edit.damaged(old,result.origins,false,false,supply)
                if (lost && result.blockers) lost.blockers=block(lost.blockers,result.blockers)
                if (failure(result)) {
                    const replacement=lost || old
                    cell=undecided ? choice(old,replacement,selector) :
                        active===true ? replacement : choice(HOLE,replacement,selector)
                } else {
                    cell=choice(old,supply.cell,selector)
                    if (lost) cell=choice(cell,lost,selector)
                }
            }
            if (!active) out.append(R.restrict(data,i,i+size))
            else if (!undecided && active===true) out.append(Edit.written(R.span(size,cell),token,i))
            else out.append(R.span(size,unnamed(cell)))
            i+=size
        }
        return out.finish()
    }
    const {lo,hi}=area
    if (undecided && !data.displaced) {
        // An occupied non-self destination proves relevance. Restrict
        // the remaining alternatives only when a client asks for them.
        // Sparse all-hole writes still need the exact D17 test.
        const {first,last}=interval(data,area,fill,lo)
        if (fill || (first!==lo || last!==lo) && occupied(R.at(data,lo))===true) {
            const part=R.projected(lo,hi-lo,sweep,(i,rear)=>interval(data,area,fill,i,rear).size)
            // A write between two present slots, a failed write and
            // the untouched destination all keep a packed input packed.
            if (R.uniform(data).packed) part.known={packed:true,stable:true}
            return {tree:Edit.replace(data,lo,hi,part),lo,hi}
        }
    }
    const effect=written()
    return effect.finish(Edit.replace(data,lo,hi,sweep(lo,hi,effect)))
}

// D17 precedes veto. Only a genuinely effective destination can make
// a selector necessary, including under sparse and own-status transfer.
export function overwrite(data,inputs,fill,byCount,token) {
    const n=data.length
    const area=coverage(n,inputs,fill,byCount)
    if (!area) return
    const [a,b,c]=inputs
    const controls=fill ? inputs.slice(1) : inputs
    if (!controls.some(open)) {
        const cut=(byCount ? counted : selection)(n,b?.value ?? 0,c?.value ?? (byCount ? 0 : n))
        const {lo,hi}=area
        if (fill) return {tree:Edit.replace(data,lo,hi,Edit.written(R.span(hi-lo,a),token,lo)),lo,hi}
        const pieces=Edit.overwrite(n,a?.value ?? 0,cut)
        const source=pieces[1].from
        const before=R.restrict(data,lo,hi),after=R.restrict(data,source,pieces[1].end)
        if (!occupiedSlots(before) && !occupiedSlots(after)) return
        if (before.present===before.length || after.present===after.length)
            return {tree:Edit.replace(data,lo,hi,Edit.written(after,token,lo)),lo,hi}
        const effect=written(),out=new R.Builder()
        let from=0
        for (const [i,end,use] of destinations(before,after,occupied)) {
            effect.add(lo+i,lo+end,use)
            // Clean holes retain the destination's original occurrence.
            // A conditional write cannot claim either name yet.
            out.append(R.restrict(before,from,i))
            const piece=R.restrict(after,i,end)
            out.append(use===true ? Edit.written(piece,token,lo+i) :
                R.transform(piece,unnamed,true,R.uniform(piece)))
            from=end
        }
        out.append(R.restrict(before,from,before.length))
        return effect.finish(Edit.replace(data,lo,hi,out.finish()))
    }
    const {vetoed,vetoBlockers,result}=failures(controls)
    let undecided=controls.some(x=>x.blockers && !failure(x))
    let key=controls.reduce((refs,x)=>block(refs,x.blockers),vetoBlockers)
    const mapped=conditional(data,area,fill,a,key,result,undecided,token)
    if (!mapped) return
    if (mapped.pending) {
        key=block(key,mapped.pending)
        undecided ||= !mapped.required
    }
    if (vetoed && !undecided) return {veto:result}
    if (vetoBlockers && !undecided) return {...mapped,alternate:vetoBlockers,direct:result}
    if (vetoed) mapped.tree=data
    if (vetoed || vetoBlockers) mapped.rejection=key
    if (key) {
        if (undecided) mapped.required=false
        mapped.pending=key
        mapped.erased=area.max
        // With t < s, any original j >= s reached by the write must
        // already have been copied to t+(j-s). Count the source once.
        if (!fill && !open(a) && !open(b) && area.t.lo<area.s.lo) {
            const end=Math.min(area.hi,n)
            if (area.s.lo<end) mapped.survivor={
                data:R.restrict(data,area.s.lo,end),payload:!(options(result)&ORDINARY),
                lo:area.t.lo,hi:area.s.lo
            }
        }
    }
    if (options(result)!==OK) mapped.direct=undecided && failure(result) ?
        {...result,outcomes:options(result)|OK,blockers:key} : result
    return mapped
}
