// Candidate delivery at one checkpoint. The caller owns credit, pull
// receipts and the issued bindings. The same locators answer fields after
// a grant or close. No index of possible permutations or queue of bodies.
import { agree, WAIT, COMPLETE, PREFIX, HOLE, choice, held, failure, failed, selected, evidenceOf } from "./facts.js"
import { alternative } from "./evidence.js"
import { terminal } from "./scatter.js"
import { successfulUpper } from "./coordinates.js"
import { traversalFacts, errorBound, STRUCTURE } from "./observe.js"
import { members, cellAt, bounds } from "./layout.js"
import { available, exclude } from "./ranks.js"
import * as R from "./rope.js"

export const SLOT=1, REAR=2, MEMBER=3, REPORT=4, TERMINAL=5, REMAINING=6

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
        !projection.interrupted && rear===far && terminal!==WAIT ? rear+Number(terminal) : WAIT
    return {cell,rank:lo,end:hi,loop:{...positions(count,index,back,first,last),structuralError:false},
        source:{...positions(exact(part.lo,successfulUpper(part.hi)),index,exact(rear,far),first,edge(rear,far)),
            present:cell.present ?? WAIT,errorPosition:undefined}}
}

// Each synthetic item is last, even if its forward rank, earliest
// selected gap or diagnostic can still change.
function synthetic(part,projection,rank,end,position,diagnostics) {
    return {diagnostics,rank,end,loop:{...positions(projection.count,exact(rank,end),0,edge(rank,end),true),
        structuralError:true},
        source:{...positions(exact(part.lo,successfulUpper(part.hi))),present:undefined,errorPosition:position}}
}

// A moving source uses the provider's occurrence key, not payload equality.
// A key is requested only for an item already within the requested band.
function member(b,i) {
    const result=bounds(b,i,b.data.length-i-1)
    result.cell=R.at(b.data,i) ?? HOLE
    return result
}

// A materialized band can answer positional questions even when it
// cannot identify a surviving occurrence for a grant.
function survivors(part,visit) {
    return members(part,b=>b.unfixed ? undefined : visit(b))
}

// A repeated placement and distinct destinations of a single write
// are independent dimensions. Preserve the ordinal only among occurrences
// of that exact supplier, including after a cut has removed a neighbour.
function uses(table,token) {
    let group=table.get(token)
    if (!group) table.set(token,group=new Map())
    return group
}

function ordinal(offsets,cell) {
    if (cell.token===undefined) return 0
    const keys=uses(offsets,cell.token)
    const n=keys.get(cell.coordinate) ?? 0
    keys.set(cell.coordinate,n+1)
    return n
}

function locate(part,projection,binding,lookup,view) {
    const {kind,i}=binding
    if (kind===REMAINING) {
        // Keep the grant and the earlier receipts, never the concrete
        // alternative or its cells. Resolve each original rank in order
        // when the reader returns for a field after refinement.
        const {crossed}=binding
        if (!part.movement || crossed.previous || crossed.entries.length+1!==part.lo) {
            const slots=unissued(part,projection,crossed,lookup,view)
            const rank=slots && original(i,crossed.from,slots)
            if (rank===undefined) return
            return locate(part,projection,{kind:SLOT,i:rank},lookup,view)
        }
        // Crossing out every delivered survivor leaves one indexed
        // occurrence. Its identity and rank can still differ per layout.
        const offsets=new Map(),fixed=new Set(),sent=new Map()
        for (const x of crossed.entries) {
            if (x.kind===MEMBER) {
                const keys=uses(sent,x.i)
                if (!keys.has(x.coordinate)) keys.set(x.coordinate,new Set())
                keys.get(x.coordinate).add(x.ordinal)
            } else fixed.add(x.kind===REAR ? part.lo-1-x.i : x.i)
        }
        let last
        survivors(part,b=>{
            for (let j=0;j<b.data.length;j++) {
                const x=member(b,j)
                const {token,coordinate}=x.cell
                const use=ordinal(offsets,x.cell)
                if (x.lo===x.hi && fixed.has(x.lo)) continue
                if (sent.get(token)?.get(coordinate)?.has(use)) {
                    if (x.lo===x.hi) fixed.add(x.lo)
                } else {
                    if (last) { last=undefined;return false }
                    last=x
                }
            }
        })
        if (last) return indexed(part,projection,last.cell,last.lo,last.hi,last.rear,last.far)
        // No particular unissued supplier is guaranteed. The number of
        // unissued positions is still exactly one. Keep its original rank
        // bounds and presence independently of the payload.
        let lo=0,hi=part.lo-1
        while (fixed.has(lo)) lo++
        while (fixed.has(hi)) hi--
        const cell=lo===hi ? cellAt(part,lo) : {...held(part.selector ?? part.blockers),
            present:part.data.present===part.lo ? true : undefined}
        return indexed(part,projection,cell,lo,hi,part.lo-1-hi,part.lo-1-lo)
    }
    if (kind===REPORT) {
        if (projection.terminal!==true) return
        // A possible overflow cannot add a successful rank beyond M.
        // Preserve the producer's unbounded width for the actual D12 proof.
        return synthetic(part,projection,part.lo,successfulUpper(part.hi),projection.position,()=>terminal(part))
    }
    if (kind===TERMINAL) {
        if (projection.count===WAIT || i+1!==projection.count ||
            projection.first!==i && !(i===successfulUpper(part.hi) && projection.terminal===true)) return
        return synthetic(part,projection,i,i,undefined,()=>
            errorBound({frames:[part]},{from:i,whole:true}).refs)
    }
    if (kind===MEMBER) {
        const block=lookup(part,i,binding.ordinal,binding.coordinate)
        if (!block) return
        const {cell,lo,hi,rear,far}=block
        return indexed(part,projection,cell,lo,hi,rear,far)
    }
    const back=kind===REAR
    if (i>=part.lo || view===PREFIX && i>=projection.safe) return
    const lo=part.lo-1-i,hi=successfulUpper(part.hi)-1-i
    return indexed(part,projection,cellAt(part,i,back),back ? lo : i,back ? hi : i,
        back ? i : lo,back ? i : hi)
}

function fields(entries) {
    const first=entries[0]
    if (entries.length===1) return first
    return Object.fromEntries(Object.keys(first).map(name=>[name,agree(entries.map(p=>p[name]))]))
}

// A refinement can expose a different name for the same occurrence.
// Compare the occupied ranks in each layout, then its actual supplier.
// Equal payloads are immaterial and distinct copies can share a token.
function overlaps(a,b) {
    if (a.end<b.rank || b.end<a.rank) return false
    if (a.rank===a.end && b.rank===b.end) return true
    const x=a.source.revindex0,y=b.source.revindex0
    if (x!==WAIT && y!==WAIT && x!==y) return false
    const p=a.cell,q=b.cell
    return p.token===undefined || q.token===undefined ||
        p.token===q.token && p.coordinate===q.coordinate
}

function retainFields(result,prior) {
    for (const key of Object.keys(prior)) if (result[key]===WAIT) result[key]=prior[key]
    return result
}

export function occurrence(part,id,ordinal=0,coordinate) {
    let result
    survivors(part,b=>{
        const found=R.visitRuns(b.data,(x,k,j)=>{
            if (x?.token===id) {
                if (coordinate!==undefined) {
                    const d=Math.abs(x.coordinate-coordinate)
                    if (!(d<k) || R.at(b.data,j+d)?.coordinate!==coordinate || ordinal-- > 0) return
                    result=member(b,j+d)
                } else {
                    if (k<=ordinal) {ordinal-=k;return}
                    result=member(b,j+ordinal)
                }
                return false
            }
        })
        if (found===false || result) return false
    })
    return result
}

// A cut can leave several alternative suppliers pinned to the very
// same slot. It can bind by rank only when none of those occurrences
// can reappear elsewhere in another alternative. Test the clipped ranks
// only, using run summaries for the exclusion proof.
function pinned(frames,i) {
    const keys=new Set()
    const collect={empty:true,names:true,run:x=>{
        if (x?.token===undefined) return false
        keys.add(x.token)
        return true
    },combine:(a,b)=>a&&b}
    const clear={empty:true,names:true,run:x=>!keys.has(x?.token),combine:collect.combine}
    for (const f of frames) {
        if (!f.data || i>=f.lo) return false
        if (!members(f,b=>{
            const lo=Math.max(b.lo,b.left ?? 0),hi=Math.min(b.hi+b.data.length,f.lo-(b.right ?? 0))
            if (i<lo || i>=hi) return
            if (b.unfixed) return false
            if (b.lo===b.hi) return collect.run(R.at(b.data,i-b.lo))
            return lo===i && hi===i+1 && R.fold(b.data,collect)
        },true)) return false
    }
    return keys.size && frames.every(f=>members(f,b=>{
        if (b.lo===b.hi && i>=b.lo && i<b.lo+b.data.length)
            return R.fold(R.restrict(b.data,0,i-b.lo),clear) &&
                R.fold(R.restrict(b.data,i-b.lo+1,b.data.length),clear)
        if (b.left===i && f.lo-b.right===i+1) return
        return R.fold(b.data,clear)
    },true))
}

function original(i,from,slots) {
    return R.presentAt(slots,R.occupied(slots,from)+i)?.offset
}

// All receipts from a grant share one exclusion history. Keep only
// locators here, never the previously delivered values or diagnostics.
function crossing(from,issued) {
    const previous=issued.findLast(b=>b.crossed)?.crossed
    const start=previous ? issued.findIndex(b=>b.crossed===previous) : 0
    const entries=[]
    for (let j=start;j<issued.length;j++) {
        const {kind,i,ordinal,coordinate,crossed}=issued[j]
        if (kind!==REPORT) entries.push({kind,i,ordinal,coordinate,crossed})
    }
    return {from,previous,entries}
}

// A grant can expose several residual slots. Compute their shared
// exclusions once per frame at this checkpoint. Only the receipts
// themselves survive refinement. Walk long receipt chains iteratively.
function unissued(part,projection,cut,lookup,view) {
    const memo=projection.exclusions ??= new WeakMap()
    const todo=[]
    while (cut && !memo.has(cut)) {
        todo.push(cut)
        cut=cut.previous
    }
    let slots=cut ? memo.get(cut) : available(part.lo)
    while (todo.length) {
        const next=todo.pop()
        for (const prior of next.entries) {
            const hit=locate(part,projection,prior,lookup,view)
            if (!hit || hit.rank!==hit.end) return
            slots=exclude(slots,hit.rank)
        }
        memo.set(next,slots)
    }
    return slots
}

// Compare the actual fixed selections, including their out-of-credit
// occupants. The second pass uses the same test after crossing off
// earlier receipts. It never pairs arbitrary occupants by count.
function fixedOffers(frames,projections,lookup,view,from,end,issued,send) {
    const crossed=crossing(from,issued)
    const free=frames.map((f,j)=>unissued(f,projections[j],crossed,lookup,view))
    if (free.some(x=>!x)) return
    const position=(j,i,remaining)=>{
        if (!remaining) return i
        if (i<from || !R.at(free[j],i)) return
        return R.occupied(free[j],i)-R.occupied(free[j],from)
    }
    // The ordinal counts earlier uses of the *same* placement.
    // A stamped run has at most one such coordinate.
    function identity(part,i) {
        const {token,coordinate}=R.at(part.data,i) ?? HOLE
        if (token===undefined) return
        let ordinal=0
        R.visitRuns(R.restrict(part.data,0,i),(x,k,j,step)=>{
            if (x?.token!==token) return
            if (step) {
                const d=(coordinate-x.coordinate)/step
                if (d>=0 && d<k) ordinal++
            } else if (coordinate===x.coordinate) ordinal+=k
        })
        return {token,coordinate,ordinal}
    }
    function fixed(part,i,at,remaining) {
        const id=identity(part,i)
        if (!id) return true
        return frames.every((f,j)=>{
            const x=lookup(f,id.token,id.ordinal,id.coordinate)
            if (!x) return true
            const other=position(j,x.lo,remaining)
            return other===undefined || other===at
        })
    }
    const limit=Math.min(end,frames[0].lo)
    let offered=false
    for (let i=from;i<limit;i++) {
        if (!R.at(free[0],i)) continue
        let hit
        if (frames.every((f,j)=>i<f.lo && R.at(free[j],i) && fixed(f,i,i,false)))
            hit=send(SLOT,i)
        else {
            const id=identity(frames[0],i)
            if (id && frames.every((f,j)=>{
                const x=lookup(f,id.token,id.ordinal,id.coordinate)
                return x && R.at(free[j],x.lo)
            })) hit=send(MEMBER,id.token,id.ordinal,id.coordinate)
        }
        if (hit===false) return false
        if (hit) offered=true
    }
    if (offered || !from && !crossed.previous && !crossed.entries.length) return
    for (let i=0;i<limit-from;i++) {
        let pinned=true
        for (const [j,part] of frames.entries()) {
            const rank=original(i,from,free[j])
            if (rank===undefined || rank>=end) return
            if (!fixed(part,rank,i,true)) pinned=false
        }
        if (pinned && send(REMAINING,i,undefined,undefined,crossed)===false) return false
    }
}

export function project(v,view,lookup=occurrence) {
    if (v.root) return failure(v.root) ?
        {refused:true,evidence:()=>v.root.blockers ? WAIT : v.root.origins} : WAIT
    const frames=v.frames, summary={}
    const projections=traversalFacts(frames,view,summary)
    const {admission,count,safe}=summary
    if (view===COMPLETE) {
        if (admission===WAIT) return WAIT
        if (!admission) {
            const refusal=()=>errorBound(v,{observer:STRUCTURE})
            return {refused:true,evidence:()=>refusal().exact,partial:()=>refusal().refs}
        }
    }
    function inspect(binding,retain=true) {
        const prior=binding.receipt
        const entries=frames.map((x,j)=>locate(x,projections[j],binding,lookup,view))
        if (entries.some(x=>!x)) return
        const rank=Math.max(prior?.rank ?? 0,Math.min(...entries.map(x=>x.rank)))
        const end=Math.min(prior?.end ?? Infinity,Math.max(...entries.map(x=>x.end)))
        const loop=fields(entries.map(x=>x.loop)),source=fields(entries.map(x=>x.source))
        const cell=entries[0].diagnostics ? undefined :
            entries.map(x=>x.cell).reduce((x,y)=>choice(x,y,v.selector))
        if (prior) {
            retainFields(loop,prior.loop)
            retainFields(source,prior.source)
        }
        // Inspection is a projection. Advance a reader by accepting its
        // new receipt. Other readers exploring the same grant keep their
        // own proofs. Never use a receipt to supply a missing occurrence.
        const use=cell && selected(cell)
        const known=use && use!==WAIT && !use.blockers
        if (retain) binding={...binding,receipt:{rank,end,loop,source,
            value:known ? use : prior?.value}}
        function partial() {
            return entries.map(x=>x.diagnostics ? x.diagnostics() : evidenceOf(x.cell))
                .reduce((x,y)=>alternative(x,y,v.selector))
        }
        function value() {
            if (cell) return known ? cell : prior?.value ?? cell
            const refs=partial()
            if (refs?.blockers || !refs?.certain) return prior?.value ?? WAIT
            const value=failed(refs.certain)
            if (retain) binding.receipt.value=value
            return value
        }
        return {binding,rank,end,value,partial,loop,source,entries}
    }
    // One callback per permitted choice in the L1 scan. Returning false
    // requests just that choice. A whole run is never allocated for a pull.
    function offer(from,end,issued,take) {
        const seen=issued.map(b=>inspect(b,false))
        const reserved=new Set(seen.filter(x=>x.rank===x.end).map(x=>x.rank))
        let offered=false
        function send(kind,i,ordinal,coordinate,crossed) {
            if (!crossed && issued.some(x=>x.kind===kind && x.i===i && x.ordinal===ordinal && x.coordinate===coordinate)) return
            const binding={kind,i}
            if (crossed) binding.crossed=crossed
            if (ordinal!==undefined) binding.ordinal=ordinal
            if (coordinate!==undefined) binding.coordinate=coordinate
            const hit=inspect(binding)
            if (!hit || hit.rank<from || hit.end>=end || reserved.has(hit.rank) && hit.rank===hit.end) return
            if (kind<=MEMBER && seen.some(other=>(other.binding.kind===REMAINING ||
                other.binding.kind<=MEMBER && other.binding.kind!==kind) &&
                other.entries.some((x,j)=>overlaps(x,hit.entries[j])))) return
            if (kind!==REPORT) offered=true
            return take(hit)!==false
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
        // A cut can pin every surviving supplier to a single rank
        // without settling its value. Across independent alternatives
        // the same occurrence can still have different fixed ranks.
        // With at most one slot, no alternative can move its occupant
        // to a different rank, even if the occupant is still unknown.
        const index=frames.findIndex(f=>!f.data || f.movement && f.lo>1 && (frames.length>1 ||
            f.movement.some(b=>b.unfixed || b.reversible || b.lo!==b.hi && (b.left===undefined || f.lo-b.left-b.right>1))))
        if (index<0) {
            if (frames.length>1 && frames.some(f=>f.data!==frames[0].data) &&
                frames.every(f=>!f.movement))
                return fixedOffers(frames,projections,lookup,view,from,end,issued,send)
            const high=Math.min(end,...frames.map(f=>f.lo))
            for (let i=from;i<high;i++) if (send(SLOT,i)===false) break
            return
        }
        // A shared placement can occur more than once, even in one
        // repeated span. Distinguish its ordered uses at this grant.
        const offsets=new Map()
        const open=survivors(frames[index],b=>{
            for (let j=0;j<b.data.length && b.hi+j<end;j++) {
                const {lo,hi,rear,far,cell}=member(b,j)
                const id=cell.token, at=ordinal(offsets,cell)
                const stop=frames.length>1 && b.fromRear && rear===far ? send(REAR,rear) :
                    frames.length>1 && id!==undefined && lo===hi && rear===far ? send(MEMBER,id,at,cell.coordinate) :
                    lo===hi && (id===undefined || rear!==far || frames.length===1) ? send(SLOT,lo) :
                    rear===far && (id!==undefined || !cell.blockers) ? send(REAR,rear) :
                    id!==undefined ? send(MEMBER,id,at,cell.coordinate) : undefined
                if (stop===false) return false
            }
        })
        if (open===false) return
        if (frames.length>1) {
            const slots=new Set()
            for (const f of frames) for (const b of f.movement ?? [])
                if (b.lo!==b.hi && b.left>=from && b.left<end && b.left+b.right+1===f.lo)
                    slots.add(b.left)
            for (const i of slots) if (pinned(frames,i) && send(SLOT,i)===false) return
        }
        // A possible report never consumes an indexed rank. The final
        // unissued slot may bind before the loop count is known.
        const width=frames[0].lo
        if (!offered && !from && width>1 && end>=width && issued.length>=width-1 &&
            frames.every(f=>f.data && f.lo===width)) {
            const crossed=crossing(from,issued)
            if (!crossed.previous && crossed.entries.length===width-1)
                return send(REMAINING,0,undefined,undefined,crossed)
        }
    }
    // A decided traversal needs only its next logical rank. A caller can
    // discard a completed prefix without retaining one receipt per item.
    // Use the same report and field producers as a moving grant.
    const decided=frames.length===1 && frames[0].data && !frames[0].movement && !frames[0].movingControl &&
        count!==WAIT
    function at(rank) {
        if (rank>=count) return
        if (view===PREFIX) return inspect({kind:rank<safe ? SLOT : TERMINAL,i:rank},false)
        return inspect(rank===frames[0].lo ? {kind:REPORT} : {kind:SLOT,i:rank},false)
    }
    return {inspect,offer,count,at:decided ? at : undefined}
}
