// Park a plain length demand on shared, ordered scalar blocks. The
// evaluator selects eligible operands and supplies both width rules.
// All state belongs to one subscription index, never to an issued link.
import * as T from "./refine.js"
import { CONTROL, ROPE, SHAPE } from "./describe.js"
import { inheritsWidth, widthOperand } from "./transfer.js"
import { contributionWidth } from "./flat.js"
import { prefixWidth } from "./recovery.js"
import { project, compose, plus, allowance } from "./width.js"
import { block } from "./evidence.js"
import { failed, WAIT } from "./facts.js"
import { LIMIT } from "./coordinates.js"
import { status, OPEN, FAILED } from "./capacity.js"

function cuts(a,b) {
    const map=compose(a.map,b.map),base=a.base
    const high=project(map,base)
    const blockers=high ? block(a.blockers,b.blockers) : undefined
    return {low:blockers ? 0 : high,high,base,map,blockers,combine:cuts}
}

function additions(a,b) {
    const {low,high}=plus(a,b)
    // Only scalar widths and operation causes are needed to locate
    // the earliest actual excess. A possible excess never gates a read.
    const guarded=a.guarded || b.guarded
    const proof={low,left:a.proof,right:b.proof,guarded}
    return {low,high,proof,guarded,blockers:block(a.blockers,b.blockers),combine:additions}
}

// Check the same order as the full join. Earlier producers can fail
// before this edit. Within one edit the local capacity check comes first.
// Descend only into an excessive block or an actual producer dependency.
function invalid(p,room) {
    if (!p.guarded && p.low<=room) return
    if (p.left) return invalid(p.left,room) ?? invalid(p.right,room-p.left.low)
    if (p.low>room) return failed(p.capacity)
    const g=status(p.producer)
    if (g.state===FAILED) return g.reason
}

function answer(entry) {
    const {parts,base}=entry
    let sum=parts[0]
    for (let i=1;i<parts.length;i++) sum=sum.combine(sum,parts[i])
    const offset=sum.map ? 0 : base
    const lo=offset+sum.low,hi=offset+sum.high
    const reason=sum.proof && invalid(sum.proof,LIMIT-offset)
    if (reason) return {invalid:reason}
    return {lo,hi,length:lo===hi ? lo : WAIT,blockers:sum.blockers}
}

function bounds(operand,use,base) {
    if (operand.role===CONTROL) {
        const map=prefixWidth(use,operand.counted),high=project(map,base)
        const blockers=high ? use.blockers : undefined
        return {low:blockers ? 0 : high,high,map,base,blockers,combine:cuts}
    }
    const {low,high,blockers,producer}=contributionWidth(use)
    const guarded=producer && [OPEN,FAILED].includes(status(producer).state)
    return {low,high,guarded,blockers:low===high ? undefined : blockers,
        proof:{low,capacity:operand.capacity,guarded,producer:guarded && producer},combine:additions}
}

// A prefix owns O(log n) disjoint blocks, shared with other captures.
// Every final block notifies its users. For earlier overflow, divide
// the remaining space among open blocks. Crossing the next multiple
// of a power of two always wakes the reader before it can miss excess.
// Equal thresholds share one bucket even across many different prefixes.
function park(entry,lo) {
    for (const p of entry.parts) if (p.guarded && p.low===p.high) T.park(p,entry)
    const open=entry.parts.filter(p=>p.low!==p.high)
    const distance=LIMIT+1-lo
    const slack=entry.role!==CONTROL && allowance(distance,open.map(p=>p.high-p.low))
    for (const p of open) {
        T.park(p,entry)
        if (p.map) {
            p.offset=p.map.offset
            p.ceiling=p.high
        } else if (slack!==Infinity) {
            const size=2**Math.floor(Math.log2(slack+1))
            const at=p.low-p.low%size+size
            const buckets=p.thresholds ??= new Map()
            if (!buckets.has(size)) buckets.set(size,{at,users:new Set()})
            buckets.get(size).users.add(entry)
            entry.size=size
        }
    }
}

function detach(entry) {
    for (const p of entry.parts) {
        T.drop(p,entry)
        const group=p.thresholds?.get(entry.size)
        if (group && group.users.delete(entry) && !group.users.size) p.thresholds.delete(entry.size)
    }
}

function release(entry) {
    detach(entry)
    T.releaseHead(entry.head)
    entry.head=entry.parts=undefined
}

function refresh(entry) {
    if (!entry.head) return
    const result=answer(entry)
    if (result.length===WAIT) {
        detach(entry)
        park(entry,result.lo)
        return
    }
    release(entry)
    for (const notify of entry.listeners) {
        entry.listeners.delete(notify)
        notify(result)
    }
}

function changed(p,schedule,denied) {
    if (p.readers && (denied || p.guarded && p.low===p.high))
        for (const entry of p.readers) schedule(entry)
    if (p.low===p.high) {
        p.thresholds=undefined
        return
    }
    if (p.map && p.readers && (p.offset!==p.map.offset || p.ceiling!==p.high))
        for (const entry of p.readers) schedule(entry)
    if (p.thresholds) for (const [size,{at,users}] of p.thresholds) if (p.low>=at) {
        p.thresholds.delete(size)
        for (const entry of users) schedule(entry)
    }
}

function leaf(operand,provider,work,base,listen,schedule) {
    const part=T.input(0,0)
    function update(first) {
        if (work) work.inputs++
        part.cancel?.()
        const use=provider.use(operand.input,operand.role)
        const next=bounds(operand,use,base)
        const signals=next.guarded ? block(next.blockers,operand.input.blockers) : next.blockers
        part.cancel=signals ? listen(signals,()=>update(false)) : undefined
        if (first) Object.assign(part,next)
        else {
            const denied=next.guarded && status(next.proof.producer).state===FAILED
            T.refine(part,next,schedule,p=>changed(p,schedule,denied))
        }
    }
    update(true)
    return part
}

// Reader callbacks close over the scalar head only. Neither cache
// keys nor payload-bearing commands belong to a parked reader.
function demand(entry) {
    const result=answer(entry)
    if (result.length!==WAIT) {
        if (!entry.listeners.size) release(entry)
        return {result}
    }
    if (!entry.listeners.size) park(entry,result.lo)
    return {result,subscribe:subscription(entry)}
}

function subscription(entry) {
    return notify=>{
        entry.listeners.add(notify)
        return ()=>{
            if (entry.listeners.delete(notify) && !entry.listeners.size && entry.head) release(entry)
        }
    }
}

export function widths(listen) {
    const providers=new WeakMap(),dirty=new Set()
    const schedule=entry=>dirty.add(entry)
    function capture(target,provider,work) {
        let cache=providers.get(provider)
        if (!cache) providers.set(provider,cache=new WeakMap())
        const terms=[]
        let link=target,head,base,role
        for (;;) {
            const prior=cache.get(link)
            if (prior) {
                if (!terms.length && prior.entry?.head) {
                    if (work) work.questions[SHAPE]++
                    return demand(prior.entry)
                }
                if (role && prior.role!==role) return
                head=T.acquire(prior.head)
                if (head) {
                    role=prior.role
                    base=prior.base
                    break
                }
            }
            const node=provider.resolve(link)
            if (node.kind===ROPE) {
                const {value:v}=node.projection ?? node
                if (!terms.length || v.root || v.producer || v.local || v.inputs ||
                    v.frames.length!==1 || !v.frames[0].data) return
                base=v.frames[0].lo
                break
            }
            if (!inheritsWidth(node)) {
                const operand=widthOperand(node)
                if (!operand || role && operand.role!==role) return
                role=operand.role
                terms.push({link,operand})
            }
            link=node.predecessor
        }
        if (work) {
            work.questions[SHAPE]++
            work.nodes[ROPE]+=+!head
            work.widthTerms=(work.widthTerms ?? 0)+terms.length
        }
        while (terms.length) {
            const {link,operand}=terms.pop()
            const node=leaf(operand,provider,work,base,listen,schedule)
            const previous=head
            head=T.append(head,node)
            T.release(node)
            T.releaseHead(previous)
            // The weak key does not grant the prefix a use. Newest-first
            // registration can share a still-live block in either order.
            if (link!==target) cache.set(link,{head,base,role})
        }
        const parts=[]
        for (let h=head;h;h=h.rest) parts.push(h.part)
        const entry={head,parts:parts.reverse(),base,role,listeners:new Set()}
        cache.set(target,{head,base,role,entry})
        return demand(entry)
    }
    function flush() {
        for (const entry of dirty) {
            dirty.delete(entry)
            refresh(entry)
        }
    }
    return {capture,flush}
}
