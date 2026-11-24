import { ArrayView } from "./array-view.js"
import { createArrayFromRemap } from "./array-remap.js"
import { compactLayout, join, layoutAt, LayoutRegion, implicitLayout, MAX_ARRAY_LENGTH, restrict, span,
    storedPlacements, visibleLayout } from "./array-layout.js"
import { PlacementConstruction } from "./parent-placements.js"
import { collectInputs, continueGraphTransition } from "./internal-step.js"
import { isPending } from "./language-values.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { releaseOnClose } from "./operation-lifecycle.js"
import { indexRegionPoint, publishRegionCount, releaseBackingCounter } from "./refcounts.js"
import { completePlacementGate, consumePlacementTransition, installPlacementGate, placementPresent, transferPlacement, copyArrayOverlays } from "./property-versions.js"
import { watch } from "./array-sequence.js"

const hole = Object.freeze({ present: false, value: undefined })

// Fixed prefix storage and one open contribution use the same terminal layout
// as a closed result. Only selected positions need individual transitions.
class ArrayRegion extends LayoutRegion {
    pending = true

    constructor(sequence, ctx) {
        super(span(0))
        this.layout = undefined
        this.operationContext = ctx
        this.end = sequence.maximum
        this.sequence = sequence
    }

    static open(sequence, head, ctx, borrowed) {
        const { minimum, maximum } = sequence
        const backing = createArrayFromRemap([], ctx)
        const region = new ArrayRegion(sequence, ctx)
        region.start = head.length
        if (head.covered) region.prefix = new LayoutRegion(implicitLayout(head))
        region.producers = ArrayView.attachRegion(backing, region, ctx)
        storedPlacements(head, (index, p) => transferPlacement(p, region.producers, String(index), ctx, undefined, undefined, false))
        const view = new ArrayView(backing, ctx, 0, minimum, borrowed?.range)
        if (minimum !== maximum) region.shape = ArrayView.deferLength(view, minimum, maximum, ctx)
        return { region, output: PlacementConstruction.initializeAndPublish(view, ctx, view => {
            if (borrowed) {
                const start = borrowed.sourceStart ?? 0
                copyArrayOverlays(borrowed.source, view, ctx, start, start + borrowed.range.length, -start)
            }
        }) }
    }

    refine(minimum, maximum) {
        // Closing an optional coordinate publishes its absence at the same
        // transition as the new bound, including already indexed projections.
        const gates = this.gates, ctx = this.operationContext
        if (gates?.size && maximum < this.end) {
            const discard = index => {
                const gate = gates.get(index)
                if (!gate) return
                if (gate.owner) completePlacementGate(gate, hole, ctx)
                for (const owner of gate.version.counterProjections?.keys() ?? [])
                    releaseBackingCounter(gate.version, owner, ctx)
                gates.delete(index)
            }
            if (this.end - maximum < gates.size) {
                for (let index = maximum; index < this.end; index++) discard(index)
            } else for (const index of gates.keys()) if (index >= maximum) discard(index)
        }
        this.end = maximum
        this.shape?.refine(minimum, maximum)
    }

    versionAt(index) {
        if (index < this.start) return this.prefix?.versionAt(index)
        if (index >= this.end) return
        if (!this.pending) return super.versionAt(index)
        const gates = this.gates ??= new Map()
        let gate = gates.get(index)
        if (!gate) {
            const ctx = this.operationContext
            gate = installPlacementGate(this.producers, String(index), ctx, hole)
            gate.version.transition.selection = true
            gates.set(index, gate)
            // The counted open slot becomes this one ordinary pending version.
            // Its publication now updates the same projections as a backing write.
            for (const owner of this.indexed ?? []) {
                const key = ArrayView.regionKey(owner, index, ctx)
                if (key !== undefined) indexRegionPoint(gate.version, owner, key, ctx)
            }
            const selected = this.placements ? layoutAt(this.placements, index) ?? hole : this.sequence.point(index, false)
            markPromiseHandled(continueGraphTransition(selected, ctx, p => {
                if (gate.owner) return consumePlacementTransition(p, ctx, ready => {
                    if (gate.owner) return completePlacementGate(gate, ready, ctx)
                })
            }), ctx)
        }
        // A completed hole has no backing producer. Existing captures keep
        // the settled version until their own last use.
        if (placementPresent(gate.version)) return gate.version
    }

    // A consumer records a restricted capture, without a gate for every
    // possible index. Later point overrides cannot affect this question.
    visit(range, work, visit, fail, needsOutput) {
        if (!this.pending) return super.visit(range, work, visit, fail, needsOutput)
        if (!needsOutput && this.observeMembership(range, work, visit, fail)) return
        const ctx = work.operationContext
        if (this.placements) return readSelected(this.placements)
        const { promise, resolve } = Promise.withResolvers()
        const readers = this.readers ??= new Set()
        const release = releaseOnClose(work, () => readers.delete(read))
        const read = (node, terminal) => {
            release?.()
            resolve(continueGraphTransition(undefined, ctx, () => terminal ? deliver(node, terminal) : readSelected(node), undefined, work))
        }
        readers.add(read)
        return promise

        function readSelected(node) {
            let selected = span(0)
            range.intervals((first, end) => {
                if (first < node.length) selected = join(join(selected, span(first - selected.length)),
                    restrict(node, first, Math.min(end, node.length)))
            })
            selected = visibleLayout(selected)
            return continueGraphTransition(compactLayout(selected, ctx), ctx, captured =>
                deliver(captured, new LayoutRegion(implicitLayout(captured))), undefined, work)
        }
        function deliver(node, terminal) {
            const waits = []
            const clipped = { ...range, intervals: read => range.intervals((first, end) => {
                if (first < node.length) read(first, Math.min(end, node.length))
            }) }
            const implicit = terminal.visit(clipped, work, visit, fail, needsOutput)
            if (isPending(implicit, ctx)) waits.push(implicit)
            clipped.intervals((first, end) => storedPlacements(restrict(node, first, end), (index, placement) => {
                if (!work.open) return
                const result = visit(placement, String(index - range.offset))
                if (isPending(result, ctx)) waits.push(result)
            }, first))
            if (waits.length) return collectInputs(waits, ctx, () => undefined, work)
        }
    }

    // Deep queries need membership, independently of numeric order. Only
    // inspect an occurrence if every possible coordinate is in this capture.
    observeMembership(range, work, visit, fail) {
        const sequence = this.sequence, ctx = work.operationContext
        const seen = new WeakSet(), watched = new WeakSet(), releases = []
        function inspect(node) {
            if (!work.open || seen.has(node) || !node.stored && !node.poison && !node.shared) return
            seen.add(node)
            if (node.left) { inspect(node.left); inspect(node.right) }
            else visit(node.placement)
        }
        const scan = () => {
            const todo = [[sequence, 0, 0, range.end]]
            while (work.open && todo.length) {
                const [part, low, high, limit] = todo.pop()
                // A placement cannot be certain to fit if its latest possible
                // starting point is outside the capture. Earlier width changes
                // rescan newly eligible contributions.
                if (high >= limit) continue
                const consume = (node, start, last) => range.intervals((first, end) => {
                    const from = Math.max(0, first - start), to = Math.min(node.length, Math.min(end, limit) - last)
                    if (from < to) inspect(restrict(node, from, to))
                })
                if (part.node) consume(part.node, low, high)
                else if (part.capacityInput) {
                    // A guaranteed virtual slot proves poison even when its
                    // original structural cause is still being discovered.
                    if (part.minimum > MAX_ARRAY_LENGTH) range.intervals((first, end) => {
                        if (Math.max(first, high + MAX_ARRAY_LENGTH) < Math.min(end, limit, low + part.minimum)) fail()
                    })
                    todo.push([part.capacityInput, low, high, Math.min(limit, low + MAX_ARRAY_LENGTH)])
                }
                else if (part.parts) {
                    const [left, right] = part.parts
                    todo.push([right, low + left.minimum, high + left.maximum, limit], [left, low, high, limit])
                } else if (part.origins) {
                    const { source, added } = part.origins
                    consume(source, low, high + added.length)
                    consume(added, low, high + source.length)
                } else if (part.current) todo.push([part.current, low, high, limit])
                else {
                    consume(part.head, low, high)
                    if (part.tail.length) consume(part.tail, low + part.minimum - part.tail.length, high + part.maximum - part.tail.length)
                }
                if (work.open && !watched.has(part) && part.minimum !== part.maximum) {
                    watched.add(part)
                    const release = watch(part, scan, ctx)
                    if (release) releases.push(release)
                }
            }
        }
        if (this.placements) {
            range.intervals((first, end) => inspect(restrict(this.placements, first, end)))
            return true
        }
        scan()
        const complete = sequence.origins && range.first === 0 && range.count === sequence.maximum
        if (!work.open || complete) {
            for (const release of releases) release()
            return true
        }
        if (releases.length) releaseOnClose(work, () => { for (const release of releases) release() })
        return false
    }

    restrictRange(range, limit = this.end) {
        return { ...range, intervals: visit => range.intervals((first, end) => {
            if (first < limit) visit(first, Math.min(end, limit))
        }) }
    }

    finishLayout(node) {
        const ctx = this.operationContext
        const ready = compactLayout(node, ctx)
        if (isPending(ready, ctx)) {
            this.placements = node
            this.refine(node.length, node.length)
            for (const read of this.readers ?? []) read(node)
            this.readers = undefined
        }
        return continueGraphTransition(ready, ctx, layout => this.publish(layout))
    }

    publish(node) {
        const ctx = this.operationContext
        // A counter counted the whole open range. Project only actual stored
        // outputs and already requested point gates when replacing that count.
        if (this.indexed?.size) storedPlacements(node, index => this.versionAt(index))
        const terminal = new LayoutRegion(implicitLayout(node))
        for (const owner of this.indexed ?? []) {
            const range = ArrayView.implicitRange(owner, ctx)
            let errors = 0
            range?.intervals((first, end) => {
                if (first < node.length) errors += terminal.counts(first, Math.min(end, node.length)).poison
            })
            publishRegionCount(owner, errors, terminal, range && this.restrictRange(range, node.length), ctx)
        }
        this.indexed = undefined
        this.end = node.length
        this.layout = terminal.layout
        // A materialized point has its own ordinary backing version and parent
        // edges. Keep a single source of truth for every published key.
        for (const index of this.gates?.keys() ?? []) if (index < node.length && terminal.versionAt(index))
            this.layout = join(join(restrict(this.layout, 0, index), span(1)), restrict(this.layout, index + 1, node.length))
        ArrayView.linkRegionChildren(this.producers.backing, this, ctx)
        this.implicit = Boolean(this.layout.covered)
        this.pending = false
        try {
            this.shape?.complete(node.length)
            storedPlacements(node, (index, placement) => {
                if (!this.gates?.has(index)) transferPlacement(placement, this.producers, String(index), ctx,
                    undefined, undefined, false)
            })
            for (const read of this.readers ?? []) read(node, terminal)
        } finally {
            this.sequence = this.placements = this.gates = this.producers = this.readers = this.shape = this.settlement = undefined
        }
    }
}

export { ArrayRegion }
