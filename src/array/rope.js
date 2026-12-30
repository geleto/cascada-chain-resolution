// Balanced indexed spans. Only the immutable placement identity and the
// stable structural fields enter the tree. Settlement belongs to the version.
// A caller checks produced width *before* handing an output to storage.
export function span(length, placement) {
    return { length, placement, height: 1,
        marked: placement?.structural ? length : 0,
        present: placement?.present ? length : 0 }
}

const empty = span(0)

// A decided scatter repair exposes ordinary slots in rank order. The
// index can select or clip them without emitting all earlier reports.
export function ranked(length,index,present,marked) {
    return { length,index,present,marked,height:1,reversed:false }
}

function branch(left, right) {
    if (!left.left && !right.left && !left.index && !right.index && left.placement === right.placement)
        return span(left.length + right.length, left.placement)
    return { left, right, length: left.length + right.length,
        height: 1 + Math.max(left.height, right.height), reversed: false,
        marked: left.marked + right.marked, present: left.present + right.present }
}

export function reverse(node) {
    if (node.index) return {...node,reversed:!node.reversed}
    if (!node.left) return node
    return { left: node.right, right: node.left, length: node.length, height: node.height,
        reversed: !node.reversed, marked: node.marked, present: node.present }
}

const first = node => node.reversed ? reverse(node.left) : node.left
const last = node => node.reversed ? reverse(node.right) : node.right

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

// A cut through stored rank projections can cross the full edit history.
// Descend one path at a time. Delay only the second half of a split and
// the reattachment of the restricted projections. A plain seek needs
// no worklist. Stop as soon as the restriction covers a shared subtree.
export function restrict(node, start, end) {
    let todo, part
    descend: for (;;) {
        for (;;) {
            const width=node.length
            if (start===0 && end===width) { part=node; break }
            if (start>=end) { part=empty; break }
            if (node.index) {
                const cut=node.reversed ? node.index.clip(width-end,width-start) :
                    node.index.clip(start,end)
                if (!todo) todo=[]
                todo.push({cut,reverse:node.reversed})
                node=node.index.data
                start=cut.from
                end=cut.to
            } else if (node.left) {
                const middle=node.left.length
                if (start>=middle) {
                    node=last(node)
                    start-=middle
                    end-=middle
                } else {
                    if (end>middle) {
                        if (!todo) todo=[]
                        todo.push({right:last(node),end:end-middle})
                        end=middle
                    }
                    node=first(node)
                }
            } else { part=span(end-start,node.placement); break }
        }
        while (todo?.length) {
            const frame=todo.pop()
            if (frame.right) {
                todo.push({left:part})
                node=frame.right
                start=0
                end=frame.end
                continue descend
            }
            if (frame.left) part=join(frame.left,part)
            else {
                part=frame.cut.apply(part)
                if (frame.reverse) part=reverse(part)
            }
        }
        return part
    }
}

// Range with one requested position. Seek in either orientation without
// manufacturing reversed branches or an intermediate one-slot view.

export function at(node, index, rear = false) {
    for (;;) {
        while (node.left) {
            const a = rear ? node.right : node.left, b = rear ? node.left : node.right
            rear = rear !== node.reversed
            if (index < a.length) node = a
            else { index -= a.length; node = b }
        }
        if (!node.index) return node.placement
        const i=rear!==node.reversed ? node.length-1-index : index
        const hit=node.index.seekRun(i,i+1,false)
        if (hit.cell) return hit.cell
        node=node.index.data
        index=hit.from
        rear=false
    }
}

// Distance to the next possible change of supplier in this orientation.
// An indexed projection can always stop after the requested item.
export function remaining(node,index,rear=false) {
    while (node.left && index<node.length) {
        const a=rear ? node.right : node.left, b=rear ? node.left : node.right
        rear=rear!==node.reversed
        if (index<a.length) node=a
        else {index-=a.length;node=b}
    }
    return index>=node.length ? Infinity : node.index ? 1 : node.length-index
}

// The prefix terminal is a rank, including on a repeated DAG. A distant
// interruption costs one descent, not a walk of all the healthy leaves.
export function firstMarked(node,rear=false) {
    if (!node?.marked) return Infinity
    let offset=0
    while (node.left) {
        const a=rear ? node.right : node.left, b=rear ? node.left : node.right
        rear=rear!==node.reversed
        if (a.marked) node=a
        else {offset+=a.length;node=b}
    }
    if (!node.index) return offset
    let lo=0,hi=node.length
    const layout=rear ? reverse(node) : node
    while (lo<hi) {
        const mid=Math.floor((lo+hi)/2)
        if (restrict(layout,0,mid+1).marked) hi=mid
        else lo=mid+1
    }
    return offset+lo
}

// Count and locate present placements without visiting intervening holes.
// Both operations respect reversal and include each expansion separately.
export function occupied(node, end) {
    let count = 0, rear = false
    while (end > 0 && node.present) {
        if (end >= node.length) return count + node.present
        if (node.index) return count+restrict(rear ? reverse(node) : node,0,end).present
        if (!node.left) return count + end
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

export function presentAt(node, index) {
    let offset = 0, rear = false
    if (index >= node.present) return
    while (node.left) {
        const a = rear ? node.right : node.left, b = rear ? node.left : node.right
        rear = rear !== node.reversed
        if (index < a.present) node = a
        else {
            offset += a.length
            index -= a.present
            node = b
        }
    }
    if (node.index) {
        let lo=0,hi=node.length
        while (lo<hi) {
            const mid=Math.floor((lo+hi)/2)
            if (occupied(rear ? reverse(node) : node,mid+1)>index) hi=mid
            else lo=mid+1
        }
        return {offset:offset+lo,placement:at(node,lo,rear)}
    }
    return {offset:offset+index, placement:node.placement}
}

export function visitRuns(node, take, offset = 0, rear = false, span) {
    if (!node.length) return true
    let i=0, end=node.length, todo
    for (;;) {
        const back=rear!==node.reversed
        if (node.left) {
            const a=rear ? node.right : node.left, b=rear ? node.left : node.right
            rear=back
            if (i>=a.length) {
                i-=a.length
                end-=a.length
                node=b
            } else {
                if (end>a.length) {
                    if (!todo) todo=[]
                    todo.push({node:b,i:0,end:end-a.length,rear})
                    end=a.length
                }
                node=a
            }
            continue
        }
        let length=end-i
        if (node.index && span && length===node.length && node.index.decided()) {
            if (span(rear ? reverse(node) : node,offset)===false) return false
        } else if (node.index) {
            const hit=back ? node.index.seekRun(node.length-end,node.length-i,true) :
                node.index.seekRun(i,end,false)
            length=hit.cell ? 1 : hit.length
            if (i+length<end) {
                if (!todo) todo=[]
                todo.push({node,i:i+length,end,rear})
            }
            if (!hit.cell) {
                node=node.index.data
                rear=back
                i=back ? node.length-hit.from-length : hit.from
                end=i+length
                continue
            }
            if (take(hit.cell,1,offset)===false) return false
        } else if (take(node.placement,length,offset)===false) return false
        if (!todo?.length) return true
        offset+=length
        const next=todo.pop()
        node=next.node
        i=next.i
        end=next.end
        rear=next.rear
    }
}

// Only for pure, position-independent measures. A provider can reuse
// subranges at a fixed binding and measure. Each use of a summary still
// contributes at its own position, including on a repeated DAG.

export function fold(node, measure, forward = new Map(), backward = new Map()) {
    // Each frame owns at most one pending combination. For a measure
    // accepting a whole group, walk its original data and consume the
    // stored positions in bulk. No projection recurses into another.
    const todo=[]
    function read(part, rear) {
        const memo=rear ? backward : forward
        if (memo.has(part)) return memo.get(part)
        let result
        if (!part.length) result=measure.empty
        else if (part.left) {
            const back=rear!==part.reversed
            todo.push({memo,part,right:rear ? part.left : part.right,back})
            return {part:rear ? part.right : part.left,rear:back}
        } else if (part.index && measure.group) {
            todo.push({memo,part})
            return {part:part.index.data,rear:false}
        } else if (part.index) {
            let any=false
            visitRuns(part,(cell,k)=>{
                const value=measure.run(cell,k)
                result=any ? measure.combine(result,value) : value
                any=true
            },0,rear)
        } else result = measure.run(part.placement, part.length)
        memo.set(part,result)
        return result
    }
    let part=node,rear=false
    for (;;) {
        const size=todo.length
        let result=read(part,rear)
        if (todo.length>size) {
            part=result.part
            rear=result.rear
            continue
        }
        while (todo.length) {
            const frame=todo.at(-1), index=frame.part.index
            if (frame.right) {
                frame.first=result
                part=frame.right
                rear=frame.back
                frame.right=undefined
                break
            }
            todo.pop()
            result=index ? measure.combine(result,measure.group(index.stored,index.summary)) :
                measure.combine(frame.first,result)
            frame.memo.set(frame.part,result)
        }
        if (!todo.length) return result
    }
}

export function opaque(node) {
    return {
        length: node.length,
        visitRuns: take => visitRuns(node, take),
        fold: measure => fold(node, measure)
    }
}
