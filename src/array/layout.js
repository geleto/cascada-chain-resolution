// A decided span has an exact indexed width. An undecided part carries
// bounds, the supplier and its own blocker. No simulated completion widths.
import * as R from "./rope.js"
import * as S from "./scatter.js"
import { LIMIT } from "./coordinates.js"
import { HOLE, ABSENT, choice, held, OK, ORDINARY } from "./facts.js"
import { block } from "./evidence.js"

export function fixed(data,gaps,rejection) {
    return {data,lo:data.length,hi:data.length,gaps,rejection}
}

export function variable(blockers,lo=0,hi=LIMIT,mayLose=true) {
    return {lo,hi,blockers,mayLose}
}

export function compose(parts) {
    if (parts.length===1) return {...parts[0]}
    let lo=0,hi=0,blockers,mayLose=false,structural=false,moving=false,shifted=false
    const builder=new R.Builder()
    for (const part of parts) {
        lo+=part.lo
        hi+=part.hi
        mayLose ||= !!part.mayLose
        structural ||= !!part.gaps
        moving ||= !!part.frontier
        shifted ||= !!part.movement
        if (part.data) builder.append(part.data)
        else blockers=block(blockers,part.blockers)
    }
    if (!blockers) {
        const value=fixed(builder.finish(),structural && !moving && lo<=LIMIT ?
            S.expand(parts.map(p=>({length:p.lo,set:p.gaps})),lo) : undefined)
        if (moving) S.seam(parts,value)
        if (shifted) {
            let front=0
            value.movement=[]
            for (const part of parts) {
                const back=lo-front-part.lo
                value.selector=block(value.selector,part.selector)
                members(part,b=>value.movement.push(shift(b,front,back)),true)
                front+=part.lo
            }
        }
        if (mayLose) {
            value.mayLose=true
            value.blockers=parts.reduce((a,p)=>block(a,p.blockers),undefined)
        }
        return positionStarts(value,parts)
    }
    // Keep adjacent settled pieces together. The length of the unresolved
    // prefix need not be known to prove a cut inside this suffix.
    const terms=[]
    let decided=[]
    for (const p of parts.flatMap(p => p.terms ?? p)) {
        if (p.data) decided.push(p)
        else {
            if (decided.length) terms.push(compose(decided))
            terms.push(p)
            decided=[]
        }
    }
    if (decided.length) terms.push(compose(decided))
    const value=positionStarts({lo,hi,terms,blockers,mayLose},parts)
    if (!value.startSpan && (structural || moving)) S.seam(parts,value)
    // Expose the two fixed ends for the next edit. Join an unresolved
    // interior by reference. Appending a new choice never copies all the
    // old choices. Group bounds also allow a point to skip the interior.
    if (terms.length>3) {
        const a=terms[0].data ? 1 : 0,b=terms.at(-1).data ? terms.length-1 : terms.length
        const ends=(terms[0].data ? terms[0].lo : 0)+(terms.at(-1).data ? terms.at(-1).lo : 0)
        terms.splice(a,b-a,{pieces:terms.slice(a,b),lo:lo-ends,hi:hi-ends})
    }
    return value
}

// L1 scans the selected groups. The stack contains no array payloads
// other than the ranges still needed for this projection. Reverse the
// order of a group and the orientation of each child independently.
export function *segments(part,rear=false,point) {
    const work=[{pieces:part.terms ?? [part],hi:part.hi}]
    let near=0,far=0
    while (work.length && (point===undefined || near<=point)) {
        const p=work.pop()
        if (!p.pieces || work.length && point!==undefined && far+p.hi<=point) {
            yield p
            near+=p.lo
            far+=p.hi
        } else {
            const {pieces,flipped}=p
            for (let i=0;i<pieces.length;i++) {
                const child=pieces[rear!==!!flipped ? i : pieces.length-1-i]
                work.push(flipped ? backwards(child) : child)
            }
        }
    }
}

// A contiguous block of proved starts can move as one interval. This
// proof describes only ordinals. The captured selection still supplies
// the diagnostic and all support tests after its control refines.
function positionStarts(value,parts) {
    let lo=0,hi=0,span
    for (const piece of parts) {
        let block=piece.startSpan
        if (piece.gaps && lo!==hi && !block) {
            const index=S.order(piece.gaps,piece.lo)
            if (index.count(piece.lo)===piece.lo && index.count()===piece.lo)
                block={lo:0,hi:0,count:piece.lo,index}
        }
        if (block) {
            if (span) return value
            span={...block,lo:lo+block.lo,hi:hi+block.hi}
        } else if (piece.gaps || piece.gapChoice) return value
        lo+=piece.lo
        hi+=piece.hi
    }
    if (span) value.startSpan=span
    return value
}

export function coveredStarts(part,from,to) {
    if (part.terms?.length!==2 || from===to || to>part.lo) return
    const [prefix,body]=part.terms
    if (!body.gaps || from<prefix.hi || prefix.gaps || prefix.gapChoice) return
    const low=from-prefix.hi,high=to-prefix.lo
    const index=S.order(body.gaps,body.lo)
    if (index.count(high)-index.count(low)!==high-low) return
    const cell=held(part.blockers)
    cell.present=undefined
    return {...fixed(R.span(to-from,cell)),startSpan:{lo:0,hi:0,count:to-from,blockers:part.blockers}}
}

export function backwards(part) {
    if (part.pieces) return {...part,flipped:!part.flipped}
    if (part.ends && !part.data) {
        return {...part,ends:{front:part.ends.rear,rear:part.ends.front},
            movement:part.movement.toReversed().map(reflect)}
    }
    if (part.data) {
        const output=fixed(R.reverse(part.data),S.reflect(part.gaps,part.lo),part.rejection)
        if (part.ends) output.ends={front:part.ends.rear,rear:part.ends.front}
        if (part.surviving) {
            output.surviving=part.surviving
            output.gapChoice=part.gapChoice
        }
        if (part.movement) {
            output.selector=part.selector
            output.movement=part.movement.toReversed().map(reflect)
            output.mayLose=part.mayLose
            output.blockers=part.blockers
        }
        return output
    }
    return part.terms ? {...part,terms:part.terms.toReversed().map(backwards)} : {...part}
}

function reflect(b) {
    return {...b,data:R.reverse(b.data),lo:b.rear,hi:b.far,rear:b.lo,far:b.hi,
        left:b.right,right:b.left}
}

function shift(b,front,back) {
    const band={...b,lo:b.lo+front,hi:b.hi+front,rear:b.rear+back,far:b.far+back}
    if (b.left!==undefined) {
        band.left+=front
        band.right+=back
    }
    return band
}

// Bound the surviving suppliers by both cuts. A later append must not
// bring back an excluded destination. Retain no fully excluded input.
function trim(b,i,end) {
    const back=b.data.length-end
    return {...b,data:R.restrict(b.data,i,end),lo:b.lo+i,hi:b.hi+i,
        rear:b.rear+back,far:b.far+back}
}

export function selectionBands(output,part,i,j) {
    output.movement=[]
    const back=part.lo-j
    for (const b of part.movement) {
        const left=Math.max(i,b.left ?? 0),right=Math.max(back,b.right ?? 0)
        const from=Math.max(0,left-b.hi),end=b.data.length-Math.max(0,right-b.far)
        if (from>=end || left+right>=part.lo) continue
        const band=shift(trim(b,from,end),-i,-back)
        band.left=left-i
        band.right=right-back
        output.movement.push(band)
        if (band.data.marked && (band.left>band.lo || band.right>band.rear)) {
            output.mayLose=true
            output.blockers=part.selector
        }
    }
    if (output.movement.length) output.selector=part.selector
}

// Guaranteed source occurrences. Credit and comparisons consult these
// ranges, independently of exact placement and indexed value agreement.
export function members(part,take,possible=false) {
    if (part.movement) {
        for (let band of part.movement) {
            if (!possible && band.left!==undefined) {
                const i=Math.max(0,band.left-band.lo)
                const end=band.data.length-Math.max(0,band.right-band.rear)
                if (i>=end) continue
                band=trim(band,i,end)
            }
            if (take(band)===false) return false
        }
        return true
    }
    if (part.data) return take({data:part.data,lo:0,hi:0,rear:0,far:0})
    let lo=0,hi=0
    for (const piece of segments(part)) {
        if (piece.data && take({data:piece.data,lo,hi,rear:part.lo-lo-piece.lo,
            far:part.hi-hi-piece.hi})===false) return false
        lo+=piece.lo
        hi+=piece.hi
    }
    return true
}

export function insertAnywhere(before,items,selector) {
    const k=items.length,n=before.lo
    if (!n) return fixed(items,before.gaps,before.rejection)
    const possible=R.fold(R.join(before.data,items),{
        run:x=>!!(x?.blockers || x?.origins || x?.ownFailure || x?.members),
        combine:(x,y)=>x||y
    })
    const unknown=held(selector,undefined,possible ? OK|ORDINARY : OK)
    if (before.data.present===n && items.present===k) unknown.present=true
    else unknown.present=undefined
    const result=fixed(R.span(n+k,unknown),undefined,before.rejection)
    result.movement=[
        {data:before.data,lo:0,hi:k,rear:0,far:k},
        {data:items,lo:0,hi:n,rear:0,far:n}
    ]
    result.selector=selector
    if (before.gaps) {
        result.gapChoice=selector
        result.surviving=S.summarize(before.gaps,0,n,true)
        result.ends=S.insertEnds(S.ends(before.gaps,n),k,false)
    }
    return result
}

// Subsequent independent starts must not multiply a preceding edit's
// projections. Carry a bound for the conditional contribution and move
// each surviving span as a range. The issuing link still owns the exact
// uses and supports for refinement.
export function insertBand(part,k,selector,omit,front,rear) {
    const blockers=block(selector,part.blockers)
    const next=variable(blockers,part.lo+(omit ? 0 : k),part.hi+k,omit || part.mayLose)
    next.ends=S.insertEnds(part.ends ?? S.ends(part.gaps,part.lo),k,omit,
        front,rear,front,rear)
    next.surviving=part.surviving ?? S.summarize(part.gaps,0,part.lo,true)
    next.gapChoice=blockers
    next.rejection=part.rejection
    next.movement=[]
    members(part,b=>{
        next.movement.push({...b,hi:b.hi+k,far:b.far+k})
    })
    return next
}

function candidates(data,i,lo,hi,selector) {
    const a=Math.max(0,i-hi),b=Math.min(data.length,i-lo+1)
    if (a>=b) return
    if (b===a+1) return R.at(data,a) ?? HOLE
    return R.fold(R.restrict(data,a,b),{
        run:cell=>cell ?? HOLE,
        combine:(x,y)=>choice(x,y,selector)
    })
}

// Each band contributes a closed interval of possible suppliers in the
// requested orientation. A bound miss consumes neither slots nor gaps.
export function cellAt(part,i,rear=false) {
    if (i<0 || i>=part.hi || i>=LIMIT) return ABSENT
    if (part.uniform && i<part.lo) return part.uniform
    if (part.data && !part.movement) return R.at(part.data,i,rear) ?? HOLE
    const selector=part.selector ?? part.blockers
    let answer=i>=part.lo ? ABSENT : undefined
    function add(cell) {
        if (cell) answer=answer ? choice(answer,cell,selector) : cell
    }
    if (part.movement) {
        if (!part.data) add({...held(selector),present:undefined})
        for (const b of part.movement) {
            if (b.left!==undefined && (i<(rear ? b.right : b.left) || i>=part.hi-(rear ? b.left : b.right)))
                continue
            add(candidates(rear ? R.reverse(b.data) : b.data,i,
                b.unordered ? i-b.data.length+1 : rear ? b.rear : b.lo,
                b.unordered ? i : rear ? b.far : b.hi,selector))
        }
    } else {
        let lo=0,hi=0
        for (const t of segments(part,rear,i)) {
            if (lo>i) break
            if (t.data) add(candidates(rear ? R.reverse(t.data) : t.data,i,lo,hi,selector))
            else if (t.uniform && i<hi+t.hi) add(t.uniform)
            else if (i<hi+t.hi) {
                const pending=held(t.blockers)
                pending.present=undefined
                add(pending)
            }
            lo+=t.lo
            hi+=t.hi
        }
    }
    return answer ?? ABSENT
}

// A front write independent of the unsettled width. The protected
// outer prefix remains readable. Clip the uncertain contribution before
// adjoining this position, so later growth cannot resurrect a payload.
export function fixedFront(part,lo,hi,cell) {
    const {blockers}=part
    const first=part.terms?.[0]
    let head=first?.data ? first.data : R.span(0)
    if (head.length<hi) {
        const unknown=held(blockers)
        unknown.present=undefined
        head=R.join(head,R.span(hi-head.length,part.uniform ?? unknown))
    }
    const changed=R.join(R.join(R.restrict(head,0,lo),R.span(hi-lo,cell)),R.restrict(head,hi,head.length))
    if (!lo && hi===part.hi && part.lo===part.hi && part.frontier)
        return {...fixed(changed,undefined,part.rejection),frontier:part.frontier,blockers}
    const rest=variable(blockers,part.lo-head.length,part.hi-head.length,part.mayLose)
    if (part.uniform) rest.uniform=part.uniform
    return {...part,terms:[fixed(changed),rest],uniform:undefined}
}

export function endSpan(part,k,rear) {
    if (k<0) return
    if (part.data) {
        const i=rear ? part.lo-k : 0,j=i+k
        const gaps=S.select(part.gaps,{i,j,first:i+Number(rear),last:j-Number(!rear)})
        return fixed(R.restrict(part.data,i,j),gaps)
    }
    const first=rear ? part.terms?.at(-1) : part.terms?.[0]
    if (first?.data && k<=first.lo) return endSpan(first,k,rear)
}

// A fixed prefix/suffix crop does not need the width of the intervening
// contributions. Keep that interior shared, including its own blockers.
// Endpoints with structural obligations need the ordinary cut projection.
export function crop(part,left,right) {
    if (!part.terms || part.frontier || part.gapChoice || part.startSpan || part.movement) return
    const terms=part.terms.slice()
    const n=terms.length-1,a=terms[0],b=terms[n]
    if (a?.gaps || b?.gaps || a?.movement || b?.movement) return
    if (left && (!a?.data || left>a.lo) || right && (!b?.data || right>b.lo)) return
    if (left) terms[0]=fixed(R.restrict(a.data,left,a.lo))
    if (right) terms[n]=fixed(R.restrict(b.data,0,b.lo-right))
    return {...part,terms,lo:part.lo-left-right,hi:part.hi-left-right,
        rejection:undefined,mayReject:undefined,certainRejection:undefined}
}

// A supplier run can enter at its earliest destination and leave after
// its latest one. Between such events neither endpoint crosses a run
// boundary. An unresolved part need not be visited once per address.
export function extent(part,i,rear) {
    let step=i<part.lo ? part.lo-i : i<part.hi ? part.hi-i : Infinity
    function boundary(data,offset) {
        if (i<offset) step=Math.min(step,offset-i)
        else if (data) step=Math.min(step,R.remaining(data,i-offset,rear))
    }
    if (part.movement) {
        for (const b of part.movement) if (!b.unordered) {
            if (b.left!==undefined) {
                boundary(undefined,rear ? b.right : b.left)
                boundary(undefined,part.hi-(rear ? b.left : b.right))
            }
            boundary(b.data,rear ? b.rear : b.lo)
            boundary(b.data,rear ? b.far : b.hi)
        }
    } else if (part.data) boundary(part.data,0)
    else if (part.terms) {
        let lo=0,hi=0
        for (const t of segments(part,rear,i)) {
            boundary(t.data,lo)
            boundary(t.data,hi)
            lo+=t.lo
            hi+=t.hi
            if (!t.data) boundary(undefined,hi)
        }
    }
    return step
}

// A selection inside the proved minimum length. Keep each choice of
// presence and status even when its point values agree. Project spans
// to their next supplier change rather than visiting numeric holes.
export function inside(part,from,to) {
    const out=new R.Builder()
    for (let i=from;i<to;) {
        const n=Math.min(to-i,extent(part,i,false))
        out.append(R.span(n,cellAt(part,i)))
        i+=n
    }
    const result=fixed(out.finish())
    let lo=0,hi=0
    for (const piece of segments(part)) {
        if (piece.gaps || piece.gapChoice) result.gapChoice=part.blockers
        if (piece.mayLose && hi+piece.hi>from && lo<to) {
            result.mayLose=true
            result.blockers=part.blockers
        }
        lo+=piece.lo
        hi+=piece.hi
    }
    return result
}

// Drop a known prefix across one unsettled boundary. The uncertainty
// belongs to the cropped piece only. A guaranteed tail remains a range.
export function dropFront(part,k) {
    if (!part.terms || k>part.lo) return
    const pieces=[...segments(part)]
    let lo=0,hi=0
    for (const [i,piece] of pieces.entries()) {
        const end=lo+piece.lo
        if (lo<=k && end>=k && piece.data && !piece.gaps) {
            const a=k-lo
            const d=hi-lo
            const head=d ? [variable(part.blockers,0,d,part.mayLose)] : []
            return compose([...head,fixed(R.restrict(piece.data,a,piece.lo)),...pieces.slice(i+1)])
        }
        lo=end
        hi+=piece.hi
    }
}
