// D26 projections. All input cuts are on the immediate predecessor.
// Absence of a set is the healthy representation, including at length zero.
import * as gaps from "./container.js"
import { startUnion } from "./start-union.js"
import { union, block, evidence, combine, alternative } from "./evidence.js"

export { add as loss, reflect, summarize, annotate, spreadLeft } from "./container.js"
export { tile, pair } from "./start-union.js"

export function select(set, cut) {
    if (set && cut.first<=cut.last) return gaps.project(set,cut.j-cut.i,
        [{lo:cut.first,hi:cut.last+1,at:cut.first-cut.i}])
}

export function resize(set,n,length) {
    if (set && length) return gaps.project(set,length,[{lo:0,hi:Math.min(n+1,length),at:0}])
}

export function move(set,n,at,amount) {
    if (!set || !amount) return set
    return gaps.project(set,n+amount,[{lo:0,hi:at,at:0},{lo:at,hi:n+1,at:at+amount}])
}

// A front tie includes the gap at i. A rear tie first shifts i + 1.
// Reuse the normalized boundary while an earlier gap is still moving.
export function shifted(g,first,k) {
    return g<first ? g : g+k
}

// Scalar removal has no batch. For a successful splice, subtract the
// selected gaps before the contraction, even when both indexed cuts agree.
export function replace(set,n,{i,j,first,last},inserted) {
    if (!set) return
    const at = shifted(i,first,inserted)
    const pieces = [{lo:0,hi:i,at:0}]
    if (first>last) pieces.push({lo:i,hi:j+1,at,repeat:1})
    else pieces.push({lo:i,hi:first,at,repeat:1},{lo:last+1,hi:j+1,at,repeat:1})
    pieces.push({lo:j+1,hi:n+1,at:i+inserted+1})
    return gaps.project(set,n+i-j+inserted,pieces)
}

export function contract(set,n,i,j) {
    return replace(set,n,{i,j,first:i,last:i-1},0)
}

// A failed deletion can erase the candidates together only when a single
// legal deletion covers them. Count loss markers, never hypothetical widths.
export function deletion(n, start, count, failedStart, failedCount) {
    const i = failedStart ? 0 : start
    const end = failedCount || count>0 ? n : i
    const compressed = end>i && (failedCount || count>=end-i)
    return { i, end, compressed, markers:compressed ? 1 : end-i }
}

export function compress(set,n,cut,k) {
    if (!set) return
    const {i,j,first} = cut
    const at = i+k
    return gaps.project(set,n-(j-i)+k+1,[
        {lo:0,hi:i,at:0},
        {lo:i,hi:i+1,at:first===i ? at : i},
        {lo:i+1,hi:j,at,repeat:1},
        {lo:i+1,hi:j+1,at:at+1,repeat:1},
        {lo:j+1,hi:n+1,at:at+2}
    ])
}

// At zero indexed length both possible retained images belong to the
// original occurrence. A failed count can affect only the after-items image.
export function emptySplice(set,k,before,count,startError,countError) {
    if (!set) return
    const left = !before || startError
    const right = (before || startError) && (!count || countError)
    const parts = []
    if (left) parts.push({lo:0,hi:1,at:0})
    if (right && (k || !left)) parts.push({lo:0,hi:1,at:k})
    let result = gaps.project(set,k,parts)
    if (left && (k || count || countError)) result = gaps.annotate(result,0,startError)
    if (right) result = gaps.annotate(result,k,union(k ? startError : undefined,countError))
    return result
}

export { expand } from "./container.js"

// Emit each outer gap once at its emitted prefix count. Child expansions
// stay independent. A skipped hole and a gap-only child both contribute 0.
export function flatten(outer, parts, n) {
    const inner = gaps.expand(parts,n)
    if (!outer) return inner
    const images = []
    let at=0,lo=0
    for (const {length,width=1} of parts) {
        if (width===length) images.push({lo,hi:lo+width,at})
        else if (!length) images.push({lo,hi:lo+width,at,repeat:1})
        else for (let j=0;j<width;j++)
            images.push({lo:lo+j,hi:lo+j+1,at:at+length/width*j})
        at+=length
        lo+=width
    }
    images.push({lo,hi:lo+1,at})
    return gaps.combine([gaps.project(outer,n,images),inner])
}

export function sorted(set,n) {
    if (set) return gaps.project(set,n,[{lo:0,hi:n+1,at:0,repeat:n+1}])
}

// The D30 trailer belongs to traversal only. A report already starting
// at the terminal gap takes that evidence without creating another rank.
export function order(set,n,rejection,reported=!!rejection) {
    const source = gaps.reports(set,n)
    function count(g=n+1,cap=Infinity) {
        if (!reported || g<=n) return source.countBeforeGap(g,cap)
        return Math.min(cap,source.countBeforeGap(n,cap)+1)
    }
    function group(j, exact=false) {
        const at = source.group(j,exact)
        if (!reported || at && at.gap<n) return at
        if (!at && count(n,j+1)!==j) return
        return {gap:n, rejectionOnly:!at, refs:exact ? union(at?.refs,rejection) : undefined}
    }
    function visit(take,exact=false) {
        let ordinal=0,terminal=false
        if (source.visit((j,gap,refs) => {
            ordinal=j+1
            terminal=gap===n
            return take(j,gap,terminal && rejection && exact ? union(refs,rejection) : refs)
        },exact)===false) return
        if (reported && !terminal) take(ordinal,n,exact ? rejection : undefined)
    }
    return {...ordered(n,count,group),visit}
}

// A pure insertion preserves the order and distinctness of the old
// starts. An omitted insertion can add just the origin. Keep extrema of
// the *total*, grouped by occupation at 0 and 1, for each direction.
// The second bit is needed to charge a merge on the next scalar removal.
// This is a finite projection of reports, never their evidence store.
const ORIGIN=1, NEXT=2
function include(table,mask,lo,hi) {
    const prior=table[mask]
    if (prior) {
        prior.lo=Math.min(lo,prior.lo)
        prior.hi=Math.max(hi,prior.hi)
    } else table[mask]={lo,hi}
}

function edge(set,n) {
    const q=order(set,n)
    const head=q.count(1), total=n+q.count(), bins=[]
    include(bins,head+NEXT*(q.count(2)-head),total,total)
    return bins
}

export function ends(set,n) {
    return {front:edge(set,n),rear:edge(gaps.reflect(set,n),n)}
}

function insertEdge(table,k,low,high,omit) {
    const out=[]
    table.forEach(({lo,hi},mask)=>{
        if (k) {
            if (low===0) include(out,k===1 ? (mask&ORIGIN)*NEXT : 0,lo+k,hi+k)
            if (low<=1 && high>=1) include(out,mask&ORIGIN,lo+k,hi+k)
            if (high>=2) include(out,mask,lo+k,hi+k)
        }
        if (omit) {
            const gain=1-(mask&ORIGIN)
            include(out,mask|ORIGIN,lo+gain,hi+gain)
        }
    })
    return out
}

export function insertEnds(ends,k,omit,front=0,rear=0,highFront=Infinity,highRear=Infinity) {
    return {front:insertEdge(ends.front,k,front,highFront,omit),
        rear:insertEdge(ends.rear,k,rear,highRear,omit)}
}

export function total(table,drop=false) {
    let min=Infinity,max=0
    table.forEach(({lo,hi},mask)=>{
        const cost=drop ? 1+Number(mask===(ORIGIN|NEXT)) : 0
        min=Math.min(min,lo-cost)
        max=Math.max(max,hi-cost)
    })
    if (min===max) return min
}

// Same projection for traversal, rank fields and storage. A jump is a
// request on the whole capture, never a fresh selection of its suffix.
export function ordered(n,count,group) {
    function ordinal(rank,t=Infinity) {
        if (!rank || !t || !count(Math.min(n+1,rank),1)) return 0
        let lo=0, hi=Math.min(rank,t,n+1)
        while (lo<hi) {
            const mid = Math.floor((lo+hi)/2)
            if (count(rank-mid,mid+1)>mid) lo=mid+1
            else hi=mid
        }
        return lo
    }
    function item(rank,t=Infinity,exact=false) {
        const p = ordinal(rank,t), next = p<t ? group(p) : undefined
        if (next && next.gap+p===rank) return {ordinal:p, report:exact ? group(p,true) : next}
        return {index:rank-p,end:next?.gap ?? n}
    }
    return { count, group, ordinal, item }
}

// Consecutive starts with a shared unresolved offset. Do not ask for
// the exact evidence of the first group just to bound a grant.
export function shiftedOrder(span,n) {
    const count=(g=n+1,cap=Infinity)=>Math.min(cap,span.count,Math.max(0,g-span.lo))
    function group(i,exact) {
        if (i>=span.count) return
        return {gap:span.lo+i,last:span.hi+i,refs:exact && span.index?.group(i,true).refs}
    }
    return ordered(n,count,group)
}

// The unsettled seam between ordered blocks of starts. Each entry is
// already a first-gap group, not a payload or a copy of the gap support.
// Both endpoints are nondecreasing. Count only necessary groups for a
// lower bound (delay a start to the rightmost common gap). Pack possible
// groups to the left for an upper bound. An overlap is not a proved tie.
export function frontier(entries,n) {
    function count(g=n+1,cap=Infinity) {
        let last=-1,k=0
        for (const p of entries) {
            if (p.hi>=g || k===cap) break
            if (!p.optional && p.lo>last) {last=p.hi;k++}
        }
        return k
    }
    function upper(g=n+1,cap=Infinity) {
        let last=-1,k=0
        for (const p of entries) {
            if (p.lo>=g || k===cap) break
            const at=Math.max(last+1,p.lo)
            if (at<g && at<=p.hi) {last=at;k++}
        }
        return k
    }
    function locate(total,j) {
        let a=0,b=n+1
        while (a<b) {
            const m=Math.floor((a+b)/2)
            if (total(m+1,j+1)>j) b=m
            else a=m+1
        }
        return a
    }
    function group(j,exact) {
        const last=locate(count,j)
        if (last>n) return
        const gap=locate(upper,j)
        if (!exact) return {gap,last}
        // For each supplier compare the range of earlier distinct starts
        // to the requested ordinal. Grouping and cause delivery may have
        // different blockers. A later supplier cannot move an earlier one.
        let refs,dependencies,start=0,low=0,high=0,early=-1,late=-1
        for (const p of entries) {
            if (p.lo>last) break
            dependencies=block(dependencies,p.blockers)
            while (entries[start].hi<p.lo) {
                const a=entries[start++]
                if (!a.optional && a.lo>late) {late=a.hi;low++}
            }
            const max=high-(early===p.hi)
            if (p.hi>=gap && low<=j && j<=max) {
                const item=evidence(p.refs)
                refs=combine(refs,!p.optional && low===max ?
                    item : alternative(undefined,item,dependencies))
            }
            const at=Math.max(early+1,p.lo)
            if (at<=p.hi) {early=at;high++}
        }
        if (refs?.blockers) refs.residual={ordinal:j,entries:entries.filter(p=>p.lo<=last)}
        return {gap,last,evidence:refs,refs:refs?.blockers ? undefined : refs?.certain}
    }
    function range(from,to) {
        let refs
        for (const p of entries) {
            if (p.lo>to) break
            if (p.hi<from) continue
            const item=evidence(p.refs)
            refs=combine(refs,p.optional || p.lo<from || p.hi>to ?
                alternative(undefined,item,p.blockers) : item)
        }
        return refs
    }
    return {...ordered(n,count,group),upper,range,entries}
}

// Refine the remaining predicates from the narrowed Shape inputs. The
// receiver, indexed data and earlier commands are no longer needed.
export function refineGroup({ordinal,entries},project,width) {
    const next=[]
    for (const p of entries) {
        const current={...p,...project(p.lo,p.hi,p.rear,p.far)}
        const point=p.optional ? restrictPoint(current,p.start,p.end,current.blockers) : current
        if (point) next.push(point)
    }
    return frontier(next,width).group(ordinal,true).evidence
}

export function extendFrontier(previous,n) {
    return frontier(previous.entries.map(p=>({...p,rear:n-p.hi,far:n-p.lo})),n)
}

// The pending seam proof is for isolated starts only. A later cut through
// a multi-gap support must instead use the retained structural container.
// Do not extract a list of groups from a compressed input.
export function seam(parts,value) {
    let lo=0,hi=0,points
    let blockers=value.blockers
    for (const piece of parts) {
        let entries=piece.frontier?.entries
        if (!entries && piece.gaps) {
            const index=order(piece.gaps,piece.lo)
            if (index.count(piece.lo+1,2)!==1) return
            const {gap,refs}=index.group(0,true)
            if (gaps.summarize(piece.gaps,gap+1,piece.lo)) return
            entries=[{lo:gap,hi:gap,rear:piece.lo-gap,far:piece.lo-gap,refs}]
        }
        if (piece.gapChoice || piece.startSpan || !piece.data && !piece.noGaps && !entries) return
        if (entries) for (const point of entries) {
            const rear=value.lo-lo-piece.lo
            const far=value.hi-hi-piece.hi
            blockers=block(blockers,point.blockers)
            ;(points ??= []).push({...point,lo:lo+point.lo,hi:hi+point.hi,
                rear:rear+point.rear,far:far+point.far,blockers:block(point.blockers,lo===hi ? undefined : blockers)})
        }
        lo+=piece.lo
        hi+=piece.hi
    }
    if (points) {
        value.frontier=frontier(points,value.hi)
        value.blockers=blockers
        value.gaps=undefined
    }
}

// An indexed identity can still drop either endpoint. The distance from
// the opposite end can prove an interior position independent of width.
export function restrictSeam(part,start,end) {
    const kept=[]
    for (const p of part.frontier.entries) {
        const selected=restrictPoint(p,start,end,part.blockers)
        if (selected) kept.push(selected)
    }
    return kept.length ? frontier(kept,part.hi) : undefined
}

function restrictPoint(p,start,end,blockers) {
    if (start<0 ? p.rear>=-start : p.hi<start) return
    if (end<0 ? p.far< -end : p.lo>=end) return
    const optional=(start<0 ? p.far>=-start : p.lo<start) || (end<0 ? p.rear< -end : p.hi>=end)
    return optional ? {...p,optional,start,end,blockers:block(p.blockers,blockers)} :
        p.optional ? {...p,optional:false,start:undefined,end:undefined} : p
}

export function repair(set,n,limit) {
    const projection = order(set,n)
    const stored = projection.count(n+1,limit-n)
    const left = stored ? gaps.removeThrough(set,projection.group(stored-1).gap,stored) : set
    const slots=stored && storedOrder(gaps.storedStarts(set,0,projection.group(stored-1).gap,n),n)
    return {stored, left, projection, slots}
}

function storedOrder(set,n) {
    const q=order(set,n)
    q.clip=(from,first,last,length)=>storedOrder(gaps.storedStarts(set,from,last,length,first),length)
    q.summary=()=>gaps.summarize(set,0,n,true)
    return q
}

export function storedRange(q,t,start,end) {
    const a=q.ordinal(start,t),b=q.ordinal(end,t)
    const from=start-a,to=end-b
    const slots=b>a ? q.clip(from,q.group(a).gap,q.group(b-1).gap,to-from) : undefined
    return {from,to,slots,count:b-a}
}

// After flat maps outer and inner singleton occurrences to aligned spans,
// keep the compressed blocks. Only an exact count needs their full union.
export function aligned(inputs) {
    return ranges(startUnion(inputs))
}

function ranges(starts) {
    function range(n,from=0,to=starts.length,shift=0) {
        function count(g=n+1,cap=Infinity) {
            return starts.count(from,Math.min(to,g-shift),cap)
        }
        function group(j,exact=false) {
            if (!j && !from) {
                if (starts.first<to) return {gap:starts.first+shift,refs:exact ? starts.refs(starts.first) : undefined}
                return
            }
            if (count(n+1,j+1)<=j) return
            let lo=from, hi=to-1
            while (lo<hi) {
                const mid=Math.floor((lo+hi)/2)
                if (starts.count(from,mid+1,j+1)>j) hi=mid
                else lo=mid+1
            }
            return {gap:lo+shift,refs:exact ? starts.refs(lo) : undefined}
        }
        // An explicit full drain already requests every original cell.
        // Never pay for an inverse rank search at each such position.
        function visitCells(t,take) {
            let j=0
            for (let i=0;i<n;i++) {
                const g=i-shift
                if (j<t && g>=from && g<to && starts.count(g,g+1,1)) {
                    if (take(i+j,undefined,starts.refs(g))===false) return
                    j++
                }
                if (take(i+j,i)===false) return
            }
        }
        function clip(offset,first,last,length) {
            const lo=first-shift,hi=last+1-shift
            return ranges(starts.clip(lo,hi))(length,lo,hi,shift-offset)
        }
        const summary=()=>starts.summary(from,to)
        return {...ordered(n,count,group),visitCells,clip,summary}
    }
    return range
}
