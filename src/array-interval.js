import { anyPresent, capacityCause, capacityError, captureLayout, join, matchingLength, MAX_ARRAY_LENGTH, missingOutputMarker, overlappingFailures, possibleWrites, projectCapacity, restrict, skippedLength, span, replaceLayoutRange } from "./array-layout.js"
import { capacitySequence, concatSequence, captureOrder, captureSequence, captureSkippedRange, fixed, forwardSkipRange, inRange, obstructedSequence, pointAt, pointSelection, publishLayout, publishSequence, useExtent,
    selectedSequence, SelectionQuestions, sequenceExtent, edgeWindow, definePartition, finishRange, rangeSteps, windowSteps, captureWindowSteps, layoutPoint, layoutWindow, takeSequence, projectEdge, dropSequence, valueSignal, watch, narrowRearCandidates, growingRange, padSequence } from "./array-sequence.js"
import { ArrayView, hole } from "./array-view.js"
import { ArrayRegion } from "./array-region.js"
import { fixedWidth, LinkedWidth, projectedCount } from "./array-width.js"
import { combineOperands, deriveSequenceLayout, layoutOperands, observeSequenceLayout, retainOperands, selectSequenceLayout } from "./array-sequence-layout.js"
import { CHAIN_MODE } from "./chain.js"
import { combineErrors, isPoisonError } from "./error.js"
import { collectInputs, continueGraphTransition, decideInputs } from "./internal-step.js"
import { isPending } from "./language-values.js"
import { OperationOwner, releaseOnClose } from "./operation-lifecycle.js"
import { arrayInput, createRangeOutput, createRemap, sliceOutput } from "./array-remap.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { isKnownFailure, knownObstruction, PendingFailure, placementFromSelection, placementPresent, resolvePlacementPresence } from "./property-versions.js"
import { readLanguagePlacement } from "./language-properties.js"
import { certainPoison, supplyErrorEvidence, supplySuccessorEvidence } from "./error-evidence.js"
import { numericControl } from "./language-conversion.js"
import { checkArrayCapacity, numericInput, runArrayStep } from "./array-methods.js"

const empty = span(0)

function broadRange(width, receiver, length, ctx) {
    return width > 64 && width > Math.min(length, ArrayView.storedIndexes(receiver, ctx)) / 4
}

// A determined interval carries the destination and the corresponding
// predecessor range. All storage paths consume this same clipped count.
const emptyRange = { at: 0, first: 0, count: 0 }
function intervalRange(method, length, target, first, end, payload) {
    const at = method === "copyWithin" ? target : first
    return { at, first, count: Math.max(0, Math.min(end - first, length - at)), payload }
}

function overwriteLayout(read, length, { at, first, count, payload }, writes, ctx) {
    const replacement = payload ? span(count, payload) : read(first, first + count)
    return { node: replaceLayoutRange(read, length, at, count, replacement),
        writes: writes && (payload ? count > 0 : possibleWrites([replacement, read(at, at + count)], ctx)) }
}

// A selected edit only consumes surviving ranges and copied occurrences.
// In particular an overwritten predecessor can remain open indefinitely.
function* overwriteSequence(source, { at, first, count, payload }, ctx) {
    if (!count) return source
    const replacement = payload ? fixed(span(count, payload)) : yield windowSteps(source, first, first + count, false, ctx)
    return concatSequence(concatSequence(yield rangeSteps(source, at, false, true, ctx), replacement, ctx),
        yield rangeSteps(source, at + count, false, false, ctx), ctx, { extent: sequenceExtent(source) })
}

function intervalDecision(selection, source, ctx) {
    const unwatch = selection.observeExtent(source)
    const done = selection.read(() => selection.done || undefined)
    if (unwatch) {
        const finished = selection.method === "fill" ? selection.read(() => selection.minimum === selection.maximum ||
            selection.done && (selection.empty || selection.guaranteed || selection.failure) || undefined) : done
        markPromiseHandled(continueGraphTransition(finished, ctx, unwatch), ctx)
    }
    return valueSignal(done, ctx)
}

function pendingBounds(selection) {
    return selection.indexes.filter(i => selection.values[i] === undefined).length
}

function nextIntervalBound(selection, remaining, openSize, ctx, split) {
    return valueSignal(selection.read(() => selection.done || pendingBounds(selection) < remaining ||
        openSize && (openSize.minimum === openSize.maximum || split !== undefined &&
            (openSize.minimum >= split || openSize.maximum <= split)) || undefined), ctx)
}

function fillPayloadDecision(selection, ctx) {
    return valueSignal(selection.read(() => selection.empty || selection.values.some(isKnownFailure) ? false :
        selection.guaranteed || undefined), ctx)
}

// A data owner can leave before either bound arrives. Conversely, one
// failed bound discards the payload even while a live result awaits the other.
function captureFillPayload(selection, ctx) {
    const data = { placement: selection.payload }
    selection.payload = undefined
    if (!data.placement) return data
    const node = span(1, data.placement)
    data.operands = layoutOperands(node)
    if (!selection.guaranteed && (data.operands || isPoisonError(data.placement.value))) {
        selectSequenceLayout(data, data.operands, fillPayloadDecision(selection, ctx), keep => {
            if (!keep) data.placement = undefined
            return fixed(keep ? span(1, data.placement) : empty)
        }, ctx)
    }
    return data
}

function selectedWrites(selection, size, choice, ctx) {
    return continueGraphTransition(choice.pending, ctx, () =>
        continueGraphTransition(size.length, ctx, n => canSelect(selection.bounds(n))))
}

function copyWrites(selection, source, choice, ctx) {
    const size = sequenceExtent(source)
    if (source.dense || source.node?.dense) return selectedWrites(selection, size, choice, ctx)
    return continueGraphTransition(choice.pending, ctx, () => continueGraphTransition(size.length, ctx, n => {
        const b = selection.bounds(n)
        if (!canSelect(b)) return false
        const presence = (from, end) => continueGraphTransition(edgeWindow(source, from, end, false, ctx).ready,
            ctx, node => possibleWrites([node], ctx))
        const [first, end] = copiedRange(b)
        return anyPresent([presence(b.from, b.stop), presence(first, end)], ctx)
    }))
}

// A Complete result may still return this data after a numeric decision.
// Protect the candidates until a success publishes its own holder.
function publishAfterValidation(sequence, decision, ctx, publish) {
    const release = isPending(decision, ctx) && retainOperands(sequence.operands, ctx)
    return continueGraphTransition(decision, ctx, answer => {
        try { return publish(answer) }
        finally { if (release) release() }
    })
}

function rangeBounds(values, length, copying) {
    const low = n => typeof n === "number" ? n : 0
    const high = n => typeof n === "number" ? n : length
    const t = low(values[0]), T = high(values[0]), s = low(values[1]), S = high(values[1])
    const e = low(values[2]), E = high(values[2])
    return boundsFor(t, T, s, S, e, E, length, copying)
}

function boundsFor(t, T, s, S, e, E, length, copying) {
    let from = s, stop = E
    if (copying) {
        from = t
        const lastStart = Math.min(S, E - 1), lastTarget = Math.min(T, length - 1)
        const selfOnly = t === lastTarget && s === lastStart && s === t
        stop = s >= E || t > lastTarget || selfOnly ? t : T + Math.min(length - T, E - s)
    }
    return { t, T, s, S, e, E, from, stop }
}

const canSelect = bounds => bounds.from < bounds.stop

function normalizeIndex(value, length) {
    return typeof value !== "number" ? value : value < 0 ? Math.max(0, length + value) : Math.min(length, value)
}

// Between clamp knees and crossings, the ordering of the normalized
// coordinates is fixed. Equal starts suppress a copy, so test both sides.
function lengthSamples(values, minimum, maximum) {
    const samples = new Set([minimum, maximum])
    if (minimum === maximum) return samples
    const around = point => {
        for (const n of [point - 1, point, point + 1]) if (n > minimum && n < maximum) samples.add(n)
    }
    for (const value of values) if (Number.isFinite(value)) {
        around(Math.abs(value))
        if (value < 0) for (const other of values)
            if (typeof other === "number" && other >= 0) around(other - value)
    }
    // The last copied destination is min(length, target + end - start).
    // Its only interior maximum is where a falling reach meets length:
    // target and end are fixed while start advances from the far end.
    const [target, start, end] = values
    if (Number.isFinite(target) && target >= 0 && Number.isFinite(start) && start < 0 && Number.isFinite(end) && end >= 0)
        around(Math.floor(target / 2 + end / 2 - start / 2))
    return samples
}

function intervalLimits(selection, source) {
    let first = source.minimum, last = 0, suffix = source.minimum, from = 0, end = source.minimum, offset
    for (const n of lengthSamples(selection.values, source.minimum, source.maximum)) {
        const b = selection.bounds(n)
        first = Math.min(first, b.from)
        last = Math.max(last, b.stop)
        suffix = Math.min(suffix, n - b.stop)
        if (selection.method === "copyWithin") {
            const delta = b.s - b.t
            if (b.t !== b.T || b.s !== b.S || offset !== undefined && offset !== delta) end = 0
            offset = delta
            from = Math.max(from, b.t)
            end = Math.min(end, b.t + Math.min(n - b.t, Math.max(0, b.e - b.s)))
        } else {
            from = Math.max(from, b.S)
            end = Math.min(end, b.e)
        }
    }
    return { first, last, suffix, from, end, offset }
}

// Once the source mapping is fixed, its extent can remain open. The
// overwrite owns only the two surviving ends and the replacement.
function* knownInterval(source, selection, payload, ctx, projectWindow) {
    if (!selection.done || selection.failure || selection.empty) return
    const [target, start, end] = selection.values
    if (selection.method === "fill" && start >= 0 && end > start && payload.placement) {
        const size = sequenceExtent(source), stop = Math.min(end, size.maximum)
        if (start >= stop) return source
        const width = projectedCount(size, -start, ctx, 0, stop - start)
        const middle = growingRange(span(width.maximum, payload.placement), true, width, ctx)
        const head = concatSequence(yield rangeSteps(source, start, false, true, ctx), middle, ctx,
            { rightAt: start, extent: projectedCount(size, 0, ctx, 0, stop) })
        return concatSequence(head, yield rangeSteps(source, stop, false, false, ctx), ctx, { rightAt: stop, extent: size })
    }
    if (selection.method === "copyWithin" && target >= 0 && start >= 0 && end >= start) {
        if (end <= source.minimum && end - start <= source.minimum - target)
            return yield* overwriteSequence(source, { at: target, first: start, count: end - start }, ctx)
        // A point or crop can use the moving split before the length settles.
        // A whole-layout consumer applies the edit once at its selected length.
        if (!projectWindow) return
        const size = sequenceExtent(source)
        const stop = Math.min(size.maximum, end + Math.max(0, target - start))
        let middle = yield windowSteps(source, start, stop, false, ctx)
        if (target < start) {
            // A leftward copy keeps the last (start - target) slots of the
            // clipped window, even if the source ends before start.
            const candidates = yield windowSteps(source, target, stop, false, ctx)
            const kept = yield rangeSteps(candidates, start - target, true, true, ctx)
            middle = concatSequence(middle, kept, ctx, { extent: projectedCount(size, -target, ctx, 0, stop - target) })
        } else {
            // A rightward copy has (target - start) fewer destination slots.
            middle = yield rangeSteps(middle, target - start, true, false, ctx)
        }
        const prefix = concatSequence(yield rangeSteps(source, target, false, true, ctx), middle, ctx,
            { rightAt: target, extent: projectedCount(size, 0, ctx, 0, stop) })
        const clipped = concatSequence(prefix, yield rangeSteps(source, stop, false, false, ctx), ctx, { rightAt: stop, extent: size })
        // Both sides of a moving split can preserve the same old edge.
        // Keep that interval proof even while the split itself is undecided.
        return yield* partitionInterval(source, clipped, selection, payload, ctx)
    }
}

// A symbolic predecessor still has known coordinates. Copy unchanged
// windows from it directly and follow the next decision only in the gaps.
function* partitionInterval(source, undecided, selection, payload, ctx, limits = intervalLimits(selection, source), movingFront) {
    const { first, last, suffix, offset } = limits
    const size = sequenceExtent(source)
    const options = { extent: size }
    const take = (part, n, back = false) => rangeSteps(part, n, back, true, ctx)
    const drop = (part, n, back = false) => rangeSteps(part, n, back, false, ctx)
    let output = undecided
    if (first) output = concatSequence(yield take(source, first), yield drop(output, first), ctx, options)
    // A provisional front boundary beyond the guaranteed length can move
    // across a rear crop. Keep that window on the next interval refinement.
    if (last < source.maximum && last !== movingFront)
        output = concatSequence(yield take(output, last), yield drop(source, last), ctx, options)
    if (suffix && last > source.minimum - suffix)
        output = concatSequence(yield drop(output, suffix, true), yield take(source, suffix, true), ctx, options)
    let { from, end } = limits, middle
    if (selection.method === "fill") {
        if (from < end && payload.placement && !selection.values.some(isKnownFailure)) middle = fixed(span(end - from, payload.placement))
    } else if (from < end) {
        middle = yield windowSteps(source, from + offset, end + offset, false, ctx)
    } else if (size.minimum === size.maximum && first < last) {
        const b = selection.bounds(size.minimum)
        ;[from, end] = selfCopyRange(b, first, last)
        if (from < end) middle = yield windowSteps(source, from, end, false, ctx)
    }
    if (middle) output = concatSequence(concatSequence(yield take(output, from), middle, ctx),
        yield drop(output, end), ctx, options)
    return output
}

// Slice dimensions depend on normalized controls and the input count alone.
// The last layout owner can leave while a length question keeps this alive.
function sliceExtent(selection, source, ctx) {
    const extent = LinkedWidth.pending(selection.sliceMinimum, selection.sliceMaximum, ctx)
    if (extent.minimum === extent.maximum) return extent
    const unwatch = selection.observeExtent(source)
    selection.updateBounds = active => {
        extent.narrow(selection.sliceMinimum, selection.sliceMaximum, active)
        if (extent.minimum === extent.maximum) {
            unwatch?.()
            selection.updateBounds = undefined
        }
    }
    return extent
}

// In the chosen direction the first available bound is the end of the
// retained window. The remaining start still refers to the original width.
function selectedSlice(selection, source, shape, extent, ctx) {
    if (selection.empty) return fixed(empty)
    if (selection.failure) return obstructedSequence(extent(), selection.failure, ctx)
    const [, start, end] = selection.values
    const failed = selection.controls?.failed || isKnownFailure(start) || isKnownFailure(end)
    if (failed || start === undefined && end === undefined) {
        if (failed) source = undefined
        return selectedSequence(source?.operands, extent(), sliceChange(selection, !failed, ctx),
            () => selectedSlice(selection, source, shape, extent, ctx), ctx)
    }
    if (selection.done && end < 0) {
        // With two drops the front can be released first. Two rear bounds
        // already exclude everything before the larger candidate window.
        if (start >= 0) return dropSequence(dropSequence(source, start, false, ctx), -end, true, ctx)
        if (start < 0) source = narrowRearCandidates(source, -start, ctx) ?? source
    }
    const reverse = end === undefined
    const opposite = index => index === 0 ? Infinity : -index
    const stop = reverse ? opposite(start) : end
    const candidate = stop < 0 ? dropSequence(source, -stop, !reverse, ctx) : takeSequence(source, stop, reverse, ctx)
    // A cut from one end may also contain a fixed run known from the other.
    // Save only the part guaranteed to survive this bound, at its old offset.
    const stable = reverse ? source.head : source.tail
    const base = Math.max(0, shape.maximum - stop)
    const common = stop > 0 && stop < shape.maximum && base < stable.length ?
        layoutWindow(stable, base, stable.length, !reverse) : empty
    source = undefined
    const select = () => {
        if (selection.empty) return fixed(empty)
        if (selection.failure) return obstructedSequence(extent(), selection.failure, ctx)
        const from = reverse ? opposite(selection.values[2]) : selection.values[1]
        if (from >= 0) return dropSequence(candidate, from, reverse, ctx)
        if (stop < 0) return takeSequence(candidate, Math.max(0, stop - from), !reverse, ctx)
        if (-from >= shape.maximum) return candidate
        if (stop >= shape.maximum) return takeSequence(candidate, -from, !reverse, ctx)
        const used = -from - base
        const edge = used > 0 && used <= common.length ? layoutWindow(common, 0, used, !reverse) : empty
        return intersectSlice(candidate, shape, extent(), from, stop, reverse, edge, ctx)
    }
    if (selection.done) return select()
    return selectedSequence(candidate.operands, extent(), sliceChange(selection, false, ctx), select, ctx)
}

// A length-only reader can retain this signal after every data owner leaves.
function sliceChange(selection, first, ctx) {
    return valueSignal(selection.read(() => selection.done || first && (selection.controls?.failed ||
        selection.values[1] !== undefined || selection.values[2] !== undefined) || undefined), ctx)
}

function sliceCoordinates(extent, length, start, end, ctx) {
    return valueSignal(decideInputs([extent.length, length], ctx, ([width, count]) => {
        if (width === 0) return [0, 0]
        if (!isPending(count, ctx)) return [normalizeIndex(start, count), normalizeIndex(end, count)]
    }), ctx)
}

// Opposing anchors can meet inside the source's possible length range.
// Keep the possible source interval and its independently captured shape.
function intersectSlice(source, shape, extent, start, end, reverse, edge, ctx) {
    const base = normalizeIndex(start, shape.minimum)
    let candidate = dropSequence(source, base, reverse, ctx)
    const coordinates = sliceCoordinates(extent, shape.length, start, end, ctx)
    const selected = selectedSequence(candidate.operands, extent, coordinates, ([first, last]) => {
        const result = edgeWindow(candidate, first - base, last - base, reverse, ctx)
        candidate = undefined
        return result
    }, ctx)
    if (coordinates.pending) {
        selected[reverse ? "tail" : "head"] = edge
        const point = selected.selectPoint
        pointSelection(selected, (index, back) => {
            if (reverse === back && index < edge.length) return layoutPoint(edge, index, back)
            if (!candidate || !coordinates.pending) return point(index, back)
            const first = normalizeIndex(start, shape.minimum), high = normalizeIndex(start, shape.maximum)
            const last = normalizeIndex(end, shape.minimum), endHigh = normalizeIndex(end, shape.maximum)
            const fromEnd = back !== reverse
            if (index < last - high && (fromEnd ? last === endHigh : first === high))
                return pointAt(candidate, (fromEnd ? last - 1 - index : first + index) - base, reverse)
            return point(index, back)
        }, ctx)
    }
    return selected
}

// Possible source indexes for one destination. All sums stay below the
// captured length, even when the logical Array has Number.MAX_SAFE_INTEGER slots.
function copiedIndexes(i, { t, T, s, S, E }) {
    const nearest = Math.min(T, i)
    if (t > nearest || i - nearest >= E - s) return
    const cap = E - 1, base = Math.min(S, cap)
    return [s + (i - nearest), base + Math.min(i - t, cap - base)]
}

function copiedRange(b) {
    return [copiedIndexes(b.from, b)[0], copiedIndexes(b.stop - 1, b)[1] + 1]
}

// A failed control matters only where a non-self copy could change presence,
// status, or data. An open length can already guarantee a reachable placement.
function failedCopyWrites(selection, source, ctx) {
    const size = sequenceExtent(source)
    const presence = (lo, hi) => lo < hi && continueGraphTransition(edgeWindow(source, lo, hi, false, ctx).ready,
        ctx, node => possibleWrites([node], ctx))
    let proved, last
    const unwatch = selection.observeExtent(size)
    const answer = selection.read(() => {
        if (proved !== undefined) return proved
        let from = 0, stop = size.minimum, first = 0, end = size.minimum
        let possibleFrom = Infinity, possibleStop = 0, possibleFirst = Infinity, possibleEnd = 0
        for (const length of lengthSamples(selection.values, size.minimum, size.maximum)) {
            const b = selection.bounds(length)
            if (!canSelect(b)) {
                stop = end = 0
                continue
            }
            const [lo, hi] = copiedRange(b)
            possibleFrom = Math.min(possibleFrom, b.from)
            possibleStop = Math.max(possibleStop, b.stop)
            possibleFirst = Math.min(possibleFirst, b.s)
            possibleEnd = Math.max(possibleEnd, b.E)
            from = Math.max(from, b.from)
            stop = Math.min(stop, b.stop)
            first = Math.max(first, lo)
            end = Math.min(end, hi)
        }
        if (possibleFrom === Infinity) return false
        if (size.minimum !== size.maximum && Math.max(possibleStop, possibleEnd) <= size.minimum) {
            const possible = anyPresent([presence(possibleFrom, possibleStop), presence(possibleFirst, possibleEnd)], ctx)
            if (possible === false) return false
            if (isPending(possible, ctx)) markPromiseHandled(continueGraphTransition(possible, ctx, yes => {
                if (!yes && proved === undefined) { proved = false; selection.changed() }
            }), ctx)
        }
        const exact = size.minimum === size.maximum
        if (last && last.from === from && last.stop === stop && last.first === first && last.end === end)
            return exact ? last.present : undefined
        const found = anyPresent([presence(from, stop), presence(first, end)], ctx)
        last = { from, stop, first, end, present: found }
        if (exact || found === true) return found
        if (isPending(found, ctx)) markPromiseHandled(continueGraphTransition(found, ctx, yes => {
            if (yes && proved === undefined) { proved = true; selection.changed() }
        }), ctx)
    })
    if (unwatch) markPromiseHandled(continueGraphTransition(answer, ctx, unwatch), ctx)
    return answer
}

// At this predecessor length, which requested destinations could change?
// A point needs its possible source indexes as well, including self-copy.
function destinationWindow(bounds, first, end) {
    const from = Math.max(first, bounds.from), stop = Math.min(end, bounds.stop)
    if (from < stop) return [from, stop]
}

// Normalized front coordinates increase with the predecessor length.
function frontBounds(selection, source) {
    const low = selection.bounds(source.minimum), high = selection.bounds(source.maximum)
    return boundsFor(low.t, high.T, low.s, high.S, low.e, high.E, source.maximum, true)
}

// Preserve the original coordinates and width. Only the requested old slots
// and possible copy sources can supply data to this window.
function* windowPredecessor(source, window, selection, ctx) {
    const size = sequenceExtent(source)
    const first = window.back ? Math.max(0, size.minimum - window.end) : window.first
    const end = window.back ? Math.max(0, size.maximum - window.first) : Math.min(window.end, size.maximum)
    const ranges = [[first, end]]
    if (selection.method === "copyWithin") {
        const bounds = frontBounds(selection, source), affected = destinationWindow(bounds, first, end)
        if (affected) ranges.push([copiedIndexes(affected[0], bounds)[0], copiedIndexes(affected[1] - 1, bounds)[1] + 1])
    }
    ranges.sort((a, b) => a[0] - b[0])
    if (!ranges[0][0] && (ranges[0][1] >= size.maximum ||
        ranges[1] && ranges[1][0] <= ranges[0][1] && ranges[1][1] >= size.maximum)) return
    let masked = fixed(empty), offset = 0
    for (const [lo, hi] of ranges) {
        const from = Math.max(lo, offset), to = Math.min(hi, size.maximum)
        if (from >= to) continue
        if (from > offset) masked = padSequence(masked, projectedCount(size, 0, ctx, 0, from), ctx)
        const kept = yield captureWindowSteps(source, from, to, false, ctx)
        masked = concatSequence(masked, kept, ctx, { rightAt: from, extent: projectedCount(size, 0, ctx, 0, to) })
        offset = to
    }
    return padSequence(masked, size, ctx)
}

// Both relative source bounds decrease across destinations. Between these
// crossings every admissible source is the original destination.
function selfCopyRange(bounds, from, stop) {
    const self = firstIndex(from, stop, i => copiedIndexes(i, bounds)[1] <= i)
    return [self, firstIndex(self, stop, i => copiedIndexes(i, bounds)[0] < i)]
}

// Source bounds for consecutive destinations are monotone. Stop before the
// first destination which could select a body from outside the skipped run.
function copySkipEnd(node, bounds, first, limit) {
    if (first >= node.length) return first
    limit = Math.min(limit, node.length)
    const end = first + skippedLength(node, first, limit)
    const window = destinationWindow(bounds, first, end)
    if (!window) return end
    const [start, stop] = window
    const low = copiedIndexes(start, bounds)[0], last = copiedIndexes(stop - 1, bounds)[1]
    if (low >= node.length) return start
    const boundary = low + skippedLength(node, low, Math.min(last + 1, node.length))
    if (boundary > last) return end
    return firstIndex(start, stop, i => copiedIndexes(i, bounds)[1] >= boundary)
}

function firstIndex(first, end, matches) {
    while (first < end) {
        const middle = first + Math.floor((end - first) / 2)
        if (matches(middle)) end = middle
        else first = middle + 1
    }
    return first
}

// A Boolean failure query needs one failed destination anywhere in its
// capture. At fixed length each unresolved raw index spans the full domain.
// An open target fixes the lower source bound, an open start fixes the upper
// bound, and two known starts give a single translated source at each point.
function hasCopyFailure(node, bounds, first, end) {
    const old = restrict(node, first, end)
    if (!old.poison) return false
    const [low, high] = copiedIndexes(first, bounds), [lastLow, lastHigh] = copiedIndexes(end - 1, bounds)
    if (low === lastLow) {
        const stop = low + matchingLength(node, low, lastHigh + 1, part => part.poison)
        const until = firstIndex(first, end, i => copiedIndexes(i, bounds)[1] >= stop)
        return restrict(old, 0, until - first).poison > 0
    }
    if (high === lastHigh) {
        const start = high + 1 - matchingLength(node, low, high + 1, part => part.poison, true)
        const from = firstIndex(first, end, i => copiedIndexes(i, bounds)[0] >= start)
        return restrict(old, from - first, old.length).poison > 0
    }
    // Overlap at matching offsets proves failure only for one translation.
    // Relative indexes on an open length can admit several translations.
    return bounds.t === bounds.T && bounds.s === bounds.S &&
        overlappingFailures(old, restrict(node, low, lastHigh + 1))
}

// A failed control permits keeping the old position. A distinct possible
// source matters if either position is occupied. Clean holes need no selector.
function uncertainCopy(source, bounds, marker, ctx) {
    const length = source.length
    const last = bounds.stop
    if (last <= bounds.t) return source
    const visit = (node, first) => {
        const end = first + node.length
        const low = copiedIndexes(first, bounds), high = copiedIndexes(end - 1, bounds)
        // Both bounds relative to their destination are nonincreasing.
        if (low[1] === first && high[0] === end - 1) return node
        const relevant = restrict(source, low[0], high[1] + 1)
        if (!node.stored && !node.covered && !relevant.stored && !relevant.covered) return node
        if (low[0] < first || high[1] > end - 1) {
            if (node.covered === node.length || relevant.covered === relevant.length ||
                !node.left && possibleWrites([node], ctx) === true ||
                high[0] <= low[1] && possibleWrites([restrict(source, high[0], low[1] + 1)], ctx) === true)
                return span(node.length, marker)
            if (node.length === 1 || !node.left && !relevant.left) {
                const selected = continueGraphTransition(possibleWrites([node, relevant], ctx), ctx, found => found ? marker : hole)
                return span(node.length, placementFromSelection(selected, ctx))
            }
        }
        const middle = node.left?.length ?? Math.floor(node.length / 2)
        return join(visit(restrict(node, 0, middle), first), visit(restrict(node, middle, node.length), first + middle))
    }
    return join(join(restrict(source, 0, bounds.t), visit(restrict(source, bounds.t, last), bounds.t)),
        restrict(source, last, length))
}

function attachIntervalPartition(sequence, source, selection, payload, choice, knownRange, selected, refine) {
    const ctx = selection.ctx
    // Each bound can expose another run of original positions.
    // Only a still-affected range follows the next control.
    let partition, rearPartition
    function* partitionNow(rear) {
        const size = sequenceExtent(source), exact = size.minimum === size.maximum
        if (selection.done && (exact || selection.empty)) return selected()
        const known = yield* knownRange()
        if (known) return known
        const remaining = pendingBounds(selection)
        const limits = (selection.method === "fill" || !source.node?.fixedPresence) && intervalLimits(selection, source)
        const splitAt = rear && !selection.done && limits && size.minimum < limits.last && limits.last < size.maximum ?
            limits.last : undefined
        const change = selection.done ? valueSignal(size.length, ctx) : exact && remaining === 1 ? choice :
            nextIntervalBound(selection, remaining, exact ? undefined : size, ctx, splitAt)
        let refined
        const next = () => refined ??= refine ? refine() : finishRange(partitionNow(rear))
        if (limits) {
            const undecided = selectedSequence(sequence.operands, size, change, next, ctx)
            undecided.pointBeforeSelection = selection.method === "copyWithin" &&
                (!source.head.dense || source.head.skipped || !source.tail.dense || source.tail.skipped)
            pointSelection(undecided, sequence.selectPoint, ctx)
            forwardSkipRange(undecided, sequence, 0, false, ctx)
            return yield* partitionInterval(source, undecided, selection, payload, ctx, limits, splitAt)
        }
        const unknown = { value: undefined, present: true }, input = source.node, b = selection.bounds(input.length)
        const layout = uncertainCopy(input, b, unknown, ctx)
        const affected = new WeakMap()
        function changes(node) {
            if (!node.left) return node.placement === unknown
            if (!affected.has(node)) affected.set(node, changes(node.left) || changes(node.right))
            return affected.get(node)
        }
        function split(node, offset) {
            if (!changes(node)) return fixed(node)
            if (!node.left) return undecided(restrict(input, offset, offset + node.length), offset)
            return concatSequence(split(node.left, offset), split(node.right, offset + node.left.length), ctx)
        }
        function undecided(old, offset) {
            // A blocked destination can still prove a skip before
            // the control settles. Keep its point and skip proofs;
            // adjacent healthy holes wait on one captured choice.
            if (old.skipped && old.skipped !== old.length)
                return concatSequence(undecided(old.left, offset),
                    undecided(old.right, offset + old.left.length), ctx)
            const part = selectedSequence(sequence.operands,
                fixedWidth(old.length), change, () => edgeWindow(next(), offset, offset + old.length, false, ctx), ctx)
            if (old.skipped) {
                part.pointBeforeSelection = true
                pointSelection(part, (index, back) => pointAt(sequence,
                    offset + (back ? old.length - 1 - index : index), false), ctx)
                forwardSkipRange(part, sequence, offset, false, ctx)
            }
            return part
        }
        return split(layout, 0)
    }
    definePartition(sequence, function* (count, back) {
        if (selection.done && source.minimum === source.maximum) return selected()
        const known = yield* knownRange()
        if (known) return known
        if (!selection.done && back && count <= source.tail.length && source.minimum !== source.maximum)
            return rearPartition ??= yield* partitionNow(true)
        return partition ??= yield* partitionNow()
    })
    sequence.restrictChoice = (_extent, count, back, take) =>
        (take ? takeSequence : dropSequence)(sequence.current, count, back, ctx)
    return child => {
        source = partition = rearPartition = child
        // A partition issued before retirement can still request refinement.
        knownRange = function* () { return child }
        selected = refine = () => child
    }
}

class IntervalSelection extends SelectionQuestions {
    constructor(method, minimum, maximum, ctx) {
        super()
        this.method = method
        this.minimum = minimum
        this.maximum = maximum
        this.ctx = ctx
        this.values = []
        this.indexes = method === "copyWithin" ? [0, 1, 2] : [1, 2]
    }

    bounds(length) {
        return rangeBounds(this.values.map(value => normalizeIndex(value, length)), length, this.method === "copyWithin")
    }

    extent(minimum, maximum, active) {
        this.minimum = minimum
        this.maximum = maximum
        this.consider(active)
    }

    observeExtent(source) {
        return watch(source, (lo, hi, active) => this.extent(lo, hi, active))
    }

    observeUnchanged(inspect, query) {
        let prefix = 0, suffix = Infinity, seenLength = 0
        const check = () => {
            if (!query.open) return
            const minimum = this.minimum
            if (minimum > MAX_ARRAY_LENGTH) return query.found()
            let first = minimum, end = 0
            for (const n of lengthSamples(this.values, minimum, this.maximum)) {
                const window = destinationWindow(this.bounds(n), 0, minimum)
                if (!window) continue
                first = Math.min(first, window[0])
                end = Math.max(end, window[1])
            }
            end = Math.max(first, end)
            // Range exclusion grows as controls and length become known.
            const visitNew = (lo, hi) => {
                inspect(Math.max(lo, prefix), Math.min(hi, suffix, seenLength))
                inspect(Math.max(lo, seenLength), hi)
            }
            visitNew(0, first)
            visitNew(end, minimum)
            prefix = first
            suffix = end
            seenLength = minimum
        }
        this.observeUntil(() => {
            check()
            return !query.open || this.done
        }, query)
    }

    arguments(length, payload) {
        const [target, start, end] = this.values.map(value => normalizeIndex(value, length))
        return intervalRange(this.method, length, target, start, end, payload)
    }

    consider(active) {
        this.empty = true
        let low = Infinity, high = 0, fallback = Infinity, guaranteed = true, alwaysSelectable = true
        for (const length of lengthSamples(this.values, this.minimum, this.maximum)) {
            const b = this.bounds(length)
            if (canSelect(b)) this.empty = false
            else alwaysSelectable = false
            if (b.e <= b.S) guaranteed = false
            low = Math.min(low, Math.max(0, b.e - b.S))
            const width = Math.max(0, b.E - b.s)
            if (this.method === "slice") fallback = Math.min(fallback, width)
            high = Math.max(high, width)
        }
        this.done = this.empty || this.indexes.every(i => this.values[i] !== undefined)
        this.guaranteed = guaranteed
        const failures = this.done && !this.empty && this.values.filter(isKnownFailure)
        this.failure = failures?.length ? this.failure ?? PendingFailure.combine(failures, this.ctx) : undefined
        this.requiredFailure = alwaysSelectable && this.failure
        this.sliceMinimum = this.failure ? fallback : low
        this.sliceMaximum = high
        this.settlePayload()
        this.closeControls()
        this.updateBounds?.(active)
        this.changed()
    }

    closeControls() {
        if (this.done && this.controls && (this.empty || !this.pendingDiagnostics)) {
            this.controls.close()
            this.controls = undefined
        }
    }

    settlePayload(published = false) {
        if (this.empty || this.controls?.failed || this.values.some(isKnownFailure)) {
            this.payload = undefined
            this.payloadInput?.close()
        } else if (published) {
            this.payloadInput?.release()
            if (!this.guaranteed && this.payloadInput?.open) return
        }
        else return
        this.payloadInput = undefined
    }

    publish(work, finish, reportWrites) {
        const { ctx, method } = this
        const receiver = work.receiver
        const slice = method === "slice"
        if (this.empty && work.mutation) { reportWrites(false); return finish() }
        if (this.empty && slice) return finish(publishSequence(fixed(empty), ctx))
        const [, start, end] = this.values
        const failedSlice = slice && (this.controls?.failed || this.values.some(isKnownFailure))
        // A symbolic source keeps its end anchor. A fixed capture can omit
        // the excluded physical suffix before inspecting any of its slots.
        const absoluteEnd = slice && typeof end === "number" && (end >= 0 ||
            this.minimum === this.maximum && !ArrayView.region(receiver, ctx)?.sequence)
        const limit = failedSlice ? 0 : absoluteEnd ? normalizeIndex(end, this.maximum) : undefined
        const keepExtent = failedSlice || limit !== undefined && (end < 0 || !(typeof start === "number" && start >= 0))
        const low = this.bounds(this.minimum)
        const omitStart = method === "fill" ? this.bounds(this.maximum).S : 0
        const omitEnd = slice ? low.s : method === "fill" ? low.e : 0
        const source = captureSequence(receiver, ctx, { limit, keepExtent, omitStart, omitEnd })
        if (slice) return this.publishSlice(source, work, finish)
        const complete = work.mode === CHAIN_MODE.Complete
        if (complete && method === "copyWithin" && this.failure) {
            return publishAfterValidation(source, failedCopyWrites(this, source, ctx), ctx, writes => {
                if (writes) return this.failure instanceof PendingFailure ? this.failure.outcome(work) : this.failure
                if (work.mutation) { reportWrites(false); return finish() }
                return publishAfterValidation(source, inRange(source, MAX_ARRAY_LENGTH), ctx,
                    over => over ? capacityError(ctx) : finish(publishSequence(source, ctx)))
            })
        }
        if (complete && (!this.done || this.failure)) {
            // A failed control belongs to the complete root only if the
            // eventual extent actually permits that operation.
            const release = this.observeExtent(source)
            this.extent(source.minimum, source.maximum)
            const valid = this.read(() => this.done && (!this.failure || this.requiredFailure) || undefined)
            let evidenceSource = source
            supplyErrorEvidence(work.mutation ? work.scopeEvidence : work.resultEvidence, query => {
                if (!evidenceSource) return
                this.observeUnchanged((first, end) => {
                    if (!evidenceSource || !query.open || first >= end) return
                    const range = { first, end, count: end - first, intervals: visit => visit(first, end) }
                    ArrayRegion.inspectEvidence(evidenceSource, range, query)
                }, query)
            })
            return publishAfterValidation(source, valid, ctx, result => {
                evidenceSource = undefined
                release?.()
                return result === true ? this.publishSelected(source, work, finish, reportWrites) : result
            })
        }
        return this.publishSelected(source, work, finish, reportWrites)
    }

    publishSlice(source, work, finish) {
        const ctx = this.ctx
        const complete = work.mode === CHAIN_MODE.Complete
        const shape = sequenceExtent(source)
        let extent
        const sequence = selectedSlice(this, source, shape, () => extent ??= sliceExtent(this, shape, ctx), ctx)
        const output = () => finish(publishSequence(capacitySequence(sequence, ctx), ctx))
        if (!complete) return output()
        const done = this.read(() => this.done || undefined)
        const valid = continueGraphTransition(done, ctx, () => this.failure ?
            continueGraphTransition(inRange(sequence, 0), ctx, present => present ? this.failure : undefined) :
            continueGraphTransition(inRange(sequence, MAX_ARRAY_LENGTH), ctx, over => over ? capacityError(ctx) : undefined))
        return publishAfterValidation(sequence, valid, ctx, failure =>
            failure instanceof PendingFailure ? failure.outcome(work) : failure ?? output())
    }

    publishSelected(source, work, finish, reportWrites) {
        const selection = this, ctx = this.ctx
        if (this.empty && work.mutation) { reportWrites(false); return finish() }
        const complete = work.mode === CHAIN_MODE.Complete
        const choice = intervalDecision(this, sequenceExtent(source), ctx)
        // Numeric controls may live on after every result holder retires.
        // The captured placement belongs to the output's data selection.
        const payload = captureFillPayload(this, ctx), cause = capacityCause(ctx)
        const effects = work.mutation ? {} : undefined
        const seq = this.intervalMapping(source, payload, choice, cause, effects)
        if (complete && seq.maximum > MAX_ARRAY_LENGTH) {
            const over = inRange(seq, MAX_ARRAY_LENGTH)
            const stop = isPending(over, ctx) && supplySuccessorEvidence(work, query => ArrayRegion.inspectEvidence(seq, undefined, query))
            return publishAfterValidation(seq, over, ctx, exceeds => {
                if (stop) stop()
                if (!exceeds) return output()
                return continueGraphTransition(effects ? effects.writes(complete) : true, ctx, writes => {
                    this.settlePayload(true)
                    if (!writes) { reportWrites(false); return finish() }
                    return capacityError(ctx)
                })
            })
        }
        return output()
        function output() {
            const value = publishSequence(complete ? seq : capacitySequence(seq, ctx, cause), ctx)
            selection.settlePayload(true)
            if (!work.mutation) return finish(value)
            const writes = effects.writes(complete)
            effects.writes = undefined
            if (writes === false) { reportWrites(false); return finish() }
            reportWrites(writes)
            const direct = continueGraphTransition(writes, ctx, effective => {
                const failed = effective ? selection.failure : undefined
                if (failed instanceof PendingFailure) supplyErrorEvidence(work.resultEvidence, certainPoison)
                return collectInputs([PendingFailure.cause(failed), effects.loss], ctx,
                    ([error, loss]) => error && loss ? combineErrors([error, loss]) : error ?? loss)
            })
            return finish(value, undefined, direct)
        }
    }

    intervalMapping(source, payload, choice, cause, effects, window) {
        const { ctx, method } = this, fill = method === "fill", safe = source.maximum <= MAX_ARRAY_LENGTH
        const initial = this.bounds(source.minimum)
        let inputs = combineOperands(source.operands, payload.operands), retirePartition
        let wrote = false, settled
        const checkWrites = () => !safe && effects && (!fill || intervalLimits(this, source).last > MAX_ARRAY_LENGTH)
        const project = node => {
            if (settled) return settled
            const extent = node.length, b = this.bounds(extent), marker = this.failure && missingOutputMarker(this.failure, ctx)
            if (!canSelect(b)) return settled = node
            let mapped
            if (marker && !fill) {
                mapped = uncertainCopy(node, b, marker, ctx)
                if (checkWrites()) wrote = possibleWrites([restrict(node, b.from, b.stop), restrict(node, ...copiedRange(b))], ctx)
            } else {
                const range = intervalRange(method, extent, b.t, b.s, b.E, marker ?? payload.placement)
                // A fill's constant-time write proof must survive narrowing an
                // open source to its final, capacity-safe extent.
                const edit = overwriteLayout((lo, hi) => restrict(node, lo, hi), extent, range, effects && (fill || !safe), ctx)
                mapped = edit.node
                wrote = edit.writes
            }
            const projected = projectCapacity(mapped, ctx, false, cause)
            if (effects) effects.loss = projected.failure
            return settled = projected.node
        }
        let captured = source.node, observedHead, stopSource, chosen, mappedRange, dataReaders
        const readers = () => window ? dataReaders ??= new Set() : undefined
        // Controls affect every window. New predecessor data belongs only to
        // questions on this mapping, including readers issued before refinement.
        const dataChanged = () => {
            if (!window) return this.changed()
            for (const update of dataReaders ?? []) update()
        }
        const selection = this
        function* knownRange(projectWindow = true) {
            if (!mappedRange && !source.node) mappedRange = yield* knownInterval(source, selection, payload, ctx, projectWindow)
            return mappedRange
        }
        const selected = () => {
            if (chosen) return chosen
            stopSource?.()
            if (this.empty) return chosen = source
            const known = finishRange(knownRange(false))
            if (known) {
                chosen = known
                if (!checkWrites() && (fill || !effects)) {
                    source = known
                    inputs = captured = undefined
                    retirePartition?.(known)
                }
                return chosen
            }
            const select = n => {
                if (source.node) return fixed(project(source.node))
                if (safe && (fill || !this.failure)) {
                    const b = this.bounds(n)
                    const range = intervalRange(method, n, b.t, b.s, b.E, this.failure ? missingOutputMarker(this.failure, ctx) : payload.placement)
                    return finishRange(overwriteSequence(source, range, ctx))
                }
                // Failed copies need the presence of both possible ranges.
                // Capacity loss uses the original layout's marker provenance.
                const result = useExtent({ head: empty, tail: empty }, sequenceExtent(source))
                deriveSequenceLayout(result, source, undefined, project, ctx)
                result.point = (i, back) => continueGraphTransition(result.ready, ctx, node => layoutPoint(node, i, back))
                return result
            }
            const size = sequenceExtent(source)
            return chosen = size.minimum === size.maximum ? select(size.minimum) :
                selectedSequence(inputs, size, valueSignal(size.length, ctx), select, ctx)
        }
        const observeSource = () => {
            if (captured || observedHead || fill || this.done || stopSource) return
            const prefix = window && source.padded
            stopSource = observeSequenceLayout(prefix || source, ctx, node => {
                if (prefix) observedHead = node
                else captured = node
                dataChanged()
            })
        }
        const point = (index, back) => {
            let question
            const select = proveSkip => {
                // The outer point reader follows references on its worklist.
                // A skipped point's cause is a placement selection instead;
                // resolve its reference before publishing presence and status.
                const read = (data, index, back) => proveSkip ? pointAt(data, index, back) : data.point(index, back)
                if (chosen && source === chosen) return read(chosen, index, back)
                if (settled) return layoutPoint(settled, index, back)
                const lo = source.minimum, hi = source.maximum
                if (index >= hi) return hole
                const min = this.bounds(lo), max = this.bounds(hi)
                const b = {}
                for (const key of ["t", "T", "s", "S", "e", "E"]) {
                    const lower = key === key.toLowerCase()
                    b[key] = back ? (lower ? max[key] - hi : min[key] - lo) : lower ? min[key] : max[key]
                }
                const i = back ? -1 - index : index
                const at = (j, fromEnd = back) => read(source, fromEnd ? -1 - j : j, fromEnd)
                if (back && index < intervalLimits(this, source).suffix) return at(i)
                const admitted = read => index < lo ? read() : continueGraphTransition(inRange(source, index), ctx,
                    member => member ? read() : hole)
                if (fill) {
                    if (i < b.s || i >= b.E || this.empty) return at(i)
                    if (b.S <= i && i < b.e && !this.values.some(isKnownFailure))
                        return admitted(() => payload.placement)
                } else {
                    const range = copiedIndexes(i, b)
                    if (!range || range[0] === i && range[1] === i || this.empty) return at(i)
                    if (b.T <= i && i - b.t < b.e - b.S && range[0] === range[1]) return admitted(() => at(range[0]))
                    const node = captured ?? (back ? source.tail : observedHead ?? source.head)
                    const base = back ? node.length : 0, old = base + i
                    const first = base + range[0], end = base + range[1] + 1
                    if (old >= 0 && old < node.length && first >= 0 && end <= node.length) {
                        if (question?.first !== first || question.end !== end || question.old !== old) {
                            const alternatives = [restrict(node, old, old + 1), restrict(node, first, end)]
                            const present = possibleWrites(alternatives, ctx)
                            const check = question = { old, first, end, present,
                                skipped: alternatives.every(part => part.skipped === part.length) }
                            if (isPending(present, ctx)) markPromiseHandled(continueGraphTransition(present, ctx, answer => {
                                check.present = answer
                                if (question === check) dataChanged()
                            }), ctx)
                        }
                        if (question.present === false) return hole
                        if (this.failure && lo === hi && question.present === true) return missingOutputMarker(this.failure, ctx)
                        if (proveSkip && index < lo && question.skipped) {
                            // Every admissible source and the unmoved destination are
                            // blocked. Reuse this point question for cause and repair.
                            return knownObstruction(placementFromSelection(this.read(() => select(false), readers()), ctx))
                        }
                    }
                    // For known front coordinates only the candidate source
                    // can fall past a moving end. One width threshold selects
                    // the copied slot or the original, without building a crop.
                    const [target, start, stop] = this.values
                    if (!back && this.done && !this.failure && target >= 0 && start >= 0 && stop >= 0) {
                        const from = start + (index - target)
                        if (index < target || from >= stop || from === index) return at(i)
                        if (from < index) return admitted(() => at(from))
                        return continueGraphTransition(inRange(source, from), ctx, inside => inside ? at(from) : at(i))
                    }
                }
                if (this.done) return read(finishRange(knownRange()) || selected(), index, back)
            }
            return this.read(() => {
                const answer = select(true)
                if (answer !== undefined) return answer
                if (!captured && !observedHead) {
                    observeSource()
                    if (captured || observedHead) return select(true)
                }
            }, readers())
        }
        let seq = finishRange(knownRange(false))
        if (seq && !checkWrites() && (fill || !effects)) {
            source = seq
            inputs = captured = undefined
        }
        if (!seq && (choice.pending || !source.node)) {
            const head = restrict(source.head, 0, Math.min(source.head.length, initial.from))
            seq = useExtent({ head, tail: empty }, sequenceExtent(source))
            selectSequenceLayout(seq, inputs, choice, selected, ctx)
            pointSelection(seq, point, ctx)
            if (!fill) {
                const facts = seq.obstructions = {
                    end: (first, limit) => settled ? first + skippedLength(settled, first, limit) :
                        copySkipEnd(captured ?? observedHead ?? source.head, captured ? this.bounds(captured.length) : frontBounds(this, source), first, limit)
                }
                facts.range = (first, end) => this.read(() => {
                    if (settled) return restrict(settled, first, end)
                    if (this.done) return captureSkippedRange(selected(), first, end, ctx)
                    observeSource()
                    const node = captured ?? observedHead ?? source.head
                    if (end > node.length) return
                    const b = captured ? this.bounds(node.length) : frontBounds(this, source)
                    const window = destinationWindow(b, first, end)
                    if (window) {
                        const [from, stop] = window
                        if (copiedIndexes(from, b)[1] !== from || copiedIndexes(stop - 1, b)[0] !== stop - 1) return
                    }
                    return restrict(node, first, end)
                }, readers())
                // Numeric controls can expose unchanged data without changing
                // the width. Wake an earlier graph query at the same transition.
                facts.observe = (first, end, work, inspect, fail) => {
                    const check = () => {
                        if (!work.open || settled) return
                        observeSource()
                        const node = captured ?? observedHead ?? source.head, limit = Math.min(end, node.length)
                        if (first >= limit) return
                        const b = captured ? this.bounds(node.length) : frontBounds(this, source)
                        const window = destinationWindow(b, first, limit)
                        if (!window) { inspect(node, first, limit); return }
                        const [from, stop] = window
                        inspect(node, first, from)
                        if (work.open) inspect(node, stop, limit)
                        if (!work.open) return
                        const [self, after] = selfCopyRange(b, from, stop)
                        if (self < after) inspect(node, self, after)
                        const known = captured ? stop : firstIndex(from, stop, i => copiedIndexes(i, b)[1] >= node.length)
                        if (work.open && from < known && hasCopyFailure(node, b, from, known)) fail()
                    }
                    return this.observeUntil(() => {
                        check()
                        return !work.open || settled
                    }, undefined, readers())
                }
            }
            const selectionSequence = seq
            const refine = window && (() => {
                source = finishRange(windowPredecessor(source, window, this, ctx)) ?? source
                stopSource?.()
                stopSource = undefined
                captured = source.node
                observedHead = undefined
                inputs = combineOperands(source.operands, payload.operands)
                if (!selectionSequence.operands.child) selectionSequence.operands.select(inputs, ctx)
                const next = this.intervalMapping(source, payload, choice, cause, undefined, window)
                retirePartition(next)
                dataChanged()
                return next
            })
            retirePartition = attachIntervalPartition(seq, source, this, payload, choice, knownRange, selected, refine)
            const { last, suffix } = intervalLimits(this, source)
            seq.tail = restrict(source.tail, Math.max(0, source.tail.length - suffix), source.tail.length)
            if (last < source.maximum) {
                const split = () => [projectEdge(selectionSequence, last, false, true, ctx), dropSequence(source, last, false, ctx)]
                if (last <= source.minimum) seq = concatSequence(...split(), ctx)
                else seq.split = split
            }
            if (!window && seq !== source) seq.captureWindow = function* (first, end, back) {
                if (chosen || settled || selection.done) return
                const request = { first, end, back }
                const masked = yield* windowPredecessor(source, request, selection, ctx)
                if (!masked && pendingBounds(selection) <= 1 && source.minimum === source.maximum) return
                const scoped = selection.intervalMapping(masked ?? source, payload, choice, cause, undefined, request)
                return yield captureWindowSteps(scoped, first, end, back, ctx)
            }
        } else if (!seq) seq = selected()
        if (effects) effects.writes = requiredWrites
        return seq
        function requiredWrites(complete) {
            if (fill) return selection.read(() => {
                if (selection.empty) return false
                if (safe || complete || !checkWrites()) {
                    if (selection.guaranteed) return true
                    if (selection.done) return continueGraphTransition(source.length, ctx, n => canSelect(selection.bounds(n)))
                } else if (selection.done) return layoutWrites()
            })
            if (safe) return copyWrites(selection, source, choice, ctx)
            return continueGraphTransition(choice.pending, ctx, layoutWrites)
        }
        function layoutWrites() {
            return continueGraphTransition(source.ready, ctx, node => {
                project(node)
                return wrote
            })
        }
    }
}

// An unused control may never deliver. Its continuation keeps only this
// conversion owner after a different bound proves the range empty.
function readBound(raw, index, controls) {
    const ctx = controls.operationContext
    const input = numericInput(raw, controls, undefined, numericControl)
    markPromiseHandled(continueGraphTransition(input, ctx, value => {
        const selection = controls.selection
        if (value instanceof PendingFailure && isPending(value.value, ctx)) {
            selection.pendingDiagnostics = (selection.pendingDiagnostics ?? 0) + 1
            markPromiseHandled(continueGraphTransition(value.value, ctx, () => {
                selection.pendingDiagnostics--
                selection.closeControls()
            }, undefined, controls), ctx)
        }
        selection.values[index] = value ?? (index === 2 ? Infinity : 0)
        selection.consider()
    }, undefined, controls), ctx)
}
function prepareInterval(work) {
    const ctx = work.operationContext, method = work.method
    let args = work.args
    const minimum = work.arrayLength ?? ArrayView.minimumLength(work.receiver, ctx)
    const maximum = work.arrayLength ?? ArrayView.maximumLength(work.receiver, ctx)
    if (minimum === maximum) work.arrayLength = minimum
    const selection = new IntervalSelection(method, minimum, maximum, ctx), controls = new OperationOwner(ctx)
    selection.controls = controls
    controls.selection = selection
    controls.release = function () { this.selection = this.preparationFailed = undefined }
    // Once conversion fails, the only successful Complete slice is empty.
    // Its captured exact shape suffices while diagnostics finish collecting.
    const preparedReceiver = Boolean(work.receiverCapture)
    if (method === "slice") controls.preparationFailed = preparedReceiver ? () => work.preparationFailed() : function () {
        this.failed = true
        this.selection.changed()
    }
    if (method === "fill") controls.preparationFailed = function () {
        this.failed = true
        this.selection.settlePayload()
    }
    const argIndex = index => method === "slice" ? index - 1 : index
    const primitive = index => { const value = args[argIndex(index)]; return value === null ||
        typeof value !== "object" && typeof value !== "function" }
    const order = [...selection.indexes.filter(primitive), ...selection.indexes.filter(i => !primitive(i))]
    selection.consider()
    for (const index of order) {
        if (selection.done) break
        readBound(work.takeArgument(argIndex(index), args), index, controls)
    }
    if (selection.empty) {
        for (let i = 0; i < args.length; i++) work.discardArgument(i)
        args = undefined
        return minimum !== maximum ? selection : emptyRange
    }
    const filling = method === "fill"
    const usesPayload = filling && !controls.failed && !selection.values.some(isKnownFailure)
    if (filling && !usesPayload) work.discardArgument(0)
    if (selection.requiredFailure && method !== "copyWithin" && work.mode === CHAIN_MODE.Complete) {
        work.preparationFailed()
        return selection.failure
    }
    const payload = usesPayload ? arrayInput(work.prepareArgument(0, args), ctx) : undefined
    args = undefined
    if (selection.done && !selection.failure && minimum === maximum)
        return selection.arguments(minimum, payload)
    if (selection.done && !selection.failure) {
        const [target, start, end] = selection.values, width = end - start
        const prefix = ArrayView.prefixLength(work.receiver, ctx)
        if (start >= 0 && end <= prefix && width >= 0 &&
            (method === "slice" || !broadRange(width, work.receiver, minimum, ctx) &&
                (method !== "copyWithin" || target >= 0 && target + width <= prefix))) {
            const selected = selection.arguments(minimum, payload)
            if (method === "slice" || work.mode !== CHAIN_MODE.Complete || maximum <= MAX_ARRAY_LENGTH) return selected
            if (method === "fill" || !work.mutation) {
                const checked = checkArrayCapacity(MAX_ARRAY_LENGTH, work, () => selected)
                if (isPending(checked, ctx) && !preparedReceiver) {
                    const stop = supplySuccessorEvidence(work, query => {
                        query.inspectArrayRange(work.receiver, 0, selected.at)
                        query.inspectArrayRange(work.receiver, selected.at + selected.count, MAX_ARRAY_LENGTH)
                    })
                    markPromiseHandled(continueGraphTransition(checked, ctx, stop), ctx)
                }
                return checked
            }
            // Even on an oversized receiver a copy between two hole ranges
            // is a no-op. Only those two ranges can prescribe a write.
            return ArrayView.resolveInRange(work.receiver, MAX_ARRAY_LENGTH, work, over => !over ? selected : runArrayStep(work, () => {
                const read = first => captureLayout(work.receiver, ctx, minimum, first, first + width)
                const writes = possibleWrites([read(start), read(target)], ctx)
                return continueGraphTransition(writes, ctx, effective => effective ? capacityError(ctx) : emptyRange)
            }))
        }
    }
    if (usesPayload) {
        // A partial result owns its input after the invocation hands it out.
        // Fixed Complete ranges finish control preparation inside the call.
        selection.payloadInput = work.argumentInput(0, work.mode !== CHAIN_MODE.Complete || minimum !== maximum)
        selection.payload = payload
        selection.settlePayload()
    }
    if (work.mode === CHAIN_MODE.Complete && (!selection.done || selection.failure) && (method !== "slice" || preparedReceiver)) {
        if (method !== "slice" && !preparedReceiver)
            supplyErrorEvidence(work.mutation ? work.scopeEvidence : work.resultEvidence, query =>
                selection.observeUnchanged((first, end) => work.receiver && query.inspectArrayRange(work.receiver, first, end), query))
        if (minimum !== maximum) {
            const sequence = captureOrder(work.receiver, ctx)
            if (sequence) {
                const release = selection.observeExtent(sequence)
                if (release) releaseOnClose(controls, release)
            }
            else markPromiseHandled(ArrayView.resolveLength(work.receiver, controls, n => selection.extent(n, n)), ctx)
        }
        return selection.read(() => {
            if (!selection.done) return
            if (method === "copyWithin" && selection.failure) return selection
            if (selection.minimum !== selection.maximum) return selection
            work.arrayLength = selection.minimum
            if (selection.empty) return emptyRange
            if (selection.failure) { work.preparationFailed(); return selection.failure }
            return minimum === maximum ? selection.arguments(minimum, selection.payload) : selection
        })
    }
    return selection
}

function intervalMethod(range, work, finish, reportWrites) {
    if (range instanceof IntervalSelection) return range.publish(work, finish, reportWrites)
    const { method, operationContext: ctx, mutation } = work
    const { at, first, count, payload } = range
    const length = work.arrayLength ?? ArrayView.minimumLength(work.receiver, ctx)
    const region = ArrayView.region(work.receiver, ctx), prefix = ArrayView.prefixLength(work.receiver, ctx)
    const regional = (region?.layout || region?.placements) && (!prefix || length > MAX_ARRAY_LENGTH)
    const capture = (lo, hi) => captureLayout(work.receiver, ctx, length, lo, hi)
    if (method === "slice") {
        if (!regional || first + count <= prefix || !region.pending && work.arrayLength !== undefined && length <= MAX_ARRAY_LENGTH)
            return finish(sliceOutput(work.receiver, first, first + count, ctx))
        if (work.mode === CHAIN_MODE.Complete && count > MAX_ARRAY_LENGTH) return capacityError(ctx)
        const copy = projectCapacity(capture(first, first + count), ctx)
        return finish(publishLayout(copy.node, ctx), undefined, copy.failure)
    }
    if (!count && mutation) { reportWrites(false); return finish() }
    if (regional || broadRange(count, work.receiver, length, ctx)) {
        const source = !payload && capture(0, length)
        const edit = overwriteLayout(source ? (lo, hi) => restrict(source, lo, hi) : capture, length, range, mutation, ctx)
        return finishLayout(edit.node, edit.writes, work, finish, reportWrites)
    }

    // A local copy captures its source before inspecting or replacing the
    // destination. Stop the write test at the first established presence.
    let entries = payload ? new Array(count).fill(payload) : createRemap(work.receiver, ctx, first, first + count)
    try {
        if (mutation) {
            const pending = []
            const present = p => {
                const found = resolvePlacementPresence(p, ctx, placementPresent)
                if (isPending(found, ctx)) pending.push(found)
                return found === true
            }
            let writes = Boolean(payload) || Object.values(entries).some(present)
            for (let i = at; !writes && i < at + count; i++) writes = present(readLanguagePlacement(work.receiver, i, ctx))
            reportWrites(writes || anyPresent(pending, ctx))
        }
        return finish(runArrayStep(work, () => createRangeOutput(at, entries, work)))
    } finally { entries = undefined }
}

function finishLayout(node, writes, work, finish, reportWrites) {
    const ctx = work.operationContext
    if (work.mode === CHAIN_MODE.Complete && node.length > MAX_ARRAY_LENGTH)
        return continueGraphTransition(!work.mutation || writes, ctx, effective => {
            if (effective) return capacityError(ctx)
            reportWrites(false)
            return finish()
        })
    if (work.mutation) {
        reportWrites(writes)
        if (writes === false) return finish()
    }
    const projected = projectCapacity(node, ctx)
    return finish(publishLayout(projected.node, ctx), undefined, projected.failure)
}

export { intervalMethod, finishLayout, prepareInterval, broadRange, normalizeIndex }
