// Maintain the evaluator's scalar projections on shared ordered blocks.
// Each block maps both ends of an incoming width interval and records the
// largest starting width that fits every intermediate producer.
import * as T from "./refine.js"
import * as C from "./capacity.js"
import { ROPE, SHAPE } from "./describe.js"
import { inheritsWidth, capacityFailure } from "./transfer.js"
import { widthOperand, widthInput, measureWidth } from "./evaluate.js"
import { project, projection as projectionMap, compose, through } from "./width.js"
import { block } from "./evidence.js"
import { WAIT } from "./facts.js"
import { LIMIT, successfulUpper } from "./coordinates.js"

// This spread consumes the child's output, not its sequence of edits.
// A result already received as Error contributes a marker. A producer
// selected from a live capture still governs the dependent reader.
function spread(base,capacity) {
    return p=>{
        const failed=p && base>p.room
        const n=!p ? base : failed ? 1 : project(p.low,base)
        const m=!p || failed ? n : project(p.high,base)
        const low=projectionMap(n)
        return {low,high:n===m ? low : projectionMap(m),room:through(low,LIMIT),
            producer:failed ? undefined : p?.producer,capacity,blockers:p?.blockers,
            guarded:!!p?.guarded,combine:combineWidths}
    }
}

function leaf(operand,provider,work,listen,schedule,compile,input,child) {
    const part=T.input(0,0)
    function measure(use,link) {
        if (link) {
            const derive=spread(link.base,provider.context(operand.context)?.capacity)
            if (!link.head) return derive()
            const value=T.projectHead(part,link.head,derive)
            T.releaseHead(link.head)
            return value
        }
        const {low,high,room,blockers,producer,capacity}=measureWidth(operand,use,provider,work)
        const active=producer && C.status(producer).state!==C.FIT ? producer : undefined
        const signals=active ? block(blockers,operand.input?.blockers) : blockers
        if (signals) part.cancel=listen(signals,update)
        return {low,high,room,blockers,producer:active,capacity,combine:combineWidths,
            guarded:!!(active || signals)}
    }
    function update() {
        part.cancel()
        part.cancel=undefined
        const use=widthInput(operand,provider,work)
        const next=measure(use,use?.link && compile(use.link,provider,work,true))
        T.refine(part,next,schedule,p=>changed(p,schedule))
    }
    return Object.assign(part,measure(input,child))
}

// A sole guard is forwarded. For distinct inputs use the same failure
// propagation as a join. Checking an open block never visits its leaves.
function combineWidths(a,b) {
    const low=compose(a.low,b.low)
    const high=a.low===a.high && b.low===b.high ? low : compose(a.high,b.high)
    const room=Math.min(a.room,through(a.low,b.room))
    let producer=a.producer ?? b.producer,cancel
    if (a.producer && b.producer && a.producer!==b.producer) {
        producer=C.producer()
        cancel=C.retain(producer)
        C.depend(producer,a.producer)
        C.depend(producer,b.producer)
        C.prove(producer)
    }
    // The cause can be selected later by a different incoming prefix.
    const proof=producer || room<LIMIT ? {left:a,right:b} : undefined
    return {low,high,room,producer,cancel,proof,guarded:a.guarded || b.guarded,
        blockers:block(a.blockers,b.blockers),combine:combineWidths}
}

const denied=p=>p.producer && C.status(p.producer).state===C.FAILED

// Descend only along the first proved failure. An overflow at this
// contribution precedes failure of an operand selected by that join.
function invalid(p,n) {
    while (p.proof) {
        const {left,right}=p.proof
        if (n>left.room || denied(left)) p=left
        else {
            n=project(left.low,n)
            p=right
        }
    }
    return n>p.room ? capacityFailure(p.capacity) : C.status(p.producer).reason
}

function answer(entry) {
    let lo=entry.base,hi=lo,blockers
    const before=[]
    for (const p of entry.parts) {
        if (lo>p.room || denied(p)) return {invalid:invalid(p,lo)}
        before.push({lo,hi})
        lo=project(p.low,lo)
        hi=project(p.high,hi)
        blockers=block(blockers,p.blockers)
    }
    const length=lo===successfulUpper(hi) ? lo : WAIT
    if (length===WAIT) entry.before=before
    return {lo,hi,length,blockers}
}

// A parked demand proves that some integer still separates the two
// bounds. Keep that proof while it holds, even if every positive cut
// narrows the ceiling. Each test is a single scalar upper bound.
const floor=p=>p.low.low,ceiling=p=>p.low.high,shift=p=>p.low.offset
const upperFloor=p=>-p.high.low,upperCeiling=p=>-p.high.high,upperShift=p=>-p.high.offset
const excess=p=>-p.room

// Round the wake point toward the current value. Readers sharing a
// power-of-two interval share one notification, with no mutable copy
// of a reader's bound on the block.
function until(entry,p,read,limit) {
    const now=read(p)
    // Prefer a common absolute boundary near the target. For example,
    // an upper shift of N*M need not wake at each halving on its way
    // down to M. Within one such interval use the remaining distance.
    const edge=limit+1
    let at=edge<0 ? -(2**Math.ceil(Math.log2(-edge))) : 2**Math.floor(Math.log2(edge))
    if (at<=now) {
        const size=2**Math.floor(Math.log2(edge-now))
        at=Math.floor(edge/size)*size
    }
    const all=p.thresholds ??= new Map()
    if (!all.has(read)) all.set(read,new Map())
    const points=all.get(read)
    let group=points.get(at)
    if (!group) points.set(at,group={points,at,users:new Set()})
    group.users.add(entry)
    entry.groups.push(group)
}

// Track one failure signal per observed block. A refinement can
// change the required producer without changing either numeric bound.
function track(p) {
    const producer=p.readers?.size ? p.producer : undefined
    if (p.monitor?.producer===producer) return
    p.monitor?.cancel()
    p.monitor=producer && {producer,cancel:p.readers.values().next().value.monitor(p)}
}

// Work backwards from lo <= split < hi. Give each remaining block a
// share of the slack. At a clamp, one bound can be independent of the
// entire earlier history. Also preserve every intermediate capacity test.
function park(entry,{lo,hi}) {
    let split=lo+Math.floor((successfulUpper(hi)-lo-1)/2)
    let above=split+1
    const {parts,before}=entry
    entry.groups=[]
    for (let i=parts.length-1;i>=0;i--) {
        const p=parts[i]
        const max=Math.min(p.room,through(p.low,split))
        const min=through(p.high,above-1)+1
        const x=max-Math.floor((max-before[i].lo)/(i+1))
        // Possible excess before a later contraction carries no extra
        // slack. Do not wake readers on the way down from N*M to M.
        const available=Math.max(0,Math.min(LIMIT+1,before[i].hi)-min)
        const y=min && min+Math.floor(available/(i+1))
        if (p.guarded || p.low!==p.high) {
            T.park(p,entry)
            track(p)
            until(entry,p,excess,-x)
            if (p.low.high<=split) until(entry,p,ceiling,split)
            else {
                until(entry,p,floor,split)
                until(entry,p,shift,split-x)
            }
            if (above && p.high.low>=above) until(entry,p,upperFloor,-above)
            else if (above) {
                until(entry,p,upperCeiling,-above)
                until(entry,p,upperShift,y-above)
            }
        }
        split=x
        above=y
    }
    entry.before=undefined
}

function detach(entry) {
    for (const group of entry.groups) {
        const {points,at,users}=group
        if (users.delete(entry) && !users.size && points.get(at)===group) points.delete(at)
    }
    entry.groups=[]
    for (const p of entry.parts) {
        T.drop(p,entry)
        track(p)
    }
}

function changed(p,schedule) {
    if (!p.readers) return
    track(p)
    if (denied(p)) for (const entry of p.readers) schedule(entry)
    if (p.thresholds) for (const [read,points] of p.thresholds) {
        const now=read(p)
        for (const [at,group] of points) if (now>=at) {
            points.delete(at)
            for (const entry of group.users) schedule(entry)
        }
    }
}

function release(entry) {
    detach(entry)
    T.releaseHead(entry.head)
    entry.head=entry.parts=undefined
}

function refresh(entry,send) {
    if (!entry.head) return
    const result=answer(entry)
    if (result.length===WAIT) {
        detach(entry)
        park(entry,result)
        return
    }
    release(entry)
    for (const notify of entry.listeners) {
        entry.listeners.delete(notify)
        send(notify,result)
    }
}

// Reader callbacks close over the scalar head only. Neither cache
// keys nor payload-bearing commands belong to a parked reader.
function demand(entry) {
    const result=answer(entry)
    if (result.length!==WAIT) {
        if (!entry.listeners.size) release(entry)
        return {result}
    }
    if (!entry.listeners.size) park(entry,result)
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
    const monitor=p=>listen(undefined,()=>{for (const entry of p.readers) schedule(entry)},p.producer)
    // A held operand can itself reveal a long issued history. Process
    // both initial and newly linked chains with the same explicit stack.
    function capture(target,provider,work,child=false) {
        const jobs=[build(target,provider,work,child)]
        let result
        while (jobs.length) {
            const step=jobs.at(-1).next(result)
            if (step.done) {
                jobs.pop()
                result=step.value
            } else {
                jobs.push(build(step.value,provider,work,true))
                result=undefined
            }
        }
        return result
    }
    function* build(target,provider,work,child) {
        let cache=providers.get(provider)
        if (!cache) providers.set(provider,cache=new WeakMap())
        const terms=[]
        let link=target,head,base,skipped,projection
        // Every skipped edit has exactly the same width supplier. The
        // weak keys share its scalar capture, never the source command.
        function remember(links,value) {
            if (links) for (const key of links) cache.set(key,value)
        }
        for (;;) {
            const node=provider.resolve(link)
            const prior=cache.get(link)
            if (prior && node.kind!==ROPE) {
                if (!child && !terms.length && prior.entry?.head) {
                    if (work) work.questions[SHAPE]++
                    remember(skipped,prior)
                    return demand(prior.entry)
                }
                head=T.acquire(prior.head)
                if (head || !prior.head) {
                    projection=prior
                    base=prior.base
                    break
                }
            }
            if (node.kind===ROPE) {
                const {value:v}=node.projection ?? node
                if (v.root || v.local || v.inputs ||
                    v.frames.length!==1 || !v.frames[0].data) return
                base=v.frames[0].lo
                if (v.producer) {
                    const identity=projectionMap(0)
                    const start=Object.assign(T.input(identity,identity),{room:LIMIT,
                        producer:v.producer,guarded:true,combine:combineWidths})
                    head=T.append(undefined,start)
                    T.release(start)
                }
                break
            }
            if (!inheritsWidth(node)) {
                const operand=widthOperand(node,provider)
                if (!operand) return
                terms.push({link,operand,aliases:skipped})
                skipped=undefined
            } else (skipped ??= []).push(link)
            link=node.predecessor
        }
        if (work) {
            work.questions[SHAPE]++
            work.nodes[ROPE]+=+!head
            work.widthTerms=(work.widthTerms ?? 0)+terms.length
        }
        if (skipped) remember(skipped,projection ??= {head,base})
        while (terms.length) {
            const {link,operand,aliases}=terms.pop()
            const use=widthInput(operand,provider,work)
            const selected=use?.link ? yield use.link : undefined
            const node=leaf(operand,provider,work,listen,schedule,capture,use,selected)
            const previous=head
            head=T.append(head,node)
            T.release(node)
            T.releaseHead(previous)
            // The weak key does not grant the prefix a use. Newest-first
            // registration can share a still-live block in either order.
            cache.set(link,projection={head,base})
            remember(aliases,projection)
        }
        if (child) return {head,base}
        if (!head) return {result:{lo:base,hi:base,length:base}}
        const parts=[]
        for (let h=head;h;h=h.rest) parts.push(h.part)
        const entry={head,parts:parts.reverse(),base,groups:[],listeners:new Set(),monitor}
        if (projection) projection.entry=entry
        return demand(entry)
    }
    function flush(send) {
        for (const entry of dirty) {
            dirty.delete(entry)
            refresh(entry,send)
        }
    }
    return {capture,flush}
}
