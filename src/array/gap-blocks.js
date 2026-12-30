// Consecutive expansions of a captured region share the child. Each
// expansion still owns independent occurrences, even at a common seam.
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

export function expand(a,copies,at,n) {
    const {runs,origins}=extend(G.offset(a.runs,-a.base),a.origins,copies,at,n)
    return {runs,base:0,end:origins.length,origins}
}
