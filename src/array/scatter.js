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
        else images.push({lo,hi:lo+width,at,stride:length/width})
        at+=length
        lo+=width
    }
    images.push({lo,hi:lo+1,at})
    return gaps.combine([gaps.project(outer,n,images),inner])
}

// A sorting write gives every surviving unplaced contribution the
// complete support. Even when its previous position was not known,
// membership and the diagnostic can already be decided.
export function sorted(input,out) {
    if (!moving(input)) {
        if (input.gaps) out.gaps=gaps.project(input.gaps,out.lo,[{lo:0,hi:out.lo+1,at:0,repeat:out.lo+1}])
        return out
    }
    const loss=unplaced(input)
    if (!loss.possible) return out
    const refs=evidenceAt(input)
    if (loss.certain) out.gaps=gaps.add(undefined,out.lo,unresolved(refs.certain,refs.blockers))
    else {
        out.gapChoice=refs.blockers ?? input.blockers
        out.blockers=block(out.blockers,out.gapChoice)
    }
    return out
}

export function moving(part) {
    return part.frontier || part.surviving || part.gapChoice
}

// The existence, earliest position and diagnostic have different
// dependencies. A moving or optional contribution can affect only some
// of these facts. Never enumerate its possible positions.
export function unplaced(part) {
    const fixed=gaps.first(part.gaps)
    let low=fixed,high=fixed,fragments
    if (part.frontier) for (const p of part.frontier) {
        const first=p.set ? gaps.first(p.set) : 0
        low=Math.min(low,p.lo+first)
        if (p.cuts || p.choice) continue
        const at=p.window ? latestStart(p) : first
        high=Math.min(high,p.hi+at)
        if (high!==Infinity || !p.window) continue
        // At offset t the surviving source ranks intersect [0,last]
        // exactly when first+t <= last and first+width+t >= 0.
        const {window:w}=p,{offset,image}=w
        const width=image ? image.present-1 : p.length
        let a=Math.max(0,-w.first-width),b=Math.min(offset.travel,w.last-w.first)
        if (w.flipped) [a,b]=[offset.travel-b,offset.travel-a]
        fragments ??= new Map()
        if (!fragments.has(offset)) fragments.set(offset,[])
        fragments.get(offset).push({a,b,end:p.hi+p.length})
    }
    // A cut can leave complementary fragments. Only pieces of the
    // same translation can discharge each other's missing offsets.
    if (high===Infinity && fragments) for (const [offset,parts] of fragments) {
        let next=0,end=0
        for (const r of parts.sort((x,y)=>x.a-y.a)) {
            if (r.a>next) break
            next=Math.max(next,r.b+1)
            end=Math.max(end,r.end)
        }
        if (next>offset.travel) high=Math.min(high,end)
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
    const {first,last,offset:{travel},image}=window
    if (first+travel>last || -first>(image ? image.present-1 : length)) return Infinity
    return gapOf(image,-first)
}

// Collect the selected evidence once. A held position needs no watch
// when the contribution lies wholly inside the requested region.
function selected(entries,from,to) {
    let refs,remaining,open
    for (const p of entries) {
        if (p.set) {
            // The piece moves as a unit. At full coverage the exact
            // diagnostic is independent of every offset in this band.
            const travel=p.window?.offset.travel ?? 0
            const first=p.window?.first ?? 0,last=p.window?.last ?? p.length
            // A captured window has no placement left to intersect.
            // Its source can contain more suppliers than output gaps.
            const all=p.lo===undefined || from<=p.lo && to>=p.hi+p.length
            const range=(left,right,start,end)=>{
                const a=all ? 0 : Math.max(0,from-left),b=all ? p.length : Math.min(p.length,to-right)
                if (a>b) return
                const image=p.window?.image
                const i=before(image,a),j=before(image,b+1)-1
                if (i<=j) return gaps.summarize(p.set,Math.max(0,i+first+start),Math.min(last,j+first+end),true)
            }
            const possible=range(p.hi,p.lo,0,travel)
            if (!possible) continue
            // A window through consecutive occupied gaps owes its sole
            // possible leaf even if no one coordinate always supplies it.
            const certain=all && (!travel || possible.size===1 && latestStart(p)!==Infinity) ?
                possible : range(p.lo,p.hi,travel,0)
            const value=evidence(possible)
            open ||= value.blockers
            if (p.cuts) {
                let pending=p.window.offset.blockers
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
                    const {offset,image}=p.window,{blockers}=offset
                    const length=image ? image.present-1 : p.length
                    entry={set:p.set,length,window:{first,last,offset},blockers}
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
    if (!part.frontier) return value
    const moving=selected(part.frontier,from,to)
    // An unresolved membership cannot change the only possible leaf
    // if the fragments together cover every offset. A pending cause
    // without an upper set never qualifies for a membership residual.
    if (!from && to>=part.hi && moving?.residual && moving.possible?.size===1 &&
        unplaced({frontier:part.frontier}).certain) return combine(evidence(moving.possible),value)
    return withFixed(moving,value)
}

function withFixed(selected,extra) {
    const result=combine(selected,extra)
    if (selected?.residual && extra && !extra.blockers) return membership(result,selected.residual)
    return result
}

export function terminal(part) {
    return withFixed(evidenceAt(part),part.rejection)
}

// A closed reader keeps only the unfinished membership predicates and
// the already confirmed causes. Re-evaluate the residual after a cut.
export function refineSelection(previous,project) {
    const {entries,from,to}=previous.residual
    const next=[]
    const update=p=>({...p,...project(p.lo,p.hi,p.rear,p.far)})
    points: for (const p of entries) {
        if (p.window && p.lo===undefined) {
            const {first,last,offset:{travel}}=p.window
            const {lo,hi,blockers}=project(0,travel,0,travel)
            const current=coveredWindow(p.set,first+lo,first+hi+p.length,hi-lo,blockers,last)
            if (current) next.push(current)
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
    return restrictWindow(set,first,last,{travel,blockers},limit)
}

function restrictWindow(set,first,last,offset,limit,flipped,image) {
    const i=Math.max(0,first),j=Math.min(last,limit)
    if (i>j || !gaps.covers(set,i,j+1)) return
    return {set:select(set,{i,j,first:i,last:j}),length:last-first-offset.travel,
        window:{first:first-i,last:j-i,offset,flipped,image},blockers:offset.blockers}
}

export function reverseEntry(p) {
    let window=p.window
    if (window) {
        const {first,last,image,offset:{travel}}=window
        const width=image ? image.present-1 : p.length
        window={...window,flipped:!window.flipped,first:last-width-first-travel,image:image && R.reverse(image)}
    }
    return {...p,lo:p.rear,hi:p.far,rear:p.lo,far:p.hi,window,set:gaps.reflect(p.set,window?.last ?? p.length)}
}

// A window keeps one common offset even when insertion skips
// positions or contraction puts multiple sources at the same gap.
// Each present token names a source, each hole crosses one indexed
// cell. Ranks on this word map in both directions. Keep a dense
// translation implicit and build its alternating word by doubling.
const token={present:true}
function before(image,gap) {
    if (!image || !gap) return gap
    const cut=R.absentAt(image,gap-1)
    return cut ? cut.offset+1-gap : image.present
}
function gapOf(image,rank) {
    return image ? R.presentAt(image,rank).offset-rank : rank
}
function clipWindow(p,left,right,map,split) {
    let image=p.window.image
    const a=before(image,left-p.lo),b=before(image,right-p.lo+1)-1
    if (a>b) return
    if (image) {
        const i=gapOf(image,a),j=gapOf(image,b)
        left=p.lo+i
        right=p.lo+j
        image=R.restrict(image,i+a,j+b+1)
    }
    const lo=map(left),length=map(right)-lo
    const extra=length-(right-left)
    if (extra) {
        const one=R.span(1,token)
        image ??= R.join(R.repeat(R.join(one,R.span(1)),right-left),one)
        let i,j,middle
        if (extra>0) {
            const gap=split-left
            i=j=gap+before(image,gap)
            middle=R.span(extra)
        } else {
            // Remove only separators. All coalesced suppliers survive.
            const gap=split===undefined ? length : Math.max(0,split-left)
            i=R.absentAt(image,gap).offset
            j=R.absentAt(image,gap-extra-1).offset+1
            middle=R.span(j-i+extra,token)
        }
        image=R.join(R.join(R.restrict(image,0,i),middle),R.restrict(image,j,image.length))
    }
    const {first,last,offset,flipped}=p.window
    const next=restrictWindow(p.set,first+a,first+b+offset.travel,offset,last,flipped,image)
    if (!next) return
    return {...p,lo,hi:lo,length,set:next.set,window:next.window}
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

function* contracted(entries,fixed) {
    for (const p of entries) {
        if (!p.set || p.window) {yield p;continue}
        const travel=p.hi-p.lo
        const window=fixed && coveredWindow(p.set,-travel,p.length+travel,travel,p.blockers,p.length)
        if (window) yield {...window,lo:p.lo,hi:p.lo}
        else yield* edges(p)
    }
}

// Indexed width and gap positions settle independently. Restrict the
// original position before translating it. A scalar contraction maps
// several positions to one without making any of them optional.
export function relocate(part,out,first=0,last=part.hi,map=g=>g,split) {
    if (first>last) return out
    const whole=!first && last===part.hi
    if (part.surviving || part.gapChoice) {
        const blockers=block(part.blockers,part.gapChoice)
        out.blockers=block(out.blockers,blockers)
        const lo=Math.min(out.lo,map(first)),hi=Math.min(out.hi,map(last))
        if (lo===0 && hi===out.hi) {
            if (whole) out.surviving=part.surviving
            out.gapChoice=whole ? part.gapChoice : blockers
        } else {
            // Even an unlocated loss cannot land inside a new block.
            // Keep the selected side of the cut through translation.
            const refs=unresolved(part.surviving,part.gapChoice)
            const choice=whole && part.surviving ? undefined : blockers
            ;(out.frontier ??= []).push({lo,hi,rear:Math.max(0,out.lo-hi),far:out.hi-lo,
                refs,choice,blockers})
        }
    }
    if (!part.frontier) return out
    const shrinking=whole && (out.lo<part.lo || out.hi<part.hi)
    for (let p of shrinking ? contracted(part.frontier,part.lo===part.hi && out.lo===out.hi) : part.frontier) {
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
        const contraction=shrinking && out.lo===out.hi && end-lo<right-left
        if (p.window && p.lo===p.hi && (translated || insertion || contraction) &&
            (left!==p.lo || right!==p.hi+p.length || !translated)) {
            p=clipWindow(p,left,right,contraction ? g=>Math.min(out.hi,map(g)) : map,split)
            if (!p) continue
            lo=p.lo
            end=lo+p.length
        } else if (p.set) {
            if (left!==p.lo || right!==p.hi+p.length || !translated) {
                const refs=selected([p],first,last)
                if (!refs) continue
                // Collapsing a rigid span must keep its earliest possible
                // occupied gap. Empty leading space cannot stop a prefix.
                if (!p.window) lo=Math.max(lo,Math.min(out.lo,map(p.lo+gaps.first(p.set))))
                const choice=refs.certain || whole ? undefined : p.blockers
                p={refs:choice && refs.residual ? refs.possible : unresolved(refs.certain,refs.blockers),
                    blockers:p.blockers,choice}
            }
        } else if (!whole) {
            // A front cut can be converted to a rear distance only on
            // a fixed extent. Otherwise test it at its original end.
            p=restrictPoint(p,first && part.lo===part.hi ? first-part.lo-1 : 0,
                last+1,part.blockers,first)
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
    // Equal-width replacement leaves every exterior gap in place.
    else if (k===j-i && !evidenceAt(part,first,last)) relocate(part,out)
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

// A failed count anchored immediately before the end can affect the
// terminal tie even when no cell can move. Its cause follows membership
// of that tie, including when an earlier edit still determines it.
export function chargeEnd(part,terminal,refs) {
    const n=part.lo
    if (!terminal) return
    if (terminal.certain) part.gaps=gaps.add(part.gaps,n,refs,n,n)
    else {
        const p={...possibleLoss(0,terminal.blockers,refs),lo:n,hi:n}
        part.frontier=[...part.frontier ?? [],p]
        part.blockers=block(part.blockers,p.blockers)
    }
}

// A changing width translates the entire gap collection once. Group
// the previous entries by reference, including their local coordinate
// bounds. Never copy a growing prefix on each append.
class Frontier {
    constructor() {this.groups=[]}
    *[Symbol.iterator]() {
        const work=[{entries:this,lo:0,hi:0,rear:0,far:0}]
        while (work.length) {
            const {entries,lo,hi,rear,far,shift}=work.pop()
            if (entries instanceof Frontier) {
                for (let i=entries.groups.length-1;i>=0;i--) {
                    const g=entries.groups[i]
                    work.push({entries:g.entries,lo:lo+g.lo,hi:hi+g.hi,rear:rear+g.rear,far:far+g.far,
                        shift:block(g.shift,shift)})
                }
            } else for (const p of entries) yield {...p,lo:lo+p.lo,hi:hi+p.hi,
                rear:rear+p.rear,far:far+p.far,blockers:block(p.blockers,shift)}
        }
    }
}

export function seam(parts,value,terms) {
    // All adjacent fixed pieces have the same translation. A dense set
    // supports a single sliding window. Keep sparse fragments separate
    // to preserve their individual placement bounds on the next cut.
    if (terms && parts.every(p=>!p.terms) &&
        terms.every(p=>!p.gaps || gaps.covers(p.gaps,0,p.lo+1))) parts=terms
    let lo=0,hi=0,points
    let blockers=value.blockers
    for (const piece of parts) {
        const rear=value.lo-lo-piece.lo,far=value.hi-hi-piece.hi
        function append(entries) {
            if (entries instanceof Frontier) blockers=block(blockers,entries.blockers)
            else for (const p of entries) blockers=block(blockers,p.blockers)
            points ??= new Frontier()
            points.groups.push({entries,lo,hi,rear,far,shift:lo===hi && rear===far ? undefined : blockers})
        }
        // An unlocated loss still belongs to this piece. A later cut
        // wholly inside a different piece cannot consume it.
        if (piece.surviving) append([{lo:0,hi:piece.hi,rear:0,far:piece.hi,
            refs:piece.surviving,blockers:piece.blockers}])
        if (piece.frontier) append(piece.frontier)
        if (!value.data && piece.gaps) {
            const entry={lo:0,hi:0,rear:0,far:0}
            const first=gaps.first(piece.gaps)
            if (first<piece.lo && gaps.summarize(piece.gaps,first+1,piece.lo)) {
                entry.set=piece.gaps
                entry.length=piece.lo
                entry.far=piece.hi-piece.lo
            } else {
                entry.lo=entry.hi=first
                entry.rear=piece.lo-first
                entry.far=piece.hi-first
                entry.refs=gaps.summarize(piece.gaps,first,first,true)
            }
            append([entry])
        }
        if (piece.gapChoice) append([possibleLoss(piece.hi,piece.gapChoice)])
        lo+=piece.lo
        hi+=piece.hi
    }
    if (points) {
        points.blockers=blockers
        value.frontier=points
    }
    if (blockers) value.blockers=blockers
}

// A fixed front coordinate on an open extent has a varying rear
// coordinate. Promote those ties before consuming the changing end.
export function relativeSupport(part) {
    if (!part.gaps || part.lo===part.hi) return part
    const {gaps,...result}=part
    seam([{lo:part.lo,hi:part.lo,gaps,frontier:undefined}],result)
    if (part.frontier) result.frontier=[...part.frontier,...result.frontier]
    return result
}

// An indexed identity can still drop either endpoint. The distance from
// the opposite end can prove an interior position independent of width.
export function restrictSeam(part,start,end,cut) {
    if ((!start || start< -part.hi) && end>part.hi) return part
    // slice(-hi) ties the leading gap only at maximum width. It
    // overruns at shorter widths, so test that gap from the rear.
    if (start<0 && start===-part.hi) part=relativeSupport(part)
    const kept=[]
    function take(p) {
        const selected=restrictPoint(p,start,end,part.blockers)
        if (selected) kept.push(selected)
    }
    for (const p of part.frontier ?? []) {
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
    // A loss without a known position cannot survive at a clipped
    // endpoint. Keep the same bounds as for a moving occurrence.
    if (part.surviving || part.gapChoice)
        take(possibleLoss(part.hi,part.gapChoice,unresolved(part.surviving,part.gapChoice)))
    return {...part,gaps:select(part.gaps,cut),frontier:kept.length ? kept : undefined,
        surviving:undefined,gapChoice:undefined}
}

// Only a tie at an outside gap can change an indexed identity cut.
// Capture its test in the original coordinates. Later appends and
// reversals change the position, never the membership test. Clip the
// surviving band so another identity cannot charge the same edge twice.
const outside=t=>t.hi<t.front || t.rear>=t.back || t.lo>=t.end
const inside=t=>t.lo>=t.front && t.far<t.back && t.hi<t.end
function restrictPoint(p,start,end,blockers,front=0) {
    const {lo,hi,rear,far}=p
    const cut={lo,hi,rear,far,front,back:start<0 ? -start : Infinity,end}
    if (outside(cut)) return
    if (inside(cut)) return p
    cut.blockers=block(p.blockers,blockers)
    const cuts=p.cuts ? [...p.cuts,cut] : [cut]
    return {...p,cuts,hi:Math.min(hi,end-1),far:Math.min(far,cut.back-1),blockers:cut.blockers}
}
