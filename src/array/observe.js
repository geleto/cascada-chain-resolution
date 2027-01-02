// Consumer-independent folds. Count affected positions, not leaves.
// Deep member evidence is supplied by the owner of the captured slot.
import * as R from "./rope.js"
import * as S from "./scatter.js"
import { successfulUpper } from "./coordinates.js"
import { members, segments, guaranteed } from "./layout.js"
import { agree, WAIT, PREFIX, ORDERED, HOLE, failure, evidenceOf, reduceUses, placementBlockers } from "./facts.js"
import { evidence, alternative, combine, block, common } from "./evidence.js"

export const DEEP=1, STRUCTURE=2, GAPS=3

function traversal(part,policy) {
    const {lo,hi,rejection}=part
    const gaps=S.unplaced(part)
    let low=gaps.low,high=gaps.high,safe=lo
    members(part,b=>{
        // Expansion can turn an optional survivor into a marker after
        // the cut. Only guaranteed members can force refusal.
        const i=R.firstMarked(b.data,false,true)
        if (i===Infinity) return
        low=Math.min(low,Math.max(b.left ?? 0,b.lo+i))
        const kept=guaranteed(b)
        if (kept) high=Math.min(high,kept.hi+R.firstMarked(kept.data))
    },true)
    if (!part.data) {
        safe=0
        for (const p of segments(part)) {
            if (p.hi && p.mayLose) break
            const loss=Math.min(S.unplaced(p).low,p.data ? R.firstMarked(p.data,false,true) : Infinity)
            safe+=Math.min(loss,p.lo)
            if (loss<=p.lo) break
        }
    }
    // One write can mask at most one marker. The next surviving
    // marker bounds the first interruption even if its rank can vary.
    if (part.erasure) {
        const {data,amount,shift=0}=part.erasure
        high=Math.min(high,R.firstMarked(data,false,false,amount)+shift)
    }
    // A cut can leave the entire result inside a known clean prefix.
    // Only an indexed position beyond that prefix can still be lost.
    if (safe<hi && part.mayLose || high!==Infinity && low>high) low=Math.min(low,safe)
    const admission=high!==Infinity ? false : low!==Infinity ? WAIT : true
    const first=low===high ? low : WAIT
    const rejected=rejection?.required
    const terminal=rejected || gaps.certain ? true : rejection || gaps.possible ? WAIT : false
    const position=!gaps.possible ? undefined : gaps.low===gaps.high ? gaps.low : WAIT
    let count=WAIT
    if (policy===PREFIX && first!==WAIT && first!==Infinity) count=first+1
    else if (policy===ORDERED || admission===true) {
        if (lo===successfulUpper(hi) && terminal!==WAIT) count=lo+Number(terminal)
        else if (policy===ORDERED && !rejection && part.omission && lo+1===hi)
            count=hi
    } else if (policy===PREFIX && !hi && rejected) count=1
    // A possible interruption at just the final position replaces
    // the last item. Only a report beyond it could add another.
    else if (policy===PREFIX && lo===hi && low===lo-1 && !rejection &&
        (!gaps.possible || !S.evidenceAt(part,lo,lo))) count=lo
    return {admission,count,first,safe:Math.min(low,safe),terminal,position,
        interrupted:policy===PREFIX && admission!==true}
}

// Shape and a cursor must agree on every policy field at this checkpoint.
export function traversalFacts(frames,policy,answer) {
    const projections=frames.map(x=>traversal(x,policy))
    answer.count=agree(projections.map(x=>x.count))
    answer.admission=agree(projections.map(x=>x.admission))
    answer.first=agree(projections.map(x=>x.first))
    answer.safe=Math.min(...projections.map(x=>x.safe))
    return projections
}

export function shape(v,policy,threshold) {
    const lo=Math.min(...v.frames.map(x=>x.lo)),hi=Math.max(...v.frames.map(x=>x.hi))
    const answer={lo,hi,length:lo===successfulUpper(hi) ? lo : WAIT}
    // A threshold asks whether an index exists. A producer's possible
    // excess matters to its capacity check but creates no address.
    if (threshold!==undefined)
        answer.enough=lo>=threshold ? true : successfulUpper(hi)<threshold || Number.isNaN(threshold) ? false : WAIT
    if (policy) traversalFacts(v.frames,policy,answer)
    if (answer.length===WAIT || policy && [answer.count,answer.admission,answer.first].includes(WAIT))
        answer.blockers=v.frames.reduce((a,f)=>block(a,block(block(f.blockers,f.selector),
            block(f.gapChoice,f.rejection?.blockers))),v.selector)
    // A selector can live solely on a placement after a conditional
    // write. It may settle admission even while a later edit still moves
    // that placement. Keep those selectors on the shape question.
    if (answer.first===WAIT || answer.admission===WAIT) {
        const watch={run:x=>x?.mayMark ? placementBlockers(x) : undefined,combine:block}
        for (const f of v.frames) members(f,({data})=>{
            if (data.mayMark) answer.blockers=block(answer.blockers,R.fold(data,watch))
        },true)
    }
    return answer
}

function plus(a,b,cap) {
    return {lo:Math.min(cap,a.lo+b.lo),hi:Math.min(cap,a.hi+b.hi),refs:combine(a.refs,b.refs)}
}
function across(a,b,selector) {
    return {lo:Math.min(a.lo,b.lo),hi:Math.max(a.hi,b.hi),
        refs:alternative(a.refs,b.refs,selector)}
}
function leaf(x,k,observer) {
    if (x.choices) return reduceUses(x,cell=>leaf(cell,k,observer),across)
    if (observer===STRUCTURE) {
        if (x.structural) return {lo:k,hi:k,refs:evidence(x.structural)}
        return x.mayMark ? {lo:0,hi:k,refs:evidence(undefined,undefined,placementBlockers(x))} : {lo:0,hi:0}
    }
    const refs=evidenceOf(x)
    const certain=!!refs?.certain || !!x.ownFailure || failure(x)
    return {lo:certain ? k : 0,hi:refs || certain ? k : 0,refs}
}

// A bounded edit cannot erase every occurrence of a common cause.
// When these are all the possible structural causes, the selector
// affects positions only and is irrelevant to exact refusal.
function retainedMarkers(before,after,known) {
    const merge=(a,b)=>!a || !b ? a ?? b : {refs:common(a.refs,b.refs)}
    const refs=known ?? R.fold(before,{run:x=>x?.structural || x?.marked ? {refs:x.structural} : undefined,combine:merge})?.refs
    if (!refs || refs.blockers) return
    const within=x=>!x?.mayMark && !x?.structural ||
        !!x.structural && !x.structural.blockers && common(x.structural,refs)?.size===x.structural.size
    const both=(a,b)=>a && b
    return R.fold(after,{run:x=>x ? reduceUses(x,within,both) : true,combine:both}) ? evidence(refs) : undefined
}

function summary(part,observer,cap,from,to,includeGaps,whole) {
    const zero={lo:0,hi:0}
    if (observer===GAPS) {
        const refs=S.evidenceAt(part,from,to)
        if (!refs) return zero
        const loss=S.unplaced(part)
        return {lo:+!!(refs.certain || from===0 && loss.high<=to && loss.certain),hi:1,refs}
    }
    let answer=zero
    const add=(a,b)=>plus(a,b,cap)
    members(part,b=>{
        const low=Math.max(from,b.left ?? 0),high=Math.min(to,part.hi-(b.right ?? 0))
        const offset=Math.max(0,low-b.hi)
        const end=Math.min(b.data.length,high-b.lo)
        if (offset>=end) return
        const slice=R.restrict(b.data,offset,end)
        function fold(data) {
            return R.fold(data,{
                empty:zero,run:(x,k)=>leaf(x ?? HOLE,Math.min(cap,k),observer),combine:add
            })
        }
        const possible=fold(slice)
        // A possible assignment past the shortest extent can be absent
        // even in a whole-array query. Require room at both ends.
        const guaranteed=b.data.length+Math.min(0,b.rear-(b.right ?? 0))
        if (low>b.lo || high<b.hi+b.data.length || guaranteed<b.data.length) {
            const i=Math.max(0,low-b.lo),j=Math.min(guaranteed,high-b.hi)
            const certain=i<j ? fold(R.restrict(b.data,i,j)) : zero
            possible.lo=certain.lo
            if (possible.refs) possible.refs=alternative(certain.refs,possible.refs,part.selector ?? part.blockers)
        }
        answer=add(answer,possible)
    },true)
    if (!part.data && !part.clean && (observer!==STRUCTURE || part.mayLose)) {
        for (const t of segments(part)) if (t.hi && !t.data && !t.clean) {
            if (t.uniform && !leaf(t.uniform,1,observer).hi) continue
            answer=add(answer,{lo:0,hi:cap,refs:evidence(undefined,undefined,part.blockers)})
            break
        }
    }
    if (observer===DEEP && !from && to>=part.hi && part.deep) {
        answer.lo=Math.max(answer.lo,Math.min(1,cap))
        answer.refs=combine(answer.refs,evidence(part.deep))
    }
    if (!from && to>=part.hi && observer===STRUCTURE && part.data) {
        const {erasure}=part
        // A selector may settle with one copy of a known cause still
        // optional. Check that every remaining candidate is covered.
        const known=answer.refs?.blockers && answer.refs.certain
        if (known || erasure?.data.marked>erasure?.amount)
            answer.refs=retainedMarkers(erasure?.data,part.data,known) ?? answer.refs
    }
    if (!from && to>=part.hi && answer.lo<cap && (part.erasure || part.survivor)) {
        const low=(data,ceiling)=>R.fold(data,{
            empty:0,run:(x,k)=>leaf(x ?? HOLE,k,observer).lo,
            combine:(a,b)=>Math.min(ceiling,a+b)
        })
        if (part.erasure) {
            const {data,amount}=part.erasure
            const remaining=low(data,cap+amount)-amount
            answer.lo=Math.min(cap,Math.max(answer.lo,part.erasure.compressed ? Math.min(1,remaining) : remaining))
        }
        if (part.survivor && (observer===DEEP || part.survivor.payload))
            answer.lo=Math.min(cap,Math.max(answer.lo,low(part.survivor.data,cap)))
    }
    if (includeGaps) {
        const refs=S.evidenceAt(part,from,to)
        if (refs) {
            const present=S.unplaced(part)
            answer=add(answer,{lo:+!!(refs.certain || from===0 && present.high<=to && present.certain),hi:1,refs})
        }
    }
    if (whole && observer===DEEP && part.rejection) {
        if (!from && to>=part.hi && part.rejection.orStored) answer.lo=Math.min(cap,Math.max(answer.lo,1))
        answer=add(answer,{lo:+part.rejection.required,hi:1,refs:part.rejection})
    }
    return answer
}

export function errorBound(v,{observer=DEEP,cap=Infinity,from=0,to=Infinity,gaps=true,whole=true}) {
    let answer
    for (const frame of v.frames) {
        const selected=summary(frame,observer,cap,from,to,gaps,whole)
        answer=answer ? across(answer,selected,v.selector) : selected
    }
    answer.has=answer.lo>0 ? true : answer.hi===0 ? false : WAIT
    answer.exact=answer.refs?.blockers || answer.has===WAIT ? WAIT : answer.refs?.certain
    return answer
}
