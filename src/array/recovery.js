// D7, D9 and D17. These projections consume the original, converted
// controls on the immediate input. No procedure inspects an application value.
import * as R from "./rope.js"
import * as S from "./scatter.js"
import * as Edit from "./edit.js"
import { fixed, variable, endSpan, insertAnywhere, coveredStarts, inside, dropFront, crop,
    selectionBands } from "./layout.js"
import { counted, selection, LIMIT } from "./coordinates.js"
import { failure,marker,payload,LOST,sources,sourceBlockers,options,ORDINARY,SKIP } from "./facts.js"
import { union, block, common, evidence, unresolved } from "./evidence.js"

const zero=payload(0), through=payload(Infinity)
const ready=x => !x.blockers && !failure(x)
const REMAINDER=1,BATCH=2

export function spliceControls(frame,inputs,k) {
    let [start=zero,count=inputs.length ? through : zero]=inputs
    const n=frame.hi
    const cut=ready(start) && counted(n,start.value,0)
    // The deletion cannot reach an indexed position. Only a before-tie
    // at an occupied terminal gap can still make its count relevant.
    const terminal=frame.mayLose || frame.gapChoice || frame.gaps && S.summarize(frame.gaps,n,n)
    if (cut && cut.i===n && !(terminal && cut.first===n) || !n && !terminal) count=zero
    if ((!n && !terminal) || !k && ready(count) && count.value<=0) start=zero
    // At a smaller delivered width a failure can become irrelevant.
    // The original control remains on the issue, never on its clipped cut.
    const blocked=frame.blockers ?? frame.gapChoice
    const atEnd=ready(start) && counted(frame.lo,start.value,0).i===frame.lo
    const conditional=(!frame.data && (!frame.lo || atEnd) || !n && frame.gapChoice) &&
        (failure(start) || failure(count)) ? blocked :
        failure(count) && !(start.maximum<frame.lo) ? start.blockers :
        failure(start) && !k ? count.blockers : undefined
    return {start,count,conditional}
}

const obligations={
    empty:{},
    run:x=>x ? {origins:sources(x),structural:x.structural,blockers:sourceBlockers(x)} : {},
    combine:(a,b)=>({origins:union(a.origins,b.origins),structural:union(a.structural,b.structural),
        blockers:block(a.blockers,b.blockers)})
}

function compression(data,refs,summary) {
    const selected=summary(data,obligations)
    const x=marker(union(refs,selected.origins),LOST,union(refs,selected.structural))
    if (selected.blockers) x.blockers=selected.blockers
    return R.span(1,x)
}

// With a fixed deletion the batch and remainder are monotone. On a
// failed start compression jumps at count + 1. Project positive widths
// independently of zero, where *all* items still have a destination.
function widths(frame,start,count,k,pending) {
    const {lo,hi}=frame
    const cut=n=>counted(n,ready(start)?start.value:0,ready(count)?count.value:Infinity)
    const size=n=>{ const {i,j}=cut(n); return j-i }
    const anchored=ready(start),known=anchored && ready(count)
    const removed=variable(pending,known ? size(lo) : 0,size(hi))
    let min=lo-size(lo)+k,max=hi+k-(known ? size(hi) : 0)
    if (failure(start) || failure(count)) {
        const recovered=n=>{
            if (!n) return k
            const {i,end,markers}=S.deletion(n,cut(n).i,count.value,failure(start),failure(count))
            return n-(end-i)+markers+(failure(start) ? 0 : k)
        }
        const from=Math.max(lo,1)
        if (failure(start) && !failure(count) && count.blockers) {
            min=1
            max=hi
        } else if (failure(count) && !anchored && !failure(start)) {
            min=1+(options(start)&ORDINARY ? 0 : k)
            max=hi+k
        } else {
            min=recovered(from)
            max=recovered(hi)
        }
        if (!lo) {
            min=hi ? Math.min(min,k) : k
            max=Math.max(max,k)
        }
    } else if (!anchored && options(start)&ORDINARY && hi) {
        min=Math.min(min,1+Math.max(0,lo-1-size(lo)))
    }
    const kept=variable(pending,min,max)
    kept.rejection=frame.rejection

    if (anchored && frame.terms) {
        // Both i and n-j are nondecreasing with input length. Retain the
        // guaranteed parts of both ends around the unresolved interval.
        // A held count cannot consume a slot before its start.
        const first=frame.terms[0],last=frame.terms.at(-1)
        const {i,j}=cut(lo)
        const front=first.data && !first.movement ? Math.min(first.lo,i) : 0
        const tail=known && last.data && !last.movement ? Math.min(last.lo,lo-j) : 0
        const width=front+tail
        if (width) {
            kept.terms=[variable(pending,min-width,max-width)]
            if (front) kept.terms.unshift(endSpan(first,front,false))
            if (tail) kept.terms.push(endSpan(last,tail,true))
        }
    }

    if (lo && k && failure(start)) {
        kept.surviving=unresolved(start.origins,start.blockers)
        kept.gapChoice=pending
    }
    return {kept,removed,pending}
}

// There is one possible transfer and two possible retained ties, even
// for a very long insertion. A failed anchor can keep *both* images of
// the same occurrence. Never spread it over the intervening gaps.
function emptyTies(frame,start,count,items,pending) {
    const {gaps,rejection}=frame,k=items.length
    const before=!ready(start) || start.value<=0, after=!ready(start) || start.value>0
    const transfer=before && !failure(start) && !failure(count) && (!ready(count) || count.value>0)
    const cases=[]
    if (transfer) cases.push(fixed(items,undefined,rejection))
    if (after && !failure(start)) cases.push(fixed(items,gaps,rejection))
    const uncertain=x=>options(x)&ORDINARY ? unresolved(x.origins,x.blockers) : undefined
    const retain=!ready(count) || count.value<=0
    if (before && retain && !failure(start))
        cases.push(fixed(items,S.emptySplice(gaps,k,true,0,undefined,uncertain(count)),rejection))
    if (options(start)&ORDINARY)
        cases.push(fixed(items,S.emptySplice(gaps,k,true,retain ? 0 : 1,uncertain(start),uncertain(count)),rejection))
    const removed=fixed(R.span(0))
    if (transfer) removed.gapChoice=pending
    return {kept:cases[0],cases,removed,pending}
}

export function replace(frame,controls,items,summary=R.fold) {
    const {start,count}=controls
    const {lo:n,data,gaps,rejection}=frame
    const k=items.length
    const pending=block(start.blockers,count.blockers)
    if (!data && !k && ready(count) && count.value<=0)
        return {kept:{...frame},removed:fixed(R.span(0))}
    if (!data) return widths(frame,start,count,k,block(frame.blockers,pending))
    if (pending && !n && gaps) return emptyTies(frame,start,count,items,pending)
    if (failure(start) && !ready(count) && !failure(count) ||
        failure(count) && !ready(start) && !failure(start))
        return widths(frame,start,count,k,pending)
    if (ready(start) && ready(count)) {
        const cut=counted(n,start.value,count.value)
        const plan=Edit.splice(n,cut,k)
        const kept=fixed(Edit.remap(data,plan.kept,items),S.replace(gaps,n,cut,k),rejection)
        const removed=fixed(Edit.remap(data,plan.removed),S.select(gaps,cut))
        return {kept,removed,plan}
    }
    if (pending && !failure(start) && !failure(count)) {
        if (ready(count) && count.value===0) {
            const kept=insertAnywhere(frame,items,pending)
            const cases=[kept]
            if (options(start)&ORDINARY) {
                const contribution=unresolved(undefined,pending)
                const loss=n ? S.loss(gaps,n,contribution) : S.emptySplice(gaps,k,true,0,contribution)
                const failed=fixed(n ? data : items,loss,rejection)
                cases.push(failed)
            }
            return {kept,cases,removed:fixed(R.span(0)),pending}
        }
        const cut=ready(start) && counted(n,start.value,0)
        const fixedCount=ready(count) ? Math.min(n,Math.max(count.value,0)) : n
        const front=cut ? cut.i : 0, extent=Math.min(fixedCount,n-front)
        const lo=n-extent+(cut ? k : 0)
        const kept=variable(pending,lo,n+k)
        const removed=variable(pending,0,extent)
        if (cut) {
            const stem=R.join(R.restrict(data,0,front),items)
            const rest=variable(pending,n-front-extent,n-front)
            // Ties strictly before the insertion side survive every
            // deletion and its recovery at their original coordinates.
            const prefix=S.select(gaps,{i:0,j:stem.length,first:0,last:cut.first-1})
            kept.terms=[fixed(stem,prefix),rest]
            if (!gaps && !(options(count)&SKIP)) {
                // The batch and the remainder use only the old suffix.
                // The prefix, including any inserted arguments, is a
                // separately replaceable decided span.
                const selected=R.restrict(data,front,n)
                rest.cut={selected,role:REMAINDER}
                removed.cut={selected,role:BATCH}
            }
        }
        return {kept,removed,pending}
    }

    const badStart=failure(start),badCount=failure(count)
    const refs=union(start.origins,count.origins)
    const startError=badStart && unresolved(start.origins,start.blockers)
    const countError=badCount && unresolved(count.origins,count.blockers)
    const cut=counted(n,badStart ? 0 : start.value,0)
    if (!n) {
        const set=S.emptySplice(gaps,k,cut.first===0,count.value,startError,countError)
        return {kept:fixed(items,set,rejection),refs}
    }
    const {i,end,compressed}=S.deletion(n,cut.i,count.value,badStart,badCount)
    const supplied=badStart ? R.span(0) : items
    let set,tree
    if (end===i) {
        set=S.replace(gaps,n,cut,supplied.length)
        if (badCount) set=S.annotate(set,i+supplied.length,countError)
        tree=Edit.replace(data,i,i,supplied)
    } else {
        const affected=R.restrict(data,i,end)
        const marked=compressed ? compression(affected,refs,summary) : Edit.lose(affected,refs)
        tree=Edit.replace(data,i,end,R.join(supplied,marked))
        set=compressed ? S.compress(gaps,n,{...cut,j:end},supplied.length) :
            S.replace(gaps,n,cut,supplied.length)
    }
    if (badStart && k) set=S.loss(set,tree.length,startError)
    return {kept:fixed(tree,set,rejection),refs,omitted:badStart && k>0}
}

export function refineCount(piece,count) {
    const {selected,role}=piece.cut
    const result=replace(fixed(selected),{start:zero,count},R.span(0))
    return role===BATCH ? result.removed : result.kept
}

// An isolated moving occurrence after the indexed selection has collapsed.
// Its position can stay open after its evidence and admission are certain.
export function atGap(data,position,refs,blockers) {
    const {low:lo,high:hi}=position
    if (lo===hi) return fixed(data,S.loss(undefined,data.length,refs,lo,lo))
    const index=S.order(S.loss(undefined,0,refs),0)
    return {...fixed(data),startSpan:{lo,hi,count:1,index},blockers}
}

function suffixLoss(data,width,refs) {
    const chunks=[]
    let all=refs, structural=refs, pending, end=data.length
    R.visitRuns(data,(x,k)=>{
        const start=end-k
        all=union(all,x && sources(x))
        structural=union(structural,x?.structural)
        pending=block(pending,x && sourceBlockers(x))
        const cells=Math.min(end,width)-start
        if (cells>0) {
            const value=marker(all,LOST,structural)
            if (pending) value.blockers=pending
            chunks.push(R.span(cells,value))
        }
        end=start
    },0,true)
    const builder=new R.Builder()
    while (chunks.length) builder.append(chunks.pop())
    return builder.finish()
}

export function slice(frame,inputs,byCount) {
    const [a=zero,b=byCount ? zero : through]=inputs
    const {data,lo:n,gaps}=frame
    const project=byCount ? counted : selection
    if (byCount && ready(b) && b.value<=0) return fixed(R.span(0))
    if (!byCount && ready(b) && b.value===0 && ready(a) && a.value===0) return fixed(R.span(0))
    const cut=project(n,ready(a)?a.value:0,ready(b)?b.value:Infinity)
    if (frame.frontier && !byCount && ready(a) && ready(b) &&
        (!a.value || a.value<=-frame.hi) && b.value>=frame.hi)
        return {...frame,frontier:S.restrictSeam(frame,a.value,b.value),rejection:undefined,
            certainRejection:undefined,mayReject:undefined}
    if (!data) {
        if (!byCount && ready(a) && ready(b) && (a.value>=0 || a.value<=-frame.hi) &&
            (b.value>=frame.hi || b.value<0) && !frame.frontier) {
            const selected=crop(frame,Math.max(0,a.value),Math.max(0,-b.value))
            if (selected) return selected
        }
        if (ready(a) && ready(b) && a.value>=0 && b.value>=0 && cut.j<=n &&
            (byCount ? a.value+b.value : b.value)<=n) {
            const covered=coveredStarts(frame,cut.i,cut.j)
            if (covered) return covered
            if (cut.i>0 && cut.i<cut.j) return inside(frame,cut.i,cut.j)
        }
        if (ready(a) && ready(b) && b.value===Infinity && a.value<0 && -a.value<=n) {
            const tail=endSpan(frame,-a.value,true)
            if (tail) return tail
        }
        if (ready(a) && ready(b) && !a.value && b.value>=0 && b.value<=n) {
            const head=endSpan(frame,b.value,false)
            if (head) return head
            return inside(frame,0,b.value)
        }
        if (ready(a) && ready(b) && a.value>=0 && b.value===Infinity) {
            const tail=dropFront(frame,a.value)
            if (tail) return tail
        }
        return variable(block(frame.blockers,block(a.blockers,b.blockers)),0,frame.hi)
    }
    const startUnknown=!ready(a)
    const last=byCount && startUnknown ? n : cut.last
    const extent=cut.j-cut.i
    let set=startUnknown ? S.spreadLeft(gaps,extent,last) : S.select(gaps,cut)
    if (!extent && !set) return fixed(R.span(0))
    if (a.blockers || b.blockers) {
        const pending=block(a.blockers,b.blockers)
        if (!extent) {
            // The indexed projection is identical in both branches. Keep
            // the selected support as an ordinary input to the next Edit.
            // A later repair can turn this choice into an indexed width.
            const data=R.span(0)
            for (const control of [a,b]) {
                if (!(options(control)&ORDINARY)) continue
                const possible=control.possible
                if (possible && common(possible,S.summarize(set,0,0,true))?.size===possible.size) continue
                set=S.annotate(set,0,unresolved(control.origins,control.blockers))
            }
            return {cases:[fixed(data),fixed(data,set)],selector:pending}
        }
        const result=variable(pending,0,extent)
        if (!set) result.noGaps=true
        if (set && !startUnknown && !a.value) result.prefixOrder=S.order(set,extent)
        return result
    }
    const refs=union(a.origins,b.origins)
    if (!extent && refs) set=S.annotate(set,0,refs)
    let selected=R.restrict(data,cut.i,cut.j)
    if (failure(a)) selected=suffixLoss(R.restrict(data,0,byCount ? n : cut.j),extent,refs)
    else if (failure(b)) selected=Edit.lose(selected,refs)
    const output=fixed(selected,set)
    if (!refs && frame.movement && !frame.movement.some(b=>b.unordered))
        selectionBands(output,frame,cut.i,cut.j)
    return output
}

// Array repair consumes the captured order. One requested cell needs
// two prefix queries, independent of the number of earlier stored cells.
export function repaired(frame,limit=LIMIT) {
    const {lo:n,gaps,data}=frame
    if (frame.prefixOrder) {
        const hi=frame.hi
        return variable(frame.blockers,n,hi+frame.prefixOrder.count(hi+1,limit-hi))
    }
    const {stored,left,slots}=gaps ? S.repair(gaps,n,limit) : {}
    if (!stored) return frame.rejection || frame.mayReject ?
        {...frame,rejection:undefined,mayReject:undefined,certainRejection:undefined} : frame
    return fixed(interleave(data,slots,stored),left)
}

const decided={
    empty:true,run:x=>!x || !x.choices && x.present!==undefined,
    combine:(a,b)=>a && b,group:()=>true
}

function storedCell(refs) {
    const {certain,blockers}=evidence(refs)
    return {present:true,origins:certain,outcomes:ORDINARY,blockers}
}

export function interleave(data,projection,stored) {
    if (!stored) return data
    const n=data.length
    if (stored===1) {
        // A single group has no remaining rank choice. Use the same
        // balanced insertion as any other one-slot write. Consecutive
        // repairs never turn this case into a chain of accessors.
        const {gap,refs}=projection.group(0,true)
        return Edit.replace(data,gap,gap,R.span(1,storedCell(refs)))
    }
    const ranked={
        data,stored,summary:projection.summary,
        decided:()=>R.fold(data,decided),
        clip(i,end) {
            const cut=S.storedRange(projection,stored,i,end)
            return {...cut,apply:part=>interleave(part,cut.slots,cut.count)}
        },
        // Return a terminal placement or a range of the preceding span.
        // Leave descent to the rope so mixed histories use a worklist.
        seekRun(i,end,rear) {
            const at=rear ? end-1 : i
            const hit=projection.item(at,stored)
            if (hit.report) return {cell:storedCell(projection.group(hit.ordinal,true).refs)}
            const p=at-hit.index
            const floor=rear && p ? projection.group(p-1).gap : 0
            const length=Math.min(end-i,rear ? hit.index-floor+1 : hit.end-hit.index)
            return {from:rear ? hit.index-length+1 : hit.index,length}
        }
    }
    return R.ranked(n+stored,ranked,data.present+stored,data.marked)
}
