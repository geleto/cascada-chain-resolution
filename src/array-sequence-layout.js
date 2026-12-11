import { collectInputs, continueGraphTransition } from "./internal-step.js"
import { isPending } from "./language-values.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { watchExactWidth } from "./array-width.js"
import { join, layoutAt, MAX_COUNT, replaceLayoutRange, restrict, skippedRun, span } from "./array-layout.js"
import { retainPlacement } from "./property-versions.js"
import { getOrCreateMeta, TYPE } from "./meta.js"
import { linkRetentionParent, unlinkRetentionParent } from "./parent-placements.js"

// A pending selection can acquire its data after a consumer starts using it.
// Selecting the same captured input for a second observer adds no new lease.
export class SelectedOperands {
    uses = 0
    constructor(input) { this.input = input }
    select(operands, ctx) {
        if (operands === this.input) return
        const previous = this.input
        this.input = operands
        // Both paths originate at this selector. An operand reached while
        // installing the new path cannot disconnect when the old one leaves.
        const retained = this.uses && operands && previous ? new Set() : undefined
        if (this.uses && operands) updateOperands(operands, ctx, true, this, retained)
        if (this.readUses && operands) updateOperands(operands, ctx, true)
        if (this.readUses && previous) updateOperands(previous, ctx, false)
        if (this.uses && previous) updateOperands(previous, ctx, false, this, retained)
    }
}

export function combineOperands(a, b) {
    if (!a || a === b) return b
    if (!b) return a
    return { left: a, right: b, uses: 0 }
}

// Fixed inputs are the actual restricted layout. An open join retains its
// contributing inputs. Neither a numeric question nor a discarded range
// owns a lease. Joins can form a command-history-sized spine.
export function layoutOperands(node) { return node.stored || node.shared ? node : undefined }

function updateOperands(root, ctx, retain, parent, retained) {
    const read = !parent
    const stack = [[root, parent]]
    while (stack.length) {
        const [part, source] = stack.pop()
        if (part.height && !layoutOperands(part)) continue
        if (read) {
            part.readUses = (part.readUses ?? 0) + (retain ? 1 : -1)
            if (part.readUses !== Number(retain)) continue
        } else {
            const meta = getOrCreateMeta(part, ctx, TYPE.Primitive)
            if (retain) {
                retained?.add(part)
                linkRetentionParent(part, source, ctx, !part.height)
                part.uses = (part.uses ?? 0) + 1
                if (part.uses > 1) continue
            }
            else {
                // An independent reader leases the managed values below this operand.
                // Its last release reconsiders them even if the graph owners form a cycle.
                unlinkRetentionParent(part, source, ctx, part.readUses > 0 || retained?.has(part))
                if (--part.uses) continue
            }
            meta.relationshipsActive = retain
        }
        const owner = read ? undefined : part
        if (part.left) {
            if (part.right !== part.left) stack.push([part.right, owner])
            stack.push([part.left, owner])
        }
        else if (part instanceof SelectedOperands) {
            if (!(read ? part.uses : part.readUses)) {
                if (retain) part.activate?.()
                else part.suspend?.()
            }
            if (part.input) stack.push([part.input, owner])
        } else if (read) {
            if (retain) part.releaseRead = retainPlacement(part.placement, ctx)
            else { part.releaseRead(); part.releaseRead = undefined }
        } else if (retain) part.releasePlacement = retainPlacement(part.placement, ctx, part)
        else { part.releasePlacement(); part.releasePlacement = undefined }
    }
}

// Several readers can wait on one structural choice. Removing the last
// reader leaves only a data-free receipt subscribed to the original signal.
export function selectionReceipt(input, ctx) {
    let listeners
    function deliver() {
        input = undefined
        const waiting = listeners
        listeners = undefined
        for (const resume of waiting) resume()
    }
    return wake => {
        if (input === undefined) return
        const subscribe = !listeners
        const waiting = listeners ??= new Set()
        waiting.add(wake)
        if (subscribe) markPromiseHandled(continueGraphTransition(input, ctx, deliver), ctx)
        if (input !== undefined) return () => waiting.delete(wake)
    }
}

function watchSignal(signal, wake, ctx) {
    return (signal.watch ??= selectionReceipt(signal.pending, ctx))(wake)
}

function prepared(part) {
    return !part || Boolean(part.height || part.prepared || part instanceof SelectedLayout && part.child)
}

// A control can select a smaller layout before the original source closes.
// An active data consumer follows that selection. Disconnected forward state
// can make the same choice on re-entry without keeping a reverse reference.
class SelectedLayout extends SelectedOperands {
    constructor(input, choice, select, ctx) {
        super(input)
        this.choice = choice
        this.selectChild = select
        this.ctx = ctx
        const { promise, resolve } = Promise.withResolvers()
        this.forward = { signal: { pending: promise }, project: node => node, selection: this }
        this.resolve = resolve
    }
    current(initial = false) {
        if (this.child || this.choice.pending) return this.child
        // A later start can settle before all its predecessors. Building it
        // can request a restriction of any decided predecessor. Prepare those
        // first, stopping at fixed data and at still-undecided choices.
        const stack = [this], building = [], seen = new Set()
        while (stack.length) {
            const part = stack.pop()
            if (!part || part.height) continue
            if (part === building.at(-1)) {
                building.pop()
                if (part instanceof SelectedLayout) part.build(part === this && initial)
                // Combined operand pairs are immutable. Once their captured
                // choices have children, no later selector needs this ascent.
                else part.prepared = prepared(part.left) && prepared(part.right)
                continue
            }
            if (part.prepared || seen.has(part)) continue
            seen.add(part)
            if (part instanceof SelectedLayout) {
                if (part.child || part.choice.pending) continue
                building.push(part)
                stack.push(part, part.input)
            } else if (part instanceof SelectedOperands) stack.push(part.input)
            else {
                building.push(part)
                stack.push(part, part.left, part.right)
            }
        }
        return this.child
    }
    build(initial) {
        this.forward.points = undefined
        const child = this.child = this.selectChild(this.choice.value)
        this.unshare()
        this.share = undefined
        this.choice = this.selectChild = undefined
        this.forward.left = captureSequenceLayout(child, this.ctx)
        const source = this.forward.left
        const node = source.node ?? (!source.signal?.pending && readSequenceLayout(source))
        if (node) { this.forward.node = node; this.forward.left = undefined }
        const operands = node ? layoutOperands(node) : child.operands
        if (initial) this.input = operands
        else this.select(operands, this.ctx)
    }
    activate(initial = true) {
        if (!this.resolve) return
        if (this.share) this.share.cache.set(this.share.key, this.share.sequence)
        const child = this.current(initial)
        // A re-entered publication may already have assembled this node.
        const signal = child ? !this.forward.node && this.forward.left?.signal : this.choice
        if (signal?.pending) this.unwatch = watchSignal(signal, this.wake, this.ctx)
        else {
            this.forward.signal.pending = undefined
            this.forward.selection = undefined
            this.resolve()
            this.resolve = undefined
        }
    }
    wake = () => { this.unwatch = undefined; this.activate(false) }
    unshare() {
        const share = this.share
        if (share && share.cache.get(share.key) === share.sequence) share.cache.delete(share.key)
    }
    suspend() { this.forward.points = undefined; this.unshare(); this.unwatch?.(); this.unwatch = undefined }
}

export function selectSequenceLayout(output, operands, choice, select, ctx) {
    const use = new SelectedLayout(operands, choice, select, ctx)
    output.operands = use
    defineReady(output, use.forward, ctx)
    return () => use.current()
}

// The first active holder installs the projection. Its selection or last
// release removes it, so the cache never keeps an unused layout alive.
export function shareSelection(sequence, cache, key) {
    sequence.operands.share = { cache, key, sequence }
    return sequence
}

// Width alone can prove the empty layout or one fully covered by its ends.
export function selectKnownLayout(output, source, decision, known, ctx) {
    const data = { operands: source.operands, layoutSource: captureSequenceLayout(source, ctx) }
    selectSequenceLayout(output, data.operands, decision, value => known(value) ?? data, ctx)
}

export function retainOperands(root, ctx, parent) {
    if (!root) return
    updateOperands(root, ctx, true, parent)
    return () => {
        if (root) { updateOperands(root, ctx, false, parent); root = parent = undefined }
    }
}

// Disjoint subtrees in reverse numeric order. A forward scan opens each
// branch once. Independent deliveries can remove an interior range without
// rebuilding the path to the next item in index order. A cursor protecting edits
// leases each unread part. An occurrence enumerator borrows that protection.
export class UnreadLayout {
    constructor(node, first, ctx) {
        this.ctx = ctx
        this.parts = [this.part(node, first)]
    }
    part(node, first) {
        return { node, first, release: this.ctx && retainOperands(layoutOperands(node), this.ctx) }
    }
    dropBefore(first) {
        const parts = this.parts
        while (parts.length) {
            const last = parts.at(-1), node = last.node
            if (first <= last.first) return
            if (first >= last.first + node.length) parts.pop()
            else {
                if (!node.left) return
                const middle = last.first + node.left.length
                parts.pop()
                parts.push(this.part(node.right, middle))
                if (first < middle) parts.push(this.part(node.left, last.first))
            }
            last.release?.()
        }
    }
    point(index) {
        const part = this.parts.at(-1)
        return layoutAt(part.node, index - part.first)
    }
    skipped(first, end) {
        let markers
        for (let i = this.parts.length - 1; i >= 0 && first < end; i--) {
            const { first: at, node } = this.parts[i]
            const run = node.skipped && skippedRun(node, first - at, Math.min(end - at, node.length))
            if (!run) break
            markers = markers ? join(markers, run) : run
            first += run.length
            if (first < at + node.length) break
        }
        return markers
    }
    discard(first, end) {
        for (let i = this.parts.length - 1; i >= 0; i--) {
            const part = this.parts[i], { first: at, node } = part
            if (end <= at) break
            const a = Math.max(first - at, 0), b = Math.min(end - at, node.length)
            if (a >= b || b === a + 1 && !layoutAt(node, a)) continue
            const unread = replaceLayoutRange((x, y) => restrict(node, x, y), node.length, a, b - a, span(b - a))
            this.parts[i] = this.part(unread, at)
            part.release?.()
        }
    }
    close() {
        for (const part of this.parts) part.release?.()
        this.parts.length = 0
    }
}

// A crop needs its exact width to finish assembling its layout. Until then
// an independent whole publication already protects every possible operand.
// Point and range readers continue to use the crop's ordinary projections.
export function retainPublishedOperands(sequence, root, ctx, parent) {
    let release = retainOperands(root, ctx, parent)
    const use = sequence.operands
    if (!release || !(use instanceof SelectedLayout) || use.forward !== sequence.layoutSource) return release
    const full = use.full ??= { owners: 0 }
    full.owners++
    return () => {
        if (!release) return
        const drop = release
        release = undefined
        if (!--full.owners) {
            use.full = undefined
            for (const wake of full.waiting ?? []) wake()
        }
        drop()
    }
}

export function deferCoveredCrop(sequence, full, extent, empty, ctx) {
    const held = new SelectedOperands()
    let original = { layoutSource: sequence.layoutSource, operands: sequence.operands }
    const { promise, resolve } = Promise.withResolvers()
    const choice = { pending: promise }
    let unwatch
    const wake = () => choose(false)
    held.activate = () => {
        if (!choice.pending) return
        if (!full.owners || extent.minimum === extent.maximum) return choose(true)
        ;(full.waiting ??= new Set()).add(wake)
        let initial = true
        unwatch = watchExactWidth(extent, () => choose(initial))
        initial = false
    }
    held.suspend = () => { full?.waiting?.delete(wake); unwatch?.(); unwatch = undefined }
    function choose(initial) {
        if (!choice.pending) return
        held.suspend()
        const data = extent.maximum ? original : empty()
        original = full = empty = undefined
        choice.value = data
        choice.pending = undefined
        if (initial) held.input = data.operands
        else held.select(data.operands, ctx)
        resolve()
    }
    selectSequenceLayout(sequence, held, choice, data => data, ctx)
}

// A structural signal carries availability only. An active publication or
// an independent data reader owns the forward operands needed for assembly.
export function captureSequenceLayout(sequence, ctx) {
    if (sequence.node) return sequence
    if (sequence.layoutSource) return sequence.layoutSource
    const source = sequence.layoutSource = {}
    const ready = sequence.ready
    if (!isPending(ready, ctx)) source.node = ready
    else {
        const signal = source.signal = {}
        signal.pending = continueGraphTransition(ready, ctx, node => { source.node = node; signal.pending = undefined })
        markPromiseHandled(signal.pending, ctx)
    }
    return source
}

// An operation can stop reading a restricted layout while another selection
// in its source remains open. The structural receipt owns no data after release.
export function observeSequenceLayout(sequence, ctx, receive) {
    const source = captureSequenceLayout(sequence, ctx)
    if (!source.signal?.pending) { receive(readSequenceLayout(source)); return }
    const release = retainOperands(sequence.operands, ctx)
    const ready = () => {
        try { receive(readSequenceLayout(source)) } finally { release?.() }
    }
    if (!source.signal?.pending) { ready(); return }
    const remove = watchSignal(source.signal, ready, ctx)
    return () => { remove?.(); release?.() }
}

function joinedSignal(left, right, leftLength, canSaturate, ctx) {
    const a = left?.pending, b = right?.pending
    if (!b || left === right) return left
    if (!a && !canSaturate) return right
    const required = canSaturate ? continueGraphTransition(leftLength, ctx, n => n === MAX_COUNT ? undefined : b) : b
    if (!a && required === b) return right
    const signal = {}
    signal.pending = collectInputs([a, required], ctx, () => { signal.pending = undefined })
    markPromiseHandled(signal.pending, ctx)
    return signal
}

// Joins and unary projections form a DAG of captured operands. Settlement
// may expose a history-sized spine even when it produces a very small Array.
export function readSequenceLayout(source, probe = false) {
    if (source.node) return source.node
    const stack = [source]
    while (stack.length) {
        const part = stack[stack.length - 1], left = part.left, right = part.right
        if (probe && (!left || part.prerequisite?.pending)) return
        if (!left.node) { stack.push(left); continue }
        if (right && left.node.length < MAX_COUNT && !right.node) { stack.push(right); continue }
        if (!right) part.node = part.project(left.node)
        else part.node = left.node.length === MAX_COUNT ? left.node : join(left.node, right.node)
        part.left = part.right = part.project = part.prerequisite = undefined
        stack.pop()
    }
    return source.node
}

export function deriveSequenceLayout(output, left, right, project, ctx, prerequisite) {
    if (!right && left.operands) output.operands = left.operands
    const a = captureSequenceLayout(left, ctx), b = right && captureSequenceLayout(right, ctx)
    const signal = b ? joinedSignal(a.signal, b.signal, left.length, left.maximum === MAX_COUNT, ctx) :
        joinedSignal(a.signal, prerequisite, undefined, false, ctx)
    defineReady(output, { left: a, right: b, project, signal, prerequisite, selection: Boolean(a.selection || b?.selection) }, ctx)
}

// An independent layout reader must drive unresolved range choices. Each
// choice ends its own use when its selected layout settles. Fixed data
// already belongs to the caller, which may discard it before a sibling ends.
function requestSelections(source, ctx) {
    const stack = [source]
    while (stack.length) {
        const part = stack.pop(), selection = part.selection
        part.selection = undefined
        if (!selection || !part.signal?.pending) continue
        if (selection === true) {
            if (part.left?.selection) stack.push(part.left)
            if (part.right?.selection) stack.push(part.right)
        } else {
            const release = retainOperands(selection, ctx)
            markPromiseHandled(continueGraphTransition(part.signal.pending, ctx, release), ctx)
        }
    }
}

function defineReady(output, source, ctx) {
    output.layoutSource = source
    let result
    Object.defineProperty(output, "ready", { configurable: true, get() {
        if (!source.signal?.pending) return readSequenceLayout(source)
        if (!result) {
            if (source.selection) requestSelections(source, ctx)
            result = continueGraphTransition(source.signal.pending, ctx, () => readSequenceLayout(source))
        }
        return result
    } })
}
