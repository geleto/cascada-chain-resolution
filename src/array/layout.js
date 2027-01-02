// A decided span has an exact indexed width. An undecided part carries
// bounds, the supplier and its own blocker. No simulated completion widths.
import * as R from "./rope.js"
import * as S from "./scatter.js"
import { densify, resize, written } from "./edit.js"
import { LIMIT, boundary, successfulUpper } from "./coordinates.js"
import { HOLE, ABSENT, choice, dense, unresolvedSlot, reduceUses, unnamed } from "./facts.js"
import { block, union, unresolved, evidence, combine } from "./evidence.js"

export function fixed(data,gaps,rejection) {
    return {data,lo:data.length,hi:data.length,gaps,rejection:rejection && report(rejection)}
}

export function variable(blockers,lo=0,hi=LIMIT,mayLose=true) {
    // Width zero decides every indexed fact. The same input can
    // still select an unplaced loss or a rejection on that empty span.
    if (hi===0) return {...fixed(R.span(0)),blockers}
    return {lo,hi,blockers,mayLose}
}

// An unresolved selection can discard a gap, retain it, or move it.
// Its width alone says nothing about the presence of that contribution.
export function region(part,blockers,lo,hi) {
    const next=variable(block(part.blockers,blockers),lo,hi,hi>0)
    if (S.unplaced(part).possible) next.gapChoice=next.blockers
    return next
}

// A receiver can owe a rejection before any of its causes are known.
// Keep the lower bound on presence with the corresponding evidence.
export function report(origins,blockers,required=true) {
    return {...evidence(origins,origins,blockers),required}
}

export function copied(part) {
    if (!part.rejection) return part
    const {rejection,...copy}=part
    return copy
}

// This is the only carry from a receiver to its successor. Recovery,
// movement and the cut shared with a removed batch concern the data.
export function onReceiver(before,part) {
    const prior=before.rejection,added=part.rejection
    if (!prior || prior===added) return part
    // Only this write can prove that a missing rejection implies a
    // stored Error. A later overwrite may keep just the rejection.
    const rejection=added ? {...combine(prior,added),required:prior.required || added.required,
        orStored:added.orStored} : prior.orStored ? {...prior,orStored:false} : prior
    return {...part,rejection}
}

// A replacement supersedes all indexed projections, including membership
// proofs. Its original gap coordinates and receiver duties still apply.
function replaceIndexed(before,part) {
    part.gaps=before.gaps
    if (S.moving(before)) {
        part.blockers=block(before.blockers,part.blockers)
        part.frontier=before.frontier
        part.surviving=before.surviving
        part.gapChoice=before.gapChoice
        if (before.omission) part.omission=true
    }
    return part
}

// A hidden supplier can still be a marker. Include both explicit
// runs and the possibility already attributed to unresolved intervals.
export function mayMark(part) {
    return !!part.mayLose || members(part,b=>!b.data.marked && !b.data.mayMark,true)===false
}

export function hiddenCells(part,control) {
    const key=block(control,block(part.selector,part.blockers))
    return replaceIndexed(part,variable(key,part.lo,part.hi,mayMark(part)))
}

export function replaceCells(before,data,from=0,to=data.length) {
    const next=fixed(data)
    if (before.movement && (from || to<data.length)) replacementBands(before,next,from,to)
    return replaceIndexed(before,next)
}

// A write over the entire issued extent removes every old supplier,
// including a conditional occupant. Only the optional tail needs width.
export function filled(part,cell,token) {
    const {lo,hi,blockers}=part
    const front=fixed(written(R.span(lo,cell),token,0))
    if (lo===hi) return replaceIndexed(part,front)
    if (token!==undefined) cell={...cell,token}
    const rest={...variable(blockers,0,hi-lo,false),uniform:cell}
    if (!lo) return replaceIndexed(part,rest)
    return replaceIndexed(part,{lo,hi,blockers,terms:[front,rest],uniform:cell})
}

// Restrict an independent choice to its own part of a concatenation.
// Keep confirmed occurrences when the alternatives share indexed storage.
// A lost correlation may widen a bound, never erase a contribution.
export function alternatives(parts,selector) {
    if (parts.length===1) return parts[0]
    const [first]=parts
    let lo=Infinity,hi=0,blockers=selector,structural=false
    let same=!!first.data && !first.movement,certain=true,allReject=true,anyReject=false
    let gap=Infinity,rear=Infinity
    for (const p of parts) {
        lo=Math.min(lo,p.lo)
        hi=Math.max(hi,p.hi)
        blockers=block(blockers,block(p.blockers,p.selector))
        same &&= p.data===first.data && !p.movement
        structural ||= mayMark(p)
        const loss=S.unplaced(p)
        gap=Math.min(gap,loss.low)
        if (loss.possible) rear=Math.min(rear,S.moving(p) ? 0 : S.first(S.reflect(p.gaps,p.lo)))
        certain &&= loss.certain
        anyReject ||= !!p.rejection
        allReject &&= !!p.rejection?.required
    }
    const part=same ? fixed(first.data) : variable(blockers,lo,hi,structural)
    if (!same && parts.every(packed)) part.packed=true
    // Growth and its failure keep the exact same old placements.
    // Preserve that shared prefix independently of either gap image.
    const head=p=>p.data ? p : p.terms?.[0]
    const front=head(first)
    if (!same && front?.data && front.lo && parts.every(p=>{
        const a=head(p)
        return a?.data===front.data && a.movement===front.movement && a.movingControl===front.movingControl
    })) {
        const tail=variable(blockers,lo-front.lo,hi-front.lo,structural)
        const extra=parts.find(p=>p.hi>front.lo)
        if (extra?.terms?.length===2 && parts.every(p=>p===extra || p.hi===front.lo))
            tail.uniform=extra.terms[1].uniform
        part.terms=[indexedPart(front),tail]
    }
    if (gap!==Infinity) {
        part.blockers=blockers
        // All alternatives can keep the same clean prefix. A failed
        // growth, for instance, adds its loss only at the old end.
        const point={...S.possibleLoss(hi,blockers),lo:gap,hi:hi-rear,rear,far:hi-gap}
        if (certain) point.choice=undefined
        part.frontier=[point]
    }
    if (anyReject) part.rejection=report(undefined,blockers,allReject)
    return part
}

export function compose(parts) {
    if (parts.length===1) return {...parts[0]}
    let lo=0,hi=0,blockers,mayLose=false,structural=false,moving=false,shifted=false,decidedWidth=true
    const builder=new R.Builder()
    for (const part of parts) {
        lo+=part.lo
        hi+=part.hi
        mayLose ||= !!part.mayLose
        structural ||= !!part.gaps
        moving ||= !!S.moving(part)
        shifted ||= !!part.movement
        if (part.data) builder.append(part.data)
        else {
            decidedWidth=false
            blockers=block(blockers,part.blockers)
        }
    }
    if (decidedWidth) {
        const value=fixed(builder.finish(),structural && lo<=LIMIT ?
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
        return value
    }
    // Keep adjacent settled pieces together. The length of the unresolved
    // prefix need not be known to prove a cut inside this suffix.
    const terms=[]
    let decided=[]
    // A reversal can give the same slots two possible orientations
    // for their holes. Group that occurrence projection with its terms.
    const termsOf=p=>{
        if (!p.terms) return p
        if (p.movement) return {lo:p.lo,hi:p.hi,pieces:p.terms,movement:p.movement,packed:p.packed}
        return p.packed ? p.terms.map(t=>t.data || t.packed ? t : {...t,packed:true}) : p.terms
    }
    for (const p of parts.flatMap(termsOf)) {
        if (p.data) decided.push(p)
        else {
            if (decided.length) terms.push(compose(decided))
            terms.push(p)
            decided=[]
        }
    }
    if (decided.length) terms.push(compose(decided))
    const value={lo,hi,terms,blockers,mayLose}
    // Flattening the terms can hide a proof about their whole interval.
    // Use the supplied bounds here without walking earlier groups.
    if (parts.every(knownPacked)) value.packed=true
    if (structural || moving) S.seam(parts,value,moving ? undefined : terms)
    if (moving && !structural && parts.every(p=>p.omission || p.lo===p.hi && !p.gaps && !S.moving(p)))
        value.omission=true
    // Expose the two fixed ends for the next edit. Join an unresolved
    // interior by reference. Appending a new choice never copies all the
    // old choices. Group bounds also allow a point to skip the interior.
    if (terms.length>3) {
        const a=terms[0].data ? 1 : 0,b=terms.at(-1).data ? terms.length-1 : terms.length
        const ends=(terms[0].data ? terms[0].lo : 0)+(terms.at(-1).data ? terms.at(-1).lo : 0)
        const pieces=terms.slice(a,b)
        terms.splice(a,b-a,{pieces,lo:lo-ends,hi:totalUpper(pieces)})
    }
    return value
}

// L1 scans the selected groups. The stack contains no array payloads
// other than the ranges still needed for this projection. Reverse the
// order of a group and the orientation of each child independently.
export function *segments(part,rear=false,point,occurrences=false) {
    const work=[{pieces:part.terms ?? [part],hi:part.hi}]
    let near=0,far=0
    while (work.length && (point===undefined || near<=point)) {
        const p=work.pop()
        if (!p.pieces || occurrences && p.movement || work.length && point!==undefined && far+p.hi<=point) {
            yield p
            near+=p.lo
            far+=p.hi
        } else {
            const {pieces,flipped}=p
            for (let i=0;i<pieces.length;i++) {
                let child=pieces[rear!==!!flipped ? i : pieces.length-1-i]
                if (p.packed && !child.data && !child.packed) child={...child,packed:true}
                const term=p.qualifier ? qualified(child,p.qualifier) : child
                work.push(flipped ? backwards(term) : term)
            }
        }
    }
}

// A cut wholly inside a dense region of singleton gaps owes one Error
// for any width of the moving prefix. The exact causes can still vary.
export function coveredGaps(part,from,to) {
    if (part.terms?.length!==2 || from===to || to>part.lo) return
    const [prefix,body]=part.terms
    if (!body.gaps || from<prefix.hi || prefix.gaps || prefix.gapChoice) return
    const low=from-prefix.hi,high=to-prefix.lo
    const selected=S.coveredWindow(body.gaps,low,high-1,prefix.hi-prefix.lo,prefix.blockers)
    if (!selected) return
    const cell=unresolvedSlot(part.blockers)
    const window={...selected,lo:0,hi:0,rear:1,far:1}
    return {...fixed(R.span(to-from,cell)),frontier:[window],blockers:part.blockers}
}

// A changing width can hide the occupants without hiding the fact that
// every in-range position is present. Fixed storage derives this from its
// runs. Only an unresolved contribution needs the proof separately.
function knownPacked(part) {
    if (part.data) return part.data.present===part.lo
    return part.packed || !part.hi || part.uniform?.present
}
export function packed(part) {
    if (knownPacked(part)) return true
    if (part.terms) {
        for (const piece of segments(part)) if (!packed(piece)) return false
        return true
    }
    return false
}

// Copying methods create an explicit undefined for a copied hole.
// Apply that transformation to every supplier, including a moving one.
export function denseCopy(part) {
    return mapLayout(part,densify,dense)
}

// A qualified join is still one shared group. Carry its prefix to
// the selected spans only, including through nested joins and reversal.
export function qualified(part,prefix) {
    const place=x=>x?.token===undefined ? x : {...x,token:prefix+typeof x.token+":"+x.token}
    return mapLayout(part,data=>R.named(data,place),place,{prefix})
}

// The same placement transformation applies to storage and to every
// supplier of an indexed answer. Walk grouped issuance history iteratively.
export function mapLayout(part,map,slot,{prefix,mayMark}={}) {
    const output={...part}
    const work=[output]
    while (work.length) {
        const next=work.pop()
        if (next.movement) next.movement=next.movement.map(b=>({...b,data:map(b.data)}))
        if (prefix && next.pieces) {
            next.qualifier=next.qualifier ? prefix+"string:"+next.qualifier : prefix
            continue
        }
        if (next.data) next.data=map(next.data)
        else if (map===densify) next.packed=true
        // A failed expansion can mark an unknown member inside a
        // group. A reversal can bring that group to the front.
        else if (mayMark && next.hi && !next.clean) next.mayLose=true
        if (next.uniform) next.uniform=slot(next.uniform)
        if (next.survivor) next.survivor={...next.survivor,data:map(next.survivor.data)}
        if (next.erasure) next.erasure={...next.erasure,data:map(next.erasure.data)}
        for (const key of ["terms","pieces"]) if (next[key])
            next[key]=next[key].map(child=>{
                const copy={...child}
                work.push(copy)
                return copy
            })
    }
    return output
}

export function backwards(part,alternatives=false) {
    if (part.pieces) return {...part,flipped:!part.flipped,
        movement:part.movement?.toReversed().map(reflect)}
    part=S.relativeSupport(part)
    // A front-only presence proof cannot apply at the opposite end.
    const {prefix,...output}=part
    if (part.data) output.data=R.reverse(part.data)
    if (part.erasure) {
        if (part.erasure.compressed) delete output.erasure
        else output.erasure={...part.erasure,data:R.reverse(part.erasure.data)}
    }
    if (part.gaps) output.gaps=S.reflect(part.gaps,part.lo)
    if (part.frontier) output.frontier=Array.from(part.frontier,S.reverseEntry).reverse()
    if (part.movement) output.movement=part.movement.toReversed().map(reflect)
    else if (alternatives && part.data)
        output.movement=[{data:output.data,lo:0,hi:0,rear:0,far:0,fromRear:true}]
    if (part.terms) output.terms=part.terms.toReversed().map(x=>backwards(x))
    return output
}

function reflect(b) {
    return {...b,data:R.reverse(b.data),lo:b.rear,hi:b.far,rear:b.lo,far:b.hi,
        left:b.right,right:b.left,fromRear:b.fromRear===undefined ? undefined : !b.fromRear}
}

export function shift(b,front,back,hi=front,far=back) {
    const band={...b,lo:b.lo+front,hi:b.hi+hi,rear:b.rear+back,far:b.far+far}
    if (b.left!==undefined) {
        band.left+=front
        band.right+=back
    }
    return band
}

// Bound the surviving suppliers by both cuts. A later append must not
// bring back an excluded destination. Retain no fully excluded input.
// Trim a band or inspect a single member. For a run of holes the
// sequence can still be read from either end if reflection is a no-op.
export function bounds(b,front,back) {
    if (b.reversible) {
        const low=Math.min(front,back),high=Math.max(front,back)
        return {lo:b.lo+low,hi:b.hi+high,rear:b.rear+low,far:b.far+high}
    }
    return {lo:b.lo+front,hi:b.hi+front,rear:b.rear+back,far:b.far+back}
}
function trim(b,i,end) {
    return {...b,data:R.restrict(b.data,i,end),...bounds(b,i,b.data.length-end)}
}

// An open width may put the only occupant at its center. In that
// case no write occurs. Mirror only the bounds of clean hole runs.
// Slot values and all occupied suppliers keep their ordinary projection.
export function includeStationaryHoles(part) {
    let changed=false
    const bands=[]
    members(part,b=>{
        if (b.data.present===b.data.length) return bands.push(b)
        function append(x,k,i) {
            const span=trim(b,i,i+k)
            if (!x?.present && !x?.ownFailure && !span.unfixed) {
                const {lo,hi,rear,far}=span
                if (k>1 || lo!==rear || hi!==far) {
                    changed=true
                    span.lo=span.rear=Math.min(lo,rear)
                    span.hi=span.far=Math.max(hi,far)
                    if (k>1) span.reversible=true
                }
            }
            bands.push(span)
        }
        if (!b.data.present && R.fold(b.data,{run:x=>!x || x.present===false && !x.ownFailure,
            combine:(a,b)=>a && b})) append(HOLE,b.data.length,0)
        else R.visitRuns(b.data,append)
    },true)
    if (changed) {
        // A fixed end can still prove the presence of a hole, but
        // only the movement carries its possible occurrence names.
        const place=x=>x?.present===false && !x.ownFailure ? unnamed(x) : x
        if (part.terms) part.terms=part.terms.map(t=>mapLayout(t,d=>R.named(d,place),place))
        part.movement=bands
    }
}

// Clip every occurrence in its original coordinates. A cut rebases
// the survivors, a replacement shifts just one side, and an indexed
// write leaves the positions of every survivor unchanged.
function retain(before,after,front,back,frontShift=0,rearShift=0) {
    for (const b of before.movement) {
        const left=Math.max(front,b.left ?? 0),right=Math.max(back,b.right ?? 0)
        let from=Math.max(0,left-b.hi),end=b.data.length-Math.max(0,right-b.far)
        if (b.reversible) {
            from=Math.min(from,b.data.length-end)
            end=b.data.length-from
        }
        if (from>=end || left+right>=before.hi) continue
        const band=trim(b,from,end)
        band.left=left
        band.right=right
        after.movement.push(frontShift || rearShift ? shift(band,frontShift,rearShift) : band)
        if ((band.data.marked || band.data.mayMark) && (left>band.lo || right>band.rear)) {
            after.mayLose=true
            after.blockers=block(before.blockers,before.selector)
        }
    }
}

export function selectionBands(output,part,i,j) {
    if (i===j) return
    output.movement=[]
    const back=part.lo-j
    retain(part,output,i,back,-i,-back)
    if (output.movement.length) output.selector=part.selector
}

// A fixed end can coexist with a moving interior. Replace that
// end in both projections before exposing the next version.
export function replaceEnd(part,index,term) {
    const next={...part,uniform:undefined,terms:part.terms.with(index,term)}
    if (!part.movement) return next
    next.movement=[]
    retain(part,next,index ? 0 : term.lo,index ? term.lo : 0)
    const lo=part.lo-term.lo,hi=part.hi-term.lo
    members(term,b=>next.movement.push(index ? shift(b,lo,0,hi,0) : shift(b,0,lo,0,hi)),true)
    return next
}

export function replacementBands(before,after,from,to) {
    after.movement=[]
    after.selector=before.selector
    const n=before.lo,back=n-to,delta=after.lo-n,k=to-from+delta
    if (from) retain(before,after,0,n-from,0,delta)
    if (k) after.movement.push({data:R.restrict(after.data,from,from+k),lo:from,hi:from,rear:back,far:back})
    if (back) retain(before,after,to,0,delta)
}

// On a variable extent a fixed anchor may instead be exact from
// the rear. Split at the first and last possible cut in either
// direction. The inserted positions have the same two bounds.
export function insertionBands(part,out,i,items,last=i) {
    if (part.data && !part.movement) return
    if (part.mayLose) {
        out.mayLose=true
        out.blockers=part.blockers
    }
    const k=items.length
    out.selector=part.selector
    if (!k) {out.movement=part.movement;return}
    const bands=out.movement=[]
    const rear=part.lo-i,far=part.hi-last
    members(part,b=>{
        // An optional location in one term need not be occupied when
        // the joined Array reaches that position. Another term can fill
        // it. Carry only unconditional suppliers across that boundary.
        if (!part.movement && b.left!==undefined) {
            if (b.data.marked || b.data.mayMark) out.mayLose=true
            b=guaranteed(b)
            if (!b) return
        }
        let start=0
        const leftEnd=Math.max(i-b.hi,b.rear+b.data.length-far)
        const rightStart=Math.min(last-b.lo,b.far+b.data.length-rear)
        const cuts=b.reversible ? [b.data.length] : [leftEnd,rightStart,b.data.length]
        for (const limit of cuts) {
            const end=Math.min(b.data.length,limit)
            if (end<=start) continue
            const piece=trim(b,start,end)
            const left=end<=leftEnd,right=start>=rightStart
            const next=shift(piece,right ? k : 0,left ? k : 0,left ? 0 : k,right ? 0 : k)
            if (b.left!==undefined) {
                next.left=b.left+(b.left>=last ? k : 0)
                next.right=b.right+(b.right>=far ? k : 0)
            }
            bands.push(next)
            start=end
        }
    },true)
    bands.push({data:items,lo:i,hi:last,rear,far})
}

// Keep the portion of a moving range that survives both cuts for
// every position of its supplier.
export function guaranteed(band) {
    if (band.left===undefined) return band
    const first=Math.max(0,band.left-band.lo),last=Math.max(0,band.right-band.rear)
    const i=band.reversible ? Math.max(first,last) : first
    const end=band.data.length-(band.reversible ? i : last)
    if (i<end) return trim(band,i,end)
}

// After a contraction, the whole can have a tighter successful bound
// than the sum of independent pieces. Subtraction for a suffix needs
// that sum, so excess on a prefix cannot erase a known rear occurrence.
const totalUpper=terms=>terms.reduce((n,p)=>n+p.hi,0)

// Guaranteed source occurrences. Credit and comparisons consult these
// ranges, independently of exact placement and indexed value agreement.
export function members(part,take,possible=false) {
    if (part.movement) {
        for (const band of part.movement) {
            const range=possible ? band : guaranteed(band)
            if (range && take(range)===false) return false
        }
        return true
    }
    if (part.data) return take({data:part.data,lo:0,hi:0,rear:0,far:0})
    const total=part.terms ? totalUpper(part.terms) : part.hi
    function emit(band) {
        if (total<=part.hi) return take(band)
        // The opposite end also limits this rank. A loose bound on
        // an earlier term cannot make a guaranteed suffix optional.
        const room=part.hi-band.data.length
        return take({...band,hi:Math.min(band.hi,room-band.rear),far:Math.min(band.far,room-band.lo)})
    }
    let lo=0,hi=0
    for (const piece of segments(part,false,undefined,true)) {
        const rear=part.lo-lo-piece.lo,far=total-hi-piece.hi
        if (piece.movement) {
            if (!members(piece,b=>emit(shift(b,lo,rear,hi,far)),possible)) return false
        } else if (piece.data && emit({data:piece.data,lo,hi,rear,far})===false) return false
        lo+=piece.lo
        hi+=piece.hi
    }
    return true
}

// A pending insertion can translate old losses but cannot remove them.
// Retain their membership independently of the insertion's own outcome.
function insertedSupport(before,result,k,selector) {
    if (!before.gaps && !S.moving(before)) return
    result.blockers=block(before.blockers,selector)
    result.surviving=union(before.surviving,S.summarize(before.gaps,0,before.lo,true))
    result.gapChoice=before.gapChoice
    if (before.frontier) result.frontier=Array.from(before.frontier,p=>({...p,hi:p.hi+k,far:p.far+k,
        blockers:block(p.blockers,selector)}))
    if (before.gaps) {
        const first=S.first(before.gaps)
        const last=before.lo-S.first(S.reflect(before.gaps,before.lo))
        // The insertion can separate the two extremes. Keep their
        // individual bounds for a later crop from either end.
        for (const lo of first===last ? [first] : [first,last]) {
            // A fixed front gap can be farther from the rear on a
            // wider input, even before any items are inserted.
            const rear=before.lo-lo,far=before.hi-lo+k
            const refs=S.summarize(before.gaps,lo,lo,true)
            ;(result.frontier ??= []).push({lo,hi:lo+k,rear,far,refs,blockers:selector})
        }
    }
}

export function insertAnywhere(before,items,selector) {
    const k=items.length,n=before.lo
    if (!n) return fixed(items,before.gaps)
    const movement=[
        {data:before.data,lo:0,hi:k,rear:0,far:k},
        {data:items,lo:0,hi:n,rear:0,far:n}
    ]
    const result=movingLayout(n+k,selector,movement)
    insertedSupport(before,result,k,selector)
    return result
}

// Subsequent independent starts must not multiply a preceding edit's
// projections. Carry a bound for the conditional contribution and move
// each surviving span as a range. The issuing link still owns the exact
// uses and supports for refinement.
export function insertBand(part,items,selector,omit,at,veto) {
    // Join when an anchor is outside every possible tie. At exactly
    // the maximum length a terminal gap can still follow the items.
    if (at===0 || at < -part.hi) return compose([fixed(items),part])
    if (at>part.hi || at===part.hi && !S.unplaced(part).possible) return compose([part,fixed(items)])
    const k=items.length
    const blockers=block(selector,block(part.selector,part.blockers))
    // At zero width an ordinary failure still inserts the items,
    // even if a gap needs the start. An omission elsewhere leaves
    // at least one indexed position. A veto can keep zero.
    const minimum=omit && !veto && !part.lo && k ? 1 :
        part.lo+(omit || veto ? 0 : k)
    const next=variable(blockers,minimum,part.hi+k,!!part.mayLose)
    if (items.present===k && packed(part)) next.packed=true
    insertedSupport(part,next,k,selector)
    if (omit) next.gapChoice=block(part.gapChoice,selector)
    // When every possible gap is an omitted insertion, a gap excludes
    // maximum width, and minimum width implies a gap. Each insertion
    // supplies at least one cell. None introduces an indexed marker.
    if (!veto && (part.omission || omit && k && part.lo && part.lo===part.hi &&
        !S.unplaced(part).possible)) next.omission=true
    if (at!==undefined) {
        const lo=boundary(part.lo,at),hi=boundary(part.hi,at)
        const rear=at<0,edge=part.terms?.at(rear ? -1 : 0)
        // Keep a cut within either settled end on that same term.
        if (edge?.data && !edge.movement && !part.movement && Math.abs(at)<=edge.lo) {
            const i=rear ? edge.lo+at : at
            const data=R.join(R.restrict(edge.data,0,i),R.join(items,R.restrict(edge.data,i,edge.lo)))
            next.terms=part.terms.with(rear ? -1 : 0,fixed(data))
        } else {
            keepEnds(part,next,lo,part.lo-lo)
            insertionBands(part,next,lo,items,hi)
        }
        return next
    }
    next.movement=[]
    members(part,b=>{
        next.movement.push({...b,hi:b.hi+k,far:b.far+k})
    })
    if (!omit && !veto && k) next.movement.push({data:items,lo:0,hi:part.hi,rear:0,far:part.hi})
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

// The same supplier ranges produce point answers and the input to
// later positional edits. There is no placeholder value to expose if
// a later edit consumes the movement proof. Keep only the bands here,
// never a link to the surrounding frame or its receiver obligations.
function movingLayout(n,selector,movement) {
    const geometry={lo:n,hi:n,movement}
    const data=R.projected(0,n,(from,to)=>
        materialize(geometry,from,to,i=>fromBands(geometry,i,false,selector)),
        (i,rear)=>extent(geometry,rear ? n-1-i : i,rear))
    return {...fixed(data),selector,movement}
}


function fromBands(part,i,rear,selector,answer) {
    for (const b of part.movement) {
        if (b.left!==undefined && (i<(rear ? b.right : b.left) || i>=part.hi-(rear ? b.left : b.right)))
            continue
        const cell=candidates(rear ? R.reverse(b.data) : b.data,i,
            rear ? b.rear : b.lo,rear ? b.far : b.hi,selector)
        if (cell) answer=answer ? choice(answer,cell,selector) : cell
    }
    return answer ?? ABSENT
}

// Each band contributes a closed interval of possible suppliers in the
// requested orientation. A bound miss consumes neither slots nor gaps.
export function cellAt(part,i,rear=false) {
    if (i<0 || i>=part.hi || i>=LIMIT) return ABSENT
    if (part.uniform && i<part.lo) {
        // The payload can agree everywhere while a known end already
        // identifies the specific destination of the write.
        const edge=rear ? part.terms?.at(-1) : part.terms?.[0]
        return edge?.data && i<edge.lo ? R.at(edge.data,i,rear) ?? HOLE : part.uniform
    }
    if (part.data) return R.at(part.data,i,rear) ?? HOLE
    const selector=part.selector ?? part.blockers
    let answer=i>=part.lo ? ABSENT : undefined
    function add(cell) {
        if (cell) answer=answer ? choice(answer,cell,selector) : cell
    }
    if (part.movement) {
        // A guaranteed fixed destination is not obscured by the
        // variable spans on either side, even when a separate term
        // describes a known prefix or suffix.
        for (const band of part.movement) {
            // A fixed hit with no exclusion at the opposite end is
            // certain *if the slot exists*. After an append the new
            // suffix can occupy that slot instead.
            const b=!part.terms && i>=part.lo && (rear ? band.left : band.right)===0 &&
                i>=(rear ? band.right : band.left) ? band : guaranteed(band)
            if (!b) continue
            const lo=rear ? b.rear : b.lo,hi=rear ? b.far : b.hi
            if (lo===hi && i>=lo && i<lo+b.data.length) {
                const cell=R.at(b.data,i-lo,rear) ?? HOLE
                return i<part.lo ? cell : choice(ABSENT,cell,selector)
            }
        }
    }
    if (part.movement && !part.terms) {
        add(unresolvedSlot(selector,part.packed,part.mayLose))
        const result=fromBands(part,i,rear,selector,answer)
        return part.packed && i<part.lo ? dense(result) : result
    } else {
        let lo=0,hi=0
        for (const t of segments(part,rear,i)) {
            if (lo>i) break
            if (t.data) add(candidates(rear ? R.reverse(t.data) : t.data,i,lo,hi,selector))
            else if (t.uniform && i<hi+t.hi) add(t.uniform)
            else if (t.hi && i<hi+t.hi) {
                add(unresolvedSlot(t.blockers,t.packed || !rear && i===lo && lo===hi && t.prefix?.present,
                    t.mayLose || t.movement && mayMark(t)))
            }
            lo+=t.lo
            hi+=t.hi
        }
    }
    if (part.packed && i<part.lo) return dense(answer ?? unresolvedSlot(selector,true,part.mayLose))
    return answer ?? ABSENT
}

// A front write independent of the unsettled width. The protected
// outer prefix remains readable. Clip the uncertain contribution before
// adjoining this position, so later growth cannot resurrect a payload.
export function fixedFront(part,lo,hi,cell,token) {
    if (!lo && hi===part.hi) return filled(part,cell,token)
    const span=written(R.span(hi-lo,cell),token,lo)
    const {blockers}=part
    const first=part.terms?.[0]
    const next=variable(blockers,part.lo,part.hi,!!part.mayLose)
    if (part.packed && cell.present) next.packed=true
    if (first?.data && first.lo>=hi) {
        const data=R.join(R.join(R.restrict(first.data,0,lo),span),
            R.restrict(first.data,hi,first.lo))
        next.terms=part.terms.with(0,replaceCells(first,data,lo,hi))
    } else {
        const head=R.join(materialize(part,0,lo),span)
        const rest=variable(blockers,part.lo-hi,part.hi-hi,!!part.mayLose)
        if (part.uniform) rest.uniform=part.uniform
        // The overwritten prefix clips any earlier moving proof. A
        // marker outside the write can still belong to the remainder.
        if (rest.hi && mayMark(part))
            next.mayLose=rest.mayLose=true
        next.terms=[fixed(head),rest]
    }
    return replaceIndexed(part,next)
}

export function endSpan(part,k,rear) {
    if (k<0) return
    if (part.surviving || part.gapChoice || !part.data && part.gaps) return
    if (part.frontier) for (const p of part.frontier) {
        const extent=k-(rear ? p.rear : p.lo)
        if (extent<=0) continue
        // A shared set starts at the edge of its containing piece.
        // Only its occupied ties can interrupt a proved end selection.
        if (!p.set || p.window || (rear ? S.summarize(p.set,Math.max(0,p.length-extent+1),p.length) :
            S.summarize(p.set,0,Math.min(p.length,extent-1)))) return
    }
    if (part.data) {
        const i=rear ? part.lo-k : 0,j=i+k
        const gaps=S.select(part.gaps,{i,j,first:i+Number(rear),last:j-Number(!rear)})
        return fixed(R.restrict(part.data,i,j),gaps)
    }
    const first=rear ? part.terms?.at(-1) : part.terms?.[0]
    if (first?.data && k<=first.lo) {
        // The enclosing layout owns the support. Terms can predate a
        // cut that excluded one of their original boundary occurrences.
        const i=rear ? first.lo-k : 0
        return fixed(R.restrict(first.data,i,i+k))
    }
}

// A front-anchored selection may remove every position. If anything
// remains, a stationary first supplier cannot have changed ranks.
export function prefixOf(part,afterDrop=0,items) {
    if (!part.data || !part.lo || part.movement || part.movingControl) return
    const present=(R.uniform(part.data).packed || R.at(part.data,0)?.present) && (!items || R.at(items,0)?.present)
    return {afterDrop,present}
}

// Preserve both positional and occurrence projections of a decided
// interval. Enclosing gaps and rejections have their own transfer.
function indexedPart(part,i=0,j=part.lo) {
    const body=fixed(R.restrict(part.data,i,j))
    if (part.movement) selectionBands(body,part,i,j)
    if (part.movingControl) body.movingControl=part.movingControl
    return body
}

// A change of width can leave fixed ends around an open interior.
// The terms select cells only. The enclosing layout owns every tie.
export function keepEnds(frame,out,left,right=0,removedRear=0) {
    if (left && frame.prefix && removedRear>=frame.prefix.afterDrop) {
        const first=unresolvedSlot(out.blockers,frame.packed || frame.prefix.present,out.mayLose)
        out.terms=[fixed(R.span(1,first)),variable(out.blockers,out.lo-1,out.hi-1,out.mayLose)]
        return
    }
    // A mobile occurrence can still be confined to the interior.
    // Keep the fixed end terms independently of its rank.
    if (!frame.terms) return
    const first=frame.terms[0],last=frame.terms.at(-1)
    const front=first.data ? Math.min(first.lo,left) : 0
    const tail=last.data ? Math.min(last.lo,right) : 0
    const width=front+tail
    if (!width) return
    out.terms=[variable(out.blockers,out.lo-width,out.hi-width,out.mayLose)]
    if (front) out.terms.unshift(indexedPart(first,0,front))
    if (tail) out.terms.push(indexedPart(last,last.lo-tail))
    // A decided cut cannot move an interior tie into either clean end.
    // Even a fixed term may have acquired a tie in an earlier edit.
    if (!out.gapChoice) return
    const a=front && endSpan(frame,front,false) ? front : 0
    const b=tail && endSpan(frame,tail,true) ? tail : 0
    if (a || b) {
        out.frontier=[{...S.possibleLoss(out.hi,out.gapChoice),lo:a,hi:out.hi-b,rear:b,far:out.hi-a}]
        out.gapChoice=undefined
    }
}

// A fixed prefix/suffix crop does not need the width of the intervening
// contributions. Keep that interior shared, including its own blockers.
// Endpoints with structural obligations need the ordinary cut projection.
export function crop(part,left,right) {
    if (!part.terms || left+right>part.lo || part.gaps || S.moving(part) || part.movement) return
    if (left+right===part.hi) return fixed(R.span(0))
    const n=part.terms.length-1,a=part.terms[0],b=part.terms[n]
    if (a?.gaps || b?.gaps) return
    // If the entire open end falls outside the crop, even the optional
    // survivors come from the fixed side. No marker on the dropped end
    // can still block Complete admission.
    if (n===1 && !a.movement && !b.movement &&
        (a.data && !b.data && right>=b.hi || b.data && !a.data && left>=a.hi)) {
        const rear=!a.data,side=rear ? b : a
        const lo=part.lo-left-right,hi=successfulUpper(part.hi)-left-right
        const from=rear ? b.lo-right-hi : left
        const kept=R.restrict(side.data,from,from+hi)
        if (lo===hi) return fixed(kept)
        const certain=fixed(rear ? R.restrict(kept,hi-lo,hi) : R.restrict(kept,0,lo))
        const rest=rear ? R.restrict(kept,0,hi-lo) : R.restrict(kept,lo,hi)
        const open=variable(part.blockers,0,hi-lo,!!(side.mayLose || rest.marked || rest.mayMark))
        const out=compose(rear ? [open,certain] : [certain,open])
        if (part.packed) out.packed=true
        return out
    }
    const terms=trimTerms(part,left,right)
    if (terms) return !n && a?.data ? terms[0] : {...part,terms,lo:part.lo-left-right,
        hi:left+right ? successfulUpper(part.hi)-left-right : part.hi}
}

// Only the indexed selection belongs to the terms. A shift or pop
// contracts the enclosing support separately, even across a moving tie.
export function trimTerms(part,left,right) {
    if (!part.terms || part.movement) return
    const terms=part.terms.slice()
    const n=terms.length-1,a=terms[0],b=terms[n]
    if (left && (!a?.data || a.movement || left>a.lo) || right && (!b?.data || b.movement || right>b.lo)) return
    if (!n && a?.data) return [fixed(R.restrict(a.data,left,a.lo-right))]
    if (left) terms[0]=fixed(R.restrict(a.data,left,a.lo))
    if (right) terms[n]=fixed(R.restrict(b.data,0,b.lo-right))
    // A consumed end must not hide the new outer term from a later cut.
    if (right && right===b.lo) terms.pop()
    if (left && left===a.lo && terms.length>1) terms.shift()
    return terms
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
        for (const b of part.movement) {
            if (b.left!==undefined) {
                boundary(undefined,rear ? b.right : b.left)
                boundary(undefined,part.hi-(rear ? b.left : b.right))
            }
            boundary(b.data,rear ? b.rear : b.lo)
            boundary(b.data,rear ? b.far : b.hi)
        }
    } else if (part.data) boundary(part.data,0)
    else if (part.terms || part.prefix?.present) {
        let lo=0,hi=0
        for (const t of segments(part,rear,i)) {
            boundary(t.data,lo)
            boundary(t.data,hi)
            if (!rear && lo===hi && t.prefix?.present) boundary(undefined,lo+1)
            lo+=t.lo
            hi+=t.hi
            if (!t.data) {
                // The next term can enter before this one has left.
                // A point scan stops before visiting that later term.
                boundary(undefined,lo)
                boundary(undefined,hi)
            }
        }
    }
    return step
}

// A selection inside the proved minimum length. Keep each choice of
// presence and status even when its point values agree. Project spans
// to their next supplier change rather than visiting numeric holes.
function materialize(part,from,to,read=i=>cellAt(part,i)) {
    const out=new R.Builder()
    for (let i=from;i<to;) {
        const n=Math.min(to-i,extent(part,i,false))
        out.append(R.sampled(n,read(i),()=>read(i+1)))
        i+=n
    }
    return out.finish()
}

// A front cut fixes the width of an open layout. The materialized
// positions still answer point and evidence questions, but a supplier
// that can reach two of them prevents binding either by slot. Bound
// that interval by the cut and leave both stationary ends available.
function fixedSelection(part,out,from) {
    if (part.data || out.lo<2) return out
    let first=out.lo,last=0
    function include(lo,hi) {
        lo=Math.max(0,lo-from)
        hi=Math.min(out.lo,hi-from)
        if (hi-lo<2) return
        first=Math.min(first,lo)
        last=Math.max(last,hi)
    }
    if (part.movingControl) include(0,part.hi)
    else members(part,b=>{
        if (b.lo!==b.hi || b.unfixed || b.reversible)
            include(Math.max(b.lo,b.left ?? 0),Math.min(b.hi+b.data.length,part.hi-(b.right ?? 0)))
    },true)
    if (first>=last) return out
    out.movement=[]
    out.selector=part.selector ?? part.blockers
    for (const [i,j] of [[0,first],[first,last],[last,out.lo]]) if (i<j) {
        const rear=out.lo-j
        out.movement.push({data:R.restrict(out.data,i,j),lo:i,hi:i,rear,far:rear,unfixed:i===first})
    }
    return out
}

// An absent placement beyond the old end becomes an in-range hole on
// growth. Preserve the presence of every possible in-range supplier.
export function resized(part,n,gaps,last=part.hi) {
    const head=part.data ?? materialize(part,0,Math.min(part.hi,n),
        i=>reduceUses(cellAt(part,i),c=>c.outside ? HOLE : c,choice))
    const result=fixedSelection(part,fixed(resize(head,n),gaps),0)
    if (part.data && part.movement) {
        if (n<=part.lo) selectionBands(result,part,0,n)
        else insertionBands(part,result,part.lo,R.restrict(result.data,part.lo,n))
    }
    if (n>1 && part.data && part.movingControl) result.movingControl=part.movingControl
    return S.relocate(part,result,0,last)
}

export function inside(part,from,to) {
    const set=S.select(part.gaps,{i:from,j:to,first:from,last:to-1})
    const result=fixedSelection(part,fixed(materialize(part,from,to),set),from)
    return S.relocate(part,result,from,to-1,g=>g-from)
}

// Drop a known prefix across one unsettled boundary. The uncertainty
// belongs to the cropped piece only. A guaranteed tail remains a range.
export function dropFront(part,k) {
    if (!part.terms || k>part.lo || S.moving(part) || part.gaps) return
    const pieces=[...segments(part)]
    let lo=0,hi=0,lost=false
    for (const [i,piece] of pieces.entries()) {
        const end=lo+piece.lo
        if (lo<=k && end>k && !piece.data) {
            // Even a cut inside an unresolved contribution leaves
            // every following term intact, including moving evidence.
            const rest=variable(part.blockers,end-k,hi+piece.hi-k,lost || mayMark(piece))
            if (part.packed) rest.packed=true
            const out=compose([rest,...pieces.slice(i+1)])
            out.hi=Math.min(out.hi,successfulUpper(part.hi)-k)
            return out
        }
        if (lo<=k && end>=k && piece.data && !piece.gaps) {
            const a=k-lo,d=hi-lo
            // A shorter prefix can cut farther into this piece. Earlier
            // uncertain suppliers and the skipped span can both survive.
            const skipped=d && R.restrict(piece.data,0,a)
            const head=d ? [variable(part.blockers,0,d,lost || !!(skipped.marked || skipped.mayMark))] : []
            const rest=fixed(R.restrict(piece.data,a,piece.lo))
            if (piece.movement) selectionBands(rest,piece,a,piece.lo)
            const out=compose([...head,rest,...pieces.slice(i+1)])
            if (k) out.hi=Math.min(out.hi,LIMIT-k)
            return out
        }
        lost ||= mayMark(piece)
        lo=end
        hi+=piece.hi
    }
}
