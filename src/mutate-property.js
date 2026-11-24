import * as internalSteps from "./internal-step.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import * as errorUtils from "./error.js"
import * as arrayRemaps from "./array-remap.js"
import * as conversion from "./language-conversion.js"
import * as languageProperties from "./language-properties.js"
import * as languageValues from "./language-values.js"
import * as metadata from "./meta.js"
import * as propertyVersions from "./property-versions.js"
import { PathOperation } from "./path-operation.js"
import * as externalTree from "./external-mutation-tree.js"
import { walkMutationPath } from "./mutations.js"
import { exportValue } from "./export.js"
import { receiveValue } from "./input-preparations.js"
import { ArrayView } from "./array-view.js"
import { IdentityPublication } from "./captured-identity.js"
import { CHAIN_MODE } from "./chain.js"
import { MAX_ARRAY_LENGTH, capacityError, captureLayout, structuralPlacement } from "./array-layout.js"
import { publishLayout } from "./array-sequence.js"
import { indexValueIfSourceIndexed } from "./refcounts.js"

function prepareAssignment(placement, key, operationContext) {
    const validate = resolved => languageProperties.validatePropertyValue(key, resolved.value, operationContext) ?? resolved
    // Only callable-then validation consumes assignment availability. Other
    // pending values publish now, without extending the mutation lifetime.
    return key === "then"
        ? propertyVersions.resolvePlacement(placement, operationContext, validate)
        : validate(placement)
}

function oversizedEdit(parent, key, deleting, operation, baseline) {
    const ctx = operation.operationContext
    if (!ArrayView.region(parent, ctx)?.layout || ArrayView.minimumLength(parent, ctx) <= MAX_ARRAY_LENGTH) return
    if (operation.mode === CHAIN_MODE.Complete) {
        if (!deleting) return capacityError(ctx)
        baseline ??= propertyVersions.capturePlacement(parent, key, ctx)
        return propertyVersions.resolvePlacementTransition(baseline, ctx, previous =>
            propertyVersions.placementPresent(previous) ? capacityError(ctx) : { placement: previous, published: false })
    }
    if (ArrayView.virtualMember(parent, key, ctx)) {
        const failure = capacityError(ctx)
        return { placement: structuralPlacement(failure), result: failure, published: true }
    }
}

function publishOversizedEdit(target, outcome, ctx) {
    return internalSteps.continueGraphTransition(outcome, ctx, edit => {
        if (errorUtils.isPoisonError(edit) || !edit.published) return edit
        propertyVersions.transferPlacement(edit.placement, target.parent, target.key, ctx)
        target.publication.published = true
        return edit
    })
}

// --- assignPath :  a.k.y = 1 -----------------------------------------------
function assignManagedPath(
    scope,
    start,
    placement,
    operation,
) {
    const { operationContext } = operation
    const value = placement.value
    return internalSteps.runInternalStep(operationContext, () => {
        if (errorUtils.isFatalError(value)) throw value
        return walkMutationPath(
            scope.holder,
            operation,
            target => {
                if (
                    target.propertyKind ===
                    languageProperties.ORDINARY_PROPERTY
                ) {
                    const edit = oversizedEdit(target.parent, target.key, false, operation)
                    if (edit !== undefined) return publishOversizedEdit(target, edit, operationContext)
                    // Replacement needs the preceding structural outcome, not
                    // the old payload: deletion makes this a new insertion.
                    return propertyVersions.replacePlacementTransition(
                        propertyVersions.capturePlacement(target.parent, target.key, operationContext),
                        operationContext, before => {
                            const position = propertyVersions.placementPresent(before) ? before.position : Infinity
                            return internalSteps.continueGraphTransition(prepareAssignment(placement, target.key, operationContext),
                                operationContext, resolved => {
                                    if (errorUtils.isPoisonError(resolved)) return resolved
                                    const result = errorUtils.catchExternalThrow(
                                        () => propertyVersions.transferPlacement({ ...resolved, position },
                                            target.parent, target.key, operationContext),
                                        operationContext, errorUtils.ERROR_KIND.PropertyMutationFailed)
                                    target.publication.published = true
                                    return result
                                })
                        })
                }
                if (
                    target.propertyKind ===
                    languageProperties.STRING_LENGTH
                ) {
                    const error = languageProperties.propertyValidationError(
                        "String length is read-only",
                        operationContext,
                    )
                    target.replaceReceiver(error)
                    return error
                }
                return assignArrayLength(target)
            }, { start, publication: scope.publication },
        )
    })

    function assignArrayLength(target) {
        let array = target.receiver
        const converted = propertyVersions.resolvePlacement(placement, operationContext,
            resolved => conversion.toNumberValue(resolved.value, operation))
        const changing = internalSteps.continueGraphTransition(converted, operationContext,
            number => {
                if (errorUtils.isPoisonError(number)) return number
                const length = number >>> 0
                if (length !== number) return errorUtils.validationError(
                    "Invalid array length", operationContext, errorUtils.ERROR_KIND.InvalidArrayLength)
                return internalSteps.continueGraphTransition(resolveTruncatedArrayTransitions(array, length, operationContext),
                    operationContext, () => resize(length), undefined, operation)
            },
            undefined, operation)
        const resized = internalSteps.continueGraphTransition(changing, operationContext, result => {
            array = undefined
            return result
        })
        target.replaceReceiver(resized)
        return internalSteps.continueGraphTransition(resized, operationContext, array =>
            errorUtils.isPoisonError(array) ? array : undefined)

        function resize(length) {
            const branch = operation.route.nodes[operation.route.path.length - 1]
            if (externalTree.truncatesLocations(branch, length))
                return languageProperties.propertyValidationError("Array length cannot remove a fixed external namespace", operationContext)
            return errorUtils.catchExternalThrow(
                () => {
                    const region = ArrayView.region(array, operationContext)
                    if (region?.layout) return publishLayout(captureLayout(array, operationContext, length), operationContext)
                    // Scope rollback retains this Array or an ancestor. Build the
                    // final range directly, preserving retained children and leaving
                    // discarded placements on the baseline without consuming them.
                    const resized = arrayRemaps.createArrayFromRemap(arrayRemaps.createRemap(array, operationContext, 0, length), operationContext)
                    indexValueIfSourceIndexed(array, resized, operationContext)
                    return resized
                },
                operationContext,
                errorUtils.ERROR_KIND.PropertyMutationFailed,
            )
        }
    }
}

// Direct length assignment waits for transitions in its truncated suffix,
// never for ordinary data they publish. Retained-prefix transitions transfer
// to the new Array without delaying its publication.
function resolveTruncatedArrayTransitions(array, start, operationContext) {
    const waits = []
    for (const [key, version] of propertyVersions.ownPlacementVersionEntries(array, operationContext)) collect(key, version)
    for (const [key, version] of ArrayView.backingVersions(array, start, operationContext)) collect(key, version)
    return waits.length > 1 ? Promise.all(waits) : waits[0]

    function collect(key, version) {
        if (Number(key) < start || !version.transition) return
        const wait = propertyVersions.resolvePlacementTransition(
            propertyVersions.capturePlacementFromVersion(version), operationContext, () => undefined)
        if (languageValues.isPending(wait, operationContext)) waits.push(wait)
    }
}

// --- deletePath :  delete a.k ----------------------------------------------
function deleteManagedPath(
    scope,
    start,
    operation,
) {
    const { operationContext } = operation
    return internalSteps.runInternalStep(operationContext, () => {
        return walkMutationPath(
            scope.holder,
            operation,
            target => {
                if (
                    target.propertyKind !==
                    languageProperties.ORDINARY_PROPERTY
                ) {
                    const error = languageProperties.propertyValidationError(
                        "Cannot delete length",
                        operationContext,
                    )
                    target.replaceReceiver(error)
                    return error
                }

                // Absence is ready immediately. Only identity depends on whether
                // the preceding transition left anything for this delete to write.
                const edit = oversizedEdit(target.parent, target.key, true, operation)
                if (edit !== undefined) return publishOversizedEdit(target, edit, operationContext)
                const presence = propertyVersions.resolvePlacementTransition(
                    propertyVersions.capturePlacement(target.parent, target.key, operationContext),
                    operationContext, placement => propertyVersions.placementPresent(placement))
                propertyVersions.deleteProperty(target.parent, target.key, operationContext)
                if (languageValues.isPending(presence, operationContext)) target.publication.addPending(presence)
                else target.publication.record(presence)
            },
            { start, deletesTarget: true, publication: scope.publication },
        )
    })
}

function assignPath(chain, path, value, operationContext, mutationScopeDepth = path.length, firstDynamicSegment = path.length) {
    return mutatePath(chain, path, { value, present: true }, operationContext, mutationScopeDepth, firstDynamicSegment, false)
}

function deletePath(chain, path, operationContext, mutationScopeDepth = path.length, firstDynamicSegment = path.length) {
    return mutatePath(chain, path, undefined, operationContext, mutationScopeDepth, firstDynamicSegment, true)
}

function mutatePath(chain, path, placement, operationContext, depth, dynamic, deleting) {
    let value = placement?.value
    if (errorUtils.isFatalError(value)) throw value
    const replaceScope = depth === path.length
    // A property write consumes its container, not the old final value.
    const operation = new PathOperation(chain, path, operationContext, depth, false, dynamic, Math.max(0, path.length - 1))
    const external = Boolean(operation.route.externalScope)
    const end = operation.route.path.length
    path = undefined
    if (!deleting && !operation.routeFailure && !external) {
        placement = propertyVersions.prepareInputPlacement(value, operationContext, errorUtils.ERROR_KIND.AssignmentValueFailed)
        operation.retainInput(placement)
    }
    let outward = !deleting && !operation.routeFailure && external
        ? receiveValue(value, operationContext, { kind: errorUtils.ERROR_KIND.OperationInputFailed },
            value => exportValue(value, operation), operation)
        : undefined
    value = undefined
    if (external) {
        placement = undefined
        markPromiseHandled(outward, operationContext)
    }
    const result = external
        ? operation.finishMutation(operation.observe(value => value, access => {
            try {
                return deleting ? access.delete() : internalSteps.continueGraphTransition(outward,
                    operationContext, value => access.write(value), undefined, operation)
            } finally { outward = undefined }
        }))
        : operation.finishMutation(operation.mutate((scope, state, working, start, parent) => {
            try {
                if (operation.route.nodes[end]) return languageProperties.propertyValidationError(
                    "A mutable external namespace cannot be replaced or deleted", operationContext)
                if (start === end) {
                    const edit = oversizedEdit(parent, state.key, deleting, operation, state.baseline)
                    if (edit !== undefined) return edit
                    if (deleting) {
                        if (state.key === undefined)
                            return { placement: { value: null, present: true }, result: undefined, published: true }
                        let published = propertyVersions.resolvePlacementTransition(state.baseline, operationContext,
                            propertyVersions.placementPresent)
                        if (languageValues.isPending(published, operationContext)) {
                            const identity = new IdentityPublication(operationContext)
                            identity.addPending(published)
                            identity.finish()
                            published = identity.outcome()
                        }
                        return { placement: { value: undefined, present: false }, result: undefined, published }
                    }
                    return internalSteps.continueGraphTransition(prepareAssignment(placement, state.key, operationContext),
                        operationContext, assigned => errorUtils.isPoisonError(assigned) ? assigned :
                            { placement: assigned, result: undefined, published: true })
                }
                return deleting
                    ? deleteManagedPath(working, start, operation)
                    : assignManagedPath(working, start, placement, operation)
            } finally { placement = undefined }
        }, replaceScope, deleting))
    if (!languageValues.isPending(result, operationContext)) return result
    markPromiseHandled(result, operationContext)
    return undefined
}

export { assignPath, deletePath }
