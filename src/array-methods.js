import { ArrayView, isLogicalArray, isArrayIndex } from "./array-view.js"
import { ArrayRegion, capturedConcatRanges, inspectConcatRange, visitOffsetRange } from "./array-region.js"
import { concatMembershipEvidence, inputWithKnownFailure, observeInputFailure } from "./array-failure-observer.js"
import { fixedWidth, sumExtent, widthInRange } from "./array-width.js"
import { observeSequenceLayout, retainOperands, SelectedOperands } from "./array-sequence-layout.js"
import { JoinedOccurrences } from "./array-occurrences.js"
import * as internalSteps from "./internal-step.js"
import { markPromiseHandled, mayBeThenable, readCallableThen } from "./thenable-subscription.js"
import * as arrayRemaps from "./array-remap.js"
import * as conversion from "./language-conversion.js"
import * as errorUtils from "./error.js"
import { ManagedCapture, assembleCapturedGraph } from "./managed-capture.js"
import { OperationOwner, releaseOnClose } from "./operation-lifecycle.js"
import { certainPoison, forwardResultEvidence, wholeArrayEvidence, supplyCapturedEvidence, supplyErrorEvidence, supplySuccessorEvidence } from "./error-evidence.js"
import * as invocation from "./invocation.js"
import * as languageValues from "./language-values.js"
import { prepareSearch, search } from "./array-search.js"
import { concatSequence, joinContributions, capacitySequence, captureOrder, captureSequence, captureSequencePoint, dropSequence, fixed, inRange, publishLayout, publishSequence, retainLayout, sequenceExtent, takeSequence } from "./array-sequence.js"
import { CHAIN_MODE } from "./chain.js"
import { applyEndpoint, reverseFixed, copyDense, fixedEdit, partialEndpoint } from "./array-layout-methods.js"
import { intervalMethod, prepareInterval } from "./array-interval.js"
import * as propertyVersions from "./property-versions.js"
import { readLanguagePlacement, readObservedPlacement } from "./language-properties.js"
import { externalCapabilityEscapeError } from "./external-operation.js"
import { evaluateFlat } from "./array-flat-evaluator.js"
import { prepareSpliceArguments, prepareSpliceCapacity, spliceArray } from "./array-splice.js"
import { LayoutBuilder, capacityError, captureLayout, denseLayout, join as joinLayout, layoutFromRemap, MAX_ARRAY_LENGTH, MAX_COUNT, mapLayout, projectCapacity, restrict, structuralPlacement,
    span, placementCounts } from "./array-layout.js"

const RETURN_RECEIVER = 1
const RETURN_VALUE = 2
const arraySort = Array.prototype.sort

// Preparation consumes only required controls. Each evaluator owns its
// mapping and hands mutations to the common publication boundary.
const ARRAY_METHODS = {
    __proto__: null,
    at: { prepareArguments: prepareAtArguments, prepare: prepareAtIndex, apply: observeAt },
    concat: { prepareArguments: prepareConcatArguments, leaseInputsThroughResult: true, apply: concatenate },
    copyWithin: { prepareArguments: prepareInterval, apply: intervalMethod, methodResult: RETURN_RECEIVER },
    fill: { prepareArguments: prepareInterval, apply: intervalMethod, methodResult: RETURN_RECEIVER },
    flat: { prepareArguments: retainControlArgument, leaseInputsThroughResult: true, apply: evaluateFlat },
    includes: { prepareArguments: prepareSearch, leaseInputsThroughResult: true, apply: search },
    indexOf: { prepareArguments: prepareSearch, leaseInputsThroughResult: true, apply: search },
    join: { argumentIndex: 1, convertArgument: stringInput, apply: join },
    lastIndexOf: { prepareArguments: prepareSearch, leaseInputsThroughResult: true, apply: search },
    pop: { prepare: prepareEndpoint, apply: endpointMethod, methodResult: RETURN_VALUE },
    push: { prepareArguments: prepareEndpointArguments, apply: endpointMethod, methodResult: RETURN_VALUE },
    reverse: { prepare: prepareEndpoint, apply: endpointMethod, methodResult: RETURN_RECEIVER },
    shift: { prepare: prepareEndpoint, apply: endpointMethod, methodResult: RETURN_VALUE },
    slice: { prepareArguments: prepareInterval, apply: intervalMethod },
    sort: {
        leaseInputsThroughResult: true,
        prepareArguments: retainControlArgument,
        apply: sortArray,
        methodResult: RETURN_RECEIVER,
    },
    splice: {
        prepareArguments: prepareSpliceArguments,
        prepare: prepareSpliceCapacity,
        apply: spliceArray,
        methodResult: RETURN_VALUE,
    },
    toReversed: { apply: copyDense, leaseInputsThroughResult: true },
    toSorted: {
        leaseInputsThroughResult: true,
        prepareArguments: retainControlArgument,
        apply: sortArray,
    },
    toSpliced: {
        prepareArguments: prepareSpliceArguments,
        apply: spliceArray,
        leaseInputsThroughResult: true,
    },
    // No prepared arguments makes join use its default separator.
    toString: { apply: join },
    unshift: { prepareArguments: prepareEndpointArguments, apply: endpointMethod, methodResult: RETURN_VALUE },
    with: {
        prepareArguments: prepareWithArguments,
        apply: copyDense,
        leaseInputsThroughResult: true,
    },
}

function resolveArrayLength(work, onLength) {
    return work.arrayLength !== undefined ? onLength(work.arrayLength) :
        ArrayView.resolveLength(work.receiver, work, onLength)
}

function resolveArrayInRange(index, work, onInRange) {
    return work.arrayLength !== undefined ? onInRange(index < work.arrayLength) :
        ArrayView.resolveInRange(work.receiver, index, work, onInRange)
}

// The first unrepresentable index decides capacity even when exact length
// remains open. Resumed host inspection retains the operation's Error scope.
function checkArrayCapacity(limit, work, onFit, whilePending, onOverflow) {
    let waiting = true, stop
    const checked = resolveArrayInRange(limit, work, over => {
        waiting = false
        stop?.()
        if (over && !onOverflow) return capacityError(work.operationContext)
        return runArrayStep(work, over ? onOverflow : onFit)
    })
    if (waiting && whilePending) stop = whilePending()
    return checked
}

// When capacity can still reject the whole Array, a successful endpoint
// edit already determines which occurrences it keeps and which it removes.
function observeEndpointCapacity(work, args) {
    const ctx = work.operationContext, method = work.method
    const pop = method === "pop", shift = method === "shift"
    const inspect = query => {
        const array = work.receiver
        if (pop) {
            const kept = Math.max(0, ArrayView.minimumLength(array, ctx) - 1)
            query.inspectArrayRange(array, 0, kept)
            if (query.open) {
                errorUtils.catchExternalThrow(() => {
                    const source = captureSequence(array, ctx, { omitEnd: kept })
                    ArrayRegion.inspectEvidence(dropSequence(source, 1, true, ctx), undefined, query)
                }, ctx, errorUtils.ERROR_KIND.QueryReflectionFailed, () => query.found())
            }
        } else query.inspectArrayRange(array, shift ? 1 : 0, Infinity)
        if (method === "push" || method === "unshift")
            for (let i = 0; query.open && i < args.length; i++)
                query.visitPlacement({ present: true, value: work.prepareArgument(i, args) })
    }
    const stop = supplySuccessorEvidence(work, wholeArrayEvidence(inspect))
    if (!work.mutation || !pop && !shift) return stop
    const removed = supplyCapturedEvidence(work.resultEvidence, query => {
        if (shift) return query.inspectArrayRange(work.receiver, 0, 1)
        errorUtils.catchExternalThrow(() => {
            const source = captureSequence(work.receiver, ctx, { omitEnd: Math.max(0, ArrayView.minimumLength(work.receiver, ctx) - 1) })
            ArrayRegion.inspectEvidence(takeSequence(source, 1, true, ctx), undefined, query)
        }, ctx, errorUtils.ERROR_KIND.QueryReflectionFailed, () => query.found())
    })
    return () => { stop(); removed() }
}

function prepareEndpoint(args, work) {
    return runArrayStep(work, () => {
        const grows = work.method === "push" || work.method === "unshift"
        if (!partialEndpoint(work)) return resolveArrayLength(work, length => {
            work.arrayLength = length
            if (grows && work.mode === CHAIN_MODE.Complete && args.length > MAX_ARRAY_LENGTH - length) {
                args = undefined
                return capacityError(work.operationContext)
            }
            return args
        })
        if (work.mode !== CHAIN_MODE.Complete) return args
        const limit = grows ? MAX_ARRAY_LENGTH - args.length : work.method === "reverse" ? MAX_ARRAY_LENGTH : MAX_ARRAY_LENGTH + 1
        return checkArrayCapacity(limit, work, () => args, () => observeEndpointCapacity(work, args))
    })
}

function prepareEndpointArguments(work) {
    const args = work.args
    const selected = prepareEndpoint(args, work)
    if (!errorUtils.isPoisonError(selected)) work.prepareArgumentFrontier(args.length, args)
    return selected
}

function prepareAtArguments(work) {
    work.discardArgumentsFrom(1)
    if (!work.args.length) return []
    const ctx = work.operationContext
    const raw = work.args[0]
    // An absolute Number cannot fail conversion and needs no length read.
    const nonempty = typeof raw === "number" && raw >= 0 ||
        runArrayStep(work, () => resolveArrayInRange(0, work, present => present))
    if (nonempty === false || errorUtils.isPoisonError(nonempty)) {
        work.discardArgument(0)
        return nonempty === false ? [] : nonempty
    }
    // A failed conversion matters only on a nonempty receiver. A successful
    // one can name (or exclude) its point before the first slot is known.
    const controls = new OperationOwner(ctx)
    const index = numericInput(work.takeArgument(0, work.args), controls, 0, conversion.numericControl)
    return internalSteps.decideInputs([index, nonempty], ctx, ([at, present]) => {
        if (errorUtils.isPoisonError(present)) { controls.close(); return present }
        if (present !== false && (languageValues.isPending(at, ctx) ||
            propertyVersions.isKnownFailure(at) && languageValues.isPending(present, ctx))) return
        if (present && at instanceof conversion.PendingNumericError) at.retainDiagnostic()
        controls.close()
        return present === false ? [] : propertyVersions.isKnownFailure(at) ? at : [at]
    }, work)
}

function prepareAtIndex([index = 0], work) {
    if (index >= 0) return index
    return runArrayStep(work, () => {
        const ctx = work.operationContext
        if (-index > (work.arrayLength ?? ArrayView.maximumLength(work.receiver, ctx))) return
        let sequence = captureOrder(work.receiver, ctx)
        const prefixLength = ArrayView.prefixLength(work.receiver, ctx)
        if (sequence) {
            if (prefixLength && -index > sequence.minimum - prefixLength) {
                // Only the last possible candidates in borrowed storage can
                // supply a rear point. Capture them before later writes.
                const end = sequence.maximum + index + 1
                sequence = captureSequence(work.receiver, ctx, { omitEnd: Math.max(0, sequence.minimum + index),
                    limit: end < prefixLength ? end : sequence.maximum, keepExtent: true })
            }
            const rank = -1 - index, point = captureSequencePoint(sequence, rank, true, ctx)
            return { placement: propertyVersions.captureObservedPoint(work.receiver, rank, point, ctx, work) }
        }
        return resolveArrayInRange(-index - 1, work, present => present
            ? resolveArrayLength(work, length => length + index) : undefined)
    })
}

function prepareWithArguments(work) {
    let args = work.args
    const ctx = work.operationContext
    work.discardArgumentsFrom(2)
    if (args.length > 2) args.length = 2
    const invalidIndex = () => errorUtils.validationError(
        "Array index is out of range", ctx, errorUtils.ERROR_KIND.InvalidArrayOperation)
    const extent = work.arrayLength === undefined
        ? ArrayView.captureExtent(work.receiver, ctx, MAX_COUNT) : fixedWidth(work.arrayLength)
    if (!extent.maximum) {
        args = undefined
        return invalidIndex()
    }
    const discardReplacement = () => {
        if (args.length > 1) {
            work.discardArgument(1)
            args.length = 1
        }
    }
    // A nested conversion can report its first failure while its other
    // required causes are still pending. Only the empty-shape question lives on.
    let failedConversion = false, stopEvidence
    work.discardPreparedOutput = () => {
        stopEvidence?.()
        if (!failedConversion) supplyErrorEvidence(work.resultEvidence, certainPoison)
        failedConversion = true
        discardReplacement()
    }
    const index = numericInput(work.prepareArgument(0, args), work, 0)
    work.releaseArgument(0)
    if (args.length) args[0] = undefined
    const rankOf = at => at < 0 ? -at - 1 : at
    const initialRank = typeof index === "number" ? rankOf(index) : 0
    const inBounds = widthInRange(extent, initialRank, work)
    const checked = internalSteps.decideInputs([inBounds, index], ctx, ([present, at]) => {
        if (errorUtils.isPoisonError(present)) return present
        if (present === false) return invalidIndex()
        if (languageValues.isPending(at, ctx)) return
        if (errorUtils.isPoisonError(at)) {
            work.preparationFailed()
            if (present === true) return at
            return
        }
        const rank = rankOf(at)
        if (rank === initialRank) return present === true ? at : undefined
        const validate = valid => errorUtils.isPoisonError(valid) ? valid : valid ? at : invalidIndex()
        return internalSteps.continueGraphTransition(widthInRange(extent, rank, work), ctx, validate, undefined, work)
    }, work)
    if (errorUtils.isPoisonError(checked)) {
        work.discardPreparedOutput = undefined
        args = undefined
        return checked
    }
    const capacity = !failedConversion && work.mode === CHAIN_MODE.Complete && widthInRange(extent, MAX_ARRAY_LENGTH, work)
    const result = internalSteps.decideInputs([checked, capacity], ctx, ([at, over]) => {
        if ((over === true || errorUtils.isPoisonError(over)) && !failedConversion) work.preparationFailed()
        if (languageValues.isPending(at, ctx)) return
        if (errorUtils.isPoisonError(at)) return at
        if (languageValues.isPending(over, ctx)) return
        if (errorUtils.isPoisonError(over)) return over
        return over ? capacityError(ctx) : [at, work.prepareArgument(1, args)]
    }, work)
    // While a copy is still possible, capture its replacement at issuance.
    if (languageValues.isPending(result, ctx) && !failedConversion) {
        const replacement = args.length > 1 ? work.prepareArgument(1, args) : undefined
        stopEvidence = supplySuccessorEvidence(work, wholeArrayEvidence(withEvidence(work, extent, index, replacement)))
    }
    return internalSteps.continueGraphTransition(result, ctx, value => {
        stopEvidence?.()
        work.discardPreparedOutput = undefined
        args = undefined
        return value
    }, undefined, work)
}

function withEvidence(work, extent, index, replacement) {
    const ctx = work.operationContext
    return query => {
        if (languageValues.isPending(replacement, ctx))
            propertyVersions.observePlacementEvidence({ value: replacement }, query, true)
        if (query.open) query.wait(internalSteps.continueGraphTransition(replacement, ctx,
            value => query.visitPlacement({ value, present: true }), undefined, query))
        if (query.open && work.receiver && !work.receiverCapture) observeWithSource(query, work, extent, index)
    }
}

function observeWithSource(query, work, extent, index) {
    const ctx = work.operationContext
    if (languageValues.isPending(index, ctx) && extent.maximum >= 2) inspectWithPositions(query, work, extent)
    if (!query.open) return
    query.wait(internalSteps.continueGraphTransition(index, ctx, at => {
        if (!query.open || !work.receiver || typeof at !== "number") return
        if (at >= 0) {
            query.inspectArrayRange(work.receiver, 0, at)
            query.inspectArrayRange(work.receiver, at + 1, MAX_COUNT)
            return
        }
        let left = 0, right = MAX_COUNT
        const narrow = (minimum, maximum) => {
            if (!query.open || !work.receiver) return
            const first = Math.max(0, minimum + at), after = Math.max(0, maximum + at + 1)
            query.inspectArrayRange(work.receiver, left, first)
            query.inspectArrayRange(work.receiver, after, right)
            left = first
            right = after
        }
        narrow(extent.minimum, extent.maximum)
        if (query.open && extent.minimum !== extent.maximum) releaseOnClose(query, extent.watch(narrow))
    }, undefined, query))
}

// Any one overwrite leaves one of two erroneous positions. Dense storage can
// stop at the second match. An open or compressed capture supplies occurrences
// in groups, independently of their eventual coordinates.
function inspectWithPositions(query, work, extent) {
    const ctx = work.operationContext, visit = query.countErrorPositions(2)
    if (extent.minimum === extent.maximum && !ArrayView.region(work.receiver, ctx) &&
        ArrayView.denseStorage(work.receiver, extent.minimum, ctx, 0, 0, false)) {
        for (let i = 0; i < extent.minimum && query.open; i++) {
            const slot = errorUtils.catchExternalThrow(() => readLanguagePlacement(work.receiver, String(i), ctx),
                ctx, errorUtils.ERROR_KIND.QueryReflectionFailed)
            if (!errorUtils.isPoisonError(slot)) visit(slot)
        }
        return
    }
    const sequence = errorUtils.catchExternalThrow(() => captureSequence(work.receiver, ctx),
        ctx, errorUtils.ERROR_KIND.QueryReflectionFailed)
    if (errorUtils.isPoisonError(sequence)) return
    function group(node) {
        for (const [slot, count] of placementCounts(node)) {
            if (!query.open) break
            visit(slot, count)
        }
    }
    if (sequence.node) return group(sequence.node)
    let occurrences, unregister, scanning = false
    occurrences = new JoinedOccurrences(sequence, ctx, scan, undefined, true)
    unregister = releaseOnClose(query, close)
    scan()
    function close() {
        unregister?.()
        occurrences?.close()
        occurrences = undefined
    }
    function scan() {
        if (!occurrences || scanning) return
        scanning = true
        let item
        while (query.open && (item = occurrences.nextGroup())) {
            if (item.group) group(item.group)
            else markPromiseHandled(internalSteps.continueGraphTransition(item.read(), ctx, slot => visit(slot), undefined, query), ctx)
        }
        scanning = false
        if (occurrences?.done()) close()
    }
}

function observeAt(index, invocationWork) {
    if (index && typeof index === "object")
        return internalSteps.continueGraphTransition(index.placement, invocationWork.operationContext, p =>
            retainElement(p, invocationWork), undefined, invocationWork)
    const thisValue = invocationWork.receiver
    if (!isArrayIndex(index) && !ArrayView.mayHaveVirtualIndex(thisValue, index, invocationWork.operationContext)) return undefined
    return retainElement(readObservedPlacement(thisValue, index, invocationWork.operationContext), invocationWork)
}

function numericInput(value, invocationWork, defaultValue, convert = conversion.toIntegerOrInfinity) {
    if (convert === conversion.numericControl) value = inputWithKnownFailure(value, invocationWork)
    else if (invocationWork.preparationFailed)
        observeInputFailure(value, invocationWork, batch => invocationWork.preparationFailed(batch))
    return internalSteps.continueGraphTransition(
        value,
        invocationWork.operationContext,
        resolved => {
            if (propertyVersions.isKnownFailure(resolved)) return resolved

            return resolved === undefined
                ? defaultValue
                : convert(resolved, invocationWork)
        },
        undefined,
        invocationWork,
    )
}

function stringInput(value, invocationWork) {
    observeInputFailure(value, invocationWork, batch => invocationWork.preparationFailed(batch))
    return internalSteps.continueGraphTransition(
        value,
        invocationWork.operationContext,
        resolved => {
            if (errorUtils.isPoisonError(resolved)) return resolved

            return resolved === undefined
                ? undefined
                : conversion.toStringValue(resolved, undefined, invocationWork)
        },
        undefined,
        invocationWork,
    )
}

function endpointMethod(args, work, finish, reportWrites) {
    const { method, operationContext: ctx } = work
    if (!work.missingOutput) for (let i = 0; i < args.length; i++) args[i] = arrayRemaps.arrayInput(args[i], ctx)
    if (partialEndpoint(work)) return applyEndpoint(args, work, finish, reportWrites)
    const length = work.arrayLength ?? ArrayView.readyLength(work.receiver, ctx)
    if (method === "reverse")
        return reverseFixed(work, length, finish, reportWrites)
    const removes = method === "shift" || method === "pop"
    const cut = removes && length ? 1 : 0
    const at = method === "push" || method === "pop" ? length - cut : 0
    if (work.mode === CHAIN_MODE.Complete && length - cut > MAX_ARRAY_LENGTH) return capacityError(ctx)
    const result = fixedEdit(work, length, at, cut, args, finish, removes ?
        () => retainElement(cut ? readLanguagePlacement(work.receiver, at, ctx) : undefined, work) : () => length + args.length)
    if (result !== undefined) return result
    return applyEndpoint(args, work, finish, reportWrites)
}

// pop/shift/at hand this element to the caller: reject a registered mutable
// identity leaving its context path, then retain what the caller keeps.
function retainElement(placement, work) {
    if (!placement) return work.retainOutput(undefined)
    const ctx = work.operationContext
    forwardResultEvidence(work, work.delivery)
    return propertyVersions.observePlacement(placement, ctx, value => {
        if (ctx.execution._externalIdentities.has(value)) return externalCapabilityEscapeError(ctx)
        return work.retainOutput(value)
    }, work)
}

// Every Array step consumes exact external escapes before its continuation returns
// to the fatal envelope. The same rule applies to ready and resumed work.
function runArrayStep(invocationWork, work) {
    return errorUtils.catchExternalThrow(
        work,
        invocationWork.operationContext,
        invocationWork.mutation ? errorUtils.ERROR_KIND.PropertyMutationFailed : errorUtils.ERROR_KIND.InvocationFailed,
    )
}

// An ordinary fixed part is a sparse placement remap. Open or compact parts
// keep their sequence. Capture either at delivery, before a later write.
function concatInput(value, work, operands) {
    const ctx = work.operationContext
    return internalSteps.continueGraphTransition(value, ctx, value => runArrayStep(work, () => {
        try {
            if (errorUtils.isPoisonError(value)) return value
            const part = !isLogicalArray(value, ctx) ? [{ value, present: true }] :
                ArrayView.region(value, ctx) || ArrayView.hasPendingLength(value, ctx) ? captureSequence(value, ctx) :
                    arrayRemaps.createRemap(value, ctx, 0, undefined, work.mode === CHAIN_MODE.Complete)
            if (!operands) return part
            const sequence = Array.isArray(part) ? fixed(layoutFromRemap(part)) : part
            operands.select(sequence.operands, ctx)
            return sequence
        } finally { value = undefined }
    }), undefined, operands ? undefined : work)
}

// If reading the receiver's length failed, an argument-only overflow can
// still precede that read. Only numeric captures participate in this choice.
function concatReceiverFailure(widths, failure, work) {
    const ctx = work.operationContext
    let low = 0, high = 0
    for (const width of widths) {
        low += width.minimum
        if (low > MAX_ARRAY_LENGTH) return capacityError(ctx)
        high = Math.min(MAX_ARRAY_LENGTH + 1, high + width.maximum)
    }
    if (high <= MAX_ARRAY_LENGTH) return failure
    for (let stride = 1; stride < widths.length; stride *= 2)
        for (let i = 0; i + stride < widths.length; i += 2 * stride)
            widths[i] = sumExtent(widths[i], widths[i + stride], ctx)
    const over = inRange(widths[0], MAX_ARRAY_LENGTH)
    return internalSteps.continueGraphTransition(over, ctx, over => over ? capacityError(ctx) : failure, undefined, work)
}

function prepareConcatArguments(work) {
    const ctx = work.operationContext
    if (work.mode !== CHAIN_MODE.Complete) {
        if (work.receiverCapture) work.prepareArgumentFrontier()
        return work.args
    }
    work.prepareArgumentFrontier()
    // Reflection can fail while capturing a part. A native map frame would
    // keep the entire argument list alive through the unformatted Error.
    let inputs = new Array(work.args.length)
    for (let i = 0; i < inputs.length; i++) inputs[i] = concatInput(work.args[i], work)
    let subscriptions, receiverExtent, receiverOrder, failedWidths, ranges, operandMinimum = 0
    function stopWidths() {
        if (!subscriptions) return
        for (const stop of subscriptions) stop()
        subscriptions = undefined
    }
    function discardParts() {
        stopWidths()
        inputs = receiverExtent = receiverOrder = failedWidths = undefined
        ranges = undefined
    }
    work.discardPreparedOutput = () => {
        discardParts()
        work.discardPreparedOutput = discardParts
        work.releaseArgumentLeases()
    }
    function discardFailedOutput() {
        work.preparationFailed()
        supplyErrorEvidence(work.resultEvidence, certainPoison)
    }
    function captureReceiverExtent() {
        const extent = work.arrayLength === undefined ? runArrayStep(work, () => ArrayView.captureExtent(work.receiver, ctx, MAX_COUNT)) :
            fixedWidth(work.arrayLength)
        if (errorUtils.isPoisonError(extent)) {
            const widths = inputs.map(part => languageValues.isPending(part, ctx) ? undefined : sequenceExtent(part))
            work.preparationFailed()
            failedWidths = widths
            receiverExtent = extent
            supplyErrorEvidence(work.resultEvidence, certainPoison)
        } else {
            receiverExtent = extent
            if (extent.minimum === extent.maximum) work.arrayLength = extent.minimum
        }
    }
    let receipts = inputs
    const pendingParts = inputs.some(part => languageValues.isPending(part, ctx))
    function observe(width, index) {
        let previous = 0, stop
        const update = (lo, hi) => {
            if (!inputs) return
            if (index) operandMinimum += lo - previous
            previous = lo
            if (lo === hi && subscriptions?.delete(stop)) stop()
            if (operandMinimum + (receiverExtent?.minimum ?? 0) > MAX_ARRAY_LENGTH) return discardFailedOutput()
            ranges?.narrow(index, lo, hi)
        }
        if (typeof width === "number") return update(width, width)
        update(width.minimum, width.maximum)
        if (!inputs || previous === width.maximum) return
        stop = width.watch(update)
        if (stop && inputs && previous !== width.maximum) (subscriptions ??= new Set()).add(stop)
        else stop?.()
    }
    if (pendingParts) {
        // Classification still owes every exact Error. Its receipts contain
        // only failures, so a width proof can release successful parts now.
        receipts = inputs.map((part, index) => internalSteps.continueGraphTransition(part, ctx, ready => {
            if (errorUtils.isPoisonError(ready)) {
                if (inputs || failedWidths) discardFailedOutput()
                return ready
            }
            if (failedWidths) failedWidths[index] = sequenceExtent(ready)
            if (!inputs) return
            inputs[index] = ready
            observe(ready.widths ?? ready.length, index + 1)
        }, undefined, work))
        if (inputs) {
            captureReceiverExtent()
            if (inputs) observe(receiverExtent, 0)
        }
    }
    const prepared = internalSteps.prepareInputs(receipts, ctx, () => runArrayStep(work, () => {
        let remaining = MAX_ARRAY_LENGTH
        let openWidth = false
        for (const part of inputs ?? []) {
            const width = part.widths
            remaining -= width ? width.minimum : part.length
            if (remaining < 0) return capacityError(ctx)
            if (width && width.minimum !== width.maximum) openWidth = true
        }
        if (!pendingParts) operandMinimum = MAX_ARRAY_LENGTH - remaining
        if (inputs && !receiverExtent) captureReceiverExtent()
        if (failedWidths) {
            const widths = failedWidths
            failedWidths = undefined
            return concatReceiverFailure(widths, receiverExtent, work)
        }
        if (!inputs || receiverExtent?.minimum > remaining) return capacityError(ctx)
        // Open arguments and the receiver can narrow independently. Their
        // combined sequence below owns that remaining capacity question.
        if (openWidth) return inputs
        const over = inRange(receiverExtent, remaining)
        return internalSteps.continueGraphTransition(over, ctx, over => over ? capacityError(ctx) : inputs, undefined, work)
    }), work)
    if (languageValues.isPending(prepared, ctx) && inputs) {
        const widthAt = i => {
            if (!i) return receiverExtent
            const part = inputs[i - 1]
            if (!languageValues.isPending(part, ctx)) return sequenceExtent(part)
        }
        function visitOperand(i, query, first, end, before, after, steps) {
            if (!inputs) return
            if (!i) {
                if (!work.receiver || work.receiverCapture) return
                const visit = (from, to) => { if (inputs && work.receiver) query.inspectArrayRange(work.receiver, from, to) }
                if (!before) return visit(first, end)
                const usesRear = receiverExtent.minimum !== receiverExtent.maximum && steps.some(step => step.start < 0 || step.end < 0)
                const order = usesRear && (receiverOrder ??= captureOrder(work.receiver, ctx))
                const limit = order ? ArrayView.prefixLength(work.receiver, ctx) : receiverExtent.maximum
                if (limit) visitOffsetRange(before, sumExtent(receiverExtent, after, ctx, false, query), limit, query, steps, visit)
                if (order && query.open) inspectConcatRange(order, query, steps, before, after)
                return
            }
            query.wait(internalSteps.continueGraphTransition(inputs[i - 1], ctx, part => {
                if (!inputs) return
                if (errorUtils.isPoisonError(part)) return query.found()
                if (Array.isArray(part)) {
                    if (!before) return arrayRemaps.visitRemapRange(part, first, end, query)
                    const remaining = sumExtent(fixedWidth(part.length), after, ctx, false, query)
                    return visitOffsetRange(before, remaining, part.length, query, steps, (from, to) => {
                        if (inputs) arrayRemaps.visitRemapRange(inputs[i - 1], from, to, query)
                    })
                }
                if (before) return inspectConcatRange(part, query, steps, before, after)
                const range = !first && end >= part.maximum ? undefined : { intervals: emit => emit(first, end) }
                ArrayRegion.inspectEvidence(part, range, query)
            }, undefined, query))
        }
        function captureRanges() {
            if (!ranges && inputs) {
                ranges = capturedConcatRanges(inputs.length + 1, widthAt, visitOperand, ctx)
                if (!pendingParts) observe(receiverExtent, 0)
            }
            return ranges
        }
        const stop = supplySuccessorEvidence(work, concatMembershipEvidence(query => {
            // Failed preparation drops every success-only part immediately.
            // Otherwise every captured part survives, or the entire result fails.
            if (!inputs) return query.found()
            if (work.receiver && !work.receiverCapture) query.inspectArrayRange(work.receiver, 0, MAX_COUNT)
            for (let i = 1; inputs && i <= inputs.length && query.open; i++) visitOperand(i, query, 0, Infinity)
        }, (query, steps) => {
            if (!inputs) return query.found()
            const { start: first, end } = steps[0]
            if (steps.length === 1 && first >= 0 && end >= 0 && end <= receiverExtent.minimum)
                return visitOperand(0, query, first, end)
            captureRanges()?.inspect(query, steps)
        }, conversion.textMembershipProof))
        markPromiseHandled(internalSteps.continueGraphTransition(prepared, ctx, () => { stop(); discardParts() }), ctx)
    } else {
        stopWidths()
        inputs = undefined
    }
    return prepared
}

function concatenate(args, work) {
    const ctx = work.operationContext, partialOutput = work.mode !== CHAIN_MODE.Complete
    let parts, prefix, operands
    try {
        const length = work.arrayLength ?? ArrayView.readyLength(work.receiver, ctx)
        if (partialOutput) {
            let minimum = length ?? ArrayView.minimumLength(work.receiver, ctx)
            parts = []
            for (let i = 0; i < args.length && minimum < MAX_COUNT; i++) {
                const value = work.takeArgument(i, args)
                const pending = languageValues.isPending(value, ctx) && new SelectedOperands()
                if (pending) (operands ??= [])[i] = pending
                const part = concatInput(value, work, pending)
                parts.push(part)
                minimum += Math.min(MAX_COUNT - minimum, Array.isArray(part) ? part.length :
                    errorUtils.isPoisonError(part) ? 1 : part.minimum ?? 0)
            }
        } else parts = args
        args = undefined

        // An exact sparse suffix can extend ordinary storage without reading
        // the receiver prefix. All modes use the same publication.
        let remaining = MAX_ARRAY_LENGTH - length
        if (length !== undefined && !ArrayView.region(work.receiver, ctx) &&
            parts.every(part => Array.isArray(part) && (remaining -= part.length) >= 0)) {
            const extended = arrayRemaps.appendView(work.receiver, parts, length, MAX_ARRAY_LENGTH - length - remaining, ctx)
            if (extended) return work.retainOutput(extended)
        }
        const streamMode = work.mode === CHAIN_MODE.Stream
        const suffix = joinContributions(parts, concatPartReader(ctx), streamMode, ctx, operands)
        prefix = ArrayView.borrowPrefix(work.receiver, length, ctx)
        const receiver = prefix && prefix.length === length ? fixed(span(length)) :
            captureSequence(work.receiver, ctx, { omitEnd: prefix?.length })
        const sequence = concatSequence(receiver, suffix, ctx, { trackPrefix: partialOutput })
        const borrowed = prefix && { source: work.receiver, range: prefix }
        const publish = sequence => work.retainOutput(publishSequence(sequence, ctx, undefined, borrowed))
        if (partialOutput) return publish(capacitySequence(sequence, ctx))
        const capacity = inRange(sequence, MAX_ARRAY_LENGTH)
        const stop = languageValues.isPending(capacity, ctx) && supplySuccessorEvidence(work, concatMembershipEvidence(query => {
            if (borrowed) query.inspectArrayRange(borrowed.source, 0, borrowed.range.length)
            ArrayRegion.inspectEvidence(sequence, undefined, query)
        }, (query, steps) => {
            if (borrowed) visitOffsetRange(fixedWidth(0), sequenceExtent(sequence), borrowed.range.length, query,
                steps, (from, to) => query.inspectArrayRange(borrowed.source, from, to))
            if (query.open) inspectConcatRange(sequence, query, steps)
        }, conversion.textMembershipProof))
        return internalSteps.continueGraphTransition(capacity, ctx, over => {
            if (stop) stop()
            return over ? capacityError(ctx) : runArrayStep(work, () => publish(sequence))
        }, undefined, work)
    } finally {
        args = parts = prefix = operands = undefined
    }
}

function concatPartReader(ctx) {
    return part => {
        if (errorUtils.isPoisonError(part)) return fixed(span(1, structuralPlacement(part)))
        if (!Array.isArray(part)) return part
        return fixed(layoutFromRemap(part))
    }
}

function join([separator], invocationWork) {
    return conversion.joinLogicalArray(
        invocationWork.receiver,
        separator,
        undefined,
        invocationWork,
        getArray => conversion.supplyJoinEvidence(invocationWork, getArray),
    )
}

function comparatorInput(value, invocationWork) {
    observeInputFailure(value, invocationWork, batch => invocationWork.notePreparationFailure?.(batch))
    return internalSteps.continueGraphTransition(
        value,
        invocationWork.operationContext,
        value => {
            if (errorUtils.isPoisonError(value)) return value

            if (value === undefined || typeof value === "function") return value
            return errorUtils.validationError(
                "Array sort comparator must be callable or undefined",
                invocationWork.operationContext,
                errorUtils.ERROR_KIND.NotAFunction,
            )
        },
        undefined,
        invocationWork,
    )
}

function retainControlArgument(work) {
    // A native snapshot can suspend before the controlled receiver is ready.
    if (work.receiverCapture) work.prepareArgumentFrontier(1)
    return work.args
}

function sortArray(args, work, finish, reportWrites) {
    const ctx = work.operationContext
    let certain = false, publishFailure
    // A required nested key can fail before it has collected every cause.
    // Use the same owner publication as a failed comparison or source read.
    const noteFailure = work.notePreparationFailure = batch => {
        if (certain) return
        certain = true
        work.releaseSortMembership?.()
        publishFailure?.()
        publishFailure = undefined
        supplyErrorEvidence(work.resultEvidence, certainPoison, batch)
    }
    const completed = captureSort(args, work, finish, reportWrites, noteFailure)
    if (!work.mutation || !languageValues.isPending(completed, ctx)) return completed
    // The owner can be repaired once failure is certain, while the operation's
    // original result still collects its exact cause.
    const failed = () => new propertyVersions.PendingFailure(completed, ctx).outcome(work)
    if (certain) return failed()
    let { promise, resolve } = Promise.withResolvers()
    function publish(result) {
        const deliver = resolve
        resolve = undefined
        deliver?.(result)
    }
    publishFailure = () => publish(failed())
    markPromiseHandled(internalSteps.continueOperation(completed, ctx, result => {
        publishFailure = undefined
        publish(result)
    }), ctx)
    return promise
}

function captureSort(args, work, finish, reportWrites, noteFailure) {
    const ctx = work.operationContext
    const region = ArrayView.region(work.receiver, ctx)
    if (region?.pending && !region.placements) {
        const sequence = captureSequence(work.receiver, ctx, { inspect: action => runArrayStep(work, action) })
        const sorted = sequence.node
            ? internalSteps.continueGraphTransition(sequence.ready, ctx, node =>
                sortLayout(node, args, work, node.length, finish, reportWrites, noteFailure), undefined, work)
            : sortOpenSequence(sequence, args, work, finish, reportWrites, noteFailure)
        return exposeSortMembership(sorted, sequence, work)
    }
    // An open entry can change length after all surviving placements have
    // been captured. Only a successful permutation consumes the final length.
    const length = ArrayView.captureLength(work.receiver, ctx, work)
    const maximum = ArrayView.maximumLength(work.receiver, ctx)
    const node = captureLayout(work.receiver, ctx, maximum, 0, maximum, action => runArrayStep(work, action))
    const sorted = sortLayout(node, args, work, length, finish, reportWrites, noteFailure)
    return exposeSortMembership(sorted, fixed(node), work)
}

function exposeSortMembership(sorted, sequence, work) {
    const ctx = work.operationContext
    if (languageValues.isPending(sorted, ctx) && work.resultEvidence.inspect !== certainPoison) {
        const members = wholeArrayEvidence(query => ArrayRegion.inspectEvidence(sequence, undefined, query))
        const stop = supplySuccessorEvidence(work, members,
            work.requestSortProof && (() => work.requestSortProof?.()))
        // A previously waiting reader can establish failure during registration.
        if (work.resultEvidence.inspect === certainPoison) stop()
        else {
            work.releaseSortMembership = stop
            markPromiseHandled(internalSteps.continueOperation(sorted, ctx, stop), ctx)
        }
    }
    return sorted
}

// The same surviving occurrences establish comparator demand and an owner's
// certain failure. The exact cause and a successful permutation can need more.
function sortOpenSequence(sequence, args, work, finish, reportWrites, noteFailure) {
    const ctx = work.operationContext
    let headCount, failures, poisoned, symbol
    let validate = args[0] !== undefined && typeof args[0] !== "function", defaultKeys = args[0] === undefined
    let defined = 0, selecting = false, scanning = false, done = false, layout, occurrences, stop, resume, immediate
    let candidates, preparation, releaseLayout, starting = false, failedOwner = false

    function releaseReader() { occurrences?.close(); occurrences = candidates = undefined }
    function complete(value) {
        done = true
        work.requestSortProof = undefined
        stop?.()
        releaseReader()
        releaseLayout?.()
        releaseLayout = undefined
        stop = args = layout = failures = noteFailure = preparation = undefined
        if (resume) { resume(value); resume = undefined }
        else immediate = value
    }
    function useLayout() {
        if (preparation) preparation.noteFailure = noteFailure
        complete(sortLayout(layout, args, work, layout.length, finish, reportWrites, noteFailure, preparation))
    }
    function discardFailedOutput() {
        // A failed permutation still needs the selected argument-export
        // policy for cause collection. It can never call the comparator.
        if (Math.max(headCount, defined) >= 2 && typeof args?.[0] === "function") {
            preparation ??= new SortPreparation(args[0], work)
            args[0] = undefined
        }
        preparation?.discard()
    }
    function collectFailure() {
        if (!sequence || done || starting || selecting || validate || !failedOwner || Math.max(headCount, defined) < 2) return
        preparation ??= new SortPreparation(args[0], work)
        preparation.discard()
        const source = sequence
        sequence = undefined
        complete(collectSortFailures(source, preparation, work))
    }
    function failOwner() {
        noteFailure?.()
        noteFailure = undefined
        failedOwner = true
        discardFailedOutput()
        if (!validate) releaseReader()
        collectFailure()
    }
    function prepareKnown() {
        if (!noteFailure || Math.max(headCount, defined) < 2) return
        if (poisoned || defaultKeys && symbol) { failOwner(); return }
        if (selecting || validate || !candidates) return
        preparation ??= new SortPreparation(args[0], work, failOwner)
        const values = candidates
        candidates = undefined
        // A synchronous failure can be found before start records the wait
        // for the rest of that same capture.
        starting = true
        for (const value of values) {
            if (!noteFailure) break
            preparation.start(value)
        }
        starting = false
        collectFailure()
    }
    function update() {
        if (noteFailure && failures.length) failOwner()
        prepareKnown()
        if (validate && Math.max(headCount, defined) >= 2) {
            validate = false
            selecting = true
            const selected = requiredComparator(args, work, failures)
            args = undefined
            markPromiseHandled(internalSteps.continueGraphTransition(selected, ctx, value => {
                selecting = false
                if (errorUtils.isPoisonError(value)) { complete(value); return }
                args = [value]
                defaultKeys = value === undefined
                if (failedOwner) discardFailedOutput()
                collectFailure()
                if (done) return
                prepareKnown()
                if (layout) useLayout()
                else if (!noteFailure) releaseReader()
            }, undefined, work), ctx)
        }
        if (!validate && !noteFailure) releaseReader()
    }
    function count(p, n) {
        if (!occurrences || !p) return
        if (errorUtils.isPoisonError(p)) failures.push(p)
        else if (p.present !== false) {
            const value = propertyVersions.placementValue(p)
            const blocked = knownSortPoison(p)
            if (blocked || value !== undefined) defined += n
            poisoned ||= blocked || errorUtils.isPoisonError(value)
            symbol ||= typeof value === "symbol"
            if (noteFailure && !poisoned && value !== null && (typeof value === "object" || typeof value === "function"))
                (candidates ??= new Set()).add(value)
        }
        if (!scanning) update()
    }
    function classify(p, n) {
        if (!occurrences || !p || p.present === false && !p.transition) return
        if (errorUtils.isPoisonError(p) || knownSortPoison(p)) return count(p, n)
        const ready = propertyVersions.resolvePresentPlacement(p, ctx, slot => count(slot, n))
        markPromiseHandled(ready, ctx)
    }
    function scan() {
        if (!occurrences || scanning) return
        scanning = true
        let item
        while (occurrences && (item = occurrences.nextGroup())) {
            if (item.group) for (const [p, n] of placementCounts(item.group)) classify(p, n)
            else markPromiseHandled(internalSteps.continueGraphTransition(item.read(), ctx, p => classify(p, 1)), ctx)
            update()
        }
        scanning = false
    }
    function start() {
        work.requestSortProof = undefined
        ;({ defined: headCount, failures, poisoned, symbol } = sortableFacts(placementCounts(sequence.head), ctx))
        update()
        if (validate || noteFailure) {
            occurrences = new JoinedOccurrences(sequence, ctx, scan, undefined, true)
            scan()
        }
    }
    // Mutation needs the earliest repair gate. Comparator selection can also
    // depend on the open input. A copying sort with a selected comparator
    // needs this scan only if a Boolean reader asks before the layout arrives.
    if (work.mutation || validate) start()
    else work.requestSortProof = start
    if (!done) stop = observeSequenceLayout(sequence, ctx, node => {
        layout = node
        if (!selecting) useLayout()
        else {
            // The numeric selection may outlive both this subscription and
            // an early failure at the mutation scope.
            releaseLayout = retainLayout(node, ctx)
            scan()
        }
    })
    if (!done) return new Promise(resolve => { resume = resolve })
    const result = immediate
    immediate = undefined
    return result
}

// Once comparison is required and permutation has failed, each surviving
// placement contributes only its conversion or export errors. Hand off each
// committed range as it appears, keeping only the unread portion protected.
function collectSortFailures(sequence, preparation, work) {
    const ctx = work.operationContext
    const ignore = () => {}
    const pending = new Set()
    const seen = new WeakSet()
    function wait(result) {
        if (!languageValues.isPending(result, ctx)) return
        pending.add(result)
        markPromiseHandled(internalSteps.continueOperation(result, ctx, () => { pending.delete(result) }), ctx)
    }
    for (const receipt of preparation.pending ?? []) wait(receipt.ready)
    function collect(node) {
        const waits = []
        for (const p of placementCounts(node).keys()) {
            if (!p || seen.has(p)) continue
            seen.add(p)
            if (errorUtils.isPoisonError(p)) { preparation.fail(p); continue }
            const ready = propertyVersions.resolvePresentPlacement(p, ctx, selected => {
                if (selected.present === false) return
                return internalSteps.continueGraphTransition(propertyVersions.placementValue(selected), ctx,
                    value => preparation.read(value, ignore), undefined, work)
            })
            if (languageValues.isPending(ready, ctx)) waits.push(ready)
        }
        if (waits.length) return internalSteps.collectInputs(waits, ctx, ignore, work)
    }
    function receive(part) {
        const release = retainOperands(part.operands, ctx)
        return internalSteps.continueGraphTransition(part.ready, ctx, node => {
            try { return collect(node) } finally { release?.() }
        }, undefined, work)
    }
    function consume(part) {
        while (part.maximum) {
            const width = part.minimum
            if (!width) {
                const release = retainOperands(part.operands, ctx)
                return internalSteps.continueGraphTransition(inRange(part, 0), ctx, present => {
                    try { return present ? consume(part) : undefined }
                    finally { part = undefined; release?.() }
                }, undefined, work)
            }
            if (width === part.maximum) { wait(receive(part)); return }
            wait(receive(takeSequence(part, width, false, ctx)))
            part = dropSequence(part, width, false, ctx)
        }
    }
    const consumed = consume(sequence)
    return internalSteps.continueGraphTransition(consumed, ctx, () =>
        internalSteps.collectInputs([...pending], ctx, () => errorUtils.combineErrors(preparation.errors), work), undefined, work)
}

function knownSortPoison(p) {
    return p.transition ? p.transition.structuralError === propertyVersions.MARKER_SELECTION :
        p.present !== false && (p.ownFailure || p.role === propertyVersions.STRUCTURAL_ERROR)
}

function sortableFacts(leaves, ctx, trackDemand) {
    let defined = 0, undefs = 0, unknown = false, poisoned = false, symbol = false, single, possible = 0
    const pending = trackDemand ? [] : undefined
    const failures = []
    for (const [p, count] of leaves) {
        if (errorUtils.isPoisonError(p)) { failures.push(p); continue }
        if (!p || p.present === false && !p.transition) continue
        const value = propertyVersions.placementValue(p)
        if (knownSortPoison(p)) {
            defined += count
            single = p
            poisoned = true
        } else if (p.transition || languageValues.isPending(value, ctx)) {
            unknown = true
            if (pending) {
                possible += count
                pending.push({ input: p, count })
            }
        } else if (value === undefined) undefs += count
        else {
            defined += count
            single = p
            poisoned ||= errorUtils.isPoisonError(value)
            symbol ||= typeof value === "symbol"
        }
    }
    return { defined, undefs, unknown, poisoned, symbol, single, failures, possible, pending }
}

function sortLayout(node, args, work, length, finish, reportWrites, noteFailure, preparation) {
    const ctx = work.operationContext, leaves = placementCounts(node)
    if (!work.mutation) {
        const release = retainLayout(node, ctx)
        work.releaseReceiverLeases()
        work.releaseCapturedReceiver = release
    }
    const facts = sortableFacts(leaves, ctx, args[0] !== undefined && typeof args[0] !== "function")
    const { defined, undefs, unknown, single, failures, poisoned } = facts
    const shape = { length, undefs, noteFailure, preparation }
    if (failures.length || defined >= 2 && poisoned) noteFailure?.()
    for (const p of leaves.keys()) if (p?.transition || p?.present === false && p.ownFailure) {
        shape.holes = node
        break
    }
    if (!failures.length && !unknown && defined < 2) {
        work.discardArgument(0)
        if (work.mutation) reportWrites(Boolean(defined + undefs))
        return internalSteps.continueGraphTransition(length.read ? length.read() : length, ctx,
            n => publishSorted(span(defined, single), undefs, n, shape.holes, work, finish), undefined, work)
    }
    // Keep repeated inputs compact through preparation. Only a successful
    // comparison can require invoking a callback once per logical comparison.
    const candidates = new Map()
    for (const [p, count] of leaves) {
        if (p && !errorUtils.isPoisonError(p) && (p.transition || p.present !== false && propertyVersions.placementValue(p) !== undefined))
            candidates.set(p, { input: p, count })
    }
    const empty = span(0)
    shape.order = mapLayout(node, part => {
        if (part.left) return
        const record = candidates.get(part.placement)
        return record ? span(part.length, record) : empty
    })
    const records = [...candidates.values()]
    for (const error of failures) records.push({ input: error, count: 1 })
    return orderEntries(args, records, shape, work, reportWrites, finish, node, facts)
}

function publishSorted(ordered, undefs, length, sourceHoles, work, finish) {
    if (work.mutation && !ordered.length && !undefs) return finish()
    const ctx = work.operationContext
    if (work.mode === CHAIN_MODE.Complete && length > MAX_ARRAY_LENGTH) return capacityError(ctx)
    const present = { value: undefined, present: true }, count = length - ordered.length - undefs
    let holes = span(count)
    if (sourceHoles && count) {
        // Every candidate's presence has been selected before publishing the
        // permutation. Preserve the source order and status of the absent slots.
        const tail = mapLayout(sourceHoles, part => {
            if (part.left) return
            if (!part.placement) return part
            if (part.placement.transition?.structuralError === propertyVersions.MARKER_SELECTION) return span(0)
            return propertyVersions.resolvePlacementTransition(part.placement, ctx,
                p => p.present === false ? span(part.length, p) : span(0))
        })
        holes = restrict(tail, 0, count)
    }
    if (work.method === "toSorted") holes = denseLayout(holes, ctx)
    const output = joinLayout(joinLayout(ordered, span(undefs, present)), holes)
    const projected = projectCapacity(output, ctx)
    return finish(publishLayout(projected.node, ctx), undefined, projected.failure)
}

function orderEntries(args, source, shape, work, reportWrites, finish, node, facts) {
    const ctx = work.operationContext
    if (!source.length || source.length === 1 && source[0].count === 1) {
        work.discardArgument(0)
        args = undefined
        const selected = source[0]?.input
        source = undefined
        if (errorUtils.isPoisonError(selected)) return selected
        const presence = selected && propertyVersions.resolvePlacementTransition(selected, ctx, p => p)
        return internalSteps.continueGraphTransition(presence, ctx, placement => {
            if (errorUtils.isPoisonError(placement)) return placement
            const present = placement && placement.present !== false
            if (work.mutation) reportWrites(Boolean(present || shape.undefs))
            return internalSteps.continueGraphTransition(shape.length?.read ? shape.length.read() : shape.length, ctx,
                length => publishSorted(span(present ? 1 : 0, placement), shape.undefs, length, shape.holes, work, finish), undefined, work)
        }, undefined, work)
    }
    const selection = selectSortComparator(args, facts, work, shape.noteFailure)
    // Repair can expose a failed mutating receiver while comparator selection
    // is pending. Individual inputs take over at the preparation boundary.
    const release = work.mutation && languageValues.isPending(selection, ctx) && retainLayout(node, ctx)
    node = undefined
    args = undefined
    return internalSteps.continueGraphTransition(selection, ctx, comparator => {
        try {
            return errorUtils.isPoisonError(comparator) ? comparator :
                sortCapturedEntries(source, shape, comparator, work, reportWrites, finish)
        } finally { if (release) release(); source = comparator = undefined }
    }, undefined, work)
}

// Comparator validation does not consume payloads, but source inspection
// may already have failed independently in a fixed or open layout.
function requiredComparator(args, work, failures) {
    const ctx = work.operationContext
    const result = comparatorInput(work.prepareArgument(0, args), work)
    work.releaseArgument(0)
    return internalSteps.continueGraphTransition(result, ctx, value =>
        errorUtils.isPoisonError(value) && failures.length ? errorUtils.combineErrors([...failures, value], ctx) : value,
        undefined, work)
}

function selectSortComparator(args, facts, work, noteFailure) {
    const ctx = work.operationContext
    if (!args.length || args[0] === undefined || typeof args[0] === "function")
        return work.prepareArgument(0, args)
    let { defined, possible, poisoned } = facts
    const { pending, failures: errors } = facts
    facts = undefined
    if (defined >= 2) {
        const comparator = select(true)
        if (poisoned) noteFailure?.()
        else if (noteFailure && languageValues.isPending(comparator, ctx)) {
            // These roots can prove scope failure before comparator selection.
            // Once selected, its own preparation consumes the required inputs.
            markPromiseHandled(internalSteps.continueOperation(comparator, ctx, () => { noteFailure = undefined }), ctx)
            for (const { input, count } of pending)
                markPromiseHandled(propertyVersions.resolvePlacementTransition(input, ctx, p => {
                    if (work.open && noteFailure && p.present !== false)
                        return propertyVersions.resolveVisiblePlacement(p, ctx, ready => received(ready, count))
                }), ctx)
        }
        return comparator
    }
    if (defined + possible < 2) return select(false)
    work.prepareArgument(0, args)
    const receipts = pending.map(({ input, count }) =>
        propertyVersions.resolvePresentPlacement(input, ctx, p => received(p, count)))
    const required = internalSteps.decideInputs(receipts, ctx, (_inputs, answer) => answer, work)
    return internalSteps.continueGraphTransition(required, ctx, select, undefined, work)

    function received(p, count) {
        if (!work.open) return
        possible -= count
        const value = propertyVersions.placementValue(p)
        if (p.present !== false && value !== undefined) {
            defined += count
            poisoned ||= knownSortPoison(p) || errorUtils.isPoisonError(value)
        }
        if (defined >= 2) {
            if (poisoned) noteFailure?.()
            return true
        }
        if (defined + possible < 2) return false
    }

    function select(required) {
        try {
            if (!required) { work.discardArgument(0); return undefined }
            return requiredComparator(args, work, errors)
        } finally {
            args[0] = undefined
            args = undefined
        }
    }
}

// Open and fixed layouts share the actual key conversion or native argument
// capture. A guaranteed root can begin once, before the permutation is known.
class SortPreparation {
    errors = new Set()
    constructor(comparator, work, noteFailure) {
        this.work = work
        this.noteFailure = noteFailure
        if (comparator !== undefined)
            this.capture = new ManagedCapture(work, errorUtils.ERROR_KIND.ExportReflectionFailed, error => this.fail(error))
    }
    fail(error) {
        const first = !this.errors.size
        this.errors.add(error)
        if (!first) return
        this.discard()
        this.work.preparationFailed()
        this.noteFailure?.()
        this.noteFailure = undefined
    }
    discard() {
        this.output = null
        this.capture?.discard()
    }
    read(value, save) {
        const work = this.work, ctx = work.operationContext
        if (!this.capture && isLogicalArray(value, ctx)) this.start(value)
        const cached = this.started?.get(value)
        if (cached) return internalSteps.continueGraphTransition(cached.ready, ctx, () => {
            if (this.output) save(this.output.get(cached))
        }, undefined, work)
        return this.prepare(value, save)
    }
    prepare(value, save) {
        const work = this.work, ctx = work.operationContext
        if (this.capture) return this.capture.walk(value, save)
        return internalSteps.continueGraphTransition(conversion.toStringValue(value, undefined, work), ctx, key => {
            if (errorUtils.isPoisonError(key)) this.fail(key)
            else if (!this.errors.size) save(key)
        }, undefined, work)
    }
    start(value) {
        this.started ??= new WeakMap()
        if (this.started.has(value)) return
        if (this.output === undefined) this.output = new WeakMap()
        const receipt = {}, ctx = this.work.operationContext
        receipt.ready = this.prepare(value, key => this.output?.set(receipt, key))
        this.started.set(value, receipt)
        if (languageValues.isPending(receipt.ready, ctx)) {
            (this.pending ??= new Set()).add(receipt)
            markPromiseHandled(internalSteps.continueOperation(receipt.ready, ctx, () => { this.pending.delete(receipt) }), ctx)
        }
    }
}

function sortCapturedEntries(records, shape, comparator, work, reportWrites, publish) {
    const { operationContext } = work
    const preparation = shape.preparation ?? new SortPreparation(comparator, work, shape.noteFailure)
    const { errors, capture } = preparation, waits = []
    for (const receipt of preparation.pending ?? []) waits.push(receipt.ready)
    let first, preparing = false
    work.discardPreparedOutput = discardOutput
    if (errors.size) discardOutput()
    for (const record of records) {
        const placement = record.input
        record.input = undefined
        const ready = errorUtils.isPoisonError(placement) ? placement :
            runArrayStep(work, () => propertyVersions.resolvePresentPlacement(placement, operationContext, p => {
                if (!errors.size) record.placement = p
                record.present = p.present !== false
                record.value = record.present ? propertyVersions.placementValue(p) : undefined
                if (languageValues.isTraversable(record.value, operationContext))
                    record.releaseInput = propertyVersions.retainPlacement(p, operationContext)
                return record
            }))
        waits.push(internalSteps.continueGraphTransition(ready, operationContext, value => {
            if (errorUtils.isPoisonError(value)) {
                preparation.fail(value)
                return
            } else if (!record.present) return
            else {
                record.defined = record.value !== undefined
                // A singleton needs no callback; with another candidate this
                // poison prevents comparison. Required collection still waits.
                if (errorUtils.isPoisonError(record.value) || record.placement && knownSortPoison(record.placement)) comparator = undefined
            }
            if (errors.size) record.placement = undefined
            if (!record.defined) return
            // Native sort needs no comparison for fewer than two defined
            // elements. Once needed, consume each value as it arrives.
            if (preparing) prepare(record)
            else if (first || record.count > 1) {
                preparing = true
                if (first) prepare(first)
                first = undefined
                prepare(record)
            } else first = record
        }, undefined, work))
    }
    // Deliveries can add conversion/capture work. Join that frontier only after
    // every placement has delivered; failed output still collects all Errors.
    const result = internalSteps.collectInputs(waits.slice(), operationContext, () =>
        internalSteps.collectInputs(waits, operationContext, finish, work), work)
    return internalSteps.continueGraphTransition(result, operationContext, value => {
        discardOutput()
        first?.releaseInput?.()
        records.length = waits.length = 0
        first = undefined
        errors.clear()
        work.discardPreparedOutput = undefined
        return value
    }, undefined, work)

    function discardOutput() {
        comparator = undefined
        shape.order = shape.holes = undefined
        shape.length?.release?.()
        capture?.discard()
        for (const record of records) record.placement = record.edge = record.exported = record.key = undefined
    }

    function prepare(record) {
        let value = record.value
        record.value = undefined
        try {
            waits.push(internalSteps.continueGraphTransition(value, operationContext, ready => preparation.read(ready, prepared => {
                if (capture) record.edge = prepared
                else record.key = prepared
            }), undefined, work))
        } finally { record.releaseInput?.(); record.releaseInput = value = undefined }
    }

    function finish() {
        if (errors.size) return errorUtils.combineErrors(errors)
        const sortable = []
        let undefinedCount = shape.undefs
        for (const record of records) if (record.present) {
            if (record.defined) sortable.push(record)
            else undefinedCount += record.count
        }
        if (capture && preparing) {
            capture.roots = sortable.map(record => record.edge)
            return internalSteps.continueGraphTransition(capture.resolve(), operationContext, () => {
                let exported = assembleCapturedGraph(capture)
                for (let index = 0; index < sortable.length; index++) sortable[index].exported = exported[index]
                exported = undefined
                capture.discard()
                return sortUsing((left, right) => compareExported(comparator, left.exported, right.exported, operationContext))
            }, undefined, work)
        }
        if (sortable.length < 2) {
            const only = sortable[0]
            return publishOrder(span(only?.count ?? 0, only?.placement))
        }
        // Default keys are pure prepared strings. A span is sorted once;
        // distinct placements with equal keys keep their original order.
        Reflect.apply(arraySort, sortable, [comparePreparedKeys])
        const ties = new Set()
        for (let i = 1; i < sortable.length; i++)
            if (sortable[i].key === sortable[i - 1].key) ties.add(sortable[i].key)
        const stable = ties.size && tiedSortRuns(shape.order, ties)
        const ordered = new LayoutBuilder()
        for (const record of sortable) {
            if (!ties.has(record.key)) ordered.append(span(record.count, record.placement))
            else if (stable.has(record.key)) {
                ordered.append(stable.get(record.key))
                stable.delete(record.key)
            }
        }
        return publishOrder(ordered.finish())

        function sortUsing(compare) {
            const empty = span(0)
            const inputs = mapLayout(shape.order, part => part.left ? undefined :
                part.placement?.defined ? part : empty)
            const entries = []
            function append(part) {
                if (part.left) { append(part.left); append(part.right) }
                else for (let i = 0; i < part.length; i++) entries.push(part.placement)
            }
            append(inputs)
            const sorted = sortRecords(entries, compare)
            if (errorUtils.isPoisonError(sorted)) return sorted
            const ordered = new LayoutBuilder()
            for (const record of sorted) ordered.append(span(1, record.placement))
            return publishOrder(ordered.finish())
        }

        function publishOrder(ordered) {
            if (work.mutation) reportWrites(ordered.length + undefinedCount > 0)
            return internalSteps.continueGraphTransition(shape.length?.read ? shape.length.read() : shape.length,
                operationContext, length => publishSorted(ordered, undefinedCount, length, shape.holes, work, publish), undefined, work)
        }
    }
}

function sortRecords(sortable, compare) {
    // The records and native sort are runtime-owned. Only the comparator's
    // explicit poison outcome aborts sorting recoverably; internal throws are fatal.
    let sorted, comparatorFailure
    const compareRecords = (left, right) => {
        const result = compare(left, right)
        if (!errorUtils.isPoisonError(result)) return result
        comparatorFailure = result
        throw result
    }
    try {
        sorted = Reflect.apply(arraySort, sortable, [compareRecords])
    } catch (reason) {
        if (comparatorFailure === undefined || reason !== comparatorFailure) throw reason
        return reason
    }
    return sorted
}

function comparePreparedKeys(left, right) {
    if (left.key < right.key) return -1
    if (left.key > right.key) return 1
    return 0
}

function tiedSortRuns(root, keys, cache = new Map()) {
    if (cache.has(root)) return cache.get(root)
    let runs
    if (root.left) {
        runs = new Map(tiedSortRuns(root.left, keys, cache))
        for (const [key, right] of tiedSortRuns(root.right, keys, cache)) {
            const left = runs.get(key)
            runs.set(key, left ? joinLayout(left, right) : right)
        }
    } else {
        runs = new Map()
        const record = root.placement
        if (record?.defined && keys.has(record.key)) runs.set(record.key, span(root.length, record.placement))
    }
    cache.set(root, runs)
    return runs
}

function compareExported(comparator, left, right, operationContext) {
    let result
    try {
        result = invocation.invokeFunction(
            comparator,
            undefined,
            [left, right],
            operationContext,
            errorUtils.ERROR_KIND.ControlledCallbackFailed,
        )
        if (errorUtils.isPoisonError(result)) return result
        const pending = mayBeThenable(result, operationContext) && errorUtils.catchExternalThrow(
            () => readCallableThen(result, operationContext),
            operationContext,
            errorUtils.ERROR_KIND.ThenAccessFailed,
        )
        if (errorUtils.isPoisonError(pending)) return pending
        if (pending) {
            const observed = internalSteps.continueGraphTransition(
                result,
                operationContext,
                () => undefined,
                () => undefined,
            )
            markPromiseHandled(observed, operationContext)
            return errorUtils.validationError(
                "Promise-returning Array sort comparators are unsupported",
                operationContext,
                errorUtils.ERROR_KIND.InvalidCallbackResult,
            )
        }
        if (typeof result !== "number") {
            return errorUtils.validationError(
                "Array sort comparator must return a Number",
                operationContext,
                errorUtils.ERROR_KIND.InvalidCallbackResult,
            )
        }
        return result
    } finally { comparator = left = right = result = undefined }
}

export { ARRAY_METHODS, RETURN_RECEIVER, numericInput, runArrayStep, retainElement,
    resolveArrayLength, resolveArrayInRange, checkArrayCapacity, observeEndpointCapacity }
