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

// A tag attaches to the uses alive here, with *both* owner endpoints fixed.
// Consecutive nested uses of the very same contribution need one interval.
function attach(previous, low, high, ref) {
    if (previous?.ref === ref && low <= previous.high && previous.low <= high) {
        low = Math.min(low,previous.low)
        high = Math.max(high,previous.high)
        previous = previous.next
    }
    return { low, high, ref, next: previous, upper:Math.max(high,previous?.upper ?? 0) }
}

function tag(locals, from, to, low, high, ref) {
    const next = locals?.slice() ?? []
    const i = next.findIndex(x => x.from === from && x.to === to)
    const uses = attach(next[i]?.uses,low,high,ref)
    if (i < 0) next.push({from,to,uses})
    else next[i] = {from,to,uses}
    return next
}

function restrictTags(locals, low, high) {
    if (!locals) return
    const kept = []
    for (const {from,to,uses} of locals) {
        let selected
        for (let p=uses;p;p=p.next) {
            if (p.low < high && low < p.high)
                selected = attach(selected,Math.max(low,p.low),Math.min(high,p.high),p.ref)
        }
        if (selected) kept.push({from,to,uses:selected})
    }
    if (kept.length) return kept
}

function retain(layer, runs, locals, end = layer.end, map) {
    if (runs.low >= end) return
    const base = runs.low
    const same=base===layer.base && end===layer.end
    const result={runs,base,end,origins:same ? layer.origins : selected(layer,base,end),
        locals:same ? locals : restrictTags(locals,base,end)}
    if (layer.masks) {
        const masks=[]
        for (const m of layer.masks) {
            const image=map(m.runs,m.base+m.owners.length)
            if (image) masks.push({...m,runs:image})
        }
        result.masks=B.restrict(masks,base,end)
    }
    return result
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
        // distinguishes the two contributions. Local tags remain local.
        const tail = R.at(origins,0,true), merged = union(tail,ref)
        if (merged === tail) return set
        origins = R.join(R.restrict(origins,0,origins.length-1),R.span(1,merged))
    } else {
        origins = R.join(origins,R.span(1,ref))
        end++
    }
    return { ...set,head:{ ...a, origins, end } }
}

export function annotate(set, gap, ref) {
    if (!set || !ref) return set
    let blocks
    if (set.blocks) {
        blocks=[]
        for (const region of set.blocks) {
            const {width,child}=region
            B.bands(region,[gap],(at,copies)=>{
                const unit=at<=gap && gap<=at+width ? annotate(child,gap-at,ref) : child
                blocks.push(B.block(unit,width,copies,at))
            })
        }
    }
    return make(histories(set).map(a => {
        const low = G.minimum(a.runs,gap,gap+1)
        return low >= a.end ? a : { ...a, locals: tag(a.locals,gap,gap,low,a.end,ref) }
    }),set.points && P.qualify(set.points,gap,ref),blocks)
}

export function reflect(set, n) {
    if (set) return make(histories(set).map(a => retain(a,G.reflect(a.runs),
        a.locals?.map(({from,to,uses}) => ({from:n-to,to:n-from,uses})),a.end,t=>G.reflect(t))),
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
    const map=(t,end)=>G.map(t,end,n,pieces)
    for (const layer of input) {
        const runs=map(layer.runs,layer.end)
        if (!runs) continue
        let locals
        if (layer.locals) for (const { lo, hi, at, repeat } of pieces) {
            if (hi <= lo) continue
            for (const use of layer.locals) {
                const left = Math.max(use.from,lo), right = Math.min(use.to,hi-1)
                if (left > right) continue
                const from = repeat ? at : at+left-lo, to = repeat ? at+repeat-1 : at+right-lo
                ;(locals ??= []).push({from,to,uses:use.uses})
            }
        }
        out.push(retain(layer,runs,locals,layer.end,map))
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
                    at:p.at+(p.repeat ? 0 : lo-p.lo)})
            }
            if (!local.length) return
            const p=local[0]
            if (local.length===1 && !p.lo && p.hi===width+1 && !p.repeat)
                parts.push(repeat(child,width,copies,p.at))
            else {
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
    const map=(t,limit)=>G.prefixes(G.portion(t,0,end+1),n,limit)
    for (const layer of histories(set)) {
        const runs=map(layer.runs,layer.end)
        if (runs.low>=layer.end) continue
        const locals = layer.locals?.filter(x => x.from<=end)
            .map(x => ({from:0,to:Math.min(n,x.to,end),uses:x.uses}))
        out.push(retain(layer,runs,locals,layer.end,map))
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

function references(a, low, high, from = 0, to = Infinity, cache) {
    let refs = R.fold(selected(a,low,high),ledger)
    if (a.masks) for (const m of a.masks)
        if (B.intersects(m,low,high,from,to)) refs=union(refs,m.ref,cache)
    if (a.locals) for (const local of a.locals) {
        if (local.to < from || local.from > to) continue
        for (let p=local.uses;p && p.upper>low;p=p.next) {
            if (p.low < high && low < p.high) refs = union(refs,p.ref,cache)
        }
    }
    return refs
}

// Fold coinciding singletons immediately, especially zero-width expansions.
// Other layers remain independent. Their local times cannot be compared.
export function combine(sets, cache) {
    const layers=[]
    let points,blocks
    for (const set of sets) {
        if (!set) continue
        if (set.blocks) for (const part of set.blocks) (blocks ??= []).push(part)
        points = P.merge(points,set.points,cache)
        for (const a of histories(set)) {
            const n = a.runs.length-1
            const start = G.groupAt(a.runs,a.end,0).gap
            if (start !== n-G.groupAt(G.reflect(a.runs),a.end,0).gap) {
                layers.push(a)
                continue
            }
            const ref = references(a,a.base,a.end)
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
        refs = union(refs,references(a,lo,a.end,first,last))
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

function prefix(a,g) {
    if (a.prefix) return a.prefix(g)
    if (a.points) return R.occupied(a.points,g)
    return g >= a.runs.length ? G.drops(a.runs,a.end) : G.before(a.runs,a.end,g)
}

function start(a,j) {
    if (a.group) return a.group(j).gap
    return a.points ? R.presentAt(a.points,j).offset : G.groupAt(a.runs,a.end,j).gap
}

// Independent parts can meet at more than a seam. Discard empty restrictions
// and return a whole subtree count as soon as only one contributes.
function distinct(layers, lo, hi, cap) {
    if (lo>=hi || !cap) return 0
    let hits = 0, last
    for (const a of layers) {
        const n = prefix(a,hi)-prefix(a,lo)
        if (!n) continue
        if (n>=cap || n===hi-lo) return Math.min(n,cap)
        hits++
        last = n
    }
    if (hits<=1) return last ?? 0
    const mid = Math.floor((lo+hi)/2)
    const left = distinct(layers,lo,mid,cap)
    return left + distinct(layers,mid,hi,cap-left)
}

export function reports(set, n) {
    const layers = set && histories(set)
    if (set?.points) layers.push({points:set.points})
    if (set?.blocks) for (const region of set.blocks)
        layers.push(B.starts(region,reports(region.child,region.width)))
    // A drain advances each contributing layer once per emitted start.
    // Keep right-hand evidence lazy. A caller can stop after any binding.
    function visit(take,exact) {
        if (!layers) return
        const active=layers.map(a => ({a,index:0}))
        let ordinal=0
        while (active.length) {
            let gap=Infinity
            for (const cursor of active) {
                const {a,index}=cursor
                if (!cursor.current) {
                    if (a.group) cursor.current=a.group(index,exact)
                    else if (a.points) {
                        const point=R.presentAt(a.points,index)
                        if (point) cursor.current={gap:point.offset,refs:point.placement.refs}
                    } else if (!index || index<G.drops(a.runs,a.end)) {
                        cursor.current=G.groupAt(a.runs,a.end,index)
                    }
                }
                if (cursor.current) gap=Math.min(gap,cursor.current.gap)
            }
            if (gap===Infinity) return
            let refs
            for (let i=active.length-1;i>=0;i--) {
                const cursor=active[i], at=cursor.current
                if (!at) { active.splice(i,1); continue }
                if (at.gap!==gap) continue
                if (exact) refs=union(refs,at.refs ?? references(cursor.a,at.low,at.high))
                cursor.current=undefined
                cursor.index++
            }
            if (take(ordinal++,gap,refs)===false) return false
        }
    }
    function countBeforeGap(g,cap=Infinity) {
        if (!layers || g<=0) return 0
        if (cap<=1) return cap && +layers.some(a => start(a,0)<g)
        if (layers.length===1) return Math.min(cap,prefix(layers[0],g))
        // Compare actual first and last starts, not support endpoints.
        // A common seam is the only possible duplicate in this case.
        if (layers.length===2) {
            const [a,b]=layers
            const x=prefix(a,g)
            if (x>=cap) return cap
            const y=prefix(b,g)
            if (!x || !y || y>=cap) return Math.min(cap,x+y)
            const left=start(a,x-1)-start(b,0)
            if (left<=0) return Math.min(cap,x+y-(left===0))
            const right=start(b,y-1)-start(a,0)
            if (right<=0) return Math.min(cap,x+y-(right===0))
        }
        return distinct(layers,0,Math.min(g,n+1),cap)
    }
    function group(index, exact = false) {
        if (!layers) return
        if (layers.length===1) {
            const a = layers[0]
            if (a.group) return a.group(index,exact)
            if (a.points) {
                const start=R.presentAt(a.points,index)
                if (start) return {gap:start.offset,refs:exact ? start.placement.refs : undefined}
                return
            }
            if (index && index>=G.drops(a.runs,a.end)) return
            const {gap,low,high} = G.groupAt(a.runs,a.end,index)
            return {gap, refs:exact ? references(a,low,high) : undefined}
        }
        let lo=0, hi=n
        if (index === 0) {
            for (const a of layers) hi = Math.min(hi,start(a,0))
        } else {
            if (countBeforeGap(n+1,index+1)<=index) return
            while (lo<hi) {
                const mid = Math.floor((lo+hi)/2)
                if (countBeforeGap(mid+1,index+1)>index) hi=mid
                else lo=mid+1
            }
        }
        let refs
        if (exact) for (const a of layers) {
            if (a.group) {
                const member=a.group(a.prefix(hi),true)
                if (member?.gap===hi) refs=union(refs,member.refs)
                continue
            }
            if (a.points) {
                refs=union(refs,R.at(a.points,hi)?.refs)
                continue
            }
            const low = G.minimum(a.runs,hi,hi+1)
            const high = Math.min(a.end,G.minimum(a.runs,0,hi))
            if (low<high) refs=union(refs,references(a,low,high))
        }
        return {gap:hi,refs}
    }
    return { countBeforeGap, group, visit }
}

export function removeThrough(set, gap, count) {
    const layers = []
    for (const a of histories(set)) {
        const end = Math.min(a.end,G.minimum(a.runs,0,gap+1))
        if (end<=a.base) continue
        const runs = G.concat(G.run(count,end),G.residual(a.runs,end))
        const locals = a.locals?.map(x => ({from:x.from+count,to:x.to+count,uses:x.uses}))
        layers.push(retain(a,runs,locals,end,(t,limit)=>G.concat(G.run(count,limit),t)))
    }
    let blocks
    if (set.blocks) {
        blocks=[]
        for (const region of set.blocks) {
            const {child,width}=region
            B.bands(region,[gap],(at,copies)=>{
                if (at+width<=gap) return
                const kept=at>gap ? child : removeThrough(child,gap-at,0)
                if (kept) blocks.push(B.block(kept,width,copies,at+count))
            })
        }
    }
    return make(layers,set.points && P.remove(set.points,gap,count),blocks)
}

// A clipped *stored* interval selects by original first gap. Former
// remote local evidence follows its owners into the payload even if the
// gap it used to occupy is outside the requested indexed span.
export function storedStarts(set,from,last,n,first=from) {
    const layers=[]
    for (const a of histories(set)) {
        const end=Math.min(a.end,G.minimum(a.runs,0,first))
        if (end<=a.base || G.minimum(a.runs,first,last+1)>=end) continue
        let runs=G.residual(G.portion(a.runs,first,last+1),end)
        runs=G.concat(G.run(first-from,end),runs)
        runs=G.concat(runs,G.run(n+1-runs.length,end))
        const locals=a.locals?.map(x=>({from:0,to:n,uses:x.uses}))
        layers.push(retain(a,runs,locals,end,t=>G.run(n+1,t.low)))
    }
    let points
    if (set.points) {
        const t=R.join(R.span(first-from),R.restrict(set.points,first,last+1))
        if (t.present) points=R.join(t,R.span(n+1-t.length))
    }
    const result=make(layers,points)
    if (!set.blocks) return result
    const parts=[result]
    for (const region of set.blocks) {
        const {child,width}=region
        B.bands(region,[first,last],(at,copies)=>{
            const lo=Math.max(first,at),hi=Math.min(last,at+width)
            if (lo>hi) return
            if (lo===at && hi===at+width) parts.push(repeat(child,width,copies,at-from))
            else {
                const selected=storedStarts(child,lo-at,hi-at,hi-lo)
                if (selected) parts.push(project(selected,n,[{lo:0,hi:hi-lo+1,at:lo-from}]))
            }
        })
    }
    return combine(parts)
}
