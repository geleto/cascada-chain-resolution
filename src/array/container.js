// Private to Scatter. A layer numbers only its own whole-region additions.
// Gaps with equal births are one run. At an independent expansion we keep
// its order separate, even if the input version and the diagnostic coincide.
import * as G from "./gap-runs.js"
import * as P from "./gap-points.js"
import * as B from "./gap-blocks.js"
import * as R from "./rope.js"
import { union } from "./evidence.js"

const ledger = { run: group => group, combine: union }

function selected(layer, lo, hi) {
    return R.restrict(layer.origins, lo - layer.base, hi - layer.base)
}

function make([head,...rest],points,blocks) {
    if (!blocks?.length) blocks=undefined
    else if (blocks.length>1) blocks=B.coalesce(blocks)
    if (head || points || blocks) return { head,rest,points,blocks }
}

function repeat(child,width,copies,at) {
    return make([],undefined,[B.block(child,width,copies,at)])
}

// Independent expansions. Whole positive-width copies share the
// captured set. Singleton seams use the existing indexed offsets.
export function expand(parts,n,cache) {
    let offset=0, contributions
    for (let i=0;i<parts.length;i++) {
        const {length,set}=parts[i]
        let copies=1
        if (set) {
            if (length && (set.head || set.blocks))
                while (parts[i+1]?.set===set && parts[i+1].length===length) { i++; copies++ }
            const selected=copies>1 ? repeat(set,length,copies,offset) :
                n===length ? set : project(set,n,[{lo:0,hi:length+1,at:offset}])
            ;(contributions ??= []).push(selected)
        }
        offset+=copies*length
    }
    if (contributions) return combine(contributions,cache)
}

function histories({head,rest}) {
    return head ? [head,...rest] : []
}

function retain(layer, runs) {
    const { end } = layer, base = runs.low
    if (base < end) return {runs,base,end,
        origins:base===layer.base ? layer.origins : selected(layer,base,end)}
}

function single(length, from, to, ref) {
    const runs = G.concat(G.concat(G.run(from,1),G.run(to-from+1,0)),G.run(length-to-1,1))
    return { runs, base: 0, end: 1, origins: R.span(1,ref) }
}

export function add(set, n, ref, first = 0, last = n) {
    if (first===last) {
        const point=P.singleton(n+1,first,ref)
        return {head:set?.head,rest:set?.rest ?? [],points:P.merge(set?.points,point),blocks:set?.blocks}
    }
    if (!set?.head) return make([single(n+1,first,last,ref)],set?.points,set?.blocks)
    if (first || last !== n) return combine([set,make([single(n+1,first,last,ref)])])
    const a=set.head
    let { origins, end } = a
    if (a.runs.high < end) {
        // The latest support already covers every gap. No future restriction
        // distinguishes the two contributions.
        const tail = R.at(origins,0,true), merged = union(tail,ref)
        if (merged === tail) return set
        origins = R.join(R.restrict(origins,0,origins.length-1),R.span(1,merged))
    } else {
        origins = R.join(origins,R.span(1,ref))
        end++
    }
    return { ...set,head:{ ...a, origins, end } }
}

// A local cause follows the occupied gap through every later image.
// It can never survive without that gap. Repair consumes all supports
// together, so no later selection can separate it by original owner.
export function annotate(set,n,gap,ref) {
    return ref && summarize(set,gap,gap) ? add(set,n,ref,gap,gap) : set
}

export function reflect(set, n) {
    if (set) return make(histories(set).map(a => retain(a,G.reflect(a.runs))),
        set.points && R.reverse(set.points),set.blocks?.map(({child,width,copies,at})=>
            B.block(reflect(child,width),width,copies,n-at-copies*width)))
}

// Ordered half-open source intervals. A collapsed piece maps all its
// selected gaps to the same output range. Several disjoint intervals may
// meet at a single image. The caller chooses the domain before contraction.
export function project(set, n, pieces) {
    if (!set) return
    const out = [], input=histories(set)
    const points=set.points && P.map(set.points,n,pieces,(...args) => input.push(single(...args)))
    for (const layer of input) {
        const runs=G.map(layer.runs,layer.end,n,pieces)
        if (runs) out.push(retain(layer,runs))
    }
    const result=make(out,points)
    if (!set.blocks) return result
    const parts=[result], cuts=pieces.flatMap(p=>[p.lo,p.hi])
    for (const region of set.blocks) {
        const {child,width}=region
        B.bands(region,cuts,(offset,copies)=>{
            const local=[]
            for (const p of pieces) {
                const lo=Math.max(offset,p.lo),hi=Math.min(offset+width+1,p.hi)
                if (lo<hi) local.push({lo:lo-offset,hi:hi-offset,repeat:p.repeat,
                    stride:p.stride,at:p.at+(p.repeat ? 0 : (lo-p.lo)*(p.stride ?? 1))})
            }
            if (!local.length) return
            const p=local[0]
            if (local.length===1 && !p.lo && p.hi===width+1 && !p.repeat) {
                const span=width*(p.stride ?? 1)
                const mapped=span===width ? child : project(child,span,[{...p,at:0}])
                parts.push(repeat(mapped,span,copies,p.at))
            } else {
                // Multiple complete copies collapsed onto the same image
                // have identical supports and local uses. Keep one.
                parts.push(project(child,n,local))
            }
        })
    }
    return combine(parts)
}

// An unknown healthy left anchor can rebase any enclosed gap g to
// [0,min(g,count)]. A right-to-left minimum projects all uses together.
export function spreadLeft(set,n,end) {
    if (!set || end < 0) return
    const out = []
    if (set.points) {
        // The images of independent starts are now nested prefixes.
        // Number their ends once in ascending order. Ends at the cap
        // have one image and can share the same ledger entry.
        const t=set.points, at=Math.min(n,end+1)
        const prefix=at && B.prefixes(R.restrict(t,0,at))
        let origins=prefix?.origins ?? R.span(0)
        const runs=G.concat(prefix?.runs,G.run(n+1-at,origins.length))
        const rest=P.range(t,n,end+1)
        if (rest) origins=R.join(origins,R.span(1,rest))
        if (origins.length) out.push({runs,origins,base:0,end:origins.length})
    }
    for (const layer of histories(set)) {
        const runs=G.prefixes(G.portion(layer.runs,0,end+1),n,layer.end)
        const kept=retain(layer,runs)
        if (kept) out.push(kept)
    }
    if (set.blocks) for (const region of set.blocks) {
        const {child,width}=region
        B.bands(region,[n,end],(at,copies)=>{
            if (at>end) return
            const last=Math.min(width,end-at)
            if (at>=n) {
                const refs=summarize(child,0,last,true)
                if (refs) out.push(single(n+1,0,n,refs))
                return
            }
            const applied=spreadLeft(child,Math.min(n-at,width),last)
            if (applied) for (const a of histories(applied)) out.push(B.expand(a,copies,at,n))
        })
    }
    return make(out)
}

// Fold coinciding singletons immediately, especially zero-width expansions.
// Other layers remain independent. Their local times cannot be compared.
export function combine(sets, cache) {
    const layers=[]
    let points,blocks
    for (const set of sets) {
        if (!set) continue
        if (set.blocks) for (const part of set.blocks) (blocks ??= []).push(part)
        if (set.points) {
            const joined=P.merge(points,set.points,cache)
            if (joined) points=joined
            else (blocks ??= []).push(B.block(make([],set.points),set.points.length-1,1,0))
        }
        for (const a of histories(set)) {
            const n = a.runs.length-1
            const start = G.first(a.runs,a.end)
            if (start !== n-G.first(G.reflect(a.runs),a.end)) {
                layers.push(a)
                continue
            }
            const ref = R.fold(a.origins,ledger)
            points=P.merge(points,P.singleton(n+1,start,ref),cache)
        }
    }
    return make(layers,points,blocks)
}

export function summarize(set,first,last,exact = false) {
    if (!set || first>last) return
    let refs
    if (set.points) {
        if (exact) refs=P.range(set.points,first,last+1)
        else if (R.occupied(set.points,first)<R.occupied(set.points,last+1)) return true
    }
    for (const a of histories(set)) {
        const lo = G.minimum(a.runs,first,last+1)
        if (lo >= a.end) continue
        if (!exact) return true
        refs = union(refs,R.fold(selected(a,lo,a.end),ledger))
    }
    if (set.blocks) for (const region of set.blocks) {
        const {child,width}=region
        B.bands(region,[first,last],(at)=>{
            const part=summarize(child,Math.max(0,first-at),Math.min(width,last-at),exact)
            if (part) refs=exact ? union(refs,part) : true
            if (refs && !exact) return false
        })
        if (refs && !exact) return true
    }
    return refs
}

// Only prefix admission and source metadata need a position. A whole
// ordered count or repair decision needs just the existence of the set.
export function first(set) {
    if (!set) return Infinity
    let at=set.points ? R.presentAt(set.points,0).offset : Infinity
    for (const layer of histories(set)) at=Math.min(at,G.first(layer.runs,layer.end))
    if (set.blocks) for (const region of set.blocks)
        if (region.at<at) at=Math.min(at,region.at+first(region.child))
    return at
}

// A cut through a moving block of consecutive singletons is guaranteed
// to retain evidence when every candidate coordinate is occupied.
export function covers(set,lo,hi) {
    const t=set.points
    return t && R.occupied(t,hi)-R.occupied(t,lo)===hi-lo
}
