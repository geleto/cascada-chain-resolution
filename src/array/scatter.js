// D26 projections. All input cuts are on the immediate predecessor.
// Absence of a set is the healthy representation, including at length zero.
import * as gaps from "./container.js"
import * as R from "./rope.js"
import { union, block, evidence, combine, alternative, unresolved } from "./evidence.js"

export { add as loss, reflect, summarize, annotate, spreadLeft } from "./container.js"
export { first } from "./container.js"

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
    if (left && (k || count || countError)) result = gaps.annotate(result,k,0,startError)
    if (right) result = gaps.annotate(result,k,k,union(k ? startError : undefined,countError))
    return result
}

export { expand } from "./container.js"

// Emit each outer gap once at its emitted prefix count. Child expansions
// stay independent. A skipped hole and a gap-only child both contribute 0.
export function flatten(outer, parts, n) {
    const inner = gaps.expand(parts,n)
    if (!outer) return inner
    if (parts.every(p=>(p.width ?? 1)===p.length)) return gaps.combine([outer,inner])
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

export function moving(part) {
    return part.frontier || part.surviving || part.gapChoice
}

// The existence, earliest position and diagnostic have different
// dependencies. A moving or optional contribution can affect only some
// of these facts. Never enumerate its possible positions.
export function unplaced(part) {
    const fixed=gaps.first(part.gaps)
    let low=fixed,high=fixed
    if (part.frontier) for (const p of part.frontier) {
        const first=p.set ? gaps.first(p.set) : 0
        low=Math.min(low,p.lo+first)
        if (!p.cuts && !p.choice) high=Math.min(high,p.hi+(p.window ? latestStart(p) : first))
    }
    if (part.gapChoice || part.surviving) low=0
    if (part.surviving) high=Math.min(high,part.hi)
    return {certain:high!==Infinity,possible:low!==Infinity,low,high}
}

// When only membership can change, an optional copy of an already
// confirmed cause cannot change the diagnostic. A pending contribution
// with undiscovered leaves does not admit that proof.
function membership(refs,residual) {
    if (refs.certain?.size===refs.possible?.size) return evidence(refs.certain)
    refs.residual=residual
    return refs
}

// The selected positions need not all be occupied at every offset.
// At one extreme the source can lie entirely outside the window.
function latestStart({window,length}) {
    const {first,last,travel,image}=window
    if (first+travel>last || -first>(image ? image.present-1 : length)) return Infinity
    return image ? R.presentAt(image,-first).offset : -first
}

// Collect the selected evidence once. A held position needs no watch
// when the contribution lies wholly inside the requested region.
function selected(entries,from,to) {
    let refs,remaining,open
    for (const p of entries) {
        if (p.set) {
            // The piece moves as a unit. At full coverage the exact
            // diagnostic is independent of every offset in this band.
            const travel=p.window?.travel ?? 0
            const first=p.window?.first ?? 0,last=p.window?.last ?? p.length
            const range=(left,right,start,end)=>{
                const a=Math.max(0,from-left),b=Math.min(p.length,to-right)
                if (a>b) return
                const image=p.window?.image
                const i=image ? R.occupied(image,a) : a
                const j=image ? R.occupied(image,b+1)-1 : b
                if (i<=j) return gaps.summarize(p.set,Math.max(0,i+first+start),Math.min(last,j+first+end),true)
            }
            const possible=range(p.hi,p.lo,0,travel)
            if (!possible) continue
            // A window through consecutive occupied gaps owes its sole
            // possible leaf even if no one coordinate always supplies it.
            const all=from<=p.lo && to>=p.hi+p.length
            const certain=all && (!travel || possible.size===1 && latestStart(p)!==Infinity) ?
                possible : range(p.lo,p.hi,travel,0)
            const value=evidence(possible)
            open ||= value.blockers
            if (p.cuts) {
                let pending=p.window.blockers
                for (const cut of p.cuts) pending=block(pending,cut.blockers)
                ;(remaining ??= []).push(p)
                refs=combine(refs,alternative(undefined,value,pending))
            } else if (certain===possible) refs=combine(refs,value)
            else {
                let entry=p
                if (all && p.window) {
                    // The whole window is captured. Drop its translation
                    // and insertion image. Only the source offset can
                    // still change which leaves it owes.
                    const {travel,blockers,image}=p.window
                    const length=image ? image.present-1 : p.length
                    entry={set:p.set,lo:from,hi:from,length,window:{first,last,travel,blockers},blockers}
                }
                ;(remaining ??= []).push(entry)
                refs=combine(refs,alternative(evidence(certain),value,entry.blockers))
            }
            continue
        }
        if (p.lo>to || p.hi<from) continue
        const value=evidence(p.refs)
        open ||= value.blockers
        // A later translation inside the selected region cannot change
        // the earlier cut. Drop its position dependency on capture.
        const moving=p.lo<from || p.hi>to
        let pending=moving ? block(p.blockers,p.choice) : p.choice
        if (p.cuts) for (const cut of p.cuts) pending=block(pending,cut.blockers)
        if (pending) (remaining ??= []).push(moving ? p : {...p,blockers:undefined})
        refs=combine(refs,pending ? alternative(undefined,value,pending) : value)
    }
    if (remaining && refs.blockers && !open) return membership(refs,{entries:remaining,from,to})
    return refs
}

export function evidenceAt(part,from=0,to=Infinity) {
    const occupied=gaps.summarize(part.gaps,from,Math.min(to,part.lo),true)
    const refs=union(occupied,part.surviving)
    const partial=part.surviving && (from>0 || to<part.hi)
    const value=refs || part.gapChoice ? evidence(partial ? occupied : refs,refs,
        partial ? block(part.gapChoice,part.blockers) : part.gapChoice) : undefined
    return part.frontier ? withFixed(selected(part.frontier,from,to),value) : value
}

export function rejection(part) {
    if (part.rejection || part.mayReject)
        return evidence(part.rejection,part.rejection,part.mayReject)
}

function withFixed(selected,extra) {
    const result=combine(selected,extra)
    if (selected?.residual && extra && !extra.blockers) return membership(result,selected.residual)
    return result
}

export function terminal(part) {
    return withFixed(evidenceAt(part),rejection(part))
}

// A closed reader keeps only the unfinished membership predicates and
// the already confirmed causes. Re-evaluate the residual after a cut.
export function refineSelection(previous,project) {
    const {entries,from,to}=previous.residual
    const next=[]
    const update=p=>({...p,...project(p.lo,p.hi,p.rear,p.far)})
    points: for (const p of entries) {
        if (p.window && !p.cuts && p.lo===from && p.hi===from && p.length+from<=to) {
            const {first,last,travel}=p.window
            const {lo,hi,blockers}=project(0,travel,0,travel)
            const current=coveredWindow(p.set,first+lo,first+hi+p.length,hi-lo,blockers,last)
            if (current) next.push({...p,...current})
            continue
        }
        const current=p.blockers ? update(p) : {...p}
        if (p.cuts) {
            current.cuts=undefined
            for (const cut of p.cuts) {
                const test=update(cut)
                if (outside(test)) continue points
                if (!inside(test)) (current.cuts ??= []).push(test)
            }
        }
        next.push(current)
    }
    return withFixed(selected(next,from,to),evidence(previous.certain))
}

// Selecting a fixed range through a translated dense support can
// prove presence without fixing a single contributing source.
export function coveredWindow(set,first,last,travel,blockers,limit=last) {
    const i=Math.max(0,first),j=Math.min(last,limit)
    if (i>j || !gaps.covers(set,i,j+1)) return
    return {set:select(set,{i,j,first:i,last:j}),length:last-first-travel,
        window:{first:first-i,last:j-i,travel,blockers},blockers}
}

export function reverseEntry(p) {
    let window=p.window
    if (window) {
        const {first,last,image,travel}=window
        const width=image ? image.present-1 : p.length
        window={...window,first:last-width-first-travel,image:image && R.reverse(image)}
    }
    return {...p,lo:p.rear,hi:p.far,rear:p.lo,far:p.hi,window,set:gaps.reflect(p.set,window?.last ?? p.length)}
}

// A dense window normally needs just its two bounds. If an insertion
// splits it, the same compressed spans as indexed storage count selected
// positions on either side. The window still has one source and offset.
const occupied={present:true}
function clipWindow(p,left,right,map,split) {
    let a=left-p.lo,b=right-p.lo,image=p.window.image
    if (image) {
        const i=R.occupied(image,a),j=R.occupied(image,b+1)
        if (i===j) return
        left=p.lo+R.presentAt(image,i).offset
        right=p.lo+R.presentAt(image,j-1).offset
        image=j-i===right-left+1 ? undefined : R.restrict(image,left-p.lo,right-p.lo+1)
        a=i
        b=j-1
    }
    const lo=map(left),length=map(right)-lo
    const extra=length-(right-left)
    if (extra>0) {
        const i=split-left
        image ??= R.span(right-left+1,occupied)
        image=R.join(R.join(R.restrict(image,0,i),R.span(extra)),R.restrict(image,i,image.length))
    }
    const {first,last,travel,blockers}=p.window
    const next=coveredWindow(p.set,first+a,first+b+travel,travel,blockers,last)
    if (!next) return
    return {...p,lo,hi:lo,length,set:next.set,window:{...next.window,image}}
}

// An endpoint tie or contraction can change the two outside positions
// independently. Split only those points and keep the interior compressed.
function* edges(p) {
    const {length:n,set}=p
    if (p.window) {
        // An endpoint of a sliding window still has the whole range of
        // possible sources. Its membership is a separate outside tie.
        for (const [a,b] of n ? [[0,0],[1,n-1],[n,n]] : [[0,0]]) {
            if (a>b) continue
            const edge=clipWindow(p,p.lo+a,p.lo+b,g=>g)
            if (!edge) continue
            const back=n-(edge.lo-p.lo)-edge.length
            yield {...edge,hi:edge.lo+p.hi-p.lo,rear:p.rear+back,far:p.far+back}
        }
        return
    }
    if (n>1) {
        const interior=gaps.project(set,n-2,[{lo:1,hi:n,at:0}])
        if (interior) yield {...p,set:interior,length:n-2,lo:p.lo+1,hi:p.hi+1,rear:p.rear+1,far:p.far+1}
    }
    for (const i of n ? [0,n] : [0]) {
        const refs=gaps.summarize(set,i,i,true)
        if (refs) yield {lo:p.lo+i,hi:p.hi+i,rear:p.rear+n-i,far:p.far+n-i,refs,blockers:p.blockers}
    }
}

function* contracted(entries) {
    for (const p of entries) {
        if (p.set && !p.window) yield* edges(p)
        else yield p
    }
}

// Indexed width and gap positions settle independently. Restrict the
// original position before translating it. A scalar contraction maps
// several positions to one without making any of them optional.
export function relocate(part,out,first=0,last=part.hi,map=g=>g,split) {
    if (first>last) return out
    const whole=!first && last===part.hi
    if (part.surviving || part.gapChoice) {
        out.blockers=block(out.blockers,part.blockers)
        if (whole) out.surviving=part.surviving
        out.gapChoice=whole ? part.gapChoice : part.blockers
    }
    if (!part.frontier) return out
    const shrinking=whole && (out.lo<part.lo || out.hi<part.hi)
    for (let p of shrinking ? contracted(part.frontier) : part.frontier) {
        const left=Math.max(first,p.lo),right=Math.min(last,p.hi+(p.length ?? 0))
        if (left>right) continue
        let lo=Math.min(out.lo,map(left)),end=Math.min(out.hi,map(right))
        const fits=out.lo===out.hi || lo+(p.length ?? 0)<=out.lo
        const translated=fits && end-lo===right-left
        const insertion=split!==undefined && end-lo>right-left
        if (p.set && !p.window && p.lo!==p.hi &&
            (insertion || translated && (left!==p.lo || right!==p.hi+p.length))) {
            const window=coveredWindow(p.set,left-p.hi,right-p.lo,p.hi-p.lo,p.blockers,p.length)
            if (window) p={...window,lo:left,hi:left}
        }
        if (p.window && p.lo===p.hi && (translated || insertion) &&
            (left!==p.lo || right!==p.hi+p.length || !translated)) {
            p=clipWindow(p,left,right,map,split)
            if (!p) continue
            lo=p.lo
            end=lo+p.length
        } else if (p.set) {
            if (left!==p.lo || right!==p.hi+p.length || !translated) {
                const refs=selected([p],first,last)
                if (!refs) continue
                const choice=refs.certain || whole ? undefined : p.blockers
                p={refs:choice && refs.residual ? refs.possible : unresolved(refs.certain,refs.blockers),
                    blockers:p.blockers,choice}
            }
        } else if (!whole) {
            p=restrictPoint(p,first ? first-part.lo-1 : 0,last+1,part.blockers)
            if (!p) continue
        }
        const length=p.length ?? 0
        ;(out.frontier ??= []).push({...p,lo,hi:end-length,
            rear:Math.max(0,out.lo-end),far:out.hi-lo-length})
        out.blockers=block(out.blockers,p.blockers)
    }
    return out
}

export function spliceFrontier(part,out,{i,j,first,last},k) {
    if (!moving(part)) return
    const map=g=>g<i ? g : g>j ? g+i-j+k : shifted(i,first,k)
    if (first>last) relocate(part,out,0,part.lo,map,first)
    else {
        relocate(part,out,0,first-1,map)
        relocate(part,out,last+1,part.lo,map)
        // A narrower deletion cannot consume both occupied endpoints
        // of a rigid region, even if neither endpoint survives alone.
        if (part.frontier && !unplaced(out).certain) for (const p of part.frontier) {
            if (!p.set || p.window || p.length<=last-first) continue
            const a=gaps.summarize(p.set,0,0,true),b=gaps.summarize(p.set,p.length,p.length,true)
            if (!a || !b) continue
            const survivor=alternative(evidence(a),evidence(b),p.blockers)
            out.surviving=unresolved(survivor.certain,survivor.blockers)
            break
        }
    }
}

// A still conditional loss lies within its own piece. Moving the piece
// can change the position independently of the membership decision.
export function possibleLoss(width,choice,refs=unresolved(undefined,choice)) {
    return {lo:0,hi:width,rear:0,far:width,choice,refs,blockers:choice}
}

// A changing width translates a whole support by one offset. Preserve
// its internal geometry for later cuts, without listing its occupied gaps.
export function seam(parts,value) {
    let lo=0,hi=0,points
    let blockers=value.blockers
    for (const piece of parts) {
        let entries=piece.frontier
        if (!value.data && piece.gaps) {
            const entry={lo:0,hi:0,rear:0,far:0}
            const first=gaps.first(piece.gaps)
            if (first<piece.lo && gaps.summarize(piece.gaps,first+1,piece.lo)) {
                entry.set=piece.gaps
                entry.length=piece.lo
            } else {
                entry.lo=entry.hi=first
                entry.rear=entry.far=piece.lo-first
                entry.refs=gaps.summarize(piece.gaps,first,first,true)
            }
            entries=entries ? [...entries,entry] : [entry]
        }
        if (piece.surviving) {
            value.surviving=union(value.surviving,piece.surviving)
            blockers=block(blockers,piece.blockers)
        }
        if (piece.gapChoice) {
            const entry=possibleLoss(piece.hi,piece.gapChoice)
            entries=entries ? [...entries,entry] : [entry]
        }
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
    if (points) value.frontier=points
    if (blockers) value.blockers=blockers
}

// An indexed identity can still drop either endpoint. The distance from
// the opposite end can prove an interior position independent of width.
export function restrictSeam(part,start,end) {
    if ((!start || start< -part.hi) && end>part.hi) return part.frontier
    const kept=[]
    function take(p) {
        const selected=restrictPoint(p,start,end,part.blockers)
        if (selected) kept.push(selected)
    }
    for (const p of part.frontier) {
        if (!p.set) { take(p); continue }
        if (p.hi+p.length<end && (!start || p.far+p.length< -start)) {
            kept.push(p)
            continue
        }
        for (const edge of edges(p)) {
            if (edge.set && !edge.window) kept.push(edge)
            else take(edge)
        }
    }
    return kept.length ? kept : undefined
}

// Only a tie at an outside gap can change an indexed identity cut.
// Capture its test in the original coordinates. Later appends and
// reversals change the position, never the membership test. Clip the
// surviving band so another identity cannot charge the same edge twice.
const outside=t=>t.rear>=t.back || t.lo>=t.end
const inside=t=>t.far<t.back && t.hi<t.end
function restrictPoint(p,start,end,blockers) {
    const {lo,hi,rear,far}=p
    const cut={lo,hi,rear,far,back:start<0 ? -start : Infinity,end}
    if (outside(cut)) return
    if (inside(cut)) return p
    cut.blockers=block(p.blockers,blockers)
    const cuts=p.cuts ? [...p.cuts,cut] : [cut]
    return {...p,cuts,hi:Math.min(hi,end-1),far:Math.min(far,cut.back-1),blockers:cut.blockers}
}
