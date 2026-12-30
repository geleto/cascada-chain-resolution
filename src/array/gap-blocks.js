// Consecutive expansions of a captured region share the child. Each
// expansion still owns independent occurrences, even at a common seam.
import { union } from "./evidence.js"
import * as G from "./gap-runs.js"
import * as R from "./rope.js"

export function block(child,width,copies,at) {
    if (!child.head && !child.points && child.blocks?.length===1) {
        const part=child.blocks[0]
        if (!part.at && width===part.width*part.copies)
            return { ...part, copies:copies*part.copies, at }
    }
    return { child, width, copies, at }
}

export function coalesce(blocks) {
    let out,previous=blocks[0]
    for (let i=1;i<blocks.length;i++) {
        const part=blocks[i]
        if (part.child===previous.child && part.width===previous.width &&
            part.at===previous.at+previous.copies*part.width) {
            out ??= blocks.slice(0,i)
            out[out.length-1]=previous={...previous,copies:previous.copies+part.copies}
        } else {
            out?.push(part)
            previous=part
        }
    }
    return out ?? blocks
}

// A cut through the block can touch two copies at a seam. Retain an
// entire interior as a run. Every piece applies uniformly there.
export function bands({at,width,copies},cuts,take) {
    const boundaries=[0,copies]
    for (const g of cuts) {
        const i=Math.floor((g-at)/width)
        for (let j=i-1;j<=i+1;j++) if (j>0 && j<copies) boundaries.push(j)
    }
    boundaries.sort((a,b)=>a-b)
    let i=0
    for (const j of boundaries) {
        if (j>i && take(at+i*width,j-i)===false) return false
        i=j
    }
}

// An uncertain left cut makes every admitted image a prefix. Number
// occurrences in increasing order of their right endpoints. In a second
// copy each birth increases by the first copy's number of occurrences.
function append(a,b) {
    if (!a) return b
    return {runs:G.concat(a.runs,G.offset(b.runs,a.origins.length)),
        origins:R.join(a.origins,b.origins)}
}

function times(unit,k) {
    let used
    while (k>0) {
        if (k%2) used=append(used,unit)
        k=Math.floor(k/2)
        if (k) unit=append(unit,unit)
    }
    return used
}

export function prefixes(points) {
    return R.fold(points,{
        run(p,length) {
            if (!p) return {runs:G.run(length,0),origins:R.span(0)}
            return times({runs:G.run(1,0),origins:R.span(1,p.refs)},length)
        },
        combine:append
    })
}

function extend(runs,origins,copies,at,n) {
    // Complete copies touch at one gap. In the shared coordinate take
    // the earlier suffix, including any tied start in the next copy.
    let full={runs:G.concat(G.run(at,runs.low),runs),origins}
    if (copies>1) full=append(full,times({runs:G.portion(runs,1,runs.length),origins},copies-1))
    full.runs=G.concat(full.runs,G.run(n+1-full.runs.length,full.origins.length))
    return full
}

// Repetition can put one local cause on many *disjoint* subintervals
// of owners. The mask stays in the same ordinal space as those owners.
// Its spatial lower bound uses the ordinary birth arithmetic.
export function expand(a,copies,at,n) {
    const {runs,origins}=extend(G.offset(a.runs,-a.base),a.origins,copies,at,n)
    const result={runs,base:0,end:origins.length,origins}
    function local(bounds,mask,ref) {
        const part=extend(bounds,mask,copies,at,n)
        ;(result.masks ??= []).push({runs:part.runs,owners:part.origins,base:0,ref})
    }
    for (const {to,uses} of a.locals ?? []) {
        const bounds=G.concat(G.run(to+1,0),G.run(a.runs.length-to-1,a.origins.length))
        for (let p=uses;p;p=p.next) {
            const mask=R.join(R.span(p.low-a.base),R.span(p.high-p.low,{present:true}))
            local(bounds,R.join(mask,R.span(a.end-p.high)),p.ref)
        }
    }
    for (const m of a.masks ?? []) {
        const left=R.join(R.span(m.base-a.base),m.owners)
        local(G.offset(m.runs,-a.base),R.join(left,R.span(a.origins.length-left.length)),m.ref)
    }
    return result
}

export function restrict(masks,lo,hi) {
    let kept
    for (const m of masks) {
        const base=Math.max(lo,m.base,m.runs.low)
        const end=Math.min(hi,m.base+m.owners.length)
        if (base>=end) continue
        const owners=R.restrict(m.owners,base-m.base,end-m.base)
        if (owners.present) (kept ??= []).push({...m,owners,base,runs:G.residual(m.runs,end)})
    }
    return kept
}

export function intersects(m,lo,hi,from,to) {
    const i=Math.max(m.base,lo,G.minimum(m.runs,from,Math.min(m.runs.length,to+1)))-m.base
    const j=Math.min(m.owners.length,hi-m.base)
    return i<j && R.occupied(m.owners,i)<R.occupied(m.owners,j)
}

export function starts({at,width,copies},source) {
    // A terminal *start*, rather than just coverage of that gap, can
    // merge with the first start of the next copy. Never count the seam
    // to get the first binding.
    let count,overlap,pitch
    function step() {
        if (count!==undefined) return
        count=source.countBeforeGap(width+1)
        overlap=source.group(0).gap===0 && source.countBeforeGap(width)<count
        pitch=count-Number(overlap)
    }
    function prefix(gap) {
        const g=gap-at
        if (g<=0) return 0
        if (g<=width) return source.countBeforeGap(g)
        step()
        if (g>width*copies) return (copies-1)*pitch+count
        const i=Math.floor((g-1)/width)
        return i*pitch+source.countBeforeGap(g-i*width)
    }
    function group(j,exact) {
        let i=0
        if (j) {
            step()
            i=Math.min(copies-1,Math.floor(j/pitch))
            j-=i*pitch
            if (j>=count) return
        }
        const {gap,refs}=source.group(j,exact)
        return {gap:at+i*width+gap,refs:exact && i && !j && overlap ?
            union(refs,source.group(count-1,true).refs) : refs}
    }
    return {prefix,group}
}
