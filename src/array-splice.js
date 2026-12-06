import { MAX_ARRAY_LENGTH, MAX_COUNT, anyPresent, capacityCause, capacityError, denseLayout, inheritSpliceSlots, join,
    layoutFromRemap, materializeIndividualSlots, missingOutputMarker, reportCapacityLoss, restrict, span } from "./array-layout.js"
import { combineOperands, retainOperands, SelectedOperands, selectionReceipt, shareSelection } from "./array-sequence-layout.js"
import { hole, afterFailedWidth, capacitySequence, captureSequence, concatSequence, denseSequence, displacedRange, edgeWindow, fixed, inRange,
    obstructedSequence, publishSequence, valueSignal, layoutPoint, maskStoredPrefix, PrefixDrop,
    hasUnmarkedRange, selectedExtent, selectedSequence, SelectionQuestions, sequenceExtent, takeSequence, dropSequence, undecidedCut } from "./array-sequence.js"
import { fixedWidth, projectedCount, sumExtent, widthInRange } from "./array-width.js"
import { arrayInput } from "./array-remap.js"
import { fixedEdit, replaceRange } from "./array-layout-methods.js"
import { ArrayView } from "./array-view.js"
import { ArrayRegion } from "./array-region.js"
import { broadRange, normalizeIndex } from "./array-interval.js"
import { CHAIN_MODE } from "./chain.js"
import { combineErrors } from "./error.js"
import { certainPoison, supplyErrorEvidence, supplySuccessorEvidence } from "./error-evidence.js"
import { collectInputs, continueGraphTransition, decideInputs } from "./internal-step.js"
import { isPending } from "./language-values.js"
import { isNumericPrimitive, numericControl, toIntegerOrInfinity } from "./language-conversion.js"
import { isKnownFailure, PendingFailure, retainPlacement } from "./property-versions.js"
import { OperationOwner, releaseOnClose } from "./operation-lifecycle.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { checkArrayCapacity, numericInput, runArrayStep } from "./array-methods.js"

function replacesPrefixRange(start, count, width, work) {
    const ctx = work.operationContext, length = ArrayView.prefixLength(work.receiver, ctx)
    return work.method === "splice" && length > 0 && typeof start === "number" && start >= 0 &&
        count === width && start + count <= length && !broadRange(count, work.receiver, length, ctx)
}

// Kept length is nondecreasing in source length for a fixed signed start
// and count. A failed control can only succeed where it removes no slots.
function cannotFitInsertion(length, start, count, width, maximum) {
    const at = typeof start === "number" ? normalizeIndex(start, length) : 0
    const cut = isKnownFailure(start) || isKnownFailure(count) ? 0 :
        Math.min(length - at, typeof count === "number" ? count : length)
    return width > maximum - (length - cut)
}

function inspectInsertions(inserted, query) {
    for (const placement of inserted) {
        if (!query.open) return
        query.visitPlacement(placement)
    }
}

// While Complete splice waits for its cut, every success includes the new
// placements and the retained prefix. Failure poisons the selected scope.
function waitForSpliceControls(inputs, inserted, length, select, work) {
    let changes, pending = true
    const stop = supplySuccessorEvidence(work, query => {
        inspectInsertions(inserted, query)
        if (!query.open || length === undefined || work.receiverCapture) return
        changes ??= new SelectionQuestions()
        changes.observeUntil(() => {
            if (!pending || !work.receiver) return true
            const [at, cut] = inputs
            if (typeof at !== "number" && cut !== 0) return false
            query.inspectArrayRange(work.receiver, 0, cut === 0 ? length : at)
            return true
        }, query)
    })
    return decideInputs(inputs, work.operationContext, values => {
        const command = select(values)
        if (command !== undefined) { pending = false; stop() }
        changes?.changed()
        return command
    }, work)
}

function prepareSpliceArguments(work) {
    let args = work.args
    const ctx = work.operationContext, controls = new OperationOwner(ctx)
    const length = work.arrayLength ?? ArrayView.readyLength(work.receiver, ctx)
    work.arrayLength = length
    const maximum = length ?? ArrayView.maximumLength(work.receiver, ctx)
    const width = Math.max(0, args.length - 2), inserted = []
    const immediate = args.length >= 2 && isNumericPrimitive(args[1]) ? toIntegerOrInfinity(args[1], work) : undefined
    const zero = !args.length || immediate <= 0
    const read = index => numericInput(work.takeArgument(index, args), controls, 0, numericControl)
    const start = !maximum || !width && zero ? 0 : continueGraphTransition(read(0), ctx,
        at => length === undefined ? at : normalizeIndex(at, length), undefined, controls)
    const count = zero || !maximum || typeof start === "number" && start >= maximum ? 0 :
        args.length === 1 ? Infinity : immediate ?? continueGraphTransition(read(1), ctx,
            n => typeof n === "number" ? Math.max(0, n) : n, undefined, controls)
    const complete = work.mode === CHAIN_MODE.Complete
    const needsStart = complete && width && isPending(count, ctx) && isPending(start, ctx)
    const nonempty = length === undefined && needsStart ? ArrayView.captureInRange(work.receiver, 0, ctx, controls) : undefined
    const inputs = [start, count, nonempty]
    const select = ([at, cut, present]) => {
        if (present === false) at = cut = 0
        if (typeof at === "number" && at >= maximum) cut = 0
        if (!width && cut === 0) at = 0
        const command = { start: at, count: cut, width, inserted, length, controls }
        if (!complete) return command
        const minimum = length ?? ArrayView.minimumLength(work.receiver, ctx)
        const failed = minimum > 0 && (isKnownFailure(at) && (width || typeof cut === "number" && cut > 0 || isKnownFailure(cut)) ||
            isKnownFailure(cut) && typeof at === "number" && normalizeIndex(at, minimum) < minimum)
        if (failed || !work.receiverCapture && cannotFitInsertion(minimum, at, cut, width, MAX_ARRAY_LENGTH)) {
            work.discardArgumentsFrom(2)
            inserted.length = 0
            const size = failed || length !== undefined || typeof at === "number" && typeof cut === "number" ?
                fixedWidth(minimum) : ArrayView.captureExtent(work.receiver, ctx, MAX_COUNT)
            const selected = spliceCut(size, at, cut, width, false, ctx)
            const failure = controlFailure(continueGraphTransition(selected, ctx, cutOf), controls, ctx)
            if (!isPending(failure, ctx)) return failure ?? capacityError(ctx)
            work.preparationFailed()
            return new PendingFailure(continueGraphTransition(failure, ctx, error =>
                PendingFailure.cause(error) ?? capacityError(ctx)), ctx)
        }
        if (length !== undefined ? isPending(at, ctx) || isPending(cut, ctx) :
            needsStart && isPending(at, ctx) && isPending(cut, ctx)) return
        return command
    }
    const selected = select(inputs)
    if (!isKnownFailure(selected))
        for (let i = 2; i < args.length; i++) inserted.push(arrayInput(work.prepareArgument(i, args), ctx))
    args = undefined
    return selected ?? waitForSpliceControls(inputs, inserted, length, select, work)
}

function prepareSpliceCapacity(command, work) {
    const { length, start, count, width, inserted } = command, ctx = work.operationContext
    if (work.mode !== CHAIN_MODE.Complete || length !== undefined ||
        ArrayView.maximumLength(work.receiver, ctx) <= MAX_ARRAY_LENGTH || !replacesPrefixRange(start, count, width, work))
        return command
    const checked = checkArrayCapacity(MAX_ARRAY_LENGTH, work, () => command)
    if (isPending(checked, ctx)) {
        const stop = supplySuccessorEvidence(work, query => {
            inspectInsertions(inserted, query)
            query.inspectArrayRange(work.receiver, 0, start)
            query.inspectArrayRange(work.receiver, start + count, MAX_COUNT)
        })
        markPromiseHandled(continueGraphTransition(checked, ctx, stop), ctx)
    }
    return checked
}

const cutOf = choice => choice.cutResult
const prefixExtent = choice => choice.prefix
const suffixExtent = choice => choice.after
const failureOf = cut => cut.failure

function controlFailure(cut, controls, ctx) {
    const failure = continueGraphTransition(cut, ctx, failureOf)
    markPromiseHandled(continueGraphTransition(failure, ctx, error => continueGraphTransition(
        PendingFailure.cause(error), ctx, () => controls.close())), ctx)
    return failure
}

const KEEP_ALL_SLOTS = 0
const deleteLimit = count => isKnownFailure(count) ? 0 : count
const removesNothing = count => deleteLimit(count) === KEEP_ALL_SLOTS

// Before start, a zero or failed count already rules out removing any data.
// A failed count can still obstruct old occurrences once their side is known.
// These shared numeric receipts can outlive every use of the source data.
function spliceBounds(size, selected, raw, hasInsertions, positional, ctx) {
    const start = valueSignal(selected, ctx)
    if (!start.pending) return { first: removesNothing(raw.value) ? raw.value : selected, start }
    const deletion = () => raw.pending ? MAX_COUNT : Math.min(MAX_COUNT, deleteLimit(raw.value))
    let kept, first = selected
    if (removesNothing(raw.value)) first = raw.value
    else if (raw.pending) first = decideInputs([selected, raw.pending], ctx, ([s]) => {
        if (removesNothing(raw.value)) return raw.value
        if (!isPending(s, ctx)) return s
        if (!raw.pending) kept?.refineDeletion(size, deletion())
    })
    kept = selectedExtent(first, choice => removesNothing(choice) ? size : choice.kept ?? sumExtent(choice.prefix, choice.after, ctx),
        size, ctx, deletion)
    const failedCount = positional ? selected : KEEP_ALL_SLOTS
    const old = hasInsertions && (first === selected ? start : valueSignal(continueGraphTransition(first, ctx,
        choice => isKnownFailure(choice) ? failedCount : choice), ctx))
    return { first, start, count: raw, kept, old }
}

// A pending delete count only selects from the suffix. The established
// prefix belongs to the output, and can retire before the removed result.
function captureSpliceSource(receiver, start, count, dense, options, ctx) {
    const sequence = captureSequence(receiver, ctx, options)
    if (sequence.node?.length && typeof start === "number" && start > 0 && isPending(count, ctx)) {
        const length = Math.min(start, sequence.node.length)
        const prefix = restrict(sequence.node, 0, length)
        const array = materializeIndividualSlots(dense ? denseLayout(prefix, ctx) : prefix, ctx)
        if (array) return {
            source: fixed(join(span(length), restrict(sequence.node, length, sequence.node.length))),
            borrowed: { source: array, range: ArrayView.borrowPrefix(array, length, ctx) },
        }
    }
    return { source: sequence }
}

function publishRemoved(sequence, work, cause, ctx) {
    if (work.mode === CHAIN_MODE.Complete && sequence.maximum > MAX_ARRAY_LENGTH)
        return continueGraphTransition(inRange(sequence, MAX_ARRAY_LENGTH), ctx, over =>
            over ? cause() : work.retainOutput(publishSequence(sequence, ctx)))
    return work.retainOutput(publishSequence(sequence, ctx))
}

function beforeStart(source, at, ctx) {
    return at < 0 ? dropSequence(source, -at, true, ctx) : takeSequence(source, at, false, ctx)
}

function fromStart(source, at, ctx) {
    return at < 0 ? takeSequence(source, -at, true, ctx) : dropSequence(source, at, false, ctx)
}

function failedPrefix(source, choice, ctx) {
    return selectedSequence(source.operands, sequenceExtent(source), choice.deletion, cut =>
        cut.obstruction ? obstructedSequence(sequenceExtent(source), cut.obstruction, ctx) :
            afterFailedWidth(source, choice.insertFailure && cut.failure, ctx), ctx, choice.blocksOld)
}

function selectedSuffix(rest, decision, extent, history, ctx, cap = MAX_COUNT) {
    let after
    after = selectedSequence(rest.operands, extent, decision, cut => {
        if (after) after.capturePoint = after.projectChoice = after.rearCandidates = after.rearSource = after.prefixData = undefined
        if (cut.error) return obstructedSequence(extent, cut.error, ctx)
        const kept = dropSequence(rest, cut.limit, false, ctx)
        return cap === MAX_COUNT ? kept : takeSequence(kept, cap, false, ctx)
    }, ctx)
    if (decision.pending) {
        after.decisions = history
        after.prefixData = rest.head.stored || rest.head.shared || rest.prefixData
        // A fixed drop commutes with this front deletion and shortens any
        // earlier take. Follow contiguous captured prefix data across cuts.
        // A predecessor with no such prefix can await its own selection.
        after.projectChoice = (size, count, back, take) => {
            if (take && !back) return selectedSuffix(rest, decision, size, history, ctx, Math.min(cap, count))
            if (!take && !back && (rest.head.length || after.prefixData)) return new PrefixDrop(rest,
                data => selectedSuffix(data, decision, size, history, ctx, cap === MAX_COUNT ? cap : cap - count))
            if (!take && back && rest.tail.length) return selectedSuffix(dropSequence(rest, count, true, ctx),
                decision, size, history, ctx, cap === MAX_COUNT ? cap : cap - count)
        }
        if (cap === MAX_COUNT && (rest.rearSource || rest.rearCandidates)) after.rearSource = rest
        if (after.rearSource || rest.head.stored || rest.head.shared) after.rearCandidates = (count, previous) => {
            // At zero deletion the selected tail starts earliest in the
            // predecessor. Every larger deletion moves that boundary right.
            const data = previous ?? rest
            const masked = maskStoredPrefix(data, Math.min(cap, rest.minimum) - count, ctx) ?? data
            const sequence = selectedSuffix(masked, decision, extent, history, ctx, cap)
            if (decision.pending) {
                sequence.rearWindow = count
                shareSelection(sequence, after.rearMasks ??= new Map(), count)
            }
            return sequence
        }
        if (cap !== MAX_COUNT) return after
        // For a contiguous suffix, its exclusive source end stays fixed. A
        // front position names no single old occurrence until the width is
        // exact. A failed cut can establish a structural marker earlier.
        const anchored = rest.node || rest.trailing
        if (anchored) after.trailing = suffixFailures(rest.trailing, decision, ctx)
        after.capturePoint = (index, back) => {
            const ownsHead = rest.head.stored || rest.head.shared
            if (!back && after.trailing && !ownsHead) return captureTrailingPoint(after, index, ctx)
            if (!rest.operands || !back && !ownsHead) return
            const candidates = back ? edgeWindow(rest, index, index + 1, true, ctx) :
                dropSequence(rest, index, false, ctx)
            return captureSuffixPoint(candidates, decision, extent, index, back, ctx)
        }
    }
    return after
}

function suffixFailures(previous, decision, ctx) {
    const failed = continueGraphTransition(decision.pending, ctx, () => Boolean(decision.value.error))
    const prior = previous && continueGraphTransition(previous.pending, ctx, () => previous.value)
    return valueSignal(anyPresent([prior, failed], ctx), ctx)
}

function captureTrailingPoint(source, index, ctx) {
    const release = retainOperands(source.operands, ctx), failed = source.trailing
    const placement = decideInputs([source.length, failed.pending, inRange(source, index)], ctx, ([n, _, present]) => {
        if (present === false) return hole
        if (failed.value) return source.point(index, false)
        if (typeof n !== "number") return
        if (index >= n) return hole
        if (failed.value === false) return continueGraphTransition(source.ready, ctx, node => layoutPoint(node, index, false))
        return source.point(n - index - 1, true)
    })
    return { placement, release }
}

function captureSuffixPoint(candidates, decision, extent, index, back, ctx) {
    const release = retainOperands(candidates.operands, ctx)
    const placement = continueGraphTransition(decision.pending, ctx, () => {
        const cut = decision.value
        if (cut.error) return continueGraphTransition(inRange(extent, index), ctx, present =>
            present ? missingOutputMarker(cut.error, ctx) : hole)
        return back ? continueGraphTransition(inRange(extent, index), ctx, present =>
            present ? candidates.point(0, true) : hole) : candidates.point(cut.limit, false)
    })
    return { placement, release }
}

// Only mutating splice owes removed data. A known start drops the prefix
// immediately and a zero or failed count drops every remaining candidate.
function captureRemoved(candidate, first, work, cause, ctx) {
    const publish = () => publishRemoved(candidate, work, cause, ctx)
    if (removesNothing(first)) {
        candidate = fixed(span(0))
        return publish
    }
    let held = new SelectedOperands(candidate.operands)
    function narrow(next) {
        candidate = next
        held.select(next.operands, ctx)
    }
    const ready = continueGraphTransition(first, ctx, choice => {
        if (removesNothing(choice) || isKnownFailure(choice.start)) return narrow(fixed(span(0)))
        narrow(fromStart(candidate, choice.start, ctx))
        return continueGraphTransition(choice.removal, ctx, value =>
            narrow(takeSequence(candidate, deleteLimit(value), false, ctx)), undefined, work)
    }, undefined, work)
    const release = retainOperands(held, ctx)
    releaseOnClose(work, () => { release(); held = candidate = undefined })
    return () => continueGraphTransition(ready, ctx, publish)
}

function streamingSpliceResult(failure, capacity, removed, work) {
    const ctx = work.operationContext
    return () => {
        const cause = continueGraphTransition(failure, ctx, error => {
            if (!(error instanceof PendingFailure)) return error
            supplyErrorEvidence(work.resultEvidence, certainPoison)
            return error.value
        })
        return collectInputs([cause, capacity], ctx, ([error, loss]) =>
            error && loss ? combineErrors([error, loss]) : error ?? loss ?? removed())
    }
}

function spliceCapacity(source, selected, cut, count, width, cause, ctx) {
    const boundary = MAX_ARRAY_LENGTH - width
    // If the insertion fits, only original slots from [MAX-width+d, MAX)
    // can move into the virtual tail after deleting d. A count extending
    // beyond the end leaves no old suffix to displace.
    const lost = [continueGraphTransition(selected, ctx, s => inRange(s.prefix, boundary))]
    if (!isKnownFailure(count) && !(typeof count === "number" && count >= width)) {
        const fringe = displacedRange(source, width, ctx)
        lost.push(continueGraphTransition(cut, ctx, c => !c.error && c.limit < width &&
            hasUnmarkedRange(dropSequence(fringe, c.limit, false, ctx), ctx)))
    }
    if (width > MAX_COUNT - source.maximum) {
        const at = continueGraphTransition(selected, ctx, choice => choice.start)
        const amount = continueGraphTransition(cut, ctx, choice => choice.limit)
        lost.push(collectInputs([source.length, at, amount], ctx, ([n, start, count]) =>
            cannotFitInsertion(n, start, count, width, MAX_COUNT)))
    }
    return reportCapacityLoss(anyPresent(lost, ctx), cause, ctx)
}

function spliceArray({ start, count, inserted, width, length, controls }, work, finish) {
    const ctx = work.operationContext, complete = work.mode === CHAIN_MODE.Complete
    if (length === undefined && replacesPrefixRange(start, count, inserted.length, work)) {
        controls.close()
        return replaceRange(work, start, inserted, finish)
    }
    if (length === undefined || !complete &&
        (isPending(start, ctx) || isPending(count, ctx) || isKnownFailure(start) || isKnownFailure(count)))
        return spliceSequence(start, count, inserted, controls, work, finish)
    return runArrayStep(work, () => {
        controls.close()
        const at = start, cut = Math.min(count, length - at)
        const kept = length - cut
        if (complete && width > MAX_ARRAY_LENGTH - kept) {
            inserted.length = 0
            return capacityError(ctx)
        }
        return fixedEdit(work, length, at, cut, inserted, finish)
    })
}

// Split a symbolic length from its anchored end. The insertion and both
// retained sides have separate membership; the removed result owns its cut.
function spliceSequence(start, count, values, controls, work, finish) {
    const ctx = work.operationContext
    let omitStart, omitEnd
    if (!work.mutation && typeof start === "number" && typeof count === "number" && count > 0) {
        const minimum = ArrayView.minimumLength(work.receiver, ctx)
        omitStart = normalizeIndex(start, ArrayView.maximumLength(work.receiver, ctx))
        const earliest = normalizeIndex(start, minimum)
        omitEnd = earliest + Math.min(count, minimum - earliest)
    }
    const dense = work.method === "toSpliced"
    const complete = work.mode === CHAIN_MODE.Complete, sequential = work.mode === CHAIN_MODE.Sequential
    // A failed start with a required cut or insertion succeeds only on empty
    // input. A failed count succeeds only when the start reaches the end.
    let limit
    if (complete && isKnownFailure(start) && (values.length || typeof count === "number" && count > 0 || isKnownFailure(count))) limit = 0
    else if (complete && isKnownFailure(count) && typeof start === "number") limit = Math.max(0, start)
    const { source, borrowed } = captureSpliceSource(work.receiver, start, count, dense,
        { omitStart, omitEnd, limit, keepExtent: limit !== undefined }, ctx)
    const added = fixed(layoutFromRemap(values))
    const width = values.length
    const coordinates = sequenceExtent(source)
    values.length = 0
    values = undefined
    // A zero-width, zero-deletion splice still prescribes its length write.
    if (!width && typeof count === "number" && count <= 0) start = 0
    else if (!width && isPending(start, ctx) && isPending(count, ctx))
        start = decideInputs([start, count], ctx, ([at, n]) =>
            typeof n === "number" && n <= 0 ? 0 : isPending(at, ctx) ? undefined : at)
    if (!source.minimum && isPending(start, ctx))
        start = decideInputs([start, inRange(source, 0)], ctx, ([at, nonempty]) =>
            nonempty === false ? 0 : isPending(at, ctx) ? undefined : at)
    const raw = valueSignal(count, ctx)
    const selected = spliceCut(coordinates, start, count, width, sequential, ctx, raw)
    // Complete publishes this order only after it fits. A successful insertion
    // keeps all new occurrences even before their positions are determined.
    const positional = !sequential && (complete || width <= MAX_COUNT - source.maximum)
    const bounds = spliceBounds(coordinates, selected, raw, width > 0, positional, ctx)
    const cut = continueGraphTransition(selected, ctx, cutOf)
    const history = (source.node || source.decisions) && captureCutHistory(source.decisions, cut, ctx)
    const order = spliceOrder(source, added, selected, bounds, coordinates, history, positional, ctx)
    if (history && !order.node) order.decisions = history
    if (typeof start === "number" && start >= 0 && typeof count === "number" && count >= 0 &&
        start + count <= source.head.length && order.head.length === source.head.length - count + width)
        inheritSpliceSlots(order.head, source.head, added.node, ctx)
    const output = dense ? denseSequence(order, ctx) : order
    const failure = controlFailure(cut, controls, ctx)
    const cause = capacityCause(ctx)
    const removed = work.mutation && captureRemoved(source, bounds.first, work, cause, ctx)
    if (complete) {
        // Until whole-Array validation succeeds there is no public destination
        // for these operands. The removed result has its own restricted use.
        const release = retainOperands(output.operands, ctx)
        const releasePrefix = borrowed && retainPlacement({ present: true, value: borrowed.source }, ctx)
        if (!work.mutation) work.releaseReceiverLeases()
        const capacity = inRange(output, MAX_ARRAY_LENGTH)
        const stopInspecting = !isKnownFailure(failure) && capacity !== true &&
            (isPending(failure, ctx) || isPending(capacity, ctx)) && supplySuccessorEvidence(work, query => {
                if (borrowed) query.inspectArrayRange(borrowed.source, 0, borrowed.range.length)
                ArrayRegion.inspectEvidence(output, undefined, query)
            })
        return decideInputs([failure, capacity], ctx, ([error, over]) => {
            if (!isKnownFailure(error) && over !== true && (isPending(error, ctx) || isPending(over, ctx))) return
            if (stopInspecting) stopInspecting()
            if (isKnownFailure(error) || over === true) {
                release?.()
                releasePrefix?.()
                if (isPending(error, ctx))
                    return new PendingFailure(continueGraphTransition(error, ctx, reason =>
                        PendingFailure.cause(reason) ?? cause()), ctx).outcome(work)
                return error instanceof PendingFailure ? error.outcome(work) : error ?? cause()
            }
            try { return finish(publishSequence(output, ctx, undefined, borrowed), removed) }
            finally { release?.(); releasePrefix?.() }
        })
    }
    const view = publishSequence(capacitySequence(output, ctx, cause), ctx, undefined, borrowed)
    if (!work.mutation) return finish(view)
    const capacity = width && output.maximum > MAX_ARRAY_LENGTH ?
        spliceCapacity(source, selected, cut, count, width, cause, ctx) : undefined
    return finish(view, streamingSpliceResult(failure, capacity, removed, work))
}

function captureCutHistory(previous, cut, ctx) {
    if (!isPending(cut, ctx)) return previous
    const entry = { open: true, previous: undecidedCut(previous) }
    markPromiseHandled(continueGraphTransition(cut, ctx, () => {
        entry.open = false
        entry.previous = undecidedCut(entry.previous)
    }), ctx)
    return entry
}

// The cut contains widths and control outcomes only. Old data, insertions,
// and the removed result can each release their own range independently.
function spliceCut(size, start, count, width, sequential, ctx, raw) {
    return continueGraphTransition(start, ctx, at => {
        at ??= 0
        const failed = isKnownFailure(at)
        const prefix = failed ? size : at < 0 ? projectedCount(size, at, ctx) : projectedCount(size, 0, ctx, 0, at)
        const rest = failed ? size : at < 0 ? projectedCount(size, 0, ctx, 0, -at) : projectedCount(size, -at, ctx)
        const maximum = rest.maximum
        // A count delivered before start already selects a concrete cut.
        const removal = removalForSuffix(rest, maximum, raw && !raw.pending ? raw.value : count, ctx)
        const cutResult = continueGraphTransition(removal, ctx, value => {
            const rejected = isKnownFailure(value)
            const amount = deleteLimit(value)
            const cause = failed && rejected ? PendingFailure.combine([at, value], ctx) : failed ? at : rejected ? value : undefined
            const relevant = rejected || failed && (width || amount)
            const failure = relevant && cause ? continueGraphTransition(inRange(rest, 0), ctx,
                present => present ? cause : undefined) : undefined
            return { limit: failed ? 0 : amount,
                error: !failed && rejected ? value : undefined, failure,
                obstruction: failed && (amount || rejected) ? cause : undefined }
        })
        const deletion = valueSignal(cutResult, ctx)
        let after
        if (failed) after = fixedWidth(0)
        else {
            const surviving = cut => projectedCount(rest, -cut.limit, ctx)
            if (!deletion.pending) after = surviving(deletion.value)
            else {
                after = selectedExtent(cutResult, surviving, rest, ctx)
            }
        }
        const kept = !failed && at < 0 ? selectedExtent(cutResult, cut => projectedCount(size, -Math.min(-at, cut.limit), ctx),
            size, ctx, () => -at) : undefined
        return { start: at, prefix, rest, after, kept, removal, deletion, cutResult, blocksOld: failed && sequential && width > 0,
            insertFailure: failed && sequential && continueGraphTransition(cutResult, ctx, failureOf) }
    })
}

// Both readers share the cut. An Unordered reader of only old occurrences
// retains these operands. The positional result transfers its own inputs.
class SpliceRanges extends SelectedOperands {
    constructor(source, ctx, history) {
        super(source.operands)
        this.history = history
        this.source = source
        this.ctx = ctx
    }
    read = (choice, added) => {
        if (this.source) {
            if (choice === KEEP_ALL_SLOTS) return this.source
            this.prefix = isKnownFailure(choice.start) ? failedPrefix(this.source, choice, this.ctx) : beforeStart(this.source, choice.start, this.ctx)
            this.after = !choice.after.maximum ? fixed(span(0)) :
                selectedSuffix(fromStart(this.source, choice.start, this.ctx), choice.deletion, choice.after, this.history, this.ctx)
            this.source = undefined
            this.pointInputs = undefined
            this.select(combineOperands(this.prefix.operands, this.after.operands), this.ctx)
        }
        const prefix = added ? concatSequence(this.prefix,
            afterFailedWidth(added, choice.insertFailure, this.ctx, choice.blocksOld && this.prefix.minimum > 0), this.ctx) : this.prefix
        const options = choice.kept && { extent: projectedCount(choice.kept, added?.maximum ?? 0, this.ctx) }
        const joined = concatSequence(prefix, this.after, this.ctx, options)
        if (added && this.order) {
            this.order.capturePoint = joined.capturePoint
            this.order.failureMembers = undefined
            this.order = undefined
        }
        return joined
    }

    capturePoint = (index, back) => {
        const source = this.source, inputs = this.pointInputs
        if (!inputs || index >= source.maximum + inputs.added.length) return
        const { added, start, count } = inputs
        return captureSplicePoint(source, added, start, count, index, back, this.ctx)
    }
}

// A near old slot keeps its offset. Across the insertion the old offset is
// q - W + D. Keep that window in predecessor coordinates. Its other end
// remains addressable when a clipped deletion leaves a known prefix.
function captureSplicePoint(source, added, start, count, index, back, ctx) {
    const size = sequenceExtent(source), width = added.length, offset = index - width
    const firstAdded = Math.max(0, index - size.maximum), endAdded = Math.min(width, index + 1)
    let insertion = fixed(back ? restrict(added, width - endAdded, width - firstAdded) : restrict(added, firstAdded, endAdded))
    let near = edgeWindow(source, index, index + 1, back, ctx)
    let far = offset < 0 ? fixed(span(0)) : dropSequence(source, offset, back, ctx)
    let base = 0
    source = added = undefined
    const use = new SelectedOperands()
    const retain = () => use.select(combineOperands(near?.operands, combineOperands(insertion?.operands, far?.operands)), ctx)
    function narrow() {
        const value = count.value
        if (!far || offset < 0 || count.pending) return
        const deleted = deleteLimit(value)
        if (back) {
            const limit = deleted + 1
            if (limit < far.maximum && limit <= far.tail.length) {
                base = projectedCount(size, -offset - limit, ctx).length
                far = takeSequence(far, limit, true, ctx)
            } else {
                base = Math.max(0, size.minimum - offset - limit)
                far = dropSequence(far, base, false, ctx)
            }
        } else far = isKnownFailure(value) ? fixed(span(0)) : edgeWindow(far, deleted, deleted + 1, false, ctx)
    }
    narrow()
    retain()
    const release = retainOperands(use, ctx)
    const unwatch = count.pending && (count.watch ??= selectionReceipt(count.pending, ctx))(() => { narrow(); retain() })
    const placement = continueGraphTransition(start.pending, ctx, () => {
        const choice = start.value, nearWidth = back ? choice.after : choice.prefix
        return continueGraphTransition(widthInRange(nearWidth, index), ctx, inside => {
            if (inside) {
                const data = choose(near)
                if (isKnownFailure(choice.start)) return failedPrefix(data, choice, ctx).point(0, back)
                if (!back) return data.point(0, false)
                return continueGraphTransition(choice.cutResult, ctx, cut =>
                    cut.error ? missingOutputMarker(cut.error, ctx) : data.point(0, true))
            }
            return continueGraphTransition(width && widthInRange(nearWidth, offset), ctx, inserted => {
                if (!inserted) return across(choice)
                const data = afterFailedWidth(choose(insertion), choice.insertFailure, ctx, choice.blocksOld && size.minimum > 0)
                return continueGraphTransition(nearWidth.length, ctx, n => data.point(index - n - firstAdded, back))
            })
        })
    })
    return { placement, release }

    function across(choice) {
        near = insertion = undefined
        retain()
        if (isKnownFailure(choice.start)) return back ? failedPrefix(choose(far), choice, ctx).point(0, true) : choose(far).point(0, false)
        return continueGraphTransition(choice.cutResult, ctx, cut => {
            const data = choose(far)
            if (!back && cut.error) return continueGraphTransition(widthInRange(size, offset), ctx,
                present => present ? missingOutputMarker(cut.error, ctx) : hole)
            if (!back) return data.point(0, false)
            const amount = cut.limit
            if (choice.start < 0 || amount <= choice.rest.minimum) return data.point(amount, true)
            // A surviving suffix uses the full delete count. Otherwise its
            // boundary is the end of the old prefix, min(start, N).
            return continueGraphTransition(widthInRange(choice.after, 0), ctx, suffix => suffix ? data.point(amount, true) :
                continueGraphTransition(base, ctx, from =>
                    takeSequence(data, Math.max(0, choice.start - offset - from), false, ctx).point(0, true)))
        })
    }
    function choose(part) {
        unwatch?.()
        use.select(part.operands, ctx)
        near = insertion = far = undefined
        return part
    }
}

// The start chooses both sides at once. A count can still narrow the suffix
// after the prefix and insertion have become available.
function spliceOrder(source, added, selected, bounds, coordinates, history, positional, ctx) {
    const ranges = new SpliceRanges(source, ctx, history)
    const { start, count, kept, old } = bounds
    if (!start.pending) return ranges.read(start.value, added)
    const size = projectedCount(kept, added.node.length, ctx)
    const order = ranges.order = selectedSequence(combineOperands(source.operands, added.operands), size, start, choice => ranges.read(choice, added), ctx)
    ranges.pointInputs = { added: added.node, start, count }
    order.capturePoint = ranges.capturePoint
    if (old) {
        // Until start selects the actual layout, only an independent cut can
        // expose old members earlier. A failed start or saturated insertion
        // can substitute an Error for one of those members.
        const survivors = positional || old !== start ? selectedSequence(ranges, kept, old, ranges.read, ctx) : undefined
        const origins = { source: survivors, added: added.node }
        if (positional) {
            origins.cut = selectedExtent(selected, prefixExtent, coordinates, ctx)
            origins.backCut = selectedExtent(selected, suffixExtent, coordinates, ctx)
            origins.context = ctx
            order.origins = origins
        } else order.failureMembers = origins
    }
    return order
}

// A count is unused at the end, including an end proved after issuance.
// At every possible suffix length R, taking or dropping this limit removes
// min(R, count). Removed data can capture it before successor layouts settle.
function removalForSuffix(rest, maximum, count, ctx) {
    if (!maximum) return 0
    const clip = value => isKnownFailure(value) ? value : Math.min(value, maximum)
    if (rest.minimum || !isPending(count, ctx)) return continueGraphTransition(count, ctx, clip)
    return decideInputs([count, inRange(rest, 0)], ctx, ([n, present]) =>
        present === false ? 0 : isPending(n, ctx) ? undefined : clip(n))
}

export { prepareSpliceArguments, prepareSpliceCapacity, spliceArray }
