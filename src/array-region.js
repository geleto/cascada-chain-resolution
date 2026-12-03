import { ArrayView } from "./array-view.js"
import { createArrayFromRemap } from "./array-remap.js"
import { captureWidth, watchWidthIndex, sumWidths } from "./array-width.js"
import { compactLayout, fixedPayloadError, fixedPayloads, followFixedChildren, individualFixedSlots, join, layoutAt, LayoutRegion, implicitLayout, MAX_ARRAY_LENGTH,
    resolvedFixedLayout, restrict, span, storedPlacements, visibleLayout } from "./array-layout.js"
import { PlacementConstruction } from "./parent-placements.js"
import { collectInputs, continueGraphTransition } from "./internal-step.js"
import { isPending, isTraversable } from "./language-values.js"
import { isObjectLike, requireMeta } from "./meta.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { OperationOwner, releaseOnClose } from "./operation-lifecycle.js"
import { indexRegionPoint, publishRegionCount, releaseBackingCounter } from "./refcounts.js"
import { blockedPlacement, completePlacementGate, consumePlacementTransition, getOwnPlacementVersion, installPlacementGate, placementPresent, transferPlacement, copyArrayOverlays } from "./property-versions.js"
import { captureWindowSteps, concatSequence, finishRange, fixed, guaranteedOldWindow, readySequenceWindow, sequenceExtent, splitSequence, watch } from "./array-sequence.js"
import { observeSequenceLayout, retainOperands, retainPublishedOperands } from "./array-sequence-layout.js"

const hole = Object.freeze({ present: false, value: undefined })
const WHOLE_MEMBERSHIP = 0, MEMBERSHIP_COMPLETE = 1

// A selected range has one structural frontier while readers need it. Each
// reader still inspects the discovered placements in its own query context.
// Deliveries and releases across a chain of shared ranges use a local queue.
function membershipStep(step, queue) {
    if (queue) { queue.push(step); return }
    const pending = [step]
    for (let i = 0; i < pending.length; i++) {
        const run = pending[i]
        pending[i] = undefined
        run(pending)
    }
}

class RangeMembership extends OperationOwner {
    listeners = new Set()
    facts = new Set()
    publish = (fact, pending) => {
        if (!this.open || this.facts.has(fact)) return
        this.facts.add(fact)
        membershipStep(batch => {
            for (const listen of this.listeners) listen(fact, batch)
        }, pending)
    }
}

function shareMembership(part, first, end, work, receive, queue) {
    const cache = Object.hasOwn(part, "membership") ? part.membership : part.membership = new Map()
    const key = !first && end >= part.maximum ? WHOLE_MEMBERSHIP : first + "/" + end
    if (cache.get(WHOLE_MEMBERSHIP) === true) { receive(MEMBERSHIP_COMPLETE, queue); return }
    let entry = cache.get(key)
    // A complete range containing only immutable healthy scalars has no
    // payloads or unfinished facts to retain. Reuse that empty proof.
    const fresh = !entry
    if (fresh) {
        entry = new RangeMembership(work.operationContext)
        cache.set(key, entry)
    }
    const listener = (fact, pending) => { if (work.open) receive(fact, pending) }
    entry.listeners.add(listener)
    if (fresh) membershipStep(batch => {
        if (!entry.open) return
        const range = { first, end, count: end - first, intervals: visit => visit(first, end) }
        const stop = ArrayRegion.observeMembership(part, range, entry, p => entry.publish(p),
            () => entry.publish(undefined), undefined, true,
            { part, batch, receive: entry.publish, finish: pending => entry.publish(MEMBERSHIP_COMPLETE, pending) })
        if (typeof stop === "function") {
            if (entry.open) entry.stop = stop
            else stop(batch)
        }
    }, queue)
    else for (const fact of entry.facts) listener(fact, queue)
    return pending => {
        entry.listeners.delete(listener)
        if (entry.listeners.size || !entry.open) return
        if (key === WHOLE_MEMBERSHIP && entry.facts.size === 1 && entry.facts.has(MEMBERSHIP_COMPLETE)) cache.set(key, true)
        else cache.delete(key)
        entry.close()
        entry.facts.clear()
        if (entry.stop) membershipStep(batch => entry.stop(batch), pending)
    }
}

function finishPoint(gate, placement, ctx) {
    const region = gate.owner.backing.region
    gate.unwatchWidth?.()
    gate.unwatchWidth = undefined
    const result = completePlacementGate(gate, placement, ctx)
    if (!placementPresent(gate.version)) {
        // An interior hole has no backing producer. Keep its settled presence
        // until the final layout can answer fresh reads for every owner.
        if (region.pending && Number(gate.key) < region.end) (region.holes ??= new Set()).add(gate.key)
        for (const owner of gate.version.counterProjections?.keys() ?? []) releaseBackingCounter(gate.version, owner, ctx)
    }
    if (region.gates?.delete(Number(gate.key)) && !region.gates.size) region.suspendPublication()
    return result
}

// Fixed prefix storage and one open contribution use the same terminal layout
// as a closed result. Only selected positions need individual transitions.
class ArrayRegion extends LayoutRegion {
    pending = true

    get end() { return Math.min(this.publishedEnd, this.widths?.maximum ?? this.publishedEnd) }
    set end(maximum) { this.publishedEnd = maximum }

    constructor(sequence, ctx) {
        super(span(0))
        this.layout = undefined
        this.operationContext = ctx
        this.end = sequence.maximum
        this.sequence = sequence
    }

    static open(sequence, head, ctx, borrowed, sharedHead) {
        const { minimum, maximum } = sequence
        const backing = createArrayFromRemap([], ctx)
        const region = new ArrayRegion(sequence, ctx)
        region.start = sharedHead ? borrowed?.range.length ?? 0 : head.length
        if (!sharedHead && head.covered) region.prefix = new LayoutRegion(implicitLayout(head))
        region.producers = ArrayView.attachRegion(backing, region, ctx)
        if (sharedHead) region.attachFixed(head, false)
        else storedPlacements(head, (index, p) => transferPlacement(p, region.producers, String(index), ctx, undefined, undefined, false))
        const view = new ArrayView(backing, ctx, 0, minimum, borrowed?.range)
        if (minimum !== maximum) {
            region.widths = sequenceExtent(sequence)
            ArrayView.deferLength(view, region.widths, ctx)
        }
        return { region, output: PlacementConstruction.initializeAndPublish(view, ctx, view => {
            if (borrowed) {
                const start = borrowed.sourceStart ?? 0
                copyArrayOverlays(borrowed.source, view, ctx, start, start + borrowed.range.length, -start)
            }
        }) }
    }

    versionAt(index, delivered) {
        if (index < this.start) return this.prefix?.versionAt(index)
        if (index >= this.end || this.holes?.has(String(index))) return
        if (!this.pending) return super.versionAt(index)
        const ctx = this.operationContext
        // Counter publication can consult a just-removed backing hole inside
        // the same commit. Its open gate remains authoritative until return.
        const existing = getOwnPlacementVersion(this.producers, index, ctx) ?? this.gates?.get(index)?.version
        if (existing) return placementPresent(existing) ? existing : undefined
        const fixed = this.placements ?? this.fixedHead
        const established = delivered ?? (fixed && index < fixed.length ? layoutAt(fixed, index) ?? hole : this.sequence.point(index, false))
        if (established && !isPending(established, ctx) && !established.transition && !established.pendingPresence && !established.ownFailure) {
            if (!isObjectLike(established.value) || !this.indexed?.size && fixedPayloadError(established) ||
                established.layoutChild && !isTraversable(established.value, ctx))
                return established.present ? established : undefined
            // A ready managed child still needs a backing placement for COW.
            if (!this.indexed?.size && isTraversable(established.value, ctx)) delivered = established
        }
        if (delivered && !this.indexed?.size) {
            transferPlacement(delivered, this.producers, String(index), ctx, undefined, undefined, false)
            return getOwnPlacementVersion(this.producers, index, ctx)
        }
        const gate = installPlacementGate(this.producers, String(index), ctx, hole)
        gate.version.transition.selection = true
        ;(this.gates ??= new Map()).set(index, gate)
        // Only this coordinate's absence can complete it before selection.
        const widths = this.widths
        if (widths && index >= widths.minimum) gate.unwatchWidth = watchWidthIndex(widths, index, present => {
            gate.unwatchWidth = undefined
            if (!present && gate.owner) finishPoint(gate, hole, ctx)
        })
        this.updatePreservationReaders()
        // The counted open slot becomes this one ordinary pending version.
        for (const owner of this.indexed ?? []) {
            const key = ArrayView.regionKey(owner, index, ctx)
            if (key !== undefined) indexRegionPoint(gate.version, owner, key, ctx)
        }
        const selected = established ?? this.sequence.point(index, false)
        markPromiseHandled(continueGraphTransition(selected, ctx, p => {
            if (!gate.owner) return
            return consumePlacementTransition(p, ctx, selected => {
                if (!gate.owner) return
                if (!selected.transition) return finishPoint(gate, selected, ctx)
                gate.proveObstruction(selected.transition.structuralError)
                return consumePlacementTransition(selected, ctx, ready => {
                    if (gate.owner) return finishPoint(gate, ready, ctx)
                })
            }, undefined, blockedPlacement)
        }), ctx)
        if (placementPresent(gate.version)) return gate.version
    }

    // An independently retained point can outlive this backing without
    // making the rest of the publication a prerequisite for its reader.
    capturePoint(index, viewWidths) {
        if (!this.pending || index < this.start || index >= this.end || this.holes?.has(String(index)) ||
            getOwnPlacementVersion(this.producers, index, this.operationContext)) return
        const point = this.sequence?.capturePoint?.(index, false)
        const widths = this.widths, ctx = this.operationContext
        if (!point || !widths || widths === viewWidths || index < widths.minimum || !isPending(point.placement, ctx)) return point
        // Growth in an owning view can pad an independently shrinking producer.
        const member = captureWidth(widths, index)
        return { placement: ArrayView.selectPresentPoint(point.placement, member, ctx),
            release() { member.release(); point.release?.() } }
    }

    // Exclude materialized points and settled holes from the implicit range.
    *pointKeys(first = this.start, end = this.end) {
        yield* within(requireMeta(this.producers, this.operationContext).outgoingPlacements)
        if (this.holes) yield* within(this.holes)
        function* within(keys) {
            if (end - first < keys.size) {
                for (let i = first; i < end; i++) if (keys.has(String(i))) yield i
            } else for (const key of keys.keys()) {
                const i = Number(key)
                if (i >= first && i < end) yield i
            }
        }
    }

    readyWindow(first, end, visible, unknown, full) {
        if (end === first + 1 && this.holes?.has(String(first))) return span(1)
        const fixed = this.placements ?? (end <= this.fixedHead?.length ? this.fixedHead : undefined)
        return fixed ? visible(restrict(fixed, first, end)) :
            readySequenceWindow(this.sequence, first, end, visible, unknown, this.operationContext, full)
    }

    // A consumer records a restricted capture, without a gate for every
    // possible index. Later point overrides cannot affect this question.
    visit(range, work, visit, fail, needsOutput) {
        if (!this.pending) return super.visit(range, work, visit, fail, needsOutput)
        const widths = this.widths
        let first = range.first
        if (widths) {
            while (first < range.end && !range.contains(first)) first++
            if (first >= widths.maximum) return
        }
        const ctx = work.operationContext
        // Keep the numeric restriction after handing data ownership to the
        // selected layout. Its former region can retire independently.
        range = { ...range, region: undefined }
        let stopObserving, stopRange, waiting, answer, release, active = true
        const known = this.placements ?? (this.fixedHead && range.end <= this.fixedHead.length ? this.fixedHead : this.sequence.current?.node)
        if (known) {
            if (needsOutput) return readSelected(known)
            ArrayRegion.observeMembership(this.sequence, range, work, visit, fail, known)
            return
        }
        const partial = first > 0 || range.count < this.sequence.maximum
        const owner = partial ? undefined : this
        const read = (node, terminal) => {
            if (!active) return
            active = false
            answer = continueGraphTransition(undefined, ctx, () => terminal ? deliver(node, terminal) : readSelected(node), undefined, work)
            waiting?.resolve(answer)
            release?.()
            remove()
        }
        const remove = () => {
            active = false
            stopObserving?.(); stopRange?.()
            if (owner?.readers?.delete(read)) owner.suspendPublication()
        }
        release = releaseOnClose(work, remove)
        // A masked suffix or interior interval can stay open after every
        // captured slot is determined. Follow just those spans, preserving
        // their original offsets and any holes between them.
        const observeWindow = (sequence, limit) => {
            let selected = fixed(span(0)), offset = 0, lastStart
            range.intervals((from, end) => {
                end = Math.min(end, limit)
                if (from >= end) return
                if (from > offset) selected = concatSequence(selected, fixed(span(from - offset)), ctx)
                const window = finishRange(captureWindowSteps(sequence, from, end, false, ctx))
                selected = concatSequence(selected, window, ctx)
                offset = end
                lastStart = from
            })
            sequence = undefined
            if (evidenceComplete(selected)) return
            const stopLayout = observeSequenceLayout(selected, ctx, read)
            let stopTrailing
            if (active && widths && lastStart > 0 && lastStart >= widths.minimum && lastStart < Math.min(limit, widths.maximum))
                stopTrailing = watchWidthIndex(widths, lastStart, present => {
                    stopTrailing = undefined
                    if (present || !active) return
                    stopLayout?.()
                    stopRange = observeWindow(selected, lastStart)
                })
            return () => { stopLayout?.(); stopTrailing?.() }
        }
        if (partial) stopRange = observeWindow(this.sequence, Infinity)
        else if (!evidenceComplete(this.sequence)) {
            ;(owner.readers ??= new Set()).add(read)
            owner.updatePreservationReaders()
        }
        return active ? (waiting = Promise.withResolvers()).promise : answer

        function evidenceComplete(sequence) {
            if (needsOutput) return false
            stopObserving?.()
            const stop = ArrayRegion.observeMembership(sequence, range, work, visit, fail, undefined, true,
                { finish: finishEvidence })
            if (stop !== true) {
                if (active) stopObserving = stop
                else stop?.()
                return !active
            }
            finishEvidence()
            return true
        }

        function finishEvidence() {
            stopObserving?.()
            stopObserving = undefined
            remove()
            release?.()
            waiting?.resolve()
        }

        function readSelected(node) {
            stopObserving?.()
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
    static observeMembership(sequence, range, work, visit, reportFailure, placements, subscribe = true, shared) {
        const ctx = work.operationContext
        const seen = new WeakSet(), whole = new WeakSet(), releases = new Set(), todo = []
        let unfinished = 1, unknown = false
        const fail = () => {
            // A Boolean reader can use the obstruction immediately. Collectors
            // still need the placement that supplies its exact Error.
            unknown = true
            reportFailure()
        }
        const completePart = pending => {
            if (!--unfinished && !unknown) shared?.finish?.(pending)
        }
        function inspect(node) {
            if (!work.open || seen.has(node) || !node.stored && !node.poison && !node.shared) return
            seen.add(node)
            if (node.left) { inspect(node.left); inspect(node.right) }
            else visit(node.placement)
        }
        const inspectRange = (node, first, end) => {
            if (seen.has(node)) return
            end = Math.min(end, node.length)
            if (first < end) inspect(restrict(node, first, end))
        }
        const inspectEdges = (part, first, end) => {
            inspectRange(part.head, first, end)
            const tail = part.tail
            if (tail.length) inspectRange(tail, Math.max(0, first - (part.minimum - tail.length)),
                end - (part.maximum - tail.length))
        }
        if (placements) {
            range.intervals((first, end) => inspectRange(placements, first, end))
            return true
        }
        // Express each capture in its contribution's coordinates. A shared
        // contribution fully covered once has no additional membership facts.
        const enqueue = (part, first, end) => {
            end = Math.min(end, part.maximum)
            // Uniform padding contains only clean holes or ordinary undefined.
            if (first >= end || whole.has(part) || part.uniform && !part.obstructions && !part.status && !part.capacityInput) return
            if (!first && end === part.maximum) whole.add(part)
            if (subscribe && part.awaitSelection && part !== shared?.part) {
                const receive = shared?.receive ?? (p => p === undefined ? fail() : visit(p))
                unfinished++
                const stop = shareMembership(part, first, end, work, (p, pending) => {
                    if (p === MEMBERSHIP_COMPLETE) completePart(pending)
                    else receive(p, pending)
                }, shared?.batch)
                if (stop) releases.add(stop)
                return
            }
            todo.push([part, first, end])
        }
        const follow = (part, update, selection) => {
            const forwarded = update()
            if (!subscribe || !work.open || selection && forwarded) return
            if (!selection && part.minimum === part.maximum) return
            unfinished++
            let unwatch, unselect
            const resume = () => {
                if (!work.open) return
                // Before selection, tighter bounds may expose a known edge.
                // Once forwarded, only the child's membership can change.
                const forwarded = update()
                const complete = selection ? forwarded : part.minimum === part.maximum
                if (complete)
                    for (const remove of [unwatch, unselect]) if (releases.delete(remove)) remove()
                scan()
                if (complete) completePart()
            }
            // An unselected child has no new members until its choice is
            // available. Only an existing rear edge can move into the range
            // as its width tightens before that choice.
            unwatch = (!selection || part.tail.length) && watch(part, resume)
            if (unwatch) releases.add(unwatch)
            unselect = selection?.(resume)
            if (unselect) releases.add(unselect)
        }
        // Bounds tighten monotonically. Forward only the two newly included
        // edges of a moving restriction, even when its source stays open.
        const extend = visit => {
            let start, stop
            return (from, to) => {
                if (from >= to) return
                if (start === undefined) visit(from, to)
                else {
                    if (from < start) visit(from, start)
                    if (stop < to) visit(stop, to)
                }
                start = from; stop = to
            }
        }
        function scan() {
            while (work.open && todo.length) {
                const [part, first, end] = todo.pop()
                let parts
                if (subscribe && part.capacityInput) {
                    const index = Math.max(first, MAX_ARRAY_LENGTH)
                    if (index < end) {
                        if (index < part.minimum) fail()
                        else if (index < part.maximum) {
                            unfinished++
                            releases.add(watchWidthIndex(sequenceExtent(part), index, present => {
                                if (present && work.open) fail()
                                completePart()
                            }))
                        }
                    }
                } else if (subscribe && part.obstructions) {
                    unknown = true
                    let checked = first
                    const inspectKnown = () => {
                        const stop = Math.min(end, part.minimum)
                        if (checked >= stop) return
                        if (part.obstructions.observe) {
                            const release = part.obstructions.observe(checked, stop, work, inspectRange, fail)
                            if (release) releases.add(release)
                        } else if (part.obstructions.end(checked, stop) > checked) fail()
                        checked = stop
                    }
                    if (end <= part.minimum) inspectKnown()
                    else follow(part, inspectKnown)
                    if (!work.open) break
                }
                if (part.node) inspectRange(part.node, first, end)
                else if (part.capacityInput) {
                    enqueue(part.capacityInput, first, Math.min(end, MAX_ARRAY_LENGTH))
                } else if (part.mappedInput) {
                    // Translate the capture through existing geometry instead
                    // of building another split history for each observer.
                    const input = part.mappedInput
                    if (!part.reversed || !first && end >= part.maximum) enqueue(input, first, end)
                    else {
                        const include = extend((from, to) => enqueue(input, from, to))
                        follow(input, () => {
                            inspectEdges(part, first, end)
                            include(Math.max(0, input.maximum - end), input.minimum - first)
                        })
                    }
                } else if (part.crop) {
                    const { source: input, count, back, take } = part.crop
                    if (!back) enqueue(input, take ? first : sumWidths(first, count), take ? Math.min(end, count) : sumWidths(end, count))
                    else {
                        const include = extend((from, to) => enqueue(input, from, to))
                        follow(input, () => {
                            inspectEdges(part, first, end)
                            if (take) include(Math.max(0, input.maximum - count) + first,
                                Math.max(0, input.minimum - count) + Math.min(end, count))
                            else include(first, Math.min(end, Math.max(0, input.minimum - count)))
                        })
                    }
                } else if ((parts = part.parts ?? (subscribe ? splitSequence(part, ctx) : part.partition))) {
                    const [left, right] = parts
                    if (first <= left.minimum && (end - left.maximum >= right.maximum ||
                        !part.cappedEnd && end >= part.maximum)) enqueue(right, 0, right.maximum)
                    else if (end > left.minimum) {
                        // Only the right restriction moves with the left width.
                        // Forward newly included pieces, never replay the root.
                        const include = extend((from, to) => enqueue(right, from, to))
                        const observe = () => follow(left, () => include(Math.max(0, first - left.minimum), end - left.maximum))
                        if (left.maximum < end) observe()
                        else if (subscribe) {
                            unfinished++
                            releases.add(watchWidthIndex(sequenceExtent(left), end - 1, present => {
                                if (!present && work.open) { observe(); scan() }
                                completePart()
                            }))
                        }
                    }
                    enqueue(left, first, end)
                } else if (part.origins && !first && end >= part.maximum) {
                    // Every whole splice contains both contributions, even
                    // when it is nested inside another captured selection.
                    const { source, added } = part.origins
                    inspectRange(added, 0, added.length)
                    enqueue(source, 0, source.maximum)
                } else if (part.origins) {
                    const { source, added, cut } = part.origins
                    const oldSlots = extend((from, to) => enqueue(source, from, to))
                    const newSlots = extend((from, to) => inspectRange(added, from, to))
                    follow(cut, () => {
                        oldSlots(...guaranteedOldWindow(first, end, cut, added.length))
                        newSlots(Math.max(0, first - cut.minimum), end - cut.maximum)
                    })
                } else {
                    follow(part, () => {
                        const child = part.current ?? part.prefix
                        if (child) { enqueue(child, first, end); return true }
                        inspectEdges(part, first, end)
                    }, part.awaitSelection)
                    if (subscribe && !part.awaitSelection) {
                        unfinished++
                        const release = observeSequenceLayout(part, ctx, node => {
                            if (work.open) inspectRange(node, first, end)
                            completePart()
                        })
                        if (release) releases.add(release)
                    }
                }
            }
        }
        if (range) range.intervals((first, end) => enqueue(sequence, first, end))
        else enqueue(sequence, 0, sequence.maximum)
        scan()
        completePart(shared?.batch)
        if (shared) shared.batch = undefined
        const complete = !subscribe || !unknown && unfinished === 0
        sequence = undefined
        if (!work.open || complete) {
            for (const release of releases) release()
            return true
        }
        if (releases.size) return pending => { for (const release of releases) release(pending); releases.clear() }
    }

    visitReadyMembers(range, work, visit) {
        ArrayRegion.observeMembership(this.sequence, range, work, visit, undefined, this.placements, false)
    }

    static inspectEvidence(sequence, range, query) {
        if (!query.open) return
        const stop = ArrayRegion.observeMembership(sequence, range, query, p => query.visitPlacement(p), () => query.found())
        if (typeof stop === "function") releaseOnClose(query, stop)
    }

    restrictRange(range, limit = this.end) {
        return { ...range, intervals: visit => range.intervals((first, end) => {
            if (first < limit) visit(first, Math.min(end, limit))
        }) }
    }

    finishLayout(node) {
        const ctx = this.operationContext
        if (node.stored && individualFixedSlots(node, ctx)) {
            this.attachFixed(node, true)
            this.finishPreservation()
            if (this.pending) {
                this.end = node.length
                for (const read of this.readers ?? []) read(node)
                this.readers = undefined
            }
            return
        }
        const ready = compactLayout(node, ctx)
        if (isPending(ready, ctx)) {
            this.placements = node
            this.end = node.length
            for (const read of this.readers ?? []) read(node)
            this.readers = undefined
        }
        return continueGraphTransition(ready, ctx, layout => this.publish(layout))
    }

    attachFixed(node, complete) {
        // Keep the old listener through potentially synchronous preparation.
        // Unchanged fragments already published at these same coordinates.
        const publishedPrefix = complete && this.fixedUse ? this.fixedHead : undefined
        fixedPayloads(node, this.operationContext)
        this.detachFixed()
        this.fixedHead = complete ? undefined : node
        if (complete) this.placements = node
        this.fixedStorage = complete ? node : undefined
        this.followFixed(publishedPrefix)
    }

    followFixed(publishedPrefix) {
        const node = this.fixedStorage ?? this.fixedHead
        if (!node || this.fixedUse) return
        const delivery = node.delivery
        const use = this.fixedUse = {
            deliver: (first, p, count) => {
                for (let index = first; index < first + count; index++) this.versionAt(index, p)
            },
            finish: this.fixedStorage ? () => this.publish(resolvedFixedLayout(node)) : undefined,
        }
        if (!delivery?.subscribe(use) && this.fixedStorage) return this.publish(resolvedFixedLayout(node))
        followFixedChildren(node, use, 0, publishedPrefix)
        this.indexFixed(publishedPrefix)
    }

    indexFixed(publishedPrefix) {
        const node = this.fixedStorage ?? this.fixedHead, use = this.fixedUse
        if (!this.indexed?.size || !node || !use || use.indexed) return
        use.indexed = true
        node.delivery?.index(use)
        followFixedChildren(node, use, 0, publishedPrefix, true)
    }

    removeIndex(owner) {
        if (!this.indexed?.delete(owner)) return
        if (!this.indexed.size) this.unindexFixed()
        this.suspendPublication()
    }

    unindexFixed() {
        const use = this.fixedUse
        if (!use?.indexed) return
        use.indexed = false
        ;(this.fixedStorage ?? this.fixedHead)?.delivery?.unindex(use)
    }

    detachFixed() {
        const node = this.fixedStorage ?? this.fixedHead
        this.unindexFixed()
        node?.delivery?.unsubscribe(this.fixedUse)
        this.fixedUse = undefined
    }

    resumeLayout() {
        if (this.preservation)
            this.preservation.release ??= retainPublishedOperands(this.sequence, this.preservation.operands, this.operationContext, this.producers.backing)
        if (this.publication) {
            const ready = this.publication.attach(this)
            if (this.pending && ready) this.settlement = ready
            markPromiseHandled(ready, this.operationContext)
        }
        this.followFixed()
    }

    updatePreservationReaders() {
        const preservation = this.preservation
        if (!preservation) return
        if (this.gates?.size || this.readers?.size) {
            // Whole-layout readers and point gates share one preservation use.
            preservation.readers ??= retainOperands(preservation.operands, this.operationContext)
        } else if (preservation.readers) {
            const release = preservation.readers
            preservation.readers = undefined
            release()
        }
    }

    suspendPublication() {
        this.updatePreservationReaders()
        if (!this.publication || this.producers.backing.owners.size || this.gates?.size || this.readers?.size || this.indexed?.size) return
        this.publication.region = undefined
        const release = this.preservation?.release
        if (release) { this.preservation.release = undefined; release() }
    }

    finishPreservation() {
        const preservation = this.preservation
        this.preservation = undefined
        preservation?.readers?.()
        preservation?.release?.()
    }

    releaseLayout() {
        this.suspendPublication()
        this.detachFixed()
    }

    publish(node) {
        const ctx = this.operationContext
        this.detachFixed()
        this.fixedStorage = this.fixedHead = undefined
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
        for (const index of this.pointKeys()) if (terminal.versionAt(index))
            this.layout = join(join(restrict(this.layout, 0, index), span(1)), restrict(this.layout, index + 1, node.length))
        ArrayView.linkRegionChildren(this.producers.backing, this, ctx)
        this.implicit = Boolean(this.layout.covered)
        this.pending = false
        try {
            storedPlacements(node, (index, placement) => {
                if (!getOwnPlacementVersion(this.producers, index, ctx)) transferPlacement(placement, this.producers, String(index), ctx,
                    undefined, undefined, false)
            })
            for (const read of this.readers ?? []) read(node, terminal)
        } finally {
            this.finishPreservation()
            this.sequence = this.placements = this.gates = this.holes = this.producers = this.readers = this.widths = this.settlement = undefined
        }
    }
}

export { ArrayRegion }
