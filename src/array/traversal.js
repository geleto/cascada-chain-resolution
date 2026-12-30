// Candidate delivery at one checkpoint. The caller owns credit, pull
// receipts and the issued bindings. The same locators answer fields after
// a grant or close. No index of possible permutations or queue of bodies.
import { WAIT, COMPLETE, PREFIX, HOLE, choice, failure, failed, evidenceOf } from "./facts.js"
import { evidence, alternative } from "./evidence.js"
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
    const {ordered,count}=projection
    const shift=part.startSpan ? part.startSpan.hi-part.startSpan.lo : 0
    const rank=lo+ordered.count(lo+1-shift), end=hi+(ordered.upper ?? ordered.count)(hi+1)
    const trailing=part.rejection || part.certainRejection || ordered.group(ordered.count(part.lo))
    const uncertainTail=part.mayReject || ordered.upper && ordered.upper()>ordered.count(part.lo)
    const last=trailing ? false : rear ? false : uncertainTail ? WAIT : edge(rear,far)
    // With admission proved, the only possible shift behind an indexed
    // binding is the receiver's own trailer. A known suffix can supply
    // the reverse field even when both forward coordinates are pending.
    const back=count!==WAIT && rank===end ? count-rank-1 :
        last===true ? 0 : projection.admission===true && rear===far &&
            (trailing || !uncertainTail) ? rear+Number(!!trailing) : WAIT
    return {cell,rank,end,loop:positions(count,exact(rank,end),back,edge(rank,end),last),
        source:{...positions(exact(part.lo,part.hi),exact(lo,hi),exact(rear,far),edge(lo,hi),edge(rear,far)),
            present:cell.present ?? WAIT,errorPosition:undefined}}
}

function synthetic(part,projection,rank,position,diagnostics) {
    const {count}=projection
    return {diagnostics,rank,end:rank,loop:positions(count,rank,count===WAIT ? WAIT : count-rank-1,
        rank===0,count===WAIT ? position<part.lo ? false : WAIT : rank===count-1),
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
        const {ordered}=projection
        const ordinal=binding.from ? ordered.ordinal(binding.from)+i : i
        const hit=ordered.group(ordinal)
        if (!hit) return
        if (part.gapChoice && !part.hi && hit.rejectionOnly)
            return synthetic(part,projection,0,WAIT,()=>errorBound({frames:[part]},{}).refs)
        const moving=hit.last!==undefined && hit.last!==hit.gap
        const item=synthetic(part,projection,ordinal+hit.gap,hit.rejectionOnly ? undefined : moving ? WAIT : hit.gap,()=>{
            const complete=ordered.group(ordinal,true)
            return complete.evidence ?? evidence(complete.refs,complete.refs,
                part.startSpan?.blockers ?? (hit.gap===part.lo ? part.mayReject : undefined))
        })
        if (moving) {
            item.end=hit.last+ordinal
            item.loop=positions(projection.count,WAIT,WAIT,item.rank ? false : WAIT,false)
        }
        return item
    }
    if (kind===TERMINAL) {
        if (projection.count===WAIT || i+1!==projection.count || i<projection.safe) return
        return synthetic(part,projection,i,undefined,()=>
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
        function send(kind,i,base,ordinal) {
            if (issued.some(x=>x.kind===kind && x.i===i && x.from===base && x.ordinal===ordinal)) return
            const binding={kind,i}
            if (base) binding.from=base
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
        const first=projections[0]
        if (frames.every(f=>!f.gapChoice || f.rejection && !f.hi)) {
            const absolute=first.ordered.ordinal(from)
            const base=projections.every(p=>p.ordered.ordinal(from)===absolute) ? undefined : from
            let ordinal=base ? 0 : absolute
            while (issued.some(x=>x.kind===REPORT && x.i===ordinal && x.from===base)) ordinal++
            if (send(REPORT,ordinal,base)===false) return
        }
        if (frames.some(f=>f.movingControl || f.gapChoice)) return
        const index=frames.findIndex(f=>f.movement || !f.data)
        if (index<0) {
            const low=Math.max(...projections.map(p=>from-p.ordered.ordinal(from)))
            const high=Math.min(end,...frames.map(f=>f.lo))
            for (let i=low;i<high;i++) if (send(SLOT,i)===false) break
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
                    id!==undefined ? send(MEMBER,id,undefined,ordinal) : undefined
                if (stop===false) return false
            }
        })
    }
    // A decided traversal needs only its next logical rank. A caller can
    // discard a completed prefix without retaining one receipt per item.
    // Use the same report and field producers as a moving grant.
    const decided=frames.length===1 && frames[0].data && !frames[0].movement &&
        !frames[0].gapChoice && !frames[0].frontier && count!==WAIT
    function at(rank) {
        if (rank>=count) return
        if (view===PREFIX) return inspect({kind:rank<safe ? SLOT : TERMINAL,i:rank})
        const position=projections[0].ordered.item(rank)
        return inspect(position.report ? {kind:REPORT,i:position.ordinal} : {kind:SLOT,i:position.index})
    }
    return {inspect,offer,count,at:decided ? at : undefined}
}
