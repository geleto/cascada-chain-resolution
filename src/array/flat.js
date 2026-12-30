import * as S from "./scatter.js"
import * as R from "./rope.js"
import { compose, fixed, variable } from "./layout.js"
import { LIMIT } from "./coordinates.js"
import { counts } from "./cycles.js"
import { MISSING, scalar, failure, marker, sources, sourceBlockers, LOST, veto, payload, choice, reduceUses,
    options, SKIP, held, placementBlockers } from "./facts.js"
import { union, block, common, unresolved } from "./evidence.js"

// Until classification, the part may expand a captured Array with
// unplaced loss, even at zero width. Typed scalars never take this path.
function unclassified(blockers) {
    return {...variable(blockers),gapChoice:blockers}
}

function leaf(cell) {
    if (cell.ownFailure && !cell.structural) {
        const {origins,blockers}=cell.ownFailure
        const loss=marker(origins,MISSING,unresolved(origins,blockers))
        if (blockers) loss.blockers=blockers
        return fixed(R.span(1,loss))
    }
    if (!scalar(cell) && !cell.structural) {
        if (cell.choices) return reduceUses(cell,leaf,(a,b,selector)=>{
            if (a.data && b.data) {
                const uses=[R.at(a.data,0),R.at(b.data,0)]
                const x=choice(...uses,selector)
                const value=fixed(R.span(1,x))
                if (a.mayLose || b.mayLose || !x.structural && uses.some(u=>u.structural)) {
                    value.mayLose=true
                    value.blockers=block(selector,block(a.blockers,b.blockers))
                }
                return value
            }
            const pending=block(selector,block(a.blockers,b.blockers))
            return a.gapChoice || b.gapChoice ? unclassified(pending) : variable(pending)
        })
        if (cell.blockers) return unclassified(cell.blockers)
        if (failure(cell)) cell=marker(sources(cell),MISSING)
    }
    return fixed(R.span(1,cell))
}

function combine(parts) {
    if (parts.length===1) return parts[0]
    return compose(parts)
}

// Spread joins refer to the captured version. A receipt alone does not
// classify an undecided contribution. Receiver rejections never spread.
export function spread(cell) {
    if (cell.array && !cell.ownFailure && !cell.structural) {
        const {frames,root}=cell.array
        if (!root) return frames.map(part => ({...part,rejection:undefined,mayReject:undefined,certainRejection:undefined}))
        if (!failure(root)) return [unclassified(root.blockers)]
        return [leaf(root)]
    }
    return [leaf(cell)]
}

export function expansion(parts) {
    const varying=parts.findIndex(options=>options.length>1)
    if (varying<0) return [combine(parts.map(x=>x[0]))]
    // Preserve one correlated edit until it has supplied its projected
    // totals. Independent unresolved widths contribute bounds as pieces.
    const fixedParts=parts.map((options,i)=>{
        if (i===varying || options.length===1) return options[0]
        const lo=Math.min(...options.map(x=>x.lo)),hi=Math.max(...options.map(x=>x.hi))
        return variable(options.find(x=>x.selector)?.selector,lo,hi)
    })
    return parts[varying].map(part=>{
        fixedParts[varying]=part
        return combine(fixedParts)
    })
}

function repeat(part,k) {
    let result
    while (k>0) {
        if (k%2) result=result ? compose([result,part]) : part
        k=Math.floor(k/2)
        if (k) part=compose([part,part])
    }
    return result
}

function sensitive(x) {
    return x?.present && !x.structural &&
        (x.ownFailure || !scalar(x) && (x.array || x.blockers || failure(x)))
}

// Captured pre-import graph, with fixed membership. Keep classification
// separate from the boundary cell: a failed P at the boundary remains
// payload and a positive remaining depth makes the same P a marker.
export function finiteShape(input,depth,limit=LIMIT,work) {
    const cap=limit+1, symbols=new Map()
    function intern(part,level) {
        if (!symbols.has(part)) symbols.set(part,{level,boundary:[],rule:[]})
        return symbols.get(part)
    }
    const start=intern(input,0)
    // Insertion order visits the shortest path to a shared node first.
    for (const [part,node] of symbols) {
        R.visitRuns(part.data,(cell,count)=>{
            if (!cell?.present) return
            const use={cell}
            node.boundary.push({target:use,count})
            if (node.level>=depth) return
            let target=use
            if (sensitive(cell)) {
                if (cell.array && !cell.ownFailure && !cell.array.root) target=intern(cell.array.frames[0],node.level+1)
                else {
                    const outcome=leaf(cell.ownFailure ? cell : cell.array?.root ?? cell)
                    target=outcome.data ? {cell:R.at(outcome.data,0)} : {pending:outcome.blockers}
                }
            }
            node.rule.push({target,count})
        })
    }
    const emitted=counts(start,depth,cap,work)
    let lo=0,hi=0,marked=0,blockers,structural
    for (const [{cell,pending},n] of emitted) {
        if (pending) {
            blockers=block(blockers,pending)
            hi=cap
        } else {
            lo=Math.min(cap,lo+n)
            hi=Math.min(cap,hi+n)
            if (cell.structural) {
                marked=Math.min(cap,marked+n)
                structural=union(structural,cell.structural)
            }
        }
    }
    return {lo,hi,marked,structural,blockers,overflow:lo>limit,emitted}
}

export function flatten(input,control=payload(1),cycle,ancestry) {
    const {data,gaps}=input
    if (!data) return {frames:[variable(input.blockers)]}
    let needed=false
    if (control.value!==0 || control.blockers || failure(control)) R.visitRuns(data,x=>{
        if (sensitive(x)) {needed=true;return false}
    })
    if (!needed && data.present===data.length)
        return {frames:[{...input,rejection:undefined,certainRejection:undefined,mayReject:undefined}]}
    if (needed && veto(control)) return {root:control,frames:[]}
    if (needed && control.blockers) {
        const skeleton=data.present
        const positive=flatten(input,payload(1)).frames
        let lo=skeleton,hi=skeleton
        const root=options(control)&SKIP ? held(control.blockers) : undefined
        for (const frame of positive) {
            if (!frame.data) return {frames:[variable(block(control.blockers,frame.blockers))],root}
            let min=0,max=0
            R.visitRuns(frame.data,(cell,k)=>{
                if (sensitive(cell)) max+=LIMIT
                else {min+=k;max+=k}
            })
            lo=Math.min(lo,min)
            hi=Math.max(hi,max)
        }
        // Only the skeleton and the one-level boundary are inspected.
        // A child loss is a member at zero, a gap on expansion and a
        // member of the failed skeleton marker. It needn't refuse a loop.
        const output=variable(control.blockers,lo,hi)
        if (gaps) output.surviving=S.summarize(gaps,0,data.length,true)
        if (gaps || positive.some(p=>p.gaps || p.gapChoice)) output.gapChoice=control.blockers
        let left=data.length,right=0
        R.visitRuns(data,(x,k,i)=>{
            if (!x?.present || sensitive(x)) {
                left=Math.min(i,left)
                right=i+k
            }
            if (x?.members && x.array && !x.array.root) {
                let refs=x.members
                for (const part of x.array.frames)
                    refs=common(refs,S.summarize(part.gaps,0,part.lo,true))
                output.deep=union(output.deep,refs)
            }
        })
        if (left && S.summarize(gaps,0,left)) left=0
        if (right<data.length && S.summarize(gaps,right,data.length)) right=data.length
        const paid=left+data.length-right
        if (paid) output.terms=[fixed(R.restrict(data,0,left)),
            variable(control.blockers,lo-paid,hi-paid),fixed(R.restrict(data,right,data.length))]
        return {frames:[output],root}
    }
    const depth=needed ? Math.max(0,control.value) : 0
    if (depth===Infinity) {
        ancestry ??= new Set()
        ancestry.add(input)
    }
    const parts=[], widths=[]
    let producers,selector
    R.visitRuns(data,(x,k)=>{
        let contributions
        if (x && x.present===undefined) contributions=[variable(placementBlockers(x),0,
            depth && !scalar(x) ? LIMIT : k,!!x.structural)]
        else if (!x?.present) contributions=[fixed(R.span(0))]
        else if (needed && failure(control) && sensitive(x)) {
            const refs=union(control.origins,sources(x))
            const loss=marker(refs,LOST,control.origins)
            const pending=sourceBlockers(x)
            if (pending) loss.blockers=pending
            contributions=[fixed(R.span(k,loss))]
        } else if (!depth || !sensitive(x)) contributions=[fixed(R.span(k,x))]
        else {
            const expanded=!x.ownFailure && x.array
            if (expanded) selector=block(selector,expanded.selector)
            if (expanded?.producer && !expanded.root) (producers ??= new Set()).add(expanded.producer)
            contributions=spread(x).map((part,index)=>{
                if (expanded && !expanded.root && part.data) {
                    const captured=expanded.frames[index]
                    if (ancestry?.has(captured)) return fixed(R.span(k,marker(cycle,MISSING)))
                    const deeper=flatten(captured,payload(depth-1),cycle,ancestry)
                    selector=block(selector,deeper.selector)
                    if (deeper.producers) for (const p of deeper.producers) (producers ??= new Set()).add(p)
                    part=deeper.frames[0]
                }
                return k===1 ? part : repeat(part,k)
            })
        }
        widths.push(k)
        parts.push(contributions)
    })
    ancestry?.delete(input)
    const frames=expansion(parts)
    if (gaps) for (const [index,frame] of frames.entries()) if (frame.data && frame.lo<=LIMIT) {
        const mapped=parts.map((choices,i)=>{
            const piece=choices[index] ?? choices[0]
            return {length:piece.lo,width:widths[i],set:piece.gaps}
        })
        frame.gaps=S.flatten(gaps,mapped,frame.lo)
    }
    return {frames,producers,selector}
}
