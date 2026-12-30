// One unresolved Shape input. The held values here are scalar coordinates,
// not Promise subscriptions or command continuations. A reader belongs to
// the operation that parked it, never to a different operation's lifetime.
import { project, plus } from "./width.js"
import { shifted } from "./scatter.js"
import { LIMIT } from "./coordinates.js"

export function input(low,high) {
    return {low,high,uses:1}
}

export function insertion(cut,amount) {
    return {first:cut.first,amount}
}

// A front slice retains some gap exactly when it passes the first
// occupied coordinate. No later gap can add another repair slot.
export function storePrefix(gap) {
    return {gap}
}

function projectScalar(rule,n) {
    if (rule.first!==undefined) return shifted(n,rule.first,rule.amount)
    if (rule.gap!==undefined) return n+Number(n>rule.gap && n<LIMIT)
    return project(rule,n)
}

// Return an owned use. A constant answer or a proved identity can drop
// the rule now. A conditional answer retains the earliest unresolved
// operand, through shared predecessor references only.
export function map(source,rule) {
    const low=projectScalar(rule,source.low), high=projectScalar(rule,source.high)
    if (low===high) return input(low,high)
    if (low===source.low && high===source.high && rule.gap===undefined) return retain(source)
    const result=input(low,high)
    result.source=source
    result.rule=rule
    ;(source.users ??= new Set()).add(result)
    return result
}

// Equal-rank append blocks have two operands. The same width can occur
// twice and contribute twice while needing only one reverse link.
function sum(left,right) {
    const {low,high}=plus(left,right)
    const result=input(low,high)
    if (low!==high) {
        result.source=left
        result.other=right
        if (left.low!==left.high) (left.users ??= new Set()).add(result)
        if (right.low!==right.high) (right.users ??= new Set()).add(result)
    }
    return result
}

// A capture holds the head. Blocks under that head are disjoint. A fork
// retains the suffix of the list, never a copied set of old sums.
export function append(head,width) {
    let size=1,part=retain(width)
    while (head?.size===size) {
        const next=sum(head.part,part)
        release(part)
        part=next
        head=head.rest
        size*=2
    }
    return {part,size,rest:head && retain(head),uses:1}
}

export function releaseHead(head) {
    while (head && !--head.uses) {
        release(head.part)
        head=head.rest
    }
}

export function total(head) {
    let low=0,high=0
    for (let h=head;h;h=h.rest) {
        low+=h.part.low
        high+=h.part.high
    }
    return {low,high}
}

export function retain(node) {
    node.uses++
    return node
}

function prune(node) {
    const todo=[node]
    while (todo.length) {
        node=todo.pop()
        if (node.uses || node.users?.size || node.readers?.size || !node.source) continue
        const previous=node.source
        previous.users?.delete(node)
        todo.push(previous)
        if (node.other && node.other!==previous) {
            node.other.users?.delete(node)
            todo.push(node.other)
        }
        node.source=node.rule=node.other=undefined
    }
}

export function release(node) {
    node.uses--
    prune(node)
}

export function park(node,reader) {
    if (node.low===node.high) return node.low
    ;(node.readers ??= new Set()).add(reader)
}

export function drop(node,reader) {
    node.readers?.delete(reader)
    prune(node)
}

// First install all proofs. A synchronous reader can then query any
// affected fork or withdraw another use. The kernel owns its FIFO turns.
export function resolve(root,n,deliver) {
    const work=[root]
    root.low=root.high=n
    for (let i=0;i<work.length;i++) {
        const node=work[i]
        if (!node.users) continue
        for (const user of node.users) {
            if (!user.source) continue
            const a=user.low,b=user.high
            if (user.other) {
                user.low=user.source.low+user.other.low
                user.high=user.source.high+user.other.high
            } else {
                user.low=projectScalar(user.rule,node.low)
                user.high=node.low===node.high ? user.low : projectScalar(user.rule,node.high)
            }
            if (a===user.low && b===user.high) continue
            if (user.low===user.high) {
                user.source=user.rule=undefined
                user.other=undefined
                node.users.delete(user)
            }
            if (!user.queued) {work.push(user);user.queued=true}
        }
        if (node.low===node.high || !node.users.size) node.users=undefined
        node.queued=false
    }
    for (let i=0;i<work.length;i++) {
        const node=work[i]
        work[i]=undefined
        node.queued=false
        if (!node.readers || node.low!==node.high) continue
        for (const reader of node.readers) {
            node.readers.delete(reader)
            deliver(reader,node.low)
        }
        node.readers=undefined
    }
}
