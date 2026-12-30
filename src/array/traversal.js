// Candidate delivery at one checkpoint. The caller owns credit, pull
// receipts and the issued bindings. The same locators answer fields after
// a grant or close. No index of possible permutations or queue of bodies.
import { WAIT, COMPLETE, PREFIX, HOLE, choice, failure, failed, evidenceOf } from "./facts.js"
import { alternative } from "./evidence.js"
import { terminal } from "./scatter.js"
import { LIMIT } from "./coordinates.js"
import { traversal, agree, errorBound, STRUCTURE } from "./observe.js"
import { members, cellAt } from "./layout.js"
import * as R from "./rope.js"

export const SLOT=1, REAR=2, MEMBER=3, REPORT=4, TERMINAL=5

const exact=(lo,hi)=>lo===hi ? lo : WAIT
const edge=(lo,hi)=>lo>0 ? false : hi===0 ? true : WAIT
const next=value=>value===WAIT || value===undefined ? value : value+1

function positions(length,index0,revindex0,first,last) {
    return {length,index0,index:next(index0),revindex0,revindex:next(revindex0),first,last}
}

function indexed(part,projection,cell,lo,hi,rear,far) {
    const {terminal,count}=projection
    const index=exact(lo,hi),first=edge(lo,hi)
    const last=count!==WAIT && index!==WAIT ? index===count-1 :
        rear || terminal===true ? false : terminal===WAIT ? WAIT : edge(rear,far)
    const back=count!==WAIT && index!==WAIT ? count-index-1 :
        rear===far && terminal!==WAIT ? rear+Number(terminal) : WAIT
    return {cell,rank:lo,end:hi,loop:positions(count,index,back,first,last),
        source:{...positions(exact(part.lo,part.hi),index,exact(rear,far),first,edge(rear,far)),
            present:cell.present ?? WAIT,errorPosition:undefined}}
}

// Each synthetic item is last, even if its forward rank, earliest
// selected gap or diagnostic can still change.
function synthetic(part,projection,rank,end,position,diagnostics) {
    return {diagnostics,rank,end,loop:positions(projection.count,exact(rank,end),0,edge(rank,end),true),
        source:{...positions(exact(part.lo,part.hi)),present:undefined,errorPosition:position}}
}

// A moving source uses the provider's occurrence key, not payload equality.
// A key is requested only for an item already within the requested band.
function member(b,i) {
    const lo=b.lo+i, hi=b.hi+i, offset=b.data.length-i-1
    return {lo,hi,rear:b.rear+offset,far:b.far+offset,cell:R.at(b.data,i) ?? HOLE}
}

function locate(part,projection,binding,lookup,view) {
    const {kind,i}=binding
    if (kind===REPORT) {
        if (projection.terminal!==true) return
        // A possible overflow cannot add a successful rank beyond M.
        // Preserve the producer's unbounded width for the actual D12 proof.
        return synthetic(part,projection,part.lo,Math.min(part.hi,LIMIT),projection.position,()=>terminal(part))
    }
    if (kind===TERMINAL) {
        if (projection.count===WAIT || i+1!==projection.count || i<projection.safe) return
        return synthetic(part,projection,i,i,undefined,()=>
            errorBound({frames:[part]},{from:i,whole:true}).refs)
    }
    if (kind===MEMBER) {
        const block=lookup(part,i,binding.ordinal)
        if (!block) return
        const {cell,lo,hi,rear,far}=block
        return indexed(part,projection,cell,lo,hi,rear,far)
    }
    const back=kind===REAR
    if (i>=part.lo || view===PREFIX && i>=projection.safe) return
    const lo=part.lo-1-i,hi=part.hi-1-i
    return indexed(part,projection,cellAt(part,i,back),back ? lo : i,back ? hi : i,
        back ? i : lo,back ? i : hi)
}

function fields(entries) {
    const first=entries[0]
    if (entries.length===1) return first
    return Object.fromEntries(Object.keys(first).map(name=>[name,agree(entries.map(p=>p[name]))]))
}

export function occurrence(part,id,ordinal=0) {
    let result
    members(part,b=>{
        const found=R.visitRuns(b.data,(x,k,j)=>{
            if (x?.token===id) {
                if (k<=ordinal) {ordinal-=k;return}
                result=member(b,j+ordinal)
                return false
            }
        })
        if (found===false || result) return false
    })
    return result
}

export function project(v,view,lookup=occurrence) {
    if (v.root) return failure(v.root) ?
        {refused:true,evidence:()=>v.root.blockers ? WAIT : v.root.origins} : WAIT
    const frames=v.frames, projections=frames.map(x=>traversal(x,view))
    if (view===COMPLETE) {
        const admission=agree(projections.map(q=>q.admission))
        if (admission===WAIT) return WAIT
        if (!admission) {
            const refusal=()=>errorBound(v,{observer:STRUCTURE})
            return {refused:true,evidence:()=>refusal().exact,partial:()=>refusal().refs}
        }
    }
    const count=agree(projections.map(q=>q.count))
    const safe=Math.min(...projections.map(q=>q.safe))
    function inspect(binding) {
        const entries=frames.map((x,j)=>locate(x,projections[j],binding,lookup,view))
        if (entries.some(x=>!x)) return
        const rank=Math.min(...entries.map(x=>x.rank)),end=Math.max(...entries.map(x=>x.end))
        function partial() {
            return entries.map(x=>x.diagnostics ? x.diagnostics() : evidenceOf(x.cell))
                .reduce((x,y)=>x || y ? alternative(x,y,v.selector) : undefined)
        }
        function value() {
            if (!entries[0].diagnostics) return entries.map(x=>x.cell).reduce((x,y)=>choice(x,y,v.selector))
            const refs=partial()
            return refs?.blockers || !refs?.certain ? WAIT : failed(refs.certain)
        }
        return {binding,rank,end,value,partial,loop:fields(entries.map(x=>x.loop)),source:fields(entries.map(x=>x.source))}
    }
    // One callback per permitted choice in the L1 scan. Returning false
    // requests just that choice. A whole run is never allocated for a pull.
    function offer(from,end,issued,take) {
        const seen=issued.map(inspect)
        const reserved=new Set(seen.filter(x=>x.rank===x.end).map(x=>x.rank))
        function send(kind,i,ordinal) {
            if (issued.some(x=>x.kind===kind && x.i===i && x.ordinal===ordinal)) return
            const binding={kind,i}
            if (ordinal!==undefined) binding.ordinal=ordinal
            const hit=inspect(binding)
            if (!hit || hit.rank<from || hit.end>=end || reserved.has(hit.rank) && hit.rank===hit.end) return
            return take(hit)
        }
        if (from>=end) return
        if (view===PREFIX) {
            let i=from
            while (reserved.has(i)) i++
            if (i>=end) return
            return send(i<safe ? SLOT : TERMINAL,i)
        }
        if (send(REPORT)===false) return
        if (frames.some(f=>f.movingControl)) return
        const index=frames.findIndex(f=>f.movement || !f.data)
        if (index<0) {
            const high=Math.min(end,...frames.map(f=>f.lo))
            for (let i=from;i<high;i++) if (send(SLOT,i)===false) break
            return
        }
        // A shared placement can occur more than once, even in one
        // repeated span. Distinguish its ordered uses at this grant.
        const offsets=new Map()
        members(frames[index],b=>{
            for (let j=0;j<b.data.length && b.hi+j<end;j++) {
                const {lo,hi,rear,far,cell}=member(b,j)
                const id=cell.token, ordinal=offsets.get(id) ?? 0
                if (id!==undefined) offsets.set(id,ordinal+1)
                const stop=lo===hi && (rear!==far || frames.length===1) ? send(SLOT,lo) :
                    rear===far ? send(REAR,rear) :
                    id!==undefined ? send(MEMBER,id,ordinal) : undefined
                if (stop===false) return false
            }
        })
    }
    // A decided traversal needs only its next logical rank. A caller can
    // discard a completed prefix without retaining one receipt per item.
    // Use the same report and field producers as a moving grant.
    const decided=frames.length===1 && frames[0].data && !frames[0].movement &&
        count!==WAIT
    function at(rank) {
        if (rank>=count) return
        if (view===PREFIX) return inspect({kind:rank<safe ? SLOT : TERMINAL,i:rank})
        return inspect(rank===frames[0].lo ? {kind:REPORT} : {kind:SLOT,i:rank})
    }
    return {inspect,offer,count,at:decided ? at : undefined}
}
