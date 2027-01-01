// D7, D9 and D17. These projections consume the original, converted
// controls on the immediate input. No procedure inspects an application value.
import * as R from "./rope.js"
import * as S from "./scatter.js"
import * as Edit from "./edit.js"
import { fixed, copied, variable, region, compose, segments, endSpan, members, insertAnywhere, coveredGaps, inside, dropFront, crop,
    selectionBands, insertionBands, replacementBands, keepEnds, prefixOf, mayMark, packed, shift } from "./layout.js"
import { counted, selection, LIMIT, successfulUpper } from "./coordinates.js"
import { project as applyWidth, resize } from "./width.js"
import { failed,failure,marker,payload,unresolvedSlot,LOST,sources,sourceBlockers,placementBlockers,options,ORDINARY,SKIP } from "./facts.js"
import { union, block, common, unresolved } from "./evidence.js"

const zero=payload(0), through=payload(Infinity)
const ready=x => !x.blockers && !failure(x)
const REMAINDER=1,BATCH=2

// A prefix on an accessible input can only shorten it. An ordinary
// failure keeps its full skeleton. A held end can also take zero.
export function prefixWidth(end,byCount) {
    if (end.blockers || failure(end)) return resize(false,false,Infinity)
    if (end.value===undefined) return resize(false,false,byCount ? 0 : Infinity)
    return end.value<0 && !byCount ? resize(false,true,Math.min(LIMIT,-end.value)) :
        resize(false,false,Math.max(0,end.value))
}

// For fixed anchors the size is nondecreasing except when a rear
// start meets a front end. Then it rises, plateaus and falls. The
// first width reaching the rear distance is on that plateau.
function selectionBounds({lo,hi},a,b,byCount) {
    const start=ready(a) ? a.value : 0
    if (!start) {
        const map=prefixWidth(b,byCount)
        return {low:applyWidth(map,lo),high:applyWidth(map,hi)}
    }
    // Keep the full predecessor bound on a possible identity above.
    // A definite cut consumes only an accessible length.
    hi=successfulUpper(hi)
    const end=ready(b) ? b.value : Infinity
    const cut=byCount ? counted : selection
    const size=n=>{
        const {i,j}=cut(n,start,end)
        return j-i
    }
    if (!byCount && start<0 && end>=0)
        return {low:Math.min(size(lo),size(hi)),high:size(Math.max(lo,Math.min(hi,-start)))}
    return {low:size(lo),high:size(hi)}
}

// A selectable cell makes a failed slice control relevant. Otherwise
// the other endpoint, an earlier width or a gap tie can still eliminate
// the entire selection.
export function sliceRelevance(frame,inputs,byCount) {
    const [a=zero,b=byCount ? zero : through]=inputs
    let key
    // At zero indexed width the failed selection can still consume a
    // gap. A start before every tie and an end beyond every tie cover
    // it at every width, including an empty receiver.
    const covers=(failure(a) || ready(a) && (!a.value || a.value < -frame.hi)) &&
        (failure(b) || ready(b) && b.value>frame.hi)
    if (!selectionBounds(frame,a,b,byCount).low && !(covers && S.unplaced(frame).certain))
        key=block(frame.blockers,block(frame.gapChoice,frame.selector))
    if (!ready(a) && !ready(b)) {
        if (!failure(a)) key=block(key,a.blockers)
        if (!failure(b)) key=block(key,b.blockers)
    }
    return key
}

export function spliceControls(frame,inputs,k) {
    let [start=zero,count=inputs.length ? through : zero]=inputs
    const n=frame.hi
    if (ready(count) && count.value<=0) count=zero
    const cut=ready(start) && counted(n,start.value,0)
    // The deletion cannot reach an indexed position. Only a before-tie
    // at an occupied terminal gap can still make its count relevant.
    const terminal=(frame.gaps || S.moving(frame)) && S.evidenceAt(frame,n,n)
    if (cut && cut.i===n && !(terminal && cut.first===n) || !n && !terminal) count=zero
    if ((!n && !terminal) || !k && ready(count) && count.value<=0) start=zero
    // At a smaller delivered width a failure can become irrelevant.
    // The original control remains on the issue, never on its clipped cut.
    const blocked=block(frame.blockers,frame.gapChoice)
    const atEnd=ready(start) && counted(frame.lo,start.value,0).i===frame.lo
    // An insertion still needs its anchor at zero width when a gap
    // can move to the other side. A certain gap rules out irrelevance.
    const needsStart=failure(start) && k && (frame.lo || S.unplaced(frame).certain)
    const conditional=(!frame.data && (!frame.lo || atEnd) ||
        terminal && !terminal.certain && (!n || atEnd)) &&
        (failure(start) && !needsStart || failure(count)) ? blocked :
        failure(count) && !(start.maximum<frame.lo) ? start.blockers :
        failure(start) && !k ? count.blockers : undefined
    return {start,count,conditional,terminal}
}

// Recovery can make a new marker certain without settling which old
// structural roles it absorbed. Keep those dependencies separate from
// ordinary payload causes, which never contribute to a refusal.
const structural=x=>x?.mayMark ? unresolved(x.structural,placementBlockers(x)) : x?.structural
const obligations={
    empty:{},
    run:x=>x ? {origins:sources(x),structural:structural(x),blockers:sourceBlockers(x)} : {},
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
// If a deletion cannot consume both the front tie and the tie at
// its end, some loss survives. Insertion may shift it past the items.
// A failed count contracts instead and preserves the front occurrence.
function survivingTie(frame,kept,start,count,k,pending) {
    if (!frame.gaps || !frame.data || ready(start)) return
    const front=S.summarize(frame.gaps,0,0,true)
    if (!front) return
    let refs=front
    if (!failure(start) && !failure(count)) {
        if (!ready(count) || count.value>frame.lo) return
        const end=S.summarize(frame.gaps,count.value,count.value,true)
        if (!end) return
        refs=common(front,end)
    }
    const blockers=block(pending,frame.blockers)
    const all=S.summarize(frame.gaps,0,frame.lo,true)
    const known=!failure(count) && !k && refs && refs.size===all.size && !all.blockers && !S.moving(frame)
    const surviving=known ? refs : unresolved(refs,blockers)
    if (known) {
        kept.gapChoice=undefined
        // The front tie is fixed but a second occurrence can remain at
        // the far end. Only its membership, not its cause, is unknown.
        kept.frontier=[S.possibleLoss(kept.hi,blockers,all)]
    }
    if (!k) (kept.frontier ??= []).push({lo:0,hi:0,rear:kept.lo,far:kept.hi,refs:surviving,blockers})
    else kept.surviving=surviving
}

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
    // A failed pure insertion can add a gap, never an indexed marker.
    const markers=!ready(count) || count.value>0 || mayMark(frame)
    const kept=variable(pending,min,max,markers)
    const support=S.unplaced(frame)
    if (support.possible) kept.gapChoice=removed.gapChoice=pending

    if (anchored && frame.terms) {
        // Both i and n-j are nondecreasing with input length. Retain the
        // guaranteed parts of both ends around the unresolved interval.
        // A held count cannot consume a slot before its start.
        const {i,j}=cut(lo)
        keepEnds(frame,kept,i,known ? lo-j : 0)
    }

    if (hi && k && options(start)&ORDINARY) kept.gapChoice=pending
    if (lo && frame.data && (failure(start) || failure(count))) {
        const {origins}=R.fold(frame.data,obligations)
        if (origins) kept.deep=origins
        if (frame.data.marked) kept.erasure={data:frame.data,amount:0,shift:failure(start) ? 0 : k,compressed:true}
        if (lo===1 && k && !failure(start) && options(start)&ORDINARY && !S.unplaced(frame).possible)
            kept.omission=true
    }
    if (failure(start) && min && (lo && frame.data || frame.prefix?.afterDrop===0)) {
        // A failed anchor never relocates the first indexed occurrence.
        // It either marks that slot, compresses into it or leaves it alone.
        const present=frame.data ? R.at(frame.data,0)?.present : frame.prefix.present
        const first=unresolvedSlot(pending,present,markers)
        kept.terms=[fixed(R.span(1,first)),variable(pending,min-1,max-1,markers)]
        if (frame.gaps) {
            kept.surviving=S.summarize(frame.gaps,0,lo,true)
            const at=S.summarize(frame.gaps,0,0,true)
            if (at) kept.gaps=S.loss(undefined,min,at,0,0)
        }
        if (frame.data && !S.moving(frame)) kept.gapChoice=undefined
    } else {
        if (!k && min===1 && max===1 && frame.data) {
            const first=unresolvedSlot(pending,frame.data.present,true)
            kept.terms=[fixed(R.span(1,first))]
        }
        survivingTie(frame,kept,start,count,k,pending)
    }
    if (k && failure(start) && (lo || support.certain)) {
        // Omission on a nonempty input can land at every gap. The
        // empty alternative keeps the near tie, even if the far tie
        // transfers. Only gap zero is common to both widths.
        const refs=unresolved(start.origins,start.blockers)
        kept.gaps=S.loss(kept.gaps,min,refs,0,lo ? min : 0)
        kept.surviving=union(kept.surviving,refs)
    }
    return {kept,removed,pending}
}

// There is one possible transfer and two possible retained ties, even
// for a very long insertion. A failed anchor can keep *both* images of
// the same occurrence. Never spread it over the intervening gaps.
function emptyTies(frame,start,count,items,pending) {
    const k=items.length
    const moving=S.moving(frame)
    const refs=moving && S.evidenceAt(frame)
    const gaps=refs ? S.loss(undefined,0,unresolved(refs.certain,refs.blockers)) : frame.gaps
    const before=!ready(start) || start.value<=0, after=!ready(start) || start.value>0
    const transfer=before && !failure(start) && !failure(count) && (!ready(count) || count.value>0)
    const cases=[]
    if (transfer || moving && !S.unplaced(frame).certain) cases.push(fixed(items))
    if (after && !failure(start)) cases.push(fixed(items,S.emptySplice(gaps,k,false,0)))
    const uncertain=x=>options(x)&ORDINARY ? unresolved(x.origins,x.blockers) : undefined
    const retain=!ready(count) || count.value<=0
    if (before && retain && !failure(start))
        cases.push(fixed(items,S.emptySplice(gaps,k,true,0,undefined,uncertain(count))))
    if (options(start)&ORDINARY) {
        const conditional=!k && count.blockers && !failure(count)
        const error=conditional ? unresolved(undefined,pending) : uncertain(start)
        cases.push(fixed(items,S.emptySplice(gaps,k,true,retain && !conditional ? 0 : 1,error,uncertain(count))))
        // A positive deletion takes the far tie. With a failed start
        // the near tie still survives. Only the zero count keeps both.
        if (k && count.blockers && !failure(count))
            cases.push(fixed(items,S.emptySplice(gaps,k,true,1,error)))
    }
    const removed=fixed(R.span(0))
    if (transfer) removed.gapChoice=pending
    return {kept:cases[0],cases,removed,pending}
}

export function replace(frame,controls,items,summary=R.fold) {
    const {start,count}=controls
    const {lo:n,data,gaps}=frame
    const k=items.length
    const pending=block(start.blockers,count.blockers)
    if (!data && ready(count) && count.value<=0) {
        if (!k) return {kept:{...frame},removed:fixed(R.span(0))}
        // A failed insertion into a certainly nonempty Array changes
        // support only. No earlier indexed supplier has moved or vanished.
        if (n && failure(start)) {
            const refs=unresolved(start.origins,start.blockers)
            const kept={...frame,gaps:S.loss(gaps,n,refs),omission:undefined}
            if (n<frame.hi) kept.frontier=[...frame.frontier ?? [],S.possibleLoss(frame.hi,frame.blockers,refs)]
            return {kept,refs,omitted:true,loss:{i:0,end:0}}
        }
    }
    if (!data) return widths(frame,start,count,k,block(frame.blockers,pending))
    if (!n && (pending && gaps || S.moving(frame)))
        return emptyTies(frame,start,count,items,block(pending,block(frame.gapChoice,frame.blockers)))
    if (failure(start) && !ready(count) && !failure(count) ||
        failure(count) && !ready(start) && !failure(start))
        return widths(frame,start,count,k,pending)
    if (ready(start) && ready(count)) {
        const cut=counted(n,start.value,count.value)
        const plan=Edit.splice(n,cut,k)
        const kept=fixed(Edit.remap(data,plan.kept,items),S.replace(gaps,n,cut,k))
        const removed=fixed(Edit.remap(data,plan.removed),S.select(gaps,cut))
        if (cut.i===cut.j) insertionBands(frame,kept,cut.i,items)
        else if (frame.movement) {
            selectionBands(removed,frame,cut.i,cut.j)
            replacementBands(frame,kept,cut.i,cut.j)
        }
        S.spliceFrontier(frame,kept,cut,k)
        S.relocate(frame,removed,cut.first,cut.last,g=>g-cut.i)
        return {kept,removed,plan}
    }
    if (pending && !failure(start) && !failure(count)) {
        if (ready(count) && count.value===0) {
            const kept=insertAnywhere(frame,items,pending)
            const cases=[kept]
            if (options(start)&ORDINARY) {
                const contribution=unresolved(undefined,pending)
                const loss=n ? S.loss(gaps,n,contribution) : S.emptySplice(gaps,k,true,0,contribution)
                const failed=S.relocate(frame,fixed(n ? data : items,loss))
                cases.push(failed)
            }
            return {kept,cases,removed:fixed(R.span(0)),pending}
        }
        const cut=ready(start) && counted(n,start.value,0)
        const fixedCount=ready(count) ? Math.min(n,Math.max(count.value,0)) : n
        const front=cut ? cut.i : 0, extent=Math.min(fixedCount,n-front)
        const omit=k && n && !cut && (options(start)&ORDINARY)
        const lo=omit ? Math.min(n-extent+k,extent===n ? 1 : n) : n-extent+k
        let kept=variable(pending,lo,n+k)
        const removed=variable(pending,0,extent)
        const selection=block(pending,frame.blockers)
        if (gaps || S.moving(frame)) kept.gapChoice=removed.gapChoice=selection
        if (omit) kept.gapChoice=selection
        // With a positive deletion the first old slot never shifts.
        // Only the first insert can land both at zero and further in.
        // At a positive start it has at most n-count+k-2 slots behind
        // it, or k-1 when the deletion reached the end.
        if (!cut && ready(count) && fixedCount && k)
            kept.prefix=prefixOf(frame,Math.max(k,n-fixedCount+k-1),items)
        survivingTie(frame,kept,start,count,k,selection)
        // Before the first surviving marker all earlier markers must
        // have been removed. Each removal also shifts that marker left.
        if (data.marked>extent) kept.erasure={data,amount:extent,shift:k-extent}
        if (cut) {
            const stem=R.join(R.restrict(data,0,front),items)
            const rest=variable(pending,n-front-extent,n-front)
            // Ties strictly before the insertion side survive every
            // deletion and its recovery at their original coordinates.
            const prefix=S.select(gaps,{i:0,j:stem.length,first:0,last:cut.first-1})
            // A tie at or after the start can be selected by the batch.
            // Earlier gaps are independent of the count. Keep their
            // positions and compare the remaining possible causes once.
            const suffix=S.evidenceAt(frame,cut.first,n)
            if (suffix) {
                // Selection can forget which occurrence survived, never
                // the unfinished causes of that occurrence. Only a closed
                // membership residual has a complete upper set.
                const open=suffix.residual ? undefined : suffix.blockers
                const refs=unresolved(suffix.possible,front===n ? block(open,pending) : open)
                rest.frontier=[S.possibleLoss(rest.hi,selection,refs)]
            } else removed.gapChoice=undefined
            const head=S.relocate(frame,fixed(stem,prefix),0,cut.first-1)
            kept=compose([head,rest])
            if (!gaps && !S.moving(frame) && !(options(count)&SKIP)) {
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
        return {kept:fixed(items,set),refs}
    }
    const {i,end,compressed}=S.deletion(n,cut.i,count.value,badStart,badCount)
    const supplied=badStart ? R.span(0) : items
    let set,tree
    if (end===i) {
        set=S.replace(gaps,n,cut,supplied.length)
        tree=Edit.replace(data,i,i,supplied)
    } else {
        const affected=R.restrict(data,i,end)
        const marked=compressed ? compression(affected,refs,summary) : Edit.lose(affected,refs)
        tree=Edit.replace(data,i,end,R.join(supplied,marked))
        set=compressed ? S.compress(gaps,n,{...cut,j:end},supplied.length) :
            S.replace(gaps,n,cut,supplied.length)
    }
    if (badStart && k) set=S.loss(set,tree.length,startError)
    const kept=fixed(tree,set)
    if (i===end) insertionBands(frame,kept,i,supplied)
    S.spliceFrontier(frame,kept,cut,supplied.length)
    if (badCount && i===end) S.chargeEnd(kept,controls.terminal,countError)
    return {kept,refs,omitted:badStart && k>0,loss:{i,end}}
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
    const point={lo,hi,rear:data.length-hi,far:data.length-lo,refs,blockers}
    return {...fixed(data),frontier:[point],blockers}
}

function suffixLoss(data,width,refs) {
    // At destination i only [i,end) can contribute. A short query pays
    // for those sources and its emitted cells, never for earlier slots.
    // Share common suffix summaries across distinct requests on the span.
    const forward=new WeakMap(),backward=new WeakMap()
    function project(lo,hi) {
        const tail=R.fold(R.restrict(data,hi,data.length),obligations,forward,backward)
        let all=union(refs,tail.origins),loss=union(refs,tail.structural),pending=tail.blockers
        const chunks=[]
        R.visitRuns(R.restrict(data,lo,hi),(x,k)=>{
            all=union(all,x && sources(x))
            loss=union(loss,structural(x))
            pending=block(pending,x && sourceBlockers(x))
            const value=marker(all,LOST,loss)
            if (pending) value.blockers=pending
            chunks.push(R.span(k,value))
        },0,true)
        const builder=new R.Builder()
        while (chunks.length) builder.append(chunks.pop())
        return builder.finish()
    }
    // A chain of displacements must not recurse down command history.
    if (!width || data.displaced) return project(0,width)
    return R.projected(0,width,project,(i,rear)=>R.remaining(data,rear ? data.length-1-i : i,rear))
}

export function slice(frame,inputs,byCount) {
    if (!byCount && !inputs.length) return frame
    const [a=zero,b=byCount ? zero : through]=inputs
    const {data,lo:n,gaps}=frame
    const project=byCount ? counted : selection
    if (byCount && ready(b) && b.value<=0) return fixed(R.span(0))
    if (!byCount && ready(b) && b.value===0 && ready(a) && a.value===0) return fixed(R.span(0))
    const cut=project(n,ready(a)?a.value:0,ready(b)?b.value:Infinity)
    if (!data && (frame.frontier || gaps) && !byCount && ready(a) && ready(b) &&
        (!a.value || a.value<=-frame.hi) && b.value>=frame.hi)
        return S.restrictSeam(frame,a.value,b.value,cut)
    if (!data) {
        // A failed start consumes the suffix up to the fixed end. A
        // counted start could also consume the still-open tail.
        if (!byCount && failure(a) && ready(b) && b.value>0 && b.value<=n) {
            const head=endSpan(frame,b.value,false)
            if (head) return slice(head,inputs,false)
        }
        if (!byCount && ready(a) && ready(b) && (a.value>=0 || a.value<=-frame.hi) &&
            (b.value>=frame.hi || b.value<0) && !frame.frontier) {
            const selected=crop(frame,Math.max(0,a.value),Math.max(0,-b.value))
            if (selected) return selected
        }
        if (ready(a) && ready(b) && a.value>=0 && b.value>=0 && cut.j<=n &&
            (byCount ? a.value+b.value : b.value)<=n) {
            const covered=coveredGaps(frame,cut.i,cut.j)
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
        const {low,high}=selectionBounds(frame,a,b,byCount)
        if (!high && !S.unplaced(frame).possible) return fixed(R.span(0))
        const pending=block(a.blockers,b.blockers)
        const out=region(frame,pending,pending ? 0 : low,high)
        if (!byCount && ready(a) && ready(b) && a.value>0 && b.value===Infinity && low)
            keepEnds(frame,out,0,low)
        return out
    }
    const startUnknown=!ready(a)
    const last=byCount && startUnknown ? n : cut.last
    const extent=cut.j-cut.i
    let set=startUnknown ? S.spreadLeft(gaps,extent,last) : S.select(gaps,cut)
    if (!extent && !set && !S.moving(frame)) return fixed(R.span(0))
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
                set=S.annotate(set,0,0,unresolved(control.origins,control.blockers))
            }
            const selected=S.relocate(frame,fixed(data,set),cut.first,last,g=>g-cut.i)
            return {cases:[fixed(data),selected],selector:pending}
        }
        const result=variable(pending,0,extent)
        if (startUnknown && extent>1) result.movingControl=a.blockers
        if (R.uniform(data).packed) result.packed=true
        if (set || S.moving(frame) && S.evidenceAt(frame,cut.first,last))
            result.gapChoice=block(pending,frame.blockers)
        if (!startUnknown && !a.value) result.prefix=prefixOf(frame)
        return result
    }
    const refs=union(a.origins,b.origins)
    let selected=R.restrict(data,cut.i,cut.j)
    if (failure(a)) selected=suffixLoss(R.restrict(data,0,byCount ? n : cut.j),extent,refs)
    else if (failure(b)) selected=Edit.lose(selected,refs)
    const output=fixed(selected,set)
    if (frame.movingControl && extent && !refs) output.movingControl=frame.movingControl
    if (!refs && frame.movement)
        selectionBands(output,frame,cut.i,cut.j)
    S.relocate(frame,output,cut.first,last,g=>g-cut.i)
    if (!extent && refs) S.chargeEnd(output,S.evidenceAt(output),refs)
    return output
}

// D3 clears D30 separately. The existing positions never move. With
// room the one appended payload owns all selected unplaced evidence.
export function repaired(frame,limit=LIMIT,gaps=S.unplaced(frame),token) {
    const base=copied(frame)
    if (frame.lo>=limit || !gaps.possible) return base
    // Repair appends an ordinary present payload or leaves the indexed
    // sequence untouched. Neither outcome can introduce a hole.
    const present=packed(frame)
    const result=appendReport(base,limit,gaps,token,present)
    if (present && !result.data) result.packed=true
    return result
}

function appendReport(frame,limit,gaps,token,present) {
    const {lo,hi,blockers}=frame
    const bounded=frame.omission && hi<=limit
    if (!bounded && hi>=limit) {
        // Only the full outcome keeps the gaps. The same causes survive
        // either way, but the width of the repaired Array can be fixed
        // before the presence of its terminal is known.
        const pending=block(blockers,frame.gapChoice)
        const head=frame.terms?.[0].data
        const n=head?.length ?? 0
        const low=lo+Number(gaps.certain)
        // With one free position every outcome can have the same
        // indexed width. Keep the decided prefix and an ordinary held
        // span so subsequent indexed edits use the regular fixed path.
        const rest=low===limit ? fixed(R.span(limit-n,unresolvedSlot(pending,present))) :
            variable(pending,low-n,limit-n)
        const result=head ? compose([fixed(head),rest]) : rest
        result.blockers=result.gapChoice=pending
        result.mayLose=frame.mayLose
        if (gaps.certain) result.deep=unresolved(S.evidenceAt(frame).certain,pending)
        return result
    }
    // A conditional append leaves all established indexed suppliers in
    // place. Only the extra slot needs the pending selection.
    let tail
    if (gaps.certain) {
        const {certain,blockers:pending}=S.evidenceAt(frame)
        tail=R.span(1,{...failed(certain),blockers:pending,token})
    }
    let result
    if (frame.data && tail) result=fixed(R.join(frame.data,tail))
    else {
        const pieces=[]
        for (const piece of segments(frame)) {
            const {gaps,frontier,surviving,gapChoice,...indexed}=piece
            pieces.push(indexed)
        }
        pieces.push(tail ? fixed(tail) : {...variable(block(blockers,frame.gapChoice),0,1,false),packed:true})
        result=compose(pieces)
        if (bounded) {
            // Omission and the optional report have correlated widths.
            result.lo=lo+1
            result.hi=hi
            if (!frame.terms) result.terms=undefined
        }
    }
    // The indexed terms can omit moving occurrences already offered
    // to a loop. Preserve them as a group across either kind of append.
    if (frame.movement || bounded) {
        result.selector=frame.selector
        result.movement=[]
        members(frame,b=>result.movement.push(shift(b,0,tail ? 1 : 0,0,1)),!!tail)
        if (tail) result.movement.push({data:tail,lo,hi,rear:0,far:0})
    }
    if (frame.mayLose) result.mayLose=true
    return result
}
