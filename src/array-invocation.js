import { createMutationOutcome } from "./mutations.js"
import * as internalSteps from "./internal-step.js"
import * as errorUtils from "./error.js"
import { certainPoison, supplyErrorEvidence } from "./error-evidence.js"
import { isPending } from "./language-values.js"
import { advanceEntryIdentity, inheritIdentity, IdentityPublication } from "./captured-identity.js"
import { assembleExternalSnapshot } from "./external-snapshot.js"
import { fixed } from "./array-sequence.js"
import { span, missingOutputMarker } from "./array-layout.js"
import { CHAIN_MODE } from "./chain.js"
import { PendingFailure, observePlacement, placementPoisoned, resolvePlacementTransition, structuralFailure } from "./property-versions.js"
import {
    ARRAY_METHODS,
    RETURN_RECEIVER,
    runArrayStep,
    resolveArrayInRange,
} from "./array-methods.js"

function selectArrayMethodDescription(invocationWork) {
    const { method, mutation } = invocationWork
    const methodDefinition = ARRAY_METHODS[method]
    if (!methodDefinition) {
        return errorUtils.validationError(
            `Unsupported Array method: ${method}`,
            invocationWork.operationContext,
            errorUtils.ERROR_KIND.MissingFunction,
        )
    }
    if (mutation && methodDefinition.methodResult === undefined) {
        return errorUtils.validationError(
            `Array method ${method} cannot be used as a mutation`,
            invocationWork.operationContext,
            errorUtils.ERROR_KIND.InvalidArrayOperation,
        )
    }
    if (invocationWork.receiverCapture)
        invocationWork.arrayLength = invocationWork.receiverCapture.roots[0].shape.length
    invocationWork.controlledArray = true
    if (invocationWork.receiverOwnsFailure) invocationWork.narrowScope?.()
    return {
        receiverToLease: mutation ? undefined : invocationWork.receiver,
        leaseInputsThroughResult: !mutation &&
            methodDefinition.leaseInputsThroughResult,
        prepareArguments: () => runArrayStep(invocationWork, () => internalSteps.continueGraphTransition(
            prepareArrayMethodArguments(methodDefinition, invocationWork),
            invocationWork.operationContext, args => {
                if (errorUtils.isPoisonError(args) || args instanceof PendingFailure) return args
                const prepared = methodDefinition.prepare ? methodDefinition.prepare(args, invocationWork) : args
                return internalSteps.continueGraphTransition(prepared, invocationWork.operationContext,
                    args => errorUtils.isPoisonError(args) || args instanceof PendingFailure || !invocationWork.receiverCapture ? args :
                        prepareArrayReceiver(args, invocationWork),
                    undefined, invocationWork)
            },
            undefined, invocationWork)),
        invoke(preparedArguments) {
            if (preparedArguments instanceof PendingFailure) return preparedArguments.outcome(invocationWork)
            try {
                return runArrayStep(invocationWork, () =>
                    invokeArrayMethod(methodDefinition, preparedArguments, invocationWork))
            } finally { preparedArguments = undefined }
        },
    }
}

function prepareArrayReceiver(args, work) {
    return runArrayStep(work, () => internalSteps.continueGraphTransition(assembleExternalSnapshot(work.receiverCapture),
        work.operationContext, receiver => {
            try {
                work.receiverCapture = undefined
                work.setReceiver(receiver, true)
                work.leaseReceiver(receiver)
                return args
            } finally { args = undefined }
        }, undefined, work))
}

function prepareArrayMethodArguments(methodDefinition, invocationWork) {
    const markers = invocationWork.missingOutput
    if (markers) {
        // The first owed cause blocks a Complete Array. Streaming Arrays
        // append every owed position, including repeated causes.
        if (invocationWork.mode === CHAIN_MODE.Complete) {
            const ctx = invocationWork.operationContext
            const cause = markers === true ? invocationWork.prepareArgument(0) :
                resolvePlacementTransition(markers.point(0, false), ctx, structuralFailure)
            return isPending(cause, ctx) ? new PendingFailure(cause, ctx) : cause
        }
        return markers === true ? fixed(span(1, missingOutputMarker(invocationWork.prepareArgument(0), invocationWork.operationContext))) : markers
    }
    if (methodDefinition.prepareArguments) return methodDefinition.prepareArguments(invocationWork)
    const { operationContext } = invocationWork
    let args = invocationWork.args
    const { argumentIndex } = methodDefinition
    // A separator needs a second occurrence.
    if (args.length && argumentIndex !== undefined) {
        const needed = runArrayStep(invocationWork, () => resolveArrayInRange(argumentIndex, invocationWork, present => present))
        const inspect = query => {
            const array = invocationWork.receiver
            if (!array) return
            const visit = p => {
                if (placementPoisoned(p)) return query.found()
                query.wait(observePlacement(p, operationContext, value => {
                    if (errorUtils.isPoisonError(value) || typeof value === "symbol") query.found()
                }, query, undefined, false))
            }
            query.inspectArrayRange(array, 0, Infinity, visit)
        }
        // A failed required element prevents the scalar result on either
        // separator outcome. The exact cause still follows separator priority.
        inspect.root = inspect
        if (isPending(needed, operationContext))
            invocationWork.prepareArgumentFrontier(1, args)
        const prepared = internalSteps.continueGraphTransition(needed, operationContext, present => {
            try {
                if (present === false) {
                    invocationWork.prepareArgumentFrontier(0, args)
                    return []
                }
                if (errorUtils.isPoisonError(present)) return present
                return prepareScalarArgument(methodDefinition, invocationWork, args)
            } finally { args = undefined }
        }, undefined, invocationWork)
        if (isPending(prepared, operationContext) && invocationWork.resultEvidence.inspect !== certainPoison)
            supplyErrorEvidence(invocationWork.resultEvidence, inspect)
        return prepared
    }
    return prepareScalarArgument(methodDefinition, invocationWork, args)
}

function prepareScalarArgument(methodDefinition, invocationWork, args) {
    const convert = methodDefinition.convertArgument
    invocationWork.prepareArgumentFrontier(convert ? 1 : 0, args)
    if (!convert || !args.length) return []
    const input = convert(args[0], invocationWork)
    invocationWork.releaseArgument(0)
    args = undefined
    return internalSteps.continueGraphTransition(input, invocationWork.operationContext, value => {
        if (!errorUtils.isPoisonError(value)) return [value]
        invocationWork.preparationFailed()
        return value
    }, undefined, invocationWork)
}

function invokeArrayMethod(methodDefinition, preparedArguments, invocationWork) {
    const { mutation, operationContext } = invocationWork
    let published = true
    return methodDefinition.apply(preparedArguments, invocationWork, finish, reportWrites)

    function reportWrites(writes) {
        if (isPending(writes, operationContext)) {
            published = new IdentityPublication(operationContext)
            published.addPending(writes)
        } else published = writes
    }

    function finish(output, readResult, directFailure) {
        if (!mutation) return invocationWork.retainOutput(output)
        if (!published) {
            const receiver = invocationWork.receiver
            return createMutationOutcome(receiver, directFailure ?? invocationWork.retainOutput(receiver), operationContext, false)
        }
        // A range write may reuse its receiver. Its captured old identity
        // still belongs to earlier searches and the recovery snapshot.
        if (output === invocationWork.receiver && published === true) {
            published = new IdentityPublication(operationContext)
            published.record(true)
        }
        if (published instanceof IdentityPublication) {
            if (errorUtils.isPoisonError(output)) published.finish(true)
            else {
                inheritIdentity(invocationWork.receiver, output, operationContext)
                published.capture(output)
                published.finish()
            }
            published = published.outcome()
        } else if (invocationWork.appendOnly && published && !errorUtils.isPoisonError(output))
            advanceEntryIdentity(invocationWork.receiver, output, operationContext)
        // Publication owns the output before consuming an independent removed
        // element; that consumption can remain pending or fail during capture.
        const outcome = createMutationOutcome(output, undefined, operationContext, published)
        try {
            // A later command can mutate the published receiver while the
            // independent direct-failure decision is still pending.
            const returnsReceiver = methodDefinition.methodResult === RETURN_RECEIVER
            if (returnsReceiver && !errorUtils.isPoisonError(directFailure)) invocationWork.retainOutput(output)
            const receiverFailure = !returnsReceiver && errorUtils.isPoisonError(output) ? output : undefined
            const success = returnsReceiver ? () => output : readResult
            if (!returnsReceiver) output = undefined
            let result = directFailure === undefined ? success() : internalSteps.continueGraphTransition(
                directFailure, operationContext, failure => failure ?? runArrayStep(invocationWork, success))
            if (receiverFailure) {
                // Publish receiver failure now; only the independent result waits.
                result = internalSteps.continueGraphTransition(result, operationContext,
                    value => errorUtils.isPoisonError(value)
                        ? errorUtils.combineErrors([receiverFailure, value]) : receiverFailure,
                    undefined, invocationWork)
            }
            outcome.result = result
            return outcome
        } catch (failure) {
            outcome.releasePublication()
            throw failure
        }
    }
}

export { selectArrayMethodDescription }
