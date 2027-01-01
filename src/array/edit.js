// Both ports of a replacement share the same two predecessor cuts.
// A span describes a source interval and a forward destination. Rewinding
// a range uses that very interval, including the original orientation.
import { LIMIT, position, coupled } from "./coordinates.js"
import * as R from "./rope.js"
import { HOLE, dense, sources, sourceBlockers, failed, marker, LOST, flag, choice, failure, ORDINARY, options, occupied, reduceUses } from "./facts.js"
import { union, block, unresolved } from "./evidence.js"

export const SOURCE=1, ITEMS=2

function piece(input, from, end, to, reverse=false) {
    return {input,from,end,to,reverse}
}

export function splice(n,cut,k) {
    const {i,j}=cut
    return {
        cut,
        kept:[piece(SOURCE,0,i,0),piece(ITEMS,0,k,i),piece(SOURCE,j,n,i+k)],
        removed:[piece(SOURCE,i,j,0)]
    }
}

export function reflect(n) {
    return [piece(SOURCE,0,n,0,true)]
}

// Sweep a fixed cut in predecessor order. The descriptor owner receives
// source intervals with their destinations, including all copies of an
// overlapping source. Only it decides how to read the corresponding slot.
export function capturePlan(kept,removed=[]) {
    const inputs=[],uses=[],cuts=new Set()
    function collect(parts,batch) {
        for (const span of parts) {
            const {input,from,end}=span
            if (from===end) continue
            if (input===ITEMS) inputs.push(span)
            else {
                cuts.add(from)
                cuts.add(end)
                uses.push({...span,batch})
            }
        }
    }
    collect(kept,false)
    collect(removed,true)
    const spans=[]
    const edges=[...cuts].sort((a,b)=>a-b)
    // The descriptor copier consumes a single edit (at most three
    // source spans). General concatenation emits its own source ranges.
    for (let i=1;i<edges.length;i++) {
        const from=edges[i-1],end=edges[i]
        const targets=uses.filter(p=>p.from<=from && from<p.end)
        if (targets.length) spans.push({from,end,targets})
    }
    return {inputs,spans}
}

export function destinationIndex(span,i) {
    return span.to+(span.reverse ? span.end-1-i : i-span.from)
}

export function overwrite(n,target,cut) {
    const {from,to,length}=coupled(n,target,cut)
    return [piece(SOURCE,0,to,0),piece(SOURCE,from,from+length,to),piece(SOURCE,to+length,n,to+length)]
}

export function inverse(parts,i) {
    for (const p of parts) {
        const offset=i-p.to
        if (offset>=0 && offset<p.end-p.from)
            return {input:p.input, index:p.reverse ? p.end-1-offset : p.from+offset}
    }
}

// Mapping is occurrence-sensitive. Do not let span coalescence decide gap
// ownership or suppress descriptor work at prescribed destinations.
export function project(parts,from,to,emit) {
    for (const p of parts) {
        const a=Math.max(from,p.to), b=Math.min(to,p.to+p.end-p.from)
        if (a>=b) continue
        const lo=p.reverse ? p.end-(b-p.to) : p.from+a-p.to
        const hi=p.reverse ? p.end-(a-p.to) : p.from+b-p.to
        if (emit(p.input,lo,hi,a,p.reverse)===false) return false
    }
    return true
}

export function remap(tree, parts, items) {
    const builder=new R.Builder()
    project(parts,0,Infinity,(input,lo,hi,to,reverse)=>{
        const piece=R.restrict(input===SOURCE ? tree : items,lo,hi)
        builder.append(reverse ? R.reverse(piece) : piece)
    })
    return builder.finish()
}

function mapSlots(tree,read) {
    return R.fold(tree,{
        empty:R.span(0),restamp:true,
        run:(x,k) => R.span(k,read(x ?? HOLE)),
        combine:R.join
    })
}

export function densify(tree) {
    const {packed,unmarked}=R.uniform(tree)
    return packed ? tree : R.transform(tree,(x=HOLE)=>dense(x),false,{packed:true,stable:true,unmarked})
}

export function replace(tree,i,j,items) {
    return R.join(R.join(R.restrict(tree,0,i),items),R.restrict(tree,j,tree.length))
}

function indexedBounds(low,high,index,signed) {
    const size=signed && index<0 ? -index : index+1
    // A producer can still prove excess. That part of its upper
    // bound supplies no address in any successful result.
    return {certain:size<=low,possible:size<=high && size<=LIMIT}
}

function destination(n,index,signed) {
    const i=signed ? position(n,index) : index
    if (i>=0 && i<n) return i
}

// Resolve a bounded write on a protected end if that end alone proves
// the destination. Keep misses and conditional membership on the owner.
export function locateWrite(frame,key,signed) {
    const rear=signed && key<0
    const index=rear ? frame.terms?.length-1 : 0
    const piece=frame.terms?.[index]
    const bounds=indexedBounds(frame.lo,frame.hi,key,signed)
    const anchored=piece?.data && destination(piece.lo,key,signed)!==undefined
    return {...bounds,rear,index,piece:anchored ? piece : undefined}
}

// A failed replacement accounts for the destination even if the old
// occupant is absent. Sparse deletion preserves a flagged hole as absent.
// A failed destination consumes both its previous role and any
// contributing source. The presence of a marker and its exact leaves can
// depend on different suppliers.
export function damaged(previous,refs,loss=false,remove=false,supply) {
    if (remove && previous.present===false) {
        if (previous.choices) return reduceUses(previous,x=>damaged(x,refs,loss,true),choice)
        const cause=previous.ownFailure
        if (!cause) return HOLE
        const status=failed(union(cause.origins,refs))
        if (cause.blockers) status.blockers=cause.blockers
        return flag(HOLE,status)
    }

    const all=union(refs,union(sources(previous),supply?.all))
    const pending=block(block(sourceBlockers(previous),refs?.blockers),supply?.pending)
    let structural=union(previous.structural,loss ? refs : supply?.loss)
    const marked=previous.marked || supply?.marked
    const uncertain=previous.mayMark || supply?.mayMark
    if (marked || uncertain && structural) structural=unresolved(structural,pending)
    const cell=structural ? marker(all,loss ? LOST : previous.role ?? LOST,structural) : failed(all)
    if (pending) cell.blockers=pending
    if (!structural && uncertain) cell.mayMark=true
    if (remove && previous.present===undefined && !previous.ownFailure)
        return choice(HOLE,cell,previous.selector ?? pending)
    return cell
}

export function failedWriteSpan(tree,refs,remove=false,loss=false) {
    let shared
    return mapSlots(tree,x=>{
        // The failed write changes the value at this occurrence. A
        // subsequent move can still address it by its captured key.
        if (x.token!==undefined) return {...damaged(x,refs,loss,remove),token:x.token,coordinate:x.coordinate}
        if (!x.blockers && !x.choices && !x.structural && !x.ownFailure && !sources(x) &&
            (!remove || x.present)) return shared ??= damaged(x,refs,loss,remove)
        return damaged(x,refs,loss,remove)
    })
}

export function lose(tree,refs) {
    return failedWriteSpan(tree,refs,false,true)
}

export function assign(tree,key,value,remove,signed) {
    if (key.blockers && !failure(key)) {
        const selected=remove ? HOLE : value
        const prior=R.uniform(tree)
        const packed=prior.packed && selected.present
        const unmarked=prior.unmarked && !selected.structural && !selected.marked && !selected.mayMark
        const result=R.transform(tree,(x=HOLE)=>{
            if (remove && x.present===false && !occupied(x)) return x
            const hit=choice(x,selected,key.blockers)
            if (!(options(key)&ORDINARY)) return hit
            const failed=damaged(x,undefined,false,remove)
            const failure=failed.ownFailure ?? failed
            failure.blockers=block(failure.blockers,key.blockers)
            return choice(hit,failed,key.blockers)
        },false,{packed,stable:packed,unmarked})
        return {tree:result,conditional:key.blockers}
    }
    if (failure(key)) return {tree:failedWriteSpan(tree,key.origins,remove),all:true}
    if (!indexedBounds(tree.length,tree.length,key.value,signed).possible) return {miss:true,tree}
    const i=destination(tree.length,key.value,signed)
    if (i===undefined) return {miss:true,tree}
    const active=remove ? occupied(R.at(tree,i)) : true
    if (!active) return {miss:true,tree}
    return {tree:replace(tree,i,i+1,R.span(1,remove ? HOLE : value)),i,possible:active!==true}
}

// A copied payload keeps its logical identity. The new destination
// owns a distinct occurrence in a later moving selection. The provider
// supplies the write key and the reader distinguishes its ordered uses.
export function written(tree,token,start) {
    return token===undefined ? tree : R.stamp(tree,(x=HOLE)=>({...x,token}),start)
}

export function publish({tree,lo,hi,spans},token) {
    if (token===undefined) return tree
    const out=new R.Builder()
    let last=0
    for (const [i,j] of spans ?? [[lo,hi]]) {
        out.append(R.restrict(tree,last,i))
        out.append(written(R.restrict(tree,i,j),token,i))
        last=j
    }
    out.append(R.restrict(tree,last,tree.length))
    return out.finish()
}

export function resize(tree,n) {
    if (n<=tree.length) return R.restrict(tree,0,n)
    return R.join(tree,R.span(n-tree.length,HOLE))
}
