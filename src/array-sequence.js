import { ArrayRegion } from "./array-region.js"
import { ArrayView, hole } from "./array-view.js"
import { captureWidth, fixedWidth, LinkedWidth, projectedCount, sumExtent, sumWidths, watchExactWidth, watchWidthIndex, widthInRange } from "./array-width.js"
import { capacityCause, capacityPlacement, captureLayout, compactLayout, denseLayout, flagPositions, hasUnmarkedPlacement, join, layoutAt, LayoutBuilder, MAX_ARRAY_LENGTH, MAX_COUNT,
    fixedPayloads, individualFixedSlots, isStructuralMarker, matchingLength, missingOutputMarker, missingOutputMarkers, projectCapacity, projectCapacityTail, closedLayout, resolvedFixedLayout, restrict, reverseLayout, span } from "./array-layout.js"
import { isPoisonError } from "./error.js"
import { collectInputs, continueGraphTransition, decideInputs } from "./internal-step.js"
import { isPending } from "./language-values.js"
import { requireMeta } from "./meta.js"
import { releaseOnClose } from "./operation-lifecycle.js"
import { capturePlacementFromVersion, densePlacement, isKnownFailure, knownObstruction, ownPlacementVersionEntries, PendingFailure, placementFromSelection, placementPresent, resolvePlacementTransition, retainPlacement, structuralFailure } from "./property-versions.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { captureSequenceLayout, combineOperands, deferCoveredCrop, deriveSequenceLayout, layoutOperands, observeSequenceLayout, readSequenceLayout, retainOperands, retainPublishedOperands, SelectedOperands, selectionReceipt, selectKnownLayout, selectSequenceLayout, shareSelection } from "./array-sequence-layout.js"

const empty = span(0)

// A selector can forward a point through arbitrarily many captured commands.
// Keep the remaining projections with this request across any availability wait.
class PointReference {
    constructor(source, index, back, project) {
        this.source = source
        this.index = index
        this.back = back
        this.project = project
    }
}
function pointAt(source, index, back, project) { return new PointReference(source, index, back, project) }
function pointWithCapacityLoss(source, index, back, loss, ctx) {
    return pointAt(source, index, back, loss && (p => capacityPlacement(p, loss, ctx)))
}
function pointSelection(sequence, selectPoint, ctx) {
    sequence.selectPoint = selectPoint
    sequence.point = (index, back) => read(pointAt(sequence, index, back))
    return sequence

    function read(value) {
        let projections
        while (value instanceof PointReference) {
            const { source, index, back, project } = value
            if (project) (projections ??= []).push(project)
            const layout = source.layoutSource?.node
            if (layout || source.decisions && !undecidedCut(source.decisions)) {
                value = layout ? layoutPoint(layout, index, back) :
                    continueGraphTransition(source.ready, ctx, node => layoutPoint(node, index, back))
                break
            }
            if (source.selectPoint && source.layoutSource?.signal?.pending) {
                const key = back ? -1 - index : index
                const waiting = source.layoutSource.points?.get(key) ?? source.waitingPoints?.get(key)
                if (waiting) { value = waiting; break }
                ;(projections ??= []).push({ source, key })
            }
            value = source.selectPoint ? source.selectPoint(index, back) : source.point(index, back)
        }
        if (isPending(value, ctx)) value = continueGraphTransition(value, ctx, next => read(next))
        while (projections?.length) {
            const next = projections.pop()
            if (typeof next === "function") value = continueGraphTransition(value, ctx, next)
            else sharePoint(next.source, next.key, value, ctx)
        }
        return value
    }
}

// Decided points belong to the live captured selection, whose operands already
// own their payloads. Selection and last-use release discard these receipts.
// Rear coordinates use negative keys; unanswered coordinates share delivery.
function sharePoint(source, key, value, ctx) {
    const layout = source.layoutSource, selection = layout.selection
    const remember = placement => {
        if (layout.selection === selection && selection instanceof SelectedOperands && (selection.uses || selection.readUses))
            (layout.points ??= new Map()).set(key, placement)
    }
    if (!isPending(value, ctx)) { remember(value); return }
    const waiting = source.waitingPoints ??= new Map()
    waiting.set(key, value)
    markPromiseHandled(continueGraphTransition(value, ctx, placement => {
        waiting.delete(key)
        if (!waiting.size) source.waitingPoints = undefined
        remember(placement)
    }), ctx)
}

// A fixed operand and a chain of resolved structural cuts have a determined
// layout even while the publication callbacks are still draining. Skip spent
// controls when another capture tests the same historical prefix.
function undecidedCut(cut) {
    let pending = cut
    while (pending && !pending.open) pending = pending.previous
    while (cut !== pending) {
        const previous = cut.previous
        cut.previous = pending
        cut = previous
    }
    return pending
}

// A selection may become provable before all of its controls settle.
class SelectionQuestions {
    read(prove, dataReaders) {
        const answer = prove()
        if (answer !== undefined) return answer
        const { promise, resolve } = Promise.withResolvers()
        const pending = this.pending ??= new Set()
        const decide = () => {
            const answer = prove()
            if (answer !== undefined) {
                pending.delete(decide)
                dataReaders?.delete(decide)
                resolve(answer)
            }
        }
        pending.add(decide)
        dataReaders?.add(decide)
        return promise
    }
    // A live observer can inspect several refinements before it is finished.
    // Its caller may keep the remover after the selection has finished.
    observeUntil(inspect, owner, dataReaders) {
        if (inspect()) return
        let pending = this.pending ??= new Set(), unregister
        const update = () => { if (inspect()) release() }
        function release() {
            pending?.delete(update)
            dataReaders?.delete(update)
            dataReaders = undefined
            pending = inspect = undefined
            unregister?.()
            unregister = undefined
        }
        pending.add(update)
        dataReaders?.add(update)
        if (owner) unregister = releaseOnClose(owner, release)
        return release
    }
    changed() { for (const decide of this.pending ?? []) decide() }
}

function watch(sequence, update) {
    if (sequence.minimum !== sequence.maximum) return (sequence.widths ?? sequence).watch(update)
}

function inRange(sequence, index) { return widthInRange(sequence.widths ?? sequence, index) }

function layoutPoint(node, index, back) {
    return index >= node.length ? hole : layoutAt(node, back ? node.length - 1 - index : index) ?? hole
}

function fixed(node) {
    return { node, operands: layoutOperands(node), dense: node.dense, minimum: node.length, maximum: node.length, length: node.length, ready: node,
        head: node, tail: node, point: (index, back) => layoutPoint(node, index, back) }
}

function captureSkippedRange(source, first, end, ctx) {
    if (source.node) return restrict(source.node, first, end)
    if (source.obstructions?.range) return source.obstructions.range(first, end)
    return continueGraphTransition(source.ready, ctx, node => restrict(node, first, end))
}

// Both branches obstruct every actual position, while the exact role, cause
// and hidden value can differ. A position outside the final width is healthy.
function blockedPositions(sequence, ctx) {
    if (sequence.node) return sequence
    const read = pointSelection({}, sequence.selectPoint, ctx).point
    sequence.obstructions = { end: (_first, limit) => limit }
    return pointSelection(sequence, (i, back) => continueGraphTransition(inRange(sequence, i), ctx,
        exists => exists ? knownObstruction(placementFromSelection(read(i, back), ctx)) : hole), ctx)
}

// A proved skip has a fixed width even when different selectors produce
// different positional causes. Materialize only the marker a point consumer
// requests. Whole consumers map the shared layout when selection finishes.
function markerSequence(source, first, end, ctx) {
    const length = end - first
    let final
    const ready = continueGraphTransition(captureSkippedRange(source, first, end, ctx), ctx, node => {
        source = undefined
        return final = missingOutputMarkers(node, ctx)
    })
    if (final) return fixed(final)
    return { length, minimum: length, maximum: length, head: empty, tail: empty, ready,
        point(index, back) {
            const local = back ? length - 1 - index : index
            if (final) return layoutAt(final, local)
            const placed = source.point(first + local, false)
            const cause = continueGraphTransition(placed, ctx, p => resolvePlacementTransition(p, ctx, structuralFailure))
            return missingOutputMarker(cause, ctx)
        },
        obstructions: {
            end: (_start, limit) => limit,
            range: (start, stop) => final ? restrict(final, start, stop) :
                continueGraphTransition(captureSkippedRange(source, first + start, first + stop, ctx), ctx, node => missingOutputMarkers(node, ctx))
        } }
}

// Compose coordinate changes once. Densifying a skipped slot preserves its
// visible cause, while reversing a run reverses its positional causes.
function forwardSkipRange(output, source, offset, reversed, ctx) {
    let facts = source.obstructions
    if (!facts) return
    if (facts.origin) {
        offset = facts.reversed ? facts.offset - offset : facts.offset + offset
        reversed = facts.reversed !== reversed
        facts = facts.origin
    }
    if (!offset && !reversed) { output.obstructions = facts; return }
    const mapped = output.obstructions = { origin: facts, offset, reversed }
    const startAt = (first, end) => reversed ? offset - end : offset + first
    const endAt = (first, end) => reversed ? offset - first : offset + end
    mapped.end = (first, end) => {
        if (!reversed) return facts.end(offset + first, offset + end) - offset
        const stop = offset - first
        if (facts.end(offset - end, stop) === stop) return end
        while (first < end) {
            const mid = first + Math.ceil((end - first) / 2)
            if (facts.end(offset - mid, stop) === stop) first = mid
            else end = mid - 1
        }
        return first
    }
    if (facts.range) mapped.range = (first, end) => {
        const node = facts.range(startAt(first, end), endAt(first, end))
        return reversed ? continueGraphTransition(node, ctx, reverseLayout) : node
    }
    if (facts.observe) mapped.observe = (first, end, work, inspect, fail) =>
        facts.observe(startAt(first, end), endAt(first, end), work, inspect, fail)
}

// Number of old slots before an output boundary after inserting at cut.
function beforeInsertion(bound, cut, width) { return Math.max(bound - width, Math.min(bound, cut)) }

function guaranteedOldWindow(first, end, cut, width) {
    return [beforeInsertion(first, cut.maximum, width), beforeInsertion(end, cut.minimum, width)]
}

function possibleOldBounds(low, high, cut, width) {
    return [beforeInsertion(low, cut.minimum, width), beforeInsertion(high, cut.maximum, width)]
}

// The coordinates distinguish an explicit hole from a gap between edits.
// Both cursor protection and occurrence order can restrict this same layout.
function captureEdits(owner, first, end, ctx) {
    const versions = ownPlacementVersionEntries(owner, ctx, first, end)
    if (!versions.length) return { first, keys: [], layout: empty }
    const keys = [], builder = new LayoutBuilder()
    let next = first
    for (const [key, version] of versions) {
        const index = Number(key)
        if (index > next) builder.append(span(index - next))
        builder.append(span(1, capturePlacementFromVersion(version)))
        keys.push(index)
        next = index + 1
    }
    return { first, keys, layout: builder.finish() }
}

// Borrowed prefix data stays in storage. Point writes in the open region
// replace numeric slots without changing disjoint occurrence identities.
function captureOrder(owner, ctx, capturedEdits) {
    const sequence = ArrayView.region(owner, ctx)?.sequence
    if (!sequence) return
    const start = requireMeta(owner, ctx).arrayRange?.start ?? 0
    const minimum = ArrayView.minimumLength(owner, ctx), maximum = ArrayView.maximumLength(owner, ctx)
    const source = takeSequence(dropSequence(sequence, start, false, ctx), ArrayView.retainedLength(owner, ctx, maximum), false, ctx)
    const prefix = ArrayView.prefixLength(owner, ctx)
    const { first: offset, keys, layout } = capturedEdits ?? captureEdits(owner, prefix, maximum, ctx)
    if (!keys.length && minimum === source.minimum && maximum === source.maximum) return source
    // A still-conditional index write can extend the Array independently of
    // the old end. Capture its bounded length questions before handoff.
    const growth = maximum > Math.max(minimum, source.maximum) ||
        keys.length && keys.at(-1) >= minimum
    const width = (n, first, end) => Math.max(0, Math.min(end, n) - first)
    let ownerWidth
    function extent(first, end) {
        ownerWidth ??= ArrayView.captureExtent(owner, ctx, maximum)
        return projectedCount(ownerWidth, -first, ctx, 0, end - first)
    }
    let output = fixed(empty), first = 0
    // Adjacent windows partition a single captured extent. Adding their
    // independently watched widths would duplicate every earlier refinement.
    const append = (part, at) => {
        output = concatSequence(output, part, ctx, { rightAt: at, extent: extent(0, at + part.maximum) })
    }
    function gap(end) {
        if (end <= first) return
        const part = edgeWindow(source, first, end, false, ctx)
        const lo = width(minimum, first, end), hi = width(maximum, first, end)
        const size = growth && lo !== hi ? extent(first, end) :
            lo > part.minimum ? projectedCount(sequenceExtent(part), 0, ctx, lo) : undefined
        append(size ? padSequence(part, size, ctx) : part, first)
    }
    for (let i = 0; i < keys.length;) {
        const index = keys[i++]
        gap(index)
        first = index + 1
        while (keys[i] === first) { i++; first++ }
        const low = width(minimum, index, first), high = width(maximum, index, first)
        const node = restrict(layout, index - offset, index - offset + high)
        append(low === high ? fixed(node) : growingRange(node, true, extent(index, first), ctx), index)
    }
    gap(maximum)
    owner = undefined
    return output
}

// Growth pads the captured extent with holes. The final width can be known
// before the boundary between original occurrences and padding is known.
function padSequence(source, extent, ctx) {
    if (extent === source.widths || source.minimum === source.maximum &&
        source.minimum === extent.minimum && source.maximum === extent.maximum) return source
    source = source.padded ?? source
    if (source.node) return concatSequence(source, extentHoles(projectedCount(extent, -source.maximum, ctx), ctx), ctx, { extent })
    const { length } = extent
    const used = sequenceExtent(source), padding = paddingRange(used, extent, ctx)
    const output = useExtent({ padded: source, padding, head: source.head,
        get tail() { return span(padding.minimum) },
        point(index, back) {
            const read = i => {
                if (i < 0 || i >= source.maximum) return hole
                const point = source.point(i, false)
                return i < source.minimum || !isPending(point, ctx) ? point :
                    ArrayView.selectPresentPoint(point, captureWidth(used, i), ctx)
            }
            if (!back) return read(index)
            if (index < padding.minimum) return hole
            if (extent.minimum === extent.maximum) return read(extent.minimum - index - 1)
            if (index >= padding.maximum) return continueGraphTransition(length, ctx, n => read(n - index - 1))
            // Either a proved trailing hole or an exact new end locates the
            // point. Neither question needs to retain the old placements.
            const member = captureWidth(sequenceExtent(padding.holes()), index)
            const position = decideInputs([length, member.read()], ctx, ([n, inPadding]) => {
                if (inPadding === true) return -1
                if (typeof n === "number") { member.release(); return n - index - 1 }
            })
            return continueGraphTransition(position, ctx, read)
        },
        split: () => [source, padding.holes()] }, extent)
    const size = valueSignal(length, ctx)
    deriveSequenceLayout(output, source, undefined, node => join(node, span(size.value - node.length)), ctx, size)
    if (!source.minimum) selectKnownLayout(output, output, valueSignal(inRange(source, 0), ctx),
        present => present ? undefined : extentHoles(extent, ctx), ctx)
    return output
}

// [first, end) is guaranteed padding in the enclosing Array's coordinates.
// Reading the bounds needs only numbers. Splitting off the holes needs a live width.
function paddingRange(used, extent, ctx) {
    let suffix
    const range = { extent,
        get earliest() { return used.minimum },
        get first() { return used.maximum },
        get end() { return extent.minimum },
        get minimum() { return Math.max(0, range.end - range.first) },
        get maximum() { return extent.maximum - range.earliest },
        holes() {
            if (suffix) return suffix
            const size = LinkedWidth.pending(range.minimum, range.maximum, ctx)
            if (size.minimum !== size.maximum) {
                const a = used.watch(update), b = extent.watch(update)
                function update(_lo, _hi, active) {
                    const low = range.minimum, high = range.maximum
                    if (low === high) { a?.(); b?.() }
                    size.narrow(low, high, active)
                }
            }
            return suffix = extentHoles(size, ctx)
        }
    }
    return range
}

// A sequence has two independent questions: its extent and a selected
// placement. Both ends can be used before the absolute coordinates are known.
function captureSequence(array, ctx, { limit = MAX_COUNT, keepExtent = false, omitStart = 0, omitEnd = 0, inspect } = {}) {
    // Borrowed storage and discarded inputs both keep their width without a
    // descriptor read. Only the consumer knows which source range it needs.
    const capture = (array, first, end) => {
        const from = Math.max(first, omitStart), to = Math.min(end, omitEnd)
        if (from >= to) return captureLayout(array, ctx, end, first, end, inspect)
        return join(join(captureLayout(array, ctx, end, first, from, inspect), span(to - from)),
            captureLayout(array, ctx, end, to, end, inspect))
    }
    const region = ArrayView.region(array, ctx)
    const minimum = ArrayView.minimumLength(array, ctx), maximum = ArrayView.maximumLength(array, ctx)
    const preserve = keepExtent && limit < maximum
    if (!limit && (!preserve || minimum === maximum)) return fixed(span(preserve ? minimum : 0))
    if (region?.placements && !ArrayView.hasPendingLength(array, ctx)) {
        const prefix = capture(array, 0, Math.min(limit, minimum))
        return fixed(preserve ? join(prefix, span(maximum - limit)) : prefix)
    }
    const order = captureOrder(array, ctx)
    if (order) {
        const prefix = ArrayView.prefixLength(array, ctx)
        let source = order
        if (prefix && (omitStart !== 0 || omitEnd < prefix)) {
            const node = capture(array, 0, Math.min(limit, prefix))
            source = limit <= prefix ? fixed(node) : replacePrefix(order, node, ctx)
        }
        const kept = limit < source.maximum ? finishRange(captureWindowSteps(source, 0, limit, false, ctx)) : source
        return preserve ? padToExtent(kept, limit, sequenceExtent(order), ctx) : kept
    }
    const low = Math.min(limit, minimum), high = Math.min(limit, maximum)
    const extent = preserve || low !== high ? ArrayView.captureExtent(array, ctx, preserve ? MAX_COUNT : limit) : undefined
    // An open structural producer supplied its order above. Otherwise all
    // candidate slots are already captured placements, including open entries.
    const node = capture(array, 0, high)
    const kept = low === high ? fixed(node) : growingRange(node, true, extent, ctx)
    return preserve ? padToExtent(kept, limit, extent, ctx) : kept
}

function padToExtent(prefix, limit, extent, ctx) {
    const tail = projectedCount(extent, -limit, ctx)
    return concatSequence(prefix, extentHoles(tail, ctx), ctx)
}

// Borrowing keeps the leftmost fixed contribution in backing storage. Only a
// consumer that needs its data rebuilds that spine, retaining each enclosing
// command's own overflow projection and its already-ordered right operand.
function replacePrefix(order, node, ctx) {
    const path = []
    let part = order
    while (part.capacityInput || part.parts && part.parts[0].minimum >= node.length) {
        path.push(part)
        part = part.capacityInput ?? part.parts[0]
    }
    let output = part.node ? fixed(join(node, restrict(part.node, node.length, part.node.length))) :
        concatSequence(fixed(node), dropSequence(part, node.length, false, ctx), ctx)
    while (path.length) {
        const parent = path.pop()
        output = parent.capacityInput ? capacitySequence(output, ctx, parent.capacityCause) :
            concatSequence(output, parent.parts[1], ctx, { extent: sequenceExtent(parent), rightAt: parent.rightAt })
    }
    return output
}

function useExtent(output, widths) {
    output.widths = widths
    Object.defineProperties(output, {
        length: { configurable: true, get: () => widths.length },
        minimum: { configurable: true, get: () => widths.minimum },
        maximum: { configurable: true, get: () => widths.maximum },
    })
    return output
}

function hasWindowInputs(source) { return Boolean(source.captureWindow || source.windowInputs) }

function concatSequence(left, right, ctx, options) {
    if (left.minimum === MAX_COUNT) return left
    left = completedEdges(left) ?? left
    right = completedEdges(right) ?? right
    if (left.node && right.node) return fixed(join(left.node, right.node))
    if (!left.maximum) return right
    if (!right.maximum) return left
    // An interval can expose join parts while owning the rule that narrows
    // its possible copy sources. Keep that boundary across reassociation.
    if (left.parts?.[1].node && right.node && !left.captureWindow) {
        const tail = left.parts[1].node
        // Regrouping (a + b) + c moves the split to the start of fixed b.
        if (left.rightAt !== undefined || options?.rightAt !== undefined)
            options = { ...options, rightAt: left.rightAt ?? options.rightAt - tail.length }
        return concatSequence(left.parts[0], fixed(join(tail, right.node)), ctx, options)
    }
    if (left.node && right.parts?.[0].node && !right.cappedEnd && !right.captureWindow)
        return concatSequence(fixed(join(left.node, right.parts[0].node)), right.parts[1], ctx, options)
    const minimum = sumWidths(left.minimum, right.minimum), maximum = sumWidths(left.maximum, right.maximum)
    const clips = right.maximum > MAX_COUNT - left.maximum
    const widths = options?.extent ?? (minimum === maximum ? fixedWidth(minimum) :
        sumExtent(sequenceExtent(left), sequenceExtent(right), ctx, options?.trackPrefix))
    const output = { parts: [left, right], operands: options?.operands ?? combineOperands(left.operands, right.operands), dense: left.dense && right.dense,
        head: left.node ? join(left.node, right.head) : left.head,
        tail: clips ? empty : right.node ? join(left.tail, right.node) : right.tail }
    if (hasWindowInputs(left) || hasWindowInputs(right)) output.windowInputs = true
    if (left.minimum !== left.maximum && options?.rightAt !== undefined) output.rightAt = options.rightAt
    deriveSequenceLayout(output, left, right, undefined, ctx)
    if (left.node && !clips && hasRearCandidates(right)) output.rearSource = right
    if (left.node && right.prefixData) output.prefixData = true
    pointSelection(output, (index, back) => sequencePoint(output, index, back, ctx), ctx)
    if (right.node) output.decisions = left.decisions
    else if (left.node) output.decisions = right.decisions
    if (right.node && !clips) output.trailing = left.trailing
    output.capturePoint = (index, back) => sequencePoint(output, index, back, ctx, true)
    if (clips) output.cappedEnd = cappedJoinEnd(sequenceExtent(left), sequenceExtent(right))
    return useExtent(output, widths)
}

// Equality can use either endpoint. Either the upper or lower bound can
// prove a route before exact width is known. Hold only numeric operands.
function cappedJoinEnd(left, right) {
    let endQuestion
    function endAtCap() {
        if (right.maximum <= MAX_COUNT - left.maximum) return false
        if (right.minimum >= MAX_COUNT - left.minimum) return true
    }
    return () => {
        const known = endAtCap()
        if (known !== undefined) return known
        if (!endQuestion) {
            endQuestion = Promise.withResolvers()
            const a = watch(left, update), b = watch(right, update)
            endQuestion.release = () => { a?.(); b?.() }
        }
        return endQuestion.promise
    }
    function update() {
        if (!endQuestion) return
        const end = endAtCap()
        if (end !== undefined) { endQuestion.release(); endQuestion.resolve(end); endQuestion = undefined }
    }
}

// Adjacent Array windows share a cut. The left one ends at or before
// rightAt and reaches it whenever the right window exists.
function joinBoundary(part, near, back) {
    if (!back && part.rightAt !== undefined) return part.rightAt
    if (near.minimum === near.maximum) return near.minimum
}

// A chain of concat commands can be deep even when its final Array has one
// element. Walk determined joins directly and resume at the undecided one.
function sequencePoint(part, index, back, ctx, capture, loss) {
    const root = part
    while (part.parts || part.capacityInput) {
        if (index >= part.maximum) return capture ? { placement: hole } : hole
        if (part.capacityInput) {
            if (capture && (back || index >= MAX_ARRAY_LENGTH)) break
            const input = part.capacityInput
            if (back ? input.maximum - 1 - index >= MAX_ARRAY_LENGTH : index >= MAX_ARRAY_LENGTH) {
                const virtual = !back || inRange(input, MAX_ARRAY_LENGTH + index)
                if (typeof virtual !== "boolean")
                    return continueGraphTransition(virtual, ctx, () => sequencePoint(part, index, back, ctx, false, loss))
                if (index >= input.minimum)
                    return continueGraphTransition(inRange(input, index), ctx, present =>
                        present ? sequencePoint(part, index, back, ctx, false, loss) : hole)
                // An inner loss is earlier. A permanent marker at the leaf
                // keeps its original cause even when several commands clip it.
                if (virtual) loss = part.capacityCause
            }
            part = input
            continue
        }
        if (back && part.cappedEnd) {
            if (capture) break
            const capped = part.cappedEnd()
            if (typeof capped !== "boolean") return continueGraphTransition(capped, ctx, () => sequencePoint(part, index, back, ctx, false, loss))
            if (capped) { index = MAX_COUNT - 1 - index; back = false }
        }
        const first = part.parts[back ? 1 : 0], next = part.parts[back ? 0 : 1]
        const boundary = joinBoundary(part, first, back)
        if (index < (boundary ?? first.minimum)) {
            part = first
        } else if (boundary !== undefined) {
            index -= boundary
            part = next
        } else {
            if (capture) break
            if (index >= first.maximum)
                return continueGraphTransition(first.length, ctx, n => pointWithCapacityLoss(next, index - n, back, loss, ctx))
            return continueGraphTransition(inRange(first, index), ctx, inside => inside ? pointWithCapacityLoss(first, index, back, loss, ctx) :
                continueGraphTransition(first.minimum === first.maximum ? first.minimum : first.length, ctx,
                    n => pointWithCapacityLoss(next, index - n, back, loss, ctx)))
        }
    }
    if (capture) {
        if (part === root) return
        if (part.node) {
            const placement = layoutPoint(part.node, index, back)
            return { placement, release: retainPlacement(placement, ctx) }
        }
        const child = !part.parts && !part.capacityInput && part.capturePoint?.(index, back)
        if (child) return child
        const release = retainOperands(part.operands, ctx)
        return { placement: part.point(index, back), release }
    }
    return pointWithCapacityLoss(part, index, back, loss, ctx)
}

function reversedSequence(source, ctx, dense = false) { return mappedSequence(source, true, dense, ctx) }
function denseSequence(source, ctx) { return mappedSequence(source, false, true, ctx) }

function densePointProjection(extent, index, ctx) {
    // A pending point retains numeric bounds, not the mapping's whole source.
    return placement => {
        if (placement.present !== false) return densePlacement(placement, ctx)
        // Densification fills holes inside the sequence, never beyond its end.
        return continueGraphTransition(widthInRange(extent, index), ctx,
            present => present ? densePlacement(placement, ctx) : placement)
    }
}

// Reversal and making holes present commute. Compose them once, stopping
// at each command that can discard data or change an occurrence's status.
function mappedSequence(source, reversed, dense, ctx) {
    if (source.dense) dense = false
    if (!reversed && !dense) return source
    if (reversed && !dense && source.mirror) return source.mirror
    if (source.mappedInput && !source.capacityInput) {
        reversed = reversed !== source.reversed
        dense ||= source.dense
        source = source.mappedInput
    }
    if (!reversed && !dense) return source
    const map = node => {
        if (reversed) node = reverseLayout(node)
        return dense ? denseLayout(node, ctx) : node
    }
    if (source.node) return fixed(map(source.node))
    if (source.uniform) return dense ? extentHoles(sequenceExtent(source), ctx, true) : source
    // An anchored split is stated in the original front coordinates. Project
    // it through the view so rear readers use that same cut after reversal.
    // A selected window can expose its predecessor's parts. Mirroring those
    // parts bypasses the selector that its readers actually keep active.
    const canMirror = p => p.parts && p.rightAt === undefined && !p.cappedEnd && !p.capacityInput && !p.captureWindow &&
        p.operands?.forward !== p.layoutSource
    if (reversed && canMirror(source)) {
        const todo = source.mirror ? [] : [source]
        while (todo.length) {
            const part = todo[todo.length - 1]
            const [left, right] = part.parts
            const pending = [left, right].find(p => canMirror(p) && !p.mirror)
            if (pending) { todo.push(pending); continue }
            const mirror = p => p.mirror ?? reversedSequence(p, ctx)
            // Reversing a whole join preserves its width and retained data.
            const result = part.mirror = concatSequence(mirror(right), mirror(left), ctx,
                { operands: part.operands, extent: sequenceExtent(part) })
            result.mirror = part
            todo.pop()
        }
        return dense ? denseSequence(source.mirror, ctx) : source.mirror
    }
    const output = { mappedInput: source, reversed, dense, awaitSelection: source.awaitSelection,
        pointBeforeSelection: source.pointBeforeSelection }
    if (hasWindowInputs(source)) output.windowInputs = true
    for (const side of ["head", "tail"]) {
        const original = reversed ? side === "head" ? "tail" : "head" : side
        let known = empty
        Object.defineProperty(output, side, {
            get() {
                const edge = source[original]
                if (edge.length > known.length) known = map(edge)
                return known
            },
            set(edge) { known = edge }
        })
    }
    if (!reversed && source.padding) output.padding = source.padding
    deriveSequenceLayout(output, source, undefined, map, ctx)
    if (!reversed && hasRearCandidates(source)) output.rearSource = source
    if (!reversed && source.prefixData) output.prefixData = true
    const extent = dense ? sequenceExtent(source) : undefined
    pointSelection(output, (index, back) => pointAt(source, index, back !== reversed,
        dense && densePointProjection(extent, index, ctx)), ctx)
    if (source.capturePoint) output.capturePoint = (index, back) => {
        const point = source.capturePoint?.(index, back !== reversed)
        return point && dense ? {
            placement: continueGraphTransition(point.placement, ctx, densePointProjection(extent, index, ctx)),
            release: point.release,
        } : point
    }
    if (!reversed || source.minimum === source.maximum)
        forwardSkipRange(output, source, reversed ? source.minimum : 0, reversed, ctx)
    if (source.parts || source.split) output.split = () => {
        const parts = splitSequence(source, ctx)
        return parts && [mappedSequence(parts[reversed ? 1 : 0], reversed, dense, ctx),
            mappedSequence(parts[reversed ? 0 : 1], reversed, dense, ctx)]
    }
    if (!source.capacityInput && "origins" in source) {
        let mapped
        Object.defineProperty(output, "origins", { get() {
            if (mapped) return mapped
            const { source: old, added, cut, backCut, context } = source.origins
            return mapped = { source: mappedSequence(old, reversed, dense, ctx), added: map(added),
                cut: reversed ? backCut : cut, backCut: reversed ? cut : backCut, context }
        } })
    }
    if ("current" in source) {
        let previous, mapped
        definePartition(output, function* (count, back = false) {
            const child = yield* currentPartition(source, count, back !== reversed)
            if (child !== previous) {
                previous = child
                mapped = child && mappedSequence(child, reversed, dense, ctx)
            }
            return mapped
        })
    }
    return useExtent(output, sequenceExtent(source))
}

function takeSequence(source, count, back, ctx) { return selectEdge(source, count, back, true, ctx) }
function dropSequence(source, count, back, ctx) { return selectEdge(source, count, back, false, ctx) }

// A pending splice can forward the same front drop through its predecessor.
// Unwind the selections on the existing edge worklist for long edit histories.
export class PrefixDrop {
    constructor(source, finish) {
        this.source = source
        this.finish = finish
    }
}

// Replacing excluded payloads with holes keeps every original coordinate,
// including the positions at which an earlier command applied capacity loss.
function maskStoredPrefix(source, end, ctx) {
    const skip = Math.min(end, source.head.length)
    if (skip <= 0) return
    const excluded = restrict(source.head, 0, skip)
    if (!excluded.stored && !excluded.shared) return
    return concatSequence(fixed(span(skip)), dropSequence(source, skip, false, ctx), ctx, { extent: sequenceExtent(source) })
}

const hasRearCandidates = source => source.rearSource || source.rearCandidates

// These mappings preserve the source's rear coordinate. Follow only the
// active data projection and rebuild it with its original widths. Neither
// the numeric cut nor a cropped consumer needs the old, wider data source.
function narrowRearCandidates(source, count, ctx) {
    let path, data
    // Reapplying the same or a wider mask cannot discard more candidates.
    while (source.rearWindow === undefined || count < source.rearWindow) {
        data = source.rearMasks?.get(count)
        if (data) break
        if (!source.rearSource) { data = source.rearCandidates?.(count); break }
        ;(path ??= []).push(source)
        source = source.rearSource
    }
    while (path?.length) {
        const parent = path.pop()
        if (parent.parts) {
            const [left, right] = parent.parts
            const prefix = maskStoredPrefix(left, left.maximum - Math.max(0, count - right.minimum), ctx)
            if (data || prefix) data = concatSequence(prefix ?? left, data ?? right, ctx, { extent: sequenceExtent(parent), rightAt: parent.rightAt })
        } else if (parent.rearCandidates) data = parent.rearCandidates(count, data)
        else if (data) {
            if (parent.capacityInput) data = capacitySequence(data, ctx, parent.capacityCause)
            else if (parent.mappedInput) data = mappedSequence(data, false, parent.dense, ctx)
            else data = dropSequence(data, parent.crop.count, false, ctx)
        }
    }
    return data
}

function selectEdge(source, count, back, take, ctx) {
    return finishRange(rangeSteps(source, count, back, take, ctx))
}

// An interval can request another interval's range while constructing its
// partition. Resume the requesting calculation once its child has finished.
export function finishRange(work) {
    let parents, answer
    for (;;) {
        const step = work.next(answer)
        if (step.done) {
            if (!parents?.length) return step.value
            work = parents.pop()
            answer = step.value
        } else {
            ;(parents ??= []).push(work)
            work = step.value
            answer = undefined
        }
    }
}

export function definePartition(sequence, steps) {
    sequence.partitionSteps = steps
    Object.defineProperty(sequence, "current", { get: () => finishRange(steps()) })
}

function* currentPartition(source, count, back) {
    if (source.partitionSteps) return yield source.partitionSteps(count, back)
    return source.current
}

// Follow the cut through established joins. Taking saves the nearer pieces,
// dropping saves the farther ones. Unwind those pieces in Array order.
export function* rangeSteps(source, count, back, take, ctx, uncapped) {
    if (take && back && count > source.tail.length && count < source.maximum)
        source = narrowRearCandidates(source, count, ctx) ?? source
    const decisions = !take && source.decisions
    const side = back ? 1 : 0
    let pieces, result
    function save(part, width, rightAt) { (pieces ??= []).push([part, width, rightAt]) }
    for (;;) {
        if (source.capacityInput && source.maximum <= MAX_ARRAY_LENGTH) { source = source.capacityInput; continue }
        if (!count) { result = take ? fixed(empty) : source; break }
        if (count >= source.maximum) { result = take ? source : fixed(empty); break }
        const available = source.layoutSource?.node
        if (available) {
            result = projectEdge(fixed(available), count, back, take, ctx)
            break
        }
        if (take) {
            if (!back && count <= MAX_ARRAY_LENGTH && source.capacityInput) { source = source.capacityInput; continue }
            const edge = back ? source.tail : source.head
            if (edge.length >= count) { result = fixed(layoutWindow(edge, 0, count, back)); break }
        }
        if (take && back && (source.capacityInput || source.capacitySuffix)) {
            // A suffix of a suffix has the same original rear coordinates.
            const suffix = source.capacitySuffix
            const kept = yield rangeSteps(suffix?.input ?? source.capacityInput, count, true, true, ctx)
            result = projectSuffixCapacity(kept, suffix?.size ?? sequenceExtent(source), suffix?.cause ?? source.capacityCause, ctx)
            break
        }
        const crop = source.crop
        if (take && back && source.parts && source.cappedEnd && source !== uncapped && source.maximum === MAX_COUNT) {
            // At the arithmetic limit the rear window has fixed front
            // coordinates. Retain the candidates for each outcome only.
            const atLimit = source.cappedEnd()
            if (atLimit !== false) {
                const clipped = yield windowSteps(source, MAX_COUNT - count, MAX_COUNT, false, ctx)
                if (atLimit === true) { result = clipped; break }
                const rear = yield rangeSteps(source, count, true, true, ctx, source)
                result = selectedSequence(combineOperands(rear.operands, clipped.operands),
                    projectedCount(sequenceExtent(source), 0, ctx, 0, count), valueSignal(atLimit, ctx),
                    capped => capped ? clipped : rear, ctx)
                break
            }
            uncapped = source
        }
        if (source.padded) {
            if (back && source.minimum !== source.maximum) {
                // The new end is still moving. An ordinary rear crop of the
                // two contributions follows the increasing hole suffix.
                const [old, gap] = splitSequence(source, ctx)
                const joined = concatSequence(old, gap, ctx, { extent: sequenceExtent(source) })
                result = projectEdge(joined, count, back, take, ctx, true)
                break
            }
            // Padding leaves front coordinates intact. A fixed end also
            // translates a rear crop to one front boundary.
            const prefix = back ? !take : take, at = back ? source.minimum - count : count
            const size = projectedCount(sequenceExtent(source), prefix ? 0 : -at, ctx, 0, prefix ? at : MAX_COUNT)
            result = padSequence(yield rangeSteps(source.padded, at, false, prefix, ctx), size, ctx)
            break
        }
        if (!take && !back && crop?.take && crop.back) {
            // Dropping from a rear take also shortens its candidate window.
            const limit = crop.count - count
            const data = narrowRearCandidates(crop.source, limit, ctx)
            if (data) {
                const kept = dropSequence(data, count, false, ctx)
                result = projectEdge(kept, limit, true, true, ctx, true)
                break
            }
        }
        if (crop && crop.back === back && crop.take === take) {
            // A tighter take already has the smaller bound. Consecutive drops add.
            if (!take) count = sumWidths(count, crop.count)
            source = crop.source
            continue
        }
        if (take && crop && !crop.take && crop.back === back) {
            // A take after a drop from the same edge is one bounded window.
            // The far end of the dropped view is irrelevant to that window.
            result = yield windowSteps(crop.source, crop.count, sumWidths(crop.count, count), back, ctx)
            break
        }
        const follow = source.restrictChoice || take && (!back || source.mappedInput && source.minimum === source.maximum)
        const current = follow && (yield* currentPartition(source, take ? count : undefined, back))
        if (current && (source.restrictChoice || (back ? current.minimum === source.maximum && current.maximum === current.minimum :
            count <= current.minimum))) {
            if (take && source.mappedInput) {
                // A fixed edge of the chosen child is also a fixed edge of
                // this view. A rear take needs the same known endpoint.
                const mapped = source
                const edge = back ? "tail" : "head"
                save(undefined, selected => {
                    if (selected.node && selected.node.length > mapped[edge].length) mapped[edge] = selected.node
                    return selected
                })
            }
            source = current
            continue
        }
        if (source.parts && (source === uncapped || !source.cappedEnd || source.maximum < MAX_COUNT || take && !back)) {
            const near = source.parts[side], far = source.parts[1 - side]
            const boundary = joinBoundary(source, near, back)
            if (count <= (boundary ?? near.minimum)) {
                if (!take) save(far, near.minimum !== near.maximum && far.minimum !== far.maximum ?
                    projectedCount(sequenceExtent(source), -count, ctx) : undefined,
                    back || source.rightAt === undefined ? source.rightAt : source.rightAt - count)
                source = near
                continue
            }
            if (boundary !== undefined) {
                if (take) save(near, undefined, back && source.rightAt !== undefined ?
                    Math.min(source.rightAt, count - boundary) : source.rightAt)
                count -= boundary
                source = far
                continue
            }
            if (!take && count >= near.maximum && !far.node && (layoutOperands(near.head) || layoutOperands(near.tail))) {
                // Omit stored placements from a wholly excluded side. Its
                // width still locates the boundary in the far operand.
                const gap = holesWithExtent(near, ctx), options = { extent: sequenceExtent(source), rightAt: source.rightAt }
                const masked = back ? concatSequence(far, gap, ctx, options) : concatSequence(gap, far, ctx, options)
                result = projectEdge(masked, count, back, false, ctx, true)
                break
            }
            if (!take && far.node) {
                const low = Math.min(far.maximum, Math.max(0, count - near.maximum))
                const high = Math.min(far.maximum, count - near.minimum)
                if (high < far.maximum) save(fixed(layoutWindow(far.node, high, far.maximum, back)))
                if (low < high) {
                    const fringe = layoutWindow(far.node, low, high, back)
                    // The two pieces share a cut. Their sum is one projection
                    // of the near width, including when both pieces are open.
                    const total = projectedCount(sequenceExtent(near), high - count, ctx)
                    save(growingRange(fringe, back, total, ctx), total)
                }
                source = near
                continue
            }
        }
        const excluded = source.minimum - count
        if (take && excluded > 0 && (source.parts || source.capacityInput)) {
            if (!back && source.parts && source.cappedEnd && source.maximum === MAX_COUNT) {
                // Either operand can supply this prefix. Splitting at the
                // front avoids making the arithmetic endpoint a prerequisite.
                const [left, right] = yield splitEdgeSteps(source.parts, count, false, true, ctx)
                result = concatSequence(left, right, ctx, { extent: projectedCount(sequenceExtent(source), 0, ctx, 0, count) })
                break
            }
            source = dropSequence(source, excluded, !back, ctx)
            continue
        }
        if (!take && (source.capacityInput || source.cappedEnd)) source = omitClippedEdge(source, count, back, ctx)
        if (!take && !back && source.prefixData && source.mappedInput && !source.capacityInput) {
            save(undefined, child => denseSequence(child, ctx))
            source = source.mappedInput
            continue
        }
        if (source.capacityInput && back && !take) {
            const cause = source.capacityCause
            save(undefined, child => capacitySequence(child, ctx, cause))
            source = source.capacityInput
            continue
        }
        result = projectEdge(source, count, back, take, ctx, true)
        if (result instanceof PrefixDrop) {
            save(undefined, result.finish)
            source = result.source
            continue
        }
        break
    }
    while (pieces?.length) {
        const [part, width, rightAt] = pieces.pop()
        if (!part) { result = width(result); continue }
        const options = (width || rightAt !== undefined) ? { extent: width, rightAt } : undefined
        result = take !== back ? concatSequence(part, result, ctx, options) : concatSequence(result, part, ctx, options)
    }
    if (decisions && !result.node && !result.decisions) result.decisions = decisions
    return result
}

// Truncation and capacity markers belong to the original command's coordinates.
// Preserve those widths while dropping data that cannot survive the crop.
// At the back, truncation can only remove more of the right operand's tail.
function omitClippedEdge(source, count, back, ctx) {
    const path = []
    let part = source, result, width, offset = 0
    for (;;) {
        if (count >= part.maximum) {
            result = holesWithExtent(part, ctx)
            break
        }
        const key = back ? "omittedBack" : "omittedFront"
        const cached = Object.hasOwn(part, key) && part[key]
        if (cached && count > cached.offset && count - cached.offset < cached.width.maximum) {
            width = cached.width
            offset = cached.offset
            result = cached.data ?? part
            break
        }
        if (part.capacityInput) {
            path.push({ parent: part })
            part = part.capacityInput
        } else if (part.mappedInput) {
            path.push({ parent: part })
            back = back !== part.reversed
            part = part.mappedInput
        } else if (part.parts) {
            const side = back ? 1 : 0
            const near = part.parts[side], far = part.parts[1 - side]
            if (count > near.maximum) {
                // All of near is excluded. Its width can still decide where
                // the original join reached the cap.
                const omitted = holesWithExtent(near, ctx)
                path.push({ parent: part, side: 1 - side, other: omitted })
                count -= near.maximum
                part = far
            } else {
                path.push({ parent: part, side, other: far })
                part = near
            }
        } else {
            result = part
            if (part.node) {
                const n = part.node.length
                result = fixed(back ? join(restrict(part.node, 0, n - count), span(count)) :
                    join(span(count), restrict(part.node, count, n)))
            } else if (part.projectChoice) {
                const data = dropSequence(part, count, back, ctx)
                const pad = extentHoles(projectedCount(sequenceExtent(part), 0, ctx, 0, count), ctx)
                result = back ? concatSequence(data, pad, ctx) : concatSequence(pad, data, ctx)
            } else width = part.widths
            break
        }
    }
    while (path.length) {
        const { parent, side, other } = path.pop()
        if (parent.capacityInput) {
            result = result === parent.capacityInput ? parent : capacitySequence(result, ctx, parent.capacityCause)
        } else if (parent.mappedInput) {
            result = result === parent.mappedInput ? parent : mappedSequence(result, parent.reversed, parent.dense, ctx)
            back = back !== parent.reversed
        } else {
            if (width && side !== Number(back)) {
                const near = parent.parts[1 - side]
                if (near.minimum === near.maximum) offset += near.minimum
                else width = undefined
            }
            if (result === parent.parts[side] && other === parent.parts[1 - side]) result = parent
            else result = concatSequence(side ? other : result, side ? result : other, ctx,
                { extent: sequenceExtent(parent), rightAt: parent.rightAt })
        }
        // Every cut strictly inside this indivisible input masks the same
        // fixed predecessors. Share the projection while the cut is inside
        // its live upper bound, even as later appends extend the join.
        if (width) parent[back ? "omittedBack" : "omittedFront"] = {
            width, offset, data: result === parent ? undefined : result
        }
    }
    return result
}

function holesWithExtent(part, ctx) {
    return extentHoles(sequenceExtent(part), ctx)
}

function extentHoles(size, ctx, dense = false) {
    const placement = dense ? densePlacement(hole, ctx) : hole
    const layout = n => span(n, placement)
    if (size.minimum === size.maximum) return fixed(layout(size.minimum))
    let known = layout(size.minimum)
    const result = { uniform: placement, dense,
        get head() { return known.length === size.minimum ? known : known = layout(size.minimum) },
        get tail() { return this.head },
        point: () => placement, ready: continueGraphTransition(size.length, ctx, layout) }
    return useExtent(result, size)
}

function sequenceExtent(source) { return source.widths ?? fixedWidth(source.length) }

// The selected slots are a subset of the source. Their numeric bounds can
// narrow before the choice, independently of any retained data.
function selectedExtent(input, select, source, ctx, deletion = () => MAX_COUNT) {
    if (!isPending(input, ctx)) return select(input, ctx)
    const size = LinkedWidth.pending(Math.max(0, source.minimum - deletion()), source.maximum, ctx)
    const release = size.inheritBounds(source, deletion)
    markPromiseHandled(continueGraphTransition(input, ctx, choice => {
        release?.()
        size.select(projectedCount(select(choice, ctx), 0, ctx, size.minimum, size.maximum))
    }), ctx)
    return size
}

// A cut across a fixed run exposes its slots progressively from one edge.
// Split the retained coordinates in halves so each completed portion can
// settle, including for a reader issued before the first slot was proved.
function growingRange(node, fromHead, extent, ctx) {
    const length = node.length
    const count = projectedCount(extent, 0, ctx, 0, length)
    const window = (first, end) => layoutWindow(node, first, end, !fromHead)
    const pick = n => window(0, n)
    if (count.minimum === count.maximum) return fixed(pick(count.minimum))
    const part = useExtent({}, count)
    let final
    Object.defineProperties(part, {
        current: { get: () => count.minimum === count.maximum ? final ??= fixed(pick(count.minimum)) : undefined },
        head: { get: () => fromHead ? pick(part.minimum) : empty },
        tail: { get: () => fromHead ? empty : pick(part.minimum) },
    })
    const choice = { get pending() { return count.minimum !== count.maximum },
        watch: wake => watchExactWidth(count, wake) }
    selectSequenceLayout(part, layoutOperands(node), choice, () => part.current, ctx)
    function point(index, back, capture) {
        if (index >= count.maximum) return capture ? { placement: hole } : hole
        if (back === fromHead) {
            if (capture) return
            return continueGraphTransition(part.current?.node ?? part.ready, ctx, selected => layoutPoint(selected, index, back))
        }
        const slot = layoutAt(node, fromHead ? index : length - 1 - index) ?? hole
        const placement = index < count.minimum ? slot : boundedPlacement(slot, count, index, ctx)
        return capture ? { placement, release: isPending(placement, ctx) ? retainPlacement(slot, ctx) : undefined } : placement
    }
    part.point = (index, back) => point(index, back, false)
    part.capturePoint = (index, back) => point(index, back, true)
    part.restrictChoice = (size, n, back, take) => {
        if (back !== fromHead) return growingRange(take ? pick(n) : window(n, length), fromHead, size, ctx)
    }
    part.split = () => {
        if (!part.minimum || length < 2) return
        const mid = Math.floor(length / 2)
        const near = growingRange(pick(mid), fromHead, count, ctx)
        const far = growingRange(window(mid, length), fromHead, projectedCount(count, -mid, ctx), ctx)
        return fromHead ? [near, far] : [far, near]
    }
    return part
}

// At a fixed coordinate a healthy hole stays absent on either side of the
// cut. A present or failed placement still needs the cut to include it.
function boundedPlacement(slot, count, index, ctx) {
    const present = resolvePlacementTransition(slot, ctx, placementPresent)
    if (present === false) return hole
    if (present === true) return continueGraphTransition(widthInRange(count, index), ctx, inside => inside ? slot : hole)
    const member = captureWidth(count, index)
    return decideInputs([member.read(), present], ctx, ([inside, hasPlacement]) => {
        if (hasPlacement === false) { member.release(); return hole }
        if (typeof inside === "boolean") return inside ? slot : hole
    })
}
// Both bounds are offsets from the same end of the captured predecessor.
function edgeWindow(source, first, end, back, ctx) {
    return finishRange(windowSteps(source, first, end, back, ctx))
}

// An independent consumer can outlive the full layout. Transfer just the
// predecessor ranges that can still supply this window.
export function* captureWindowSteps(source, first, end, back, ctx) {
    while (first < end && (first || end < source.maximum)) {
        if (!back && end <= MAX_ARRAY_LENGTH && source.capacityInput) { source = source.capacityInput; continue }
        if (source.captureWindow) {
            const captured = yield source.captureWindow(first, end, back)
            if (captured) return captured
            break
        }
        if (!source.windowInputs) break
        if (source.mappedInput && !source.capacityInput) {
            const selected = yield captureWindowSteps(source.mappedInput, first, end, back !== source.reversed, ctx)
            return mappedSequence(selected, source.reversed, source.dense, ctx)
        }
        if (!source.parts || back && source.cappedEnd && source.maximum === MAX_COUNT) break
        const near = source.parts[back ? 1 : 0], far = source.parts[back ? 0 : 1]
        const cut = joinBoundary(source, near, back)
        if (end <= (cut ?? near.minimum)) { source = near; continue }
        if (cut === undefined) {
            // Either side can contribute. Keep their possible data in its
            // original position until the boundary selects the final offsets.
            const left = yield candidateWindow(near, first, end, back, ctx)
            const right = yield candidateWindow(far, Math.max(0, first - near.maximum), end - near.minimum, back, ctx)
            if (left === near && right === far) break
            const masked = back ? concatSequence(right, left, ctx) : concatSequence(left, right, ctx)
            return yield windowSteps(masked, first, end, back, ctx)
        }
        if (first >= cut) { first -= cut; end -= cut; source = far; continue }
        const nearPart = yield captureWindowSteps(near, first, cut, back, ctx)
        const farPart = yield captureWindowSteps(far, 0, end - cut, back, ctx)
        const extent = projectedCount(sequenceExtent(source), -first, ctx, 0, end - first)
        return back ? concatSequence(farPart, nearPart, ctx, { extent }) :
            concatSequence(nearPart, farPart, ctx, { extent, rightAt: cut - first })
    }
    const selected = yield windowSteps(source, first, end, back, ctx)
    if (selected.node || selected.obstructions?.observe || !source.obstructions?.observe || back && source.minimum !== source.maximum)
        return selected
    const result = Object.create(selected)
    forwardSkipRange(result, source, back ? Math.max(0, source.minimum - end) : first, false, ctx)
    return result
}

function* candidateWindow(source, first, end, back, ctx) {
    if (!first && end >= source.maximum) return source
    const extent = projectedCount(sequenceExtent(source), 0, ctx, 0, end)
    if (first >= source.maximum) return extentHoles(extent, ctx)
    const data = yield captureWindowSteps(source, first, end, back, ctx)
    if (!first) return data
    const gap = extentHoles(projectedCount(sequenceExtent(source), 0, ctx, 0, first), ctx)
    return back ? concatSequence(data, gap, ctx, { extent }) : concatSequence(gap, data, ctx, { extent, rightAt: first })
}

export function* windowSteps(source, first, end, back, ctx) {
    if (first >= end) return fixed(empty)
    const kept = yield rangeSteps(source, end, back, true, ctx)
    const part = yield rangeSteps(kept, first, back, false, ctx)
    const { head, tail, minimum, maximum } = part
    if (part.node || part.layoutSource?.checksEdges || !head.length && !tail.length) return part
    if (minimum === maximum) return joinedEdges(head, tail, minimum) ?? part
    const covered = sumWidths(head.length, tail.length)
    if (covered < minimum) return part
    const decision = coveredWidth(sequenceExtent(part), covered, ctx)
    // The same sequence can have a previous publication listening to its
    // original layout. This window inherits its point and range projections.
    const output = Object.create(part)
    selectKnownLayout(output, part, decision, n => n === undefined ? undefined : joinedEdges(head, tail, n), ctx)
    output.layoutSource.checksEdges = true
    return output
}

function joinedEdges(head, tail, n) {
    if (head.length < n - tail.length) return
    if (head.length >= n) return fixed(restrict(head, 0, n))
    return fixed(join(head, restrict(tail, tail.length - (n - head.length), tail.length)))
}

function completedEdges(sequence) {
    if (sequence.node) return sequence
    const n = sequence.minimum
    if (n === sequence.maximum) return joinedEdges(sequence.head, sequence.tail, n)
}

// The count can outlive the data owner of either edge.
function coveredWidth(size, covered, ctx) {
    return valueSignal(continueGraphTransition(widthInRange(size, covered), ctx, above => above ? undefined : size.length), ctx)
}

function layoutWindow(node, first, end, back) {
    const lo = Math.min(first, node.length), hi = Math.min(end, node.length)
    return back ? restrict(node, node.length - hi, node.length - lo) : restrict(node, lo, hi)
}

// Read the established pieces of a front-coordinate window without requesting
// selection or subscribing to its remainder. Both visible edges survive an
// undecided interior. Shared full contributions are read once per capture.
export function readySequenceWindow(source, first, end, visible, unknown, ctx, full) {
    return finishRange(read(source, first, end))

    function* read(part, from, to) {
        const n = part.maximum
        to = Math.min(to, n)
        if (from >= to) return empty
        const whole = !from && to === n
        if (whole && full.has(part)) return full.get(part)
        const fixed = part.node ?? part.layoutSource?.node
        let result
        if (fixed) result = visible(layoutWindow(fixed, from, to, false))
        else {
            const head = part.head, prefix = Math.min(to, Math.max(from, head.length))
            const tail = part.minimum === n && prefix < to ? part.tail : empty
            const tailStart = n - tail.length, suffix = Math.max(prefix, Math.min(to, tailStart))
            result = visible(layoutWindow(head, from, prefix, false))
            if (prefix < suffix) result = join(result, yield middle(part, prefix, suffix))
            if (suffix < to) result = join(result, visible(restrict(tail, suffix - tailStart, to - tailStart)))
        }
        if (whole) full.set(part, result)
        return result
    }

    function* middle(part, from, to) {
        if (part.capacityInput && to <= MAX_ARRAY_LENGTH) return yield read(part.capacityInput, from, to)
        if (part.parts) {
            const [left, right] = part.parts, cut = joinBoundary(part, left, false)
            const boundary = cut ?? left.minimum
            const prefix = from < boundary ? yield read(left, from, Math.min(to, boundary)) : empty
            if (to <= boundary) return prefix
            const low = Math.max(from, boundary)
            return join(prefix, cut === undefined ? unknown(to - low) : yield read(right, low - cut, to - cut))
        }
        const current = part.current
        if (current && current !== part) return yield read(current, from, to)
        const input = part.mappedInput
        if (input && !part.capacityInput && (!part.reversed || input.minimum === input.maximum)) {
            const node = part.reversed ? reverseLayout(yield read(input, input.maximum - to, input.maximum - from)) :
                yield read(input, from, to)
            return part.dense && !input.dense ? denseLayout(node, ctx) : node
        }
        const crop = part.crop
        if (crop && (!crop.back || !crop.take || crop.source.minimum === crop.source.maximum)) {
            let shift = 0
            if (crop.back && crop.take) shift = Math.max(0, crop.source.maximum - crop.count)
            else if (!crop.back && !crop.take) shift = crop.count
            return yield read(crop.source, sumWidths(from, shift), sumWidths(to, shift))
        }
        const node = part.layoutSource && readSequenceLayout(part.layoutSource, true)
        return node ? visible(layoutWindow(node, from, to, false)) : unknown(to - from)
    }
}

// Project a single end of an indivisible sequence. Layout, point reads,
// and obstruction ranges consume the same anchored displacement and extent.
function projectEdge(source, count, back, take, ctx, fold = false) {
    const offset = take ? 0 : count, limit = take ? count : MAX_COUNT
    const project = node => layoutWindow(node, offset, limit, back)
    const near = back ? source.tail : source.head, far = back ? source.head : source.tail
    if (source.node || take && near.length >= count) return fixed(project(source.node ?? near))
    const transform = take ? takeSequence : dropSequence
    if (source.mappedInput && !source.capacityInput)
        return mappedSequence(transform(source.mappedInput, count, back !== source.reversed, ctx), source.reversed, source.dense, ctx)
    const extent = projectedCount(sequenceExtent(source), -offset, ctx, 0, limit)
    if (!extent.maximum) return fixed(empty)
    const selected = source.restrictChoice?.(extent, count, back, take)
    if (!fold && selected instanceof PrefixDrop) return selected.finish(dropSequence(selected.source, count, false, ctx))
    if (selected) return selected
    const edge = layoutWindow(near, offset, sumWidths(offset, extent.minimum), back)
    const other = take ? empty : layoutWindow(far, 0, extent.minimum, !back)
    let output
    if (source.parts && (!back || !source.cappedEnd || source.maximum < MAX_COUNT)) {
        // A front drop consumes the already capped join. Splitting its raw
        // operands could bring a discarded suffix back into the result.
        const parts = take ? source.parts : splitSequence(source, ctx)
        const first = parts[back ? 1 : 0], last = parts[back ? 0 : 1]
        // A take only needs to know whether the first part fills its budget.
        // A drop needs the actual remainder. Forwarding at a capped lower
        // bound repeatedly moves that remainder through unfinished history.
        const choice = valueSignal(take ? projectedCount(sequenceExtent(first), 0, ctx, 0, count).length : first.length, ctx)
        const select = n => {
            if (!take) {
                if (n < count) return dropSequence(last, count - n, back, ctx)
                const rest = dropSequence(first, count, back, ctx)
                return back ? concatSequence(last, rest, ctx, { extent }) : concatSequence(rest, last, ctx, { extent })
            }
            if (n === count) return takeSequence(first, count, back, ctx)
            const rest = takeSequence(last, count - n, back, ctx)
            return back ? concatSequence(rest, first, ctx) : concatSequence(first, rest, ctx)
        }
        if (!choice.pending) return select(choice.value)
        output = selectedSequence(source.operands, extent, choice, select, ctx)
    } else {
        output = {}
        deriveSequenceLayout(output, source, undefined, project, ctx)
    }
    output.head = back ? other : edge
    output.tail = back ? edge : other
    // A partition can describe its own prefix through this primitive. Fold
    // ordinary crops only: returning through that prefix would split it forever.
    if (fold) {
        output.crop = { source, count, back, take }
        if (!take && !back && source.prefixData) output.prefixData = true
        if (!take && !back && hasRearCandidates(source)) output.rearSource = source
        if (source.parts || source.split)
            output.split = () => splitEdge(take && !back && source.parts || splitSequence(source, ctx), count, back, take, ctx)
    }
    projectEdgePoints(output, source, extent, count, back, take, ctx)
    return useExtent(output, extent)
}

function projectEdgePoints(output, source, extent, count, back, take, ctx) {
    const offset = take ? 0 : count
    pointSelection(output, (index, fromEnd) => {
        if (index >= extent.maximum) return hole
        if (fromEnd === back) return pointAt(source, index + offset, back)
        if (take) return continueGraphTransition(extent.minimum === count ? count : extent.length, ctx,
            n => index < n ? pointAt(source, n - 1 - index, back) : hole)
        return continueGraphTransition(inRange(output, index), ctx, member =>
            member ? pointAt(source, index, fromEnd) : hole)
    }, ctx)
    if (!take || !back || source.minimum === source.maximum)
        forwardSkipRange(output, source, back ? take ? Math.max(0, source.minimum - count) : 0 : offset, false, ctx)
}

// A plain join stores its operands. Other mappings expose two disjoint,
// ordered contributions on demand. Their widths can depend on the same cut.
function splitSequence(source, ctx) {
    // A cut from the back consumes the retained K positions, even if the
    // original join would have placed additional occurrences beyond K.
    if (source.parts && !source.cappedEnd) return source.parts
    // A successful split represents this entire captured sequence, including
    // its pending remainder. Readers share the derived views and subscriptions.
    return source.partition ??= source.cappedEnd && source.parts ? splitEdge(source.parts, MAX_COUNT, false, true, ctx) :
        source.split?.()
}

function splitEdge(parts, count, back, take, ctx) {
    return finishRange(splitEdgeSteps(parts, count, back, take, ctx))
}

function* splitEdgeSteps(parts, count, back, take, ctx) {
    if (!parts) return
    const [near, far] = back ? [parts[1], parts[0]] : parts
    const pair = (a, b) => back ? [b, a] : [a, b]
    const project = take ? takeSequence : dropSequence
    if (count <= near.minimum) return pair(yield rangeSteps(near, count, back, take, ctx), take ? fixed(empty) : far)
    const spill = count - near.minimum
    if (near.minimum === near.maximum) return pair(take ? near : fixed(empty), yield rangeSteps(far, spill, back, take, ctx))
    const kept = yield rangeSteps(near, count, back, take, ctx), room = Math.max(0, count - near.maximum)
    if (far.maximum <= room) return pair(kept, take ? far : fixed(empty))
    const high = Math.min(spill, far.maximum)
    const common = yield rangeSteps(far, take ? room : high, back, take, ctx)
    const fringe = yield windowSteps(far, room, high, back, ctx)
    // The crossing stays within the far operand. Rejoining it to near and
    // cropping again would recreate the same undecided split during traversal.
    const used = projectedCount(sequenceExtent(near), 0, ctx, count - high, count - room)
    const rest = pendingSequence(used.length, n => project(fringe, count - n - room, back, ctx),
        ctx, 0, high - room, { operands: new SelectedOperands(fringe.operands) })
    return pair(kept, take === back ? concatSequence(rest, common, ctx) : concatSequence(common, rest, ctx))
}

function publishLayout(node, ctx) { return publishSequence(fixed(node), ctx) }

// Physical slots and injective selections of them can share every retained
// payload between copies. Duplication and structural selections continue to
// use the general counted layout. No payload gates publication of a sibling.
function publishFixedCopy(node, ctx) {
    if (!node.fixedPresence) return publishLayout(node, ctx)
    const delivery = fixedPayloads(node, ctx)
    if (!delivery?.remaining) return closedLayout(resolvedFixedLayout(node), ctx, true)
    const { region, output } = ArrayRegion.open(fixed(node), empty, ctx)
    region.fixedCoordinates = true
    region.attachFixed(node, true)
    return output
}

// A captured layout can outlive its owner. Protect each distinct producer
// or managed child once, even when a run repeats it at many positions.
function retainLayout(node, ctx) {
    return retainOperands(layoutOperands(node), ctx) ?? noRelease
}

const noRelease = () => {}

// Keep the width and forward result even when the backing has no remaining
// destination. An outstanding point or range read owns its publication.
class SequencePublication {
    constructor(region, prefixLength, compact) {
        this.region = region
        this.prefixLength = prefixLength
        this.compact = compact
    }
    finishForward = () => {
        this.forwardReady = true
        if (this.region) return this.attach(this.region)
    }
    finish = node => {
        const prefix = this.prefixLength
        this.node = prefix ? join(span(prefix), restrict(node, prefix, node.length)) : node
        if (this.region) return this.attach(this.region)
    }
    attach(region) {
        // Reactivation can select a ready child synchronously while the
        // original aggregate notification is still queued.
        if (!this.region && !this.forwardReady && region.sequence.layoutSource) {
            const available = readSequenceLayout(region.sequence.layoutSource, true)
            if (available) { this.region = region; return this.finish(available) }
        }
        if (this.forwardReady) {
            this.forwardReady = false
            this.region = region
            return this.finish(readSequenceLayout(region.sequence.layoutSource))
        }
        if (!this.node) {
            this.region = region
            return
        }
        const node = this.node
        this.node = this.region = region.publication = undefined
        return this.compact ? region.publish(node) : region.finishLayout(node)
    }
}

function publishSequence(sequence, ctx, releaseInputs, borrowed) {
    let compact
    if (!sequence.minimum && sequence.maximum && !sequence.layoutSource?.checksEmpty) {
        selectKnownLayout(sequence, sequence, valueSignal(inRange(sequence, 0), ctx), present => present ? undefined : fixed(empty), ctx)
        sequence.layoutSource.checksEmpty = true
    }
    if (sequence.node && !borrowed) {
        compact = compactLayout(sequence.node, ctx)
        if (!isPending(compact, ctx)) {
            try { return closedLayout(compact, ctx) } finally { releaseInputs?.() }
        }
    }
    let releaseLayout
    try {
        // A repeated unfinished producer stays in the open region. Point
        // selection can already read it without publishing it at every key.
        const sharedHead = !compact && sequence.head.stored && individualFixedSlots(sequence.head, ctx)
        const head = compact ? empty : sharedHead ? sequence.head : compactLayout(sequence.head, ctx, true)
        const prefix = borrowed ? join(span(borrowed.range.length),
            restrict(head, Math.min(head.length, borrowed.range.length), head.length)) : head
        let operands = combineOperands(sequence.operands, layoutOperands(sequence.tail))
        if (borrowed || head.length < sequence.head.length) operands = combineOperands(operands, layoutOperands(sequence.head))
        const { region, output } = ArrayRegion.open(sequence, prefix, ctx, borrowed, sharedHead)
        releaseLayout = retainPublishedOperands(sequence, operands, ctx, region.producers.backing)
        if (releaseLayout) {
            region.preservation = { operands, release: releaseLayout }
            region.updatePreservationReaders()
        }
        const receipt = region.publication = new SequencePublication(region, region.start, Boolean(compact))
        if (compact) region.placements = sequence.node
        // This destination already retained its selections and can retire.
        // Independent readers use sequence.ready, which requests each choice
        // through its own completion even if the last destination retires.
        const publication = !compact && sequence.layoutSource ?
            continueGraphTransition(sequence.layoutSource.signal?.pending, ctx, receipt.finishForward) :
            continueGraphTransition(compact ?? sequence.ready, ctx, receipt.finish)
        if (region.pending) region.settlement = publication
        markPromiseHandled(releaseInputs ? continueGraphTransition(publication, ctx, releaseInputs) : publication, ctx)
        return output
    } catch (failure) { releaseLayout?.(); releaseInputs?.(); throw failure }
}

// A width observer can outlive every holder. Only a data consumer follows
// the choice into its operands to find the selected layout or point.
function selectedSequence(operands, extent, choice, select, ctx, blocked = false, awaitSelection) {
    if (!choice.pending) return select(choice.value)
    const output = { head: empty, tail: empty,
        awaitSelection: awaitSelection ?? (choice.watch ??= selectionReceipt(choice.pending, ctx)),
        get current() { return current() } }
    const current = selectSequenceLayout(output, operands, choice, select, ctx)
    // A cropped consumer depends on the chosen child's cropped layout. Its
    // excluded suffix need never settle, even if selection follows issuance.
    let takes, drops
    output.restrictChoice = (extent, count, back, take) => {
        if (!choice.pending) return selectEdge(current(), count, back, take, ctx)
        // Readers of the same live crop share its coordinate questions across
        // successor captures. The last reader releases its cache entry.
        const cache = take ? takes ??= new Map() : drops ??= new Map()
        const key = back ? -count : count
        const existing = cache.get(key)
        if (existing) return existing
        let next = output.projectChoice?.(extent, count, back, take)
        if (!next) {
            next = selectedSequence(output.operands, extent, choice, () => {
                next.crop = undefined
                return selectEdge(current(), count, back, take, ctx)
            }, ctx, blocked, awaitSelection)
            next.crop = { source: output, count, back, take }
            if (output.selectPoint !== selectedPoint) {
                projectEdgePoints(next, output, extent, count, back, take, ctx)
                next.pointBeforeSelection = output.pointBeforeSelection
                if (output.parts || output.split)
                    next.split = () => splitEdge(splitSequence(output, ctx), count, back, take, ctx)
            }
            if (!take && extent.minimum !== extent.maximum && output.operands.full)
                deferCoveredCrop(next, output.operands.full, extent, () => { next.crop = undefined; return fixed(empty) }, ctx)
        }
        if (next instanceof PrefixDrop) {
            const finish = next.finish
            next.finish = data => shareSelection(finish(data), cache, key)
            return next
        }
        return shareSelection(next, cache, key)
    }
    function selectedPoint(index, back) {
        const child = current()
        return child ? pointAt(child, index, back) : continueGraphTransition(choice.pending, ctx, () => pointAt(current(), index, back))
    }
    pointSelection(output, selectedPoint, ctx)
    useExtent(output, extent)
    return blocked ? blockedPositions(output, ctx) : output
}

function pendingSequence(input, select, ctx, minimum = 0, maximum = MAX_COUNT, options) {
    if (!isPending(input, ctx)) return select(input)
    const operands = options?.operands ?? new SelectedOperands()
    let chosen, openForRead = options?.openForRead, graphMember = options?.graphMember
    const part = continueGraphTransition(input, ctx, value => {
        if (!chosen) choose(select(value))
        select = openForRead = undefined
        return chosen
    })
    function current() {
        if (openForRead) {
            choose(openForRead())
            select = openForRead = undefined
        }
        return chosen
    }
    function choose(child) {
        chosen = child
        graphMember = undefined
        operands.select(child.operands, ctx)
    }
    const extent = LinkedWidth.pending(minimum, maximum, ctx)
    if (minimum !== maximum) markPromiseHandled(continueGraphTransition(part, ctx, child =>
        extent.select(projectedCount(sequenceExtent(child), 0, ctx, minimum, maximum))), ctx)
    const output = { operands, head: empty, tail: empty,
        ready: continueGraphTransition(part, ctx, child => child.ready),
        widthFailure: options?.canFailWidth === false ? undefined : continueGraphTransition(part, ctx, child => child.widthFailure) }
    pointSelection(output, (index, back) => {
        const child = current()
        return child ? pointAt(child, index, back) : continueGraphTransition(part, ctx, child => pointAt(child, index, back))
    }, ctx)
    // Copying bounds or projecting capacity does not inspect the interior.
    Object.defineProperty(output, "current", { get: current })
    if (graphMember) Object.defineProperty(output, "graphMember", { get: () => graphMember })
    output.awaitSelection = selectionReceipt(part, ctx)
    output.restrictChoice = (size, count, back, take) => {
        const child = current()
        return child ? selectEdge(child, count, back, take, ctx) :
            selectedSequence(operands, size, valueSignal(part, ctx),
                child => selectEdge(child, count, back, take, ctx), ctx)
    }
    return useExtent(output, extent)
}

function obstructedSequence(source, cause, ctx) {
    const placement = missingOutputMarker(cause, ctx)
    if (source.minimum === source.maximum) return fixed(span(source.minimum, placement))
    const output = { head: span(source.minimum, placement), tail: span(source.minimum, placement),
        ready: continueGraphTransition(source.length, ctx, n => span(n, placement)),
        point: index => continueGraphTransition(inRange(source, index), ctx, present => present ? placement : hole) }
    return useExtent(output, source)
}

function valueSignal(input, ctx) {
    const signal = {}
    signal.pending = continueGraphTransition(input, ctx, value => { signal.value = value; signal.pending = undefined })
    return signal
}

function afterFailedWidth(sequence, failure, ctx, blocked = false) {
    if (!failure) return sequence
    const pending = isPending(failure, ctx)
    let output
    if (pending) {
        const decision = valueSignal(failure, ctx)
        let selected
        const current = () => !decision.pending && (selected ??= afterFailedWidth(sequence, decision.value, ctx))
        output = { length: sequence.length, head: empty, tail: empty, status: failure,
            awaitSelection: selectionReceipt(decision.pending, ctx), get current() { return current() } }
        pointSelection(output, (index, back) => continueGraphTransition(decision.pending, ctx,
            () => pointAt(current(), index, back)), ctx)
        deriveSequenceLayout(output, sequence, undefined, node => decision.value ? flagPositions(node, decision.value, ctx) : node, ctx, decision)
    } else {
        const flag = node => flagPositions(node, failure, ctx)
        if (sequence.node) return fixed(flag(sequence.node))
        let selected
        output = { head: flag(sequence.head), tail: flag(sequence.tail),
            get current() {
                if (!this.layoutSource.signal?.pending) return selected ??= fixed(readSequenceLayout(this.layoutSource))
            } }
        deriveSequenceLayout(output, sequence, undefined, flag, ctx)
        pointSelection(output, (index, back) => continueGraphTransition(inRange(sequence, index), ctx,
            present => present ? pointAt(sequence, index, back, p => flag(span(1, p)).placement) : hole), ctx)
    }
    // Flagging preserves coordinates. Select only the requested range even
    // if the prefix outcome or an unrelated part of the source is pending.
    output.restrictChoice = (_extent, count, back, take) =>
        afterFailedWidth(selectEdge(sequence, count, back, take, ctx), failure, ctx, blocked)
    if (hasWindowInputs(sequence)) output.captureWindow = function* (first, end, back) {
        const selected = yield captureWindowSteps(sequence, first, end, back, ctx)
        return afterFailedWidth(selected, failure, ctx, blocked)
    }
    useExtent(output, sequenceExtent(sequence))
    return blocked || !pending ? blockedPositions(output, ctx) : output
}

function combineWidthFailures(left, right, ctx) {
    if (!left || !right || left === right) return left ?? right
    const selected = collectInputs([left, right], ctx, ([a, b]) =>
        a && b ? PendingFailure.combine([a, b], ctx) : a ?? b)
    if (isPending(selected, ctx) && (isKnownFailure(left) || isKnownFailure(right)))
        return new PendingFailure(continueGraphTransition(selected, ctx, PendingFailure.cause), ctx)
    return selected
}

function appendContribution(output, part, sequential, ctx) {
    const joined = concatSequence(output, sequential ? afterFailedWidth(part, output.widthFailure, ctx) : part, ctx)
    if (joined === output && !part.widthFailure || joined === part && !output.widthFailure) return joined
    const failure = combineWidthFailures(output.widthFailure, part.widthFailure, ctx)
    if (!failure || failure === joined.widthFailure) return joined
    // Saturation can select a predecessor's layout without discharging the
    // other branch's required discovery. Preserve the predecessor's snapshot.
    const result = joined === output || joined === part ? Object.create(joined) : joined
    result.widthFailure = failure
    return result
}

// Concat flags later operands only for a failed argument root of this call.
// Previously published Arrays contribute their actual slots and flags.
function joinContributions(inputs, asSequence, sequential, ctx, operands) {
    const parts = inputs.map((input, i) => pendingSequence(input, asSequence, ctx, 0, MAX_COUNT, operands && { operands: operands[i] }))
    const failures = sequential && inputs.length > 1 && inputs.map(input =>
        continueGraphTransition(input, ctx, value => isPoisonError(value) ? value : undefined))
    for (let width = 1; width < parts.length; width *= 2) {
        for (let i = 0; i + width < parts.length; i += 2 * width) {
            let right = parts[i + width]
            if (failures) {
                right = afterFailedWidth(right, failures[i], ctx)
                if (i + width * 2 < parts.length) failures[i] = combineWidthFailures(failures[i], failures[i + width], ctx)
            }
            parts[i] = concatSequence(parts[i], right, ctx)
            parts[i + width] = undefined
        }
    }
    return parts[0] ?? fixed(empty)
}

function hasUnmarkedRange(sequence, ctx, first = 0) {
    // An empty suffix cannot lose a slot. Decide its existence from the
    // shared width before walking any predecessor for marker provenance.
    return continueGraphTransition(inRange(sequence, first), ctx, present => present &&
        continueGraphTransition((first ? dropSequence(sequence, first, false, ctx) : sequence).ready, ctx,
            node => hasUnmarkedPlacement(node, ctx)))
}

function displacedRange(source, width, ctx) {
    return takeSequence(dropSequence(source, MAX_ARRAY_LENGTH - width, false, ctx), width, false, ctx)
}

// The last (size - native capacity) positions may have lost their value.
// A permanent marker keeps its original cause on either side of that cut.
function projectSuffixCapacity(input, size, cause, ctx) {
    if (size.maximum <= MAX_ARRAY_LENGTH) return input
    const extent = sequenceExtent(input), raw = captureSequenceLayout(input, ctx)
    // Discovery can request this choice without holding the projected layout.
    // Drive its input only for the lifetime of that reader, including a crop.
    const output = selectedSequence(input.operands, extent, raw.signal ?? {},
        () => projectKnownSuffix(readSequenceLayout(raw), size, cause, ctx), ctx, false,
        wake => raw.signal?.pending && observeSequenceLayout(input, ctx, wake))
    if (output.node) return output
    output.capacitySuffix = { input, size, cause }
    return pointSelection(output, (index, back) => {
        if (index >= extent.maximum) return hole
        const fromRear = rear => pointAt(input, rear, true, placement => capacityAtRear(placement, size, rear, cause, ctx))
        return back ? fromRear(index) : continueGraphTransition(extent.length, ctx,
            length => index < length ? fromRear(length - 1 - index) : hole)
    }, ctx)
}

function projectKnownSuffix(node, size, cause, ctx) {
    const width = node.length
    if (node.errors === width || size.maximum <= MAX_ARRAY_LENGTH) return fixed(node)
    const markers = matchingLength(node, 0, width, part => part.errors, true)
    const lost = projectedCount(size, -MAX_ARRAY_LENGTH, ctx, markers, width)
    const selected = selectedSequence(layoutOperands(node), fixedWidth(width), valueSignal(lost.length, ctx),
        count => fixed(projectCapacityTail(node, width - count, cause, ctx)), ctx)
    if (selected.node) return selected
    selected.head = restrict(node, 0, width - lost.maximum)
    selected.tail = projectCapacityTail(restrict(node, width - lost.minimum, width), 0, cause, ctx)
    // Capacity can change the cause of an existing Error, but both outcomes
    // still prove its presence. Additional loss follows one width threshold.
    selected.obstructions = {
        end(first, end) {
            const cut = width - lost.minimum
            if (first >= cut) return end
            const next = first + matchingLength(node, first, Math.min(end, cut), part => part.skipped)
            return next === cut ? end : next
        },
        observe(first, end, work, _inspect, fail) {
            if (restrict(node, first, end).poison || lost.minimum > width - end) fail()
            else if (lost.maximum > width - end)
                return watchWidthIndex(lost, width - end, present => { if (present && work.open) fail() })
        }
    }
    return selected
}

function capacityAtRear(placement, size, index, cause, ctx) {
    if (isStructuralMarker(placement)) return placement
    return continueGraphTransition(widthInRange(size, sumWidths(MAX_ARRAY_LENGTH, index)), ctx,
        lost => lost ? capacityPlacement(placement, cause, ctx) : placement)
}

function capacitySequence(input, ctx, cause) {
    if (input.capacityInput || input.maximum <= MAX_ARRAY_LENGTH) return input
    cause ??= capacityCause(ctx)
    const project = node => projectCapacity(node, ctx, false, cause).node
    if (input.node) return fixed(project(input.node))
    const output = { dense: input.dense, widthFailure: input.widthFailure,
        capacityInput: input, capacityCause: cause, head: project(input.head), tail: empty,
        obstructions: {
            end: (first, limit) => first >= MAX_ARRAY_LENGTH ? limit : first,
            observe: (_first, end, _work, _inspect, fail) => { if (end > MAX_ARRAY_LENGTH) fail() }
        },
        split: () => [takeSequence(input, MAX_ARRAY_LENGTH, false, ctx), projectEdge(output, MAX_ARRAY_LENGTH, false, false, ctx)] }
    // Reversing a clipped reversal of a clipped sequence puts the original
    // virtual suffix back at the end. Every such slot is already a marker in
    // both orientations. These two projections are exact sparse inverses.
    const reversed = input.reversed && !input.dense && input.mappedInput
    if (reversed?.capacityInput?.reversed && reversed.capacityInput.mappedInput?.capacityInput) {
        output.mirror = reversed
        reversed.mirror = output
    }
    deriveSequenceLayout(output, input, undefined, project, ctx)
    if (hasWindowInputs(input)) output.windowInputs = true
    if (hasRearCandidates(input)) output.rearSource = input
    if (input.prefixData) output.prefixData = true
    pointSelection(output, (index, back) => sequencePoint(output, index, back, ctx), ctx)
    output.capturePoint = (index, back) => {
        if (!back) return sequencePoint(output, index, false, ctx, true)
        let point = input.capturePoint?.(index, true)
        if (!point) {
            const selected = takeSequence(input, index + 1, true, ctx)
            point = { placement: selected.point(index, true), release: retainOperands(selected.operands, ctx) }
        }
        return capturedCapacityPoint(point, sequenceExtent(input), index, cause, ctx)
    }
    return useExtent(output, sequenceExtent(input))
}

function captureSequencePoint(sequence, index, back, ctx) {
    const known = sequence.node ?? (back ? sequence.tail : sequence.head)
    if (sequence.node || index < known.length) {
        const placement = layoutPoint(known, index, back)
        return { placement, release: retainPlacement(placement, ctx) }
    }
    const point = sequence.capturePoint?.(index, back)
    if (point) return point
    // A point selector can prove a coordinate before its layout is selected.
    // Its candidates remain protected until that captured point is delivered.
    const release = retainOperands(sequence.operands, ctx)
    return { placement: sequence.point(index, back), release }
}

function capturedCapacityPoint(point, size, index, cause, ctx) {
    // The pending point owns its captured candidates. Its continuation needs
    // only their rear coordinate and the numeric size of the original Array.
    return { release: point.release, placement: continueGraphTransition(point.placement, ctx,
        placement => capacityAtRear(placement, size, index, cause, ctx)) }
}

export { hole, layoutWindow, edgeWindow, layoutPoint, undecidedCut, pointAt, pointSelection, selectionReceipt, captureSequence, captureSequencePoint, captureEdits, captureOrder, fixed, splitSequence, captureSkippedRange, forwardSkipRange, markerSequence, concatSequence, reversedSequence, dropSequence, publishLayout, publishFixedCopy, publishSequence, retainLayout, watch, sequenceExtent, valueSignal, SelectionQuestions, guaranteedOldWindow, possibleOldBounds, growingRange,
    takeSequence, padSequence, projectEdge, denseSequence, pendingSequence, selectedSequence, appendContribution, joinContributions, capacitySequence, displacedRange, hasUnmarkedRange, inRange, afterFailedWidth, obstructedSequence, useExtent, selectedExtent, maskStoredPrefix, narrowRearCandidates }
