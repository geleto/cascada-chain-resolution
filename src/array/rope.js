import { choice, reduceUses } from "./facts.js"

// Balanced indexed spans. Only the immutable placement identity and the
// stable structural fields enter the tree. Settlement belongs to the version.
// A caller checks produced width *before* handing an output to storage.
export function span(length, placement) {
    return { length, placement, height: 1,
        marked: placement?.structural || placement?.marked ? length : 0,
        mayMark: !!placement?.mayMark,
        // Underlying presence or own status can still change.
        conditional: !!placement && !placement.present && !!(placement.choices || placement.blockers),
        present: placement?.present ? length : 0 }
}

const empty = span(0)

// A pointwise edit keeps the indexed geometry of its input. Descend
// through the relevant slices before applying its placement function.
// Whole-span measures are shared only for this captured set of facts.
class Deferred {
    #summary
    get deferred() { return true }
    get totals() {
        // Keep scalar counts only. A pointwise map must not pin a
        // second, fully materialized copy of the captured selection.
        if (!this.#summary) this.#summary=this.left ? totals(this.left,this.right) : fold(this,counts)
        return this.#summary
    }
    get marked() { return this.known?.unmarked ? 0 : this.totals.marked }
    get mayMark() { return !this.known?.unmarked && this.totals.mayMark }
    get conditional() { return !this.known?.stable && this.totals.conditional }
    get present() { return this.known?.packed ? this.length : this.totals.present }
}

function totals(left,right) {
    return {marked:left.marked+right.marked,present:left.present+right.present,
        mayMark:left.mayMark || right.mayMark,conditional:left.conditional || right.conditional}
}

const counts={empty,combine:totals,run:(x,k)=>totals(empty,span(k,x))}

// These universal properties hold on every restriction. An unknown
// property falls through to the ordinary fold when it is requested.
export function uniform(node) {
    if (node.deferred) return node.known ?? {}
    return {packed:node.present===node.length,stable:!node.conditional,unmarked:!node.marked && !node.mayMark}
}

function mapped(source,steps,stamp,known) {
    // Preserve height through a deferred map. Otherwise alternating
    // appends and maps hide an unbalanced command chain in one leaf.
    if (source.steps) {
        stamp ??= source.stamp
        steps={before:source.steps,after:steps}
        source=source.source
    }
    return Object.assign(new Deferred(),{source,steps,stamp,known,length:source.length,
        height:source.height,displaced:source.displaced})
}

export function transform(node,apply,lazy=false,known) {
    if (!node.length) return node
    if (!lazy && !node.left && !node.deferred) return span(node.length,apply(node.placement))
    return mapped(node,{apply},undefined,known)
}

// A copied span has a different occurrence key at each use, but
// exactly the same summary. Only a member lookup needs those names.
export function named(node,apply) {
    if (!node.length || !node.left && !node.deferred && node.placement?.token===undefined) return node
    return mapped(node,{apply,names:true},undefined,uniform(node))
}

// A fixed write labels an interval by its original destination. Carry
// that coordinate through cuts and reflection without splitting a run.
// Other maps preserve it. A new publication replaces it at the same layer.
export function stamp(node,apply,start,step=1) {
    const write={apply(x,coordinate) {
        const y=apply(x)
        if (y.relativeStep===undefined) return {...y,coordinate}
        const {relativeStep,...slot}=y
        return {...slot,coordinate}
    }}
    return mapped(node,write,{write,start,step},uniform(node))
}

// A publishing write sets one destination. Rebuilding a clipped run
// instead advances the destinations already on its suppliers. A later
// assignment can have put them *inside* a choice.
function move(x,d) {
    if (!d || !x) return x
    if (x.coordinate!==undefined) return {...x,coordinate:x.coordinate+d*(x.relativeStep ?? 1)}
    return x.choices ? reduceUses(x,y=>move(y,d),choice) : x
}

function shifted(data,step) {
    const write={apply:move}
    return mapped(data,write,{write,start:0,step},uniform(data))
}

export function run(length,x,step) {
    const data=span(length,x)
    return step && length>1 && (x?.coordinate!==undefined || x?.choices) ? shifted(data,step) : data
}

// Extent stops at the next change of supplier. Adjacent points
// determine the stride within it. Different alternatives can reflect
// different writes, so a choice need not have one common direction.
export function sampled(length,first,next) {
    if (length<2) return span(length,first)
    if (first.coordinate!==undefined)
        return run(length,first,(next().coordinate-first.coordinate)/(first.relativeStep || 1))
    if (!first.choices || !reduceUses(first,x=>x.coordinate!==undefined,(a,b)=>a||b))
        return span(length,first)
    const pairs=new Map([[first,next()]])
    for (const [x,y] of pairs) if (x.choices)
        x.choices.forEach((v,i)=>pairs.set(v,y?.choices?.[i]))
    return shifted(span(length,reduceUses(first,x=>{
        if (x.coordinate===undefined) return x
        const y=pairs.get(x)
        const relativeStep=x.token===y?.token && y.coordinate!==undefined ? y.coordinate-x.coordinate : 0
        return relativeStep===(x.relativeStep ?? 1) ? x : {...x,relativeStep}
    },choice)),1)
}

function origin(node,offset,step=1) {
    const tag=node.stamp
    if (tag) return {write:tag.write,start:tag.start+tag.step*offset,step:tag.step*step}
}

function mappedUse(x,node,index) {
    const {steps,stamp}=node
    if (steps.apply && !stamp) return steps.apply(x)
    const todo=[steps]
    while (todo.length) {
        const s=todo.pop()
        if (s.apply) x=s.apply(x,s===stamp?.write ? stamp.start+index*stamp.step : undefined)
        else todo.push(s.after,s.before)
    }
    return x
}

function image(node) {
    const data=node.project(node.start,node.start+node.length)
    return node.reversed ? reverse(data) : data
}

// Only the rank search uses this projection. Fetch the actual placement
// by its resolved offset in the original span, including its coordinates.
function rankData(node) {
    return node.steps ? fold(node,{empty,combine:join,run:(x,k)=>span(k,x)}) : image(node)
}

// A displaced edit has its own run boundaries. Supply a clipped image
// on demand, using coordinates in the original destination interval.
export function projected(start,length,project,extent,reversed=false,known) {
    return Object.assign(new Deferred(),{start,length,project,extent,height:1,reversed,displaced:true,known})
}

function branch(left, right) {
    if (!left.deferred && !right.deferred && !left.left && !right.left && left.placement === right.placement)
        return span(left.length + right.length, left.placement)
    if (left.deferred || right.deferred) {
        const a=uniform(left),b=uniform(right)
        const known={packed:a.packed && b.packed,stable:a.stable && b.stable,unmarked:a.unmarked && b.unmarked}
        return Object.assign(new Deferred(),{left,right,known,length:left.length+right.length,
            displaced:left.displaced || right.displaced,height:1+Math.max(left.height,right.height),reversed:false})
    }
    return { left, right, length: left.length + right.length,
        height: 1 + Math.max(left.height, right.height), reversed: false,
        marked: left.marked + right.marked, present: left.present + right.present,
        mayMark: left.mayMark || right.mayMark, conditional: left.conditional || right.conditional }
}

export function reverse(node) {
    if (node.steps) return mapped(reverse(node.source),node.steps,origin(node,node.length-1,-1),node.known)
    if (node.project) return projected(node.start,node.length,node.project,node.extent,!node.reversed,node.known)
    if (!node.left) return node
    if (node.deferred) return Object.assign(new Deferred(),node,{
        left:node.right,right:node.left,reversed:!node.reversed})
    return { ...node, left:node.right, right:node.left, reversed:!node.reversed }
}

const first = node => node.steps ? mapped(first(node.source),node.steps,node.stamp,node.known) :
    node.reversed ? reverse(node.left) : node.left
const last = node => node.steps ? mapped(last(node.source),node.steps,origin(node,node.source.left.length),node.known) :
    node.reversed ? reverse(node.right) : node.right

function balanced(a, b) {
    if (a.height > b.height + 1) {
        const l = first(a), r = last(a)
        if (r.height > l.height) return branch(branch(l, first(r)), branch(last(r), b))
        return branch(l, branch(r, b))
    }
    if (b.height > a.height + 1) {
        const l = first(b), r = last(b)
        if (l.height > r.height) return branch(branch(a, first(l)), branch(last(l), r))
        return branch(branch(a, l), r)
    }
    return branch(a, b)
}

export function join(a, b) {
    if (!a.length || !b.length) return a.length ? a : b
    if (a.height > b.height + 1) return balanced(first(a), join(last(a), b))
    if (b.height > a.height + 1) return balanced(join(a, first(b)), last(b))
    return branch(a, b)
}

// Ordered repetition by doubling. The same operation also repeats a
// complete gap pattern or a classified expansion without visiting copies.
export function repeat(unit,count,combine=join) {
    let output
    while (count>0) {
        if (count%2) output=output ? combine(output,unit) : unit
        count=Math.floor(count/2)
        if (count) unit=combine(unit,unit)
    }
    return output
}

export class Builder {
    parts = []
    append(node) {
        if (!node.length) return
        const p = this.parts
        while (p.length && p[p.length - 1].height <= node.height) node = join(p.pop(), node)
        p.push(node)
    }
    finish() {
        const p = this.parts
        let value = empty
        while (p.length) value = join(p.pop(), value)
        return value
    }
}

// Only balanced spans reach storage. The depth of a cut is bounded by
// the indexed width, including after any number of structural appends.
export function restrict(node, start, end) {
    if (start===0 && end===node.length) return node
    if (start>=end) return empty
    if (node.steps) return mapped(restrict(node.source,start,end),node.steps,origin(node,start),node.known)
    if (node.project) return projected(node.start+(node.reversed ? node.length-end : start),
        end-start,node.project,node.extent,node.reversed,node.known)
    if (!node.left) return span(end-start,node.placement)
    const mid=node.left.length
    if (end<=mid) return restrict(first(node),start,end)
    if (start>=mid) return restrict(last(node),start-mid,end-mid)
    return join(restrict(first(node),start,mid),restrict(last(node),0,end-mid))
}

export function at(node, index, rear = false) {
    let pending
    while (node.deferred || node.left) {
        if (node.steps) {
            (pending ??= []).push(node,rear ? node.length-1-index : index)
            node=node.source
        } else if (node.project) {
            const i=node.start+(rear!==node.reversed ? node.length-index-1 : index)
            node=node.project(i,i+1)
            index=0
            rear=false
        } else {
            const a=rear ? node.right : node.left, b=rear ? node.left : node.right
            rear=rear!==node.reversed
            if (index<a.length) node=a
            else { index-=a.length; node=b }
        }
    }
    let value=node.placement
    while (pending?.length) {
        const at=pending.pop()
        value=mappedUse(value,pending.pop(),at)
    }
    return value
}

// Distance to the next possible change of supplier in this orientation.
export function remaining(node,index,rear=false) {
    while (index<node.length && (node.left || node.steps)) {
        if (node.steps) {node=node.source;continue}
        const a=rear ? node.right : node.left, b=rear ? node.left : node.right
        rear=rear!==node.reversed
        if (index<a.length) node=a
        else {index-=a.length;node=b}
    }
    if (index>=node.length) return Infinity
    if (!node.project) return node.length-index
    const reverseRun=rear!==node.reversed
    return Math.min(node.length-index,node.extent(node.start+(reverseRun ? node.length-index-1 : index),reverseRun))
}

// The prefix terminal is a rank, including on a repeated DAG. A distant
// interruption costs one descent, not a walk of all the healthy leaves.
export function firstMarked(node,rear=false,possible=false,skip=0) {
    if (!(node?.marked>skip) && !(possible && node?.mayMark)) return Infinity
    let offset=0
    while (node.left) {
        const a=rear ? node.right : node.left, b=rear ? node.left : node.right
        rear=rear!==node.reversed
        if (a.marked>skip || possible && a.mayMark) node=a
        else {offset+=a.length;skip-=a.marked;node=b}
    }
    if (node.deferred) return offset+firstMarked(rankData(node),rear,possible,skip)
    return offset+skip
}

// Count and locate present placements without visiting intervening holes.
// Both operations respect reversal and include each expansion separately.
export function occupied(node, end) {
    let count = 0, rear = false
    while (end > 0 && node.present) {
        if (end >= node.length) return count + node.present
        if (!node.left) return count+(node.deferred && node.present!==node.length ?
            occupied(restrict(rear ? reverse(node) : node,0,end),end) : end)
        const a = rear ? node.right : node.left, b = rear ? node.left : node.right
        rear = rear !== node.reversed
        if (end <= a.length) node = a
        else {
            count += a.present
            end -= a.length
            node = b
        }
    }
    return count
}

// Complement ranks are used on the decided token sequence for gaps.
const present=node=>node.present
const absent=node=>node.length-node.present
export const presentAt=(node,index)=>atRank(node,index,present)
export const absentAt=(node,index)=>atRank(node,index,absent)

function atRank(node,index,count) {
    let offset = 0, rear = false
    if (index >= count(node)) return
    while (node.left) {
        const a = rear ? node.right : node.left, b = rear ? node.left : node.right
        rear = rear !== node.reversed
        const size=count(a)
        if (index < size) node = a
        else {
            offset += a.length
            index -= size
            node = b
        }
    }
    if (node.deferred) {
        const data=rear ? reverse(node) : node
        const i=count(node)===node.length ? index : atRank(rankData(data),index,count).offset
        return {offset:offset+i,placement:at(data,i)}
    }
    return {offset:offset+index, placement:node.placement}
}

export function visitRuns(node,take,offset=0,rear=false) {
    if (!node.length) return true
    if (node.steps) return visitRuns(node.source,(x,k,i,step)=>take(mappedUse(x,node,
        rear ? node.length-1-(i-offset) : i-offset),k,i,
        node.stamp ? (rear ? -1 : 1)*node.stamp.step : step),offset,rear)
    if (node.project) {
        for (let i=0;i<node.length;) {
            const k=remaining(node,i,rear)
            const start=rear ? node.length-i-k : i
            if (!visitRuns(image(restrict(node,start,start+k)),take,offset+i,rear)) return false
            i+=k
        }
        return true
    }
    if (!node.left) return take(node.placement,node.length,offset)!==false
    const a=rear ? node.right : node.left, b=rear ? node.left : node.right
    const back=rear!==node.reversed
    return visitRuns(a,take,offset,back) && visitRuns(b,take,offset+a.length,back)
}

// Only for pure, position-independent measures. A provider can reuse
// subranges at a fixed binding and measure. Each use of a summary still
// contributes at its own position, including on a repeated DAG.

export function fold(node, measure, forward = new Map(), backward = new Map()) {
    function read(part, rear, offset) {
        // A position-independent measure can use the original memo
        // entry without descending through a name-only wrapper.
        if (part.steps?.names && !measure.names && !measure.restamp) part=part.source
        const memo=rear ? backward : forward
        if (memo.has(part)) return memo.get(part)
        let result
        if (!part.length) result=measure.empty
        else if (part.left) {
            const back=rear!==part.reversed
            const first=rear ? part.right : part.left
            result=measure.combine(read(first,back,offset),
                read(rear ? part.left : part.right,back,offset+first.length))
        } else if (part.steps?.names && measure.restamp) {
            result=named(read(part.source,rear,offset),part.steps.apply)
        } else if (part.steps) {
            const value=rear ? reverse(part) : part
            result=fold(value.source,{empty:measure.empty,combine:measure.combine,
                // A write around the whole subtree supplies the destination.
                // Reattaching an older inner stamp advances it twice.
                restamp:measure.restamp && !value.stamp,names:measure.names,
                run:(x,k,i)=>measure.run(mappedUse(x,value,measure.restamp ? 0 : i),k,offset+i)})
            // An eager, geometry-preserving rewrite may share the same
            // rebuilt unit at several offsets. Reattach its coordinates
            // outside that unit, just as on the original DAG.
            if (value.stamp && measure.restamp)
                result=shifted(result,value.stamp.step)
        } else if (part.project) result=read(image(part),rear,offset)
        else result = measure.run(part.placement, part.length,offset)
        memo.set(part,result)
        return result
    }
    return read(node,false,0)
}

export function opaque(node) {
    return {
        length: node.length,
        at: i => at(node,i),
        visitRuns: take => visitRuns(node, take),
        fold: measure => fold(node, measure)
    }
}
