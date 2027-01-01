// The success dependency contains no layout, owner, payload or callback.
// A fixed selection forwards its input directly. Allocate a fresh local
// decision only when the produced count might actually exceed capacity.
import { version } from "./transfer.js"

export const OPEN=1, FIT=2, FAILED=3, RELEASED=4

export function producer() {
    const group={state:OPEN,local:1,uses:0,size:1,needs:new Set(),users:new Set()}
    return {group,local:true}
}

export function status(ticket) {
    let group=ticket.group
    while (group.parent) group=group.parent
    ticket.group=group
    return group
}

// An outward use belongs to a holder, a reader or a publication. The
// caller checks the proof before waking affected observations, even when
// the producer itself no longer has an owner.
export function retain(ticket,signal) {
    const current=status(ticket)
    current.uses++
    if (signal && current.state===OPEN) (current.signals ??= new Set()).add(signal)
    return function release() {
        if (!ticket) return
        const group=status(ticket)
        ticket=undefined
        if (signal) group.signals?.delete(signal)
        if (!--group.uses && !group.users.size) settle(group,RELEASED)
    }
}

function settle(start,state,reason,origin) {
    const pending=[[start,state]]
    let signals
    while (pending.length) {
        const [g,outcome]=pending.pop()
        if (g.state!==OPEN) continue
        g.state=outcome
        if (outcome===FAILED) {
            g.reason=reason
            g.origin=origin
            // Return bare keys to the owner after every affected group
            // has settled. No users, closures or data on the reverse edge.
            if (g.signals) for (const key of g.signals) (signals ??= []).push(key)
        }
        g.signals=undefined
        for (const source of g.needs) {
            source.users.delete(g)
            if (!source.users.size && !source.uses) pending.push([source,RELEASED])
        }
        for (const user of g.users) {
            user.needs.delete(g)
            if (outcome===FAILED || !user.local && !user.needs.size) pending.push([user,outcome])
        }
        g.users.clear()
        g.needs.clear()
    }
    if (signals) return {signals}
}

export function prove(ticket,reason) {
    const g=status(ticket)
    if (g.state!==OPEN || !ticket.local) return
    ticket.local=false
    g.local--
    if (reason) return settle(g,FAILED,reason,ticket)
    if (!g.local && !g.needs.size) settle(g,FIT)
}

function connect(g,source) {
    if (source===g) return
    g.needs.add(source)
    source.users.add(g)
}

function combine(g,b) {
    if (b.size>g.size) return combine(b,g)
    b.parent=g
    g.local+=b.local
    g.uses+=b.uses
    g.size+=b.size
    for (const input of b.needs) {
        input.users.delete(b)
        connect(g,input)
    }
    for (const user of b.users) {
        user.needs.delete(b)
        connect(user,g)
    }
    if (b.signals) for (const key of b.signals) (g.signals ??= new Set()).add(key)
    b.signals=undefined
    b.needs.clear()
    b.users.clear()
    return g
}

// On a possible back edge, walk both ways one edge at a time. Stop
// on completion of the smaller cone, then restrict the other walk to
// that cone. A short fork need not rediscover a long outside history.
function* reach(to,previous,seen) {
    for (const x of seen) if (x!==to) {
        for (const y of previous ? x.needs : x.users) {
            seen.add(y)
            yield
        }
    }
}

function closeCycle(g,source) {
    if (!g.users.size || !source.needs.size) return
    const earlier=new Set([source]),later=new Set([g])
    const a=reach(g,true,earlier),b=reach(source,false,later)
    let back
    while (!(back=a.next().done) && !b.next().done) {}
    const cone=back ? earlier : later, start=back ? g : source
    if (!cone.has(start)) return
    const join=new Set([start])
    for (const x of join) for (const other of back ? x.users : x.needs)
        if (cone.has(other)) join.add(other)
    join.delete(g)
    for (const next of join) g=combine(g,next)
    if (!g.local && !g.needs.size) settle(g,FIT)
}

export function depend(ticket,input,feedback=false) {
    if (!input) return
    const g=status(ticket),source=status(input)
    if (g===source || g.state!==OPEN || source.state===FIT || g.needs.has(source)) return
    if (source.state===FAILED) return settle(g,FAILED,source.reason,source.origin)
    connect(g,source)
    if (feedback) closeCycle(g,source)
}

// Applied at adoption or before asking through a collapsed link. A
// pending proof adds no wait, and a completed local fit has no further
// role unless an input can still fail.
export function current(v,selected=false) {
    // Inside a selected expansion the ticket distinguishes a late
    // producer failure from a failed operand received at classification.
    const ticket=selected && !v.access && v.inputs?.find(x=>status(x).state===FAILED) || v.producer
    if (!ticket) return v
    const g=status(ticket)
    if (g.state===OPEN) return v
    if (g.state===FAILED) {
        if (selected && v.root===g.reason && !v.frames.length) return v
        const value=version([],undefined,g.reason,selected ? ticket : undefined)
        // Keep repair authority on the placement. A captured value, a
        // different producer and a bounded copy cannot create authority.
        for (let prior=v.recovery;prior;prior=prior.before.recovery) {
            if (g.origin===prior.ticket) {
                value.baseline=prior.before
                break
            }
        }
        return value
    }
    const {producer,recovery,...rest}=v
    return rest
}

export function adopt(v) {
    // A guarded operation has not selected its new operands. A splice
    // batch can itself be pending while the receiver already owes proof.
    if (v.access || !v.local && !v.inputs) return v
    const {local,inputs,...value}=v
    // Only the incremental owner installs the ticket. A splice's two
    // output ports share the decision in either order of adoption.
    const shared=local && local!==true
    const ticket=value.producer ??= shared ? local.ticket ??= producer() : producer()
    if (inputs) for (const input of inputs) depend(ticket,input)
    if (!local) prove(ticket)
    return current(value)
}

// The kernel installs this binding only for a still-dependent receiver.
// It replaces it with current(binding) on proof. A completed independent
// reset instead installs its own result directly. No reverse data edge
// from the success graph keeps a discarded candidate alive.
export function receiver(v,before,independent=false) {
    if (independent) return version(v.frames)
    const value=adopt(v)
    if (!value.producer) return value
    if (v.local && !v.access) return {...value,recovery:{before,ticket:value.producer}}
    return before.recovery ? {...value,recovery:before.recovery} : value
}
