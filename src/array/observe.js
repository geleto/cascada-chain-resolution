// Consumer-independent folds. Count affected positions, not leaves.
// Deep member evidence is supplied by the owner of the captured slot.
import * as R from "./rope.js"
import * as S from "./scatter.js"
import { members, segments } from "./layout.js"
import { WAIT, COMPLETE, PREFIX, ORDERED, HOLE, failure, evidenceOf, reduceUses } from "./facts.js"
import { evidence, alternative, combine, union, block } from "./evidence.js"

export const DEEP=1, STRUCTURE=2, TEXT=3

export function agree(values) {
    return values.every(v=>Object.is(v,values[0])) ? values[0] : WAIT
}

export function traversal(part,policy) {
    const {lo,hi,gaps,rejection}=part
    const span=part.startSpan
    const ordered=part.frontier ?? (span ? S.shiftedOrder(span,hi) :
        S.order(gaps,lo,rejection,!!rejection || part.certainRejection))
    const leading=part.frontier?.group(0)
    const firstGap=leading?.gap ?? (span ? span.lo : gaps ? ordered.group(0).gap : Infinity)
    let fixed=Infinity, maybe=part.mayLose || !!part.gapChoice, safe=lo
    const moving=span && span.lo!==span.hi || leading && leading.gap!==leading.last
    if (moving || part.frontier && !leading && ordered.upper()) maybe=true
    members(part,b=>{
        const i=R.firstMarked(b.data)
        if (i!==Infinity) {
            fixed=Math.min(fixed,b.lo+i)
            if (b.lo!==b.hi) maybe=true
        }
    })
    if (!part.data) {
        safe=0
        for (const p of segments(part)) {
            if (p.mayLose || p.gaps || p.data?.marked) break
            safe+=p.lo
        }
    }
    const first=Math.min(firstGap,fixed)
    const admission=first!==Infinity || part.surviving ? false : maybe ? WAIT : true
    let count=WAIT
    const conditional=part.mayReject && !part.certainRejection && !rejection
    if (policy===ORDERED && !conditional && !rejection && (part.ends || part.orderedTotal!==undefined))
        count=part.orderedTotal ?? S.total(part.ends.front) ?? WAIT
    else if (hi===0 && rejection && policy!==COMPLETE) count=1
    else if (part.count!==undefined && admission===true && !rejection) count=part.count
    else if (policy===PREFIX && first!==Infinity && !maybe) count=first+1
    else if (lo===hi && !conditional && !part.gapChoice &&
        (policy!==PREFIX && policy!==COMPLETE || admission===true)) {
        const min=ordered.count()
        if (!ordered.upper || ordered.upper()===min) count=lo+min
    }
    return {admission,count,first:maybe && (!Number.isFinite(first) || moving) ? WAIT : first,
        safe:Math.min(first,safe),ordered}
}

export function shape(v,policy,threshold) {
    const lo=Math.min(...v.frames.map(x=>x.lo)),hi=Math.max(...v.frames.map(x=>x.hi))
    const answer={lo,hi,length:lo===hi ? lo : WAIT}
    if (threshold!==undefined) answer.enough=lo>=threshold ? true : hi<threshold || Number.isNaN(threshold) ? false : WAIT
    if (policy) {
        const projections=v.frames.map(x=>traversal(x,policy))
        answer.count=agree(projections.map(x=>x.count))
        answer.admission=agree(projections.map(x=>x.admission))
        answer.first=agree(projections.map(x=>x.first))
        answer.safe=Math.min(...projections.map(x=>x.safe))
    }
    if (lo!==hi || policy && [answer.count,answer.admission,answer.first].includes(WAIT))
        answer.blockers=v.frames.reduce((a,f)=>block(a,block(f.blockers,block(f.gapChoice,f.mayReject))),v.selector)
    return answer
}

function plus(a,b,cap) {
    return {lo:Math.min(cap,a.lo+b.lo),hi:Math.min(cap,a.hi+b.hi),refs:combine(a.refs,b.refs)}
}
function across(a,b,selector) {
    return {lo:Math.min(a.lo,b.lo),hi:Math.max(a.hi,b.hi),
        refs:a.refs || b.refs ? alternative(a.refs,b.refs,selector) : undefined}
}
function leaf(x,k,observer) {
    if (x.choices) return reduceUses(x,cell=>leaf(cell,k,observer),across)
    if (observer===STRUCTURE) {
        const n=x.structural ? k : 0
        return {lo:n,hi:n,refs:n ? evidence(x.structural) : undefined}
    }
    if (observer===TEXT && typeof x.value==="symbol") return {lo:k,hi:k}
    const refs=observer===TEXT ? evidenceOf(x.ownFailure ?? {...x,members:undefined}) : evidenceOf(x)
    const certain=!!refs?.certain || !!x.ownFailure || failure(x)
    return {lo:certain ? k : 0,hi:refs || certain ? k : 0,refs}
}

function summary(part,observer,cap,from,to,includeGaps,whole) {
    const zero={lo:0,hi:0}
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
                empty:zero,run:(x,k)=>leaf(x ?? HOLE,Math.min(cap,k),observer),combine:add,
                group:(k,refs)=>observer===STRUCTURE ? zero :
                    {lo:Math.min(k,cap),hi:Math.min(k,cap),refs:evidence(refs())}
            })
        }
        const possible=fold(slice)
        if (low>b.lo || high<b.hi+b.data.length) {
            const i=Math.max(0,low-b.lo),j=Math.min(b.data.length,high-b.hi)
            const certain=i<j ? fold(R.restrict(b.data,i,j)) : zero
            possible.lo=certain.lo
            if (possible.refs) possible.refs=alternative(certain.refs,possible.refs,part.selector ?? part.blockers)
        }
        answer=add(answer,possible)
    },true)
    if (!part.data && !part.clean && (observer!==STRUCTURE || part.mayLose)) {
        for (const t of segments(part)) if (!t.data && !t.clean) {
            answer=add(answer,{lo:0,hi:cap,refs:evidence(undefined,undefined,part.blockers)})
            break
        }
    }
    if (observer===DEEP && !from && to>=part.hi && part.deep) {
        answer.lo=Math.max(answer.lo,Math.min(1,cap))
        answer.refs=combine(answer.refs,evidence(part.deep))
    }
    if (!from && to>=part.hi && answer.lo<cap && (part.erasure || part.survivor)) {
        const low=(data,ceiling)=>R.fold(data,{
            empty:0,run:(x,k)=>leaf(x ?? HOLE,k,observer).lo,
            combine:(a,b)=>Math.min(ceiling,a+b)
        })
        if (part.erasure) {
            const {data,amount}=part.erasure
            answer.lo=Math.min(cap,Math.max(answer.lo,low(data,cap+amount)-amount))
        }
        if (part.survivor && (observer===DEEP || part.survivor.payload))
            answer.lo=Math.min(cap,Math.max(answer.lo,low(part.survivor.data,cap)))
    }
    if (includeGaps) {
        if (part.frontier) {
            const {range,count}=part.frontier
            const refs=range(from,to)
            if (refs) answer=add(answer,{lo:+!!(refs.certain || !from && count(to+1)),hi:1,refs})
        }
        const occupied=S.summarize(part.gaps,from,Math.min(to,part.lo),true)
        const span=part.startSpan
        const records=span && !part.gaps && span.index
        let supplied
        if (records) records.visit((j,g,refs)=>{supplied=union(supplied,refs)},true)
        const refs=union(occupied,union(supplied,part.surviving))
        const pending=part.gapChoice ?? span?.blockers
        if (refs || pending) answer=add(answer,{lo:+!!(refs || span),hi:1,refs:evidence(refs,refs,pending)})
    }
    if (whole && observer===DEEP && (part.rejection || part.mayReject)) {
        const pending=part.mayReject
        answer=add(answer,{lo:+!!(part.rejection || part.certainRejection),hi:1,
            refs:evidence(part.rejection,part.rejection,pending)})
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
