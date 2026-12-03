import { createLeaseLedger } from "./ownership.js"
import { inheritIdentity, IdentityPublication } from "./captured-identity.js"
import { ArrayView, isLogicalArray, isArrayIndex } from "./array-view.js"
import * as internalSteps from "./internal-step.js"
import * as errorUtils from "./error.js"
import * as languageProperties from "./language-properties.js"
import * as languageValues from "./language-values.js"
import * as metadata from "./meta.js"
import * as propertyVersions from "./property-versions.js"
import * as refcounts from "./refcounts.js"
import { externalLocationError } from "./external-operation.js"
import { createEmptyContainer, defineCopyProperty, prepareContainerStructureCopy } from "./placement-structure.js"
import { PlacementConstruction } from "./parent-placements.js"
import { consumeSegment } from "./path-context.js"

function shallowCopyPathContainer(source, operationContext) {
    if (ArrayView.region(source, operationContext)) {
        const copy = new ArrayView(source, operationContext)
        inheritIdentity(source, copy, operationContext)
        PlacementConstruction.initializeAndPublish(copy, operationContext, copy => {
            propertyVersions.copyArrayOverlays(source, copy, operationContext, 0, Infinity)
            ArrayView.prepareShapeCopy(source, copy, operationContext)()
        })
        refcounts.indexValueIfSourceIndexed(source, copy, operationContext)
        return copy
    }
    const destination = createEmptyContainer(source, operationContext)
    const { type, admittedPrototype } = metadata.requireMeta(source, operationContext)
    languageValues.admitReadyValue(destination, operationContext, type, admittedPrototype)
    inheritIdentity(source, destination, operationContext)
    PlacementConstruction.initializeAndPublish(destination, operationContext, destination => {
        // Copy only language-visible own enumerable string keys. Captured
        // identity and structure survive protection-only materialization.
        // Both containers retain every copied child until replacement, including
        // when a path operation does nothing or its child is still pending.
        for (const key of languageProperties.enumerableLanguageKeys(
            source,
            operationContext,
        )) {
            const placement = languageProperties.readLanguagePlacement(source, key, operationContext)
            // Fresh records reserve physical key order even while presence is
            // undecided. Arrays must not grow merely to represent such a placement.
            if (placement.sourceVersion?.pendingPresence && !isLogicalArray(source, operationContext))
                defineCopyProperty(destination, key, undefined)
            propertyVersions.copyPlacement(placement, destination, key, operationContext)
        }
        // Initial population copies existing structure; it is not a new sequence
        // of insertions. Install captured order only after those physical writes.
        prepareContainerStructureCopy(source, destination, operationContext)()
    })
    refcounts.indexValueIfSourceIndexed(source, destination, operationContext)
    return destination
}

function createMutationOutcome(value, result, operationContext, published = true) {
    const publication = createLeaseLedger(operationContext)
    publication.acquire(value)
    return { placement: { value, present: true }, result, published,
        failure: errorUtils.isPoisonError(value) ? value : undefined, releasePublication: publication.release }
}

function transformProperty(target, operationContext, transform, { replace = false, supersede = false, repair = false, consumeRestored = false, blindWrite = false, beforeWait } = {}) {
    let { parent, key } = target
    let unread = false
    // A blind write can mask an inherited selection immediately. A failure
    // or a real wait still captures the rollback value before losing access.
    const deferPoint = blindWrite ? () => { unread = true } : undefined
    let baseline = replace || target.sourceVersion
        ? propertyVersions.capturePlacement(parent, key, operationContext, target.sourceVersion, undefined, deferPoint)
        : languageProperties.readLanguagePlacement(parent, key, operationContext)
    if ((!repair && !baseline.ownFailure && languageValues.isPending(baseline.value, operationContext)) || baseline.transition) beforeWait?.()
    if (!replace && !repair && !supersede && target.operation.receiveEvidence &&
        (baseline.transition || languageValues.isPending(baseline.value, operationContext))) {
        const terminal = target.pathDepth === target.operation.route.path.length
        propertyVersions.observePlacementEvidence(baseline, target.operation, terminal)
    }
    let originalPlacement
    let leased
    let gate, releasePublication
    // Replacement waits for unfinished publication without consuming old data.
    const readiness = supersede && !repair
        ? propertyVersions.replacePlacementTransition(baseline, operationContext, apply)
        : replace || repair ? propertyVersions.resolvePlacementTransition(baseline, operationContext, apply,
            repair && !consumeRestored ? p => p.transition.structuralError === propertyVersions.MARKER_SELECTION : undefined)
        : propertyVersions.resolveMutationInput(baseline, operationContext, apply)
    function apply(placement) {
        originalPlacement = placement
        baseline = placement
        placement = undefined
        if (!replace && !repair && propertyVersions.blockedPlacement(baseline))
            return { placement: baseline, result: propertyVersions.resolvePlacementTransition(baseline,
                operationContext, propertyVersions.placementValue), published: false }
        if (!replace && repair && baseline.ownFailure)
            baseline = { ...baseline, ownFailure: undefined }
        if (repair && consumeRestored) {
            // Clearing status does not consume data. A following call still
            // waits for its receiver and obeys ordinary data-Error semantics.
            return propertyVersions.resolvePlacement(baseline, operationContext, restored => {
                baseline = { ...restored, ownFailure: undefined }
                restored = undefined
                if (errorUtils.isPoisonError(baseline.value))
                    return { placement: baseline, result: baseline.value, published: Boolean(originalPlacement.ownFailure) }
                return applyCurrent()
            })
        }
        if (!replace && !repair && errorUtils.isPoisonError(baseline.value))
            return { placement: baseline, result: baseline.value, published: false }
        return applyCurrent()
    }
    function applyCurrent() {
        let current = baseline.value
        if (!errorUtils.isPoisonError(current) && !languageValues.isPending(current, operationContext)) {
            languageValues.admitReadyValue(current, operationContext)
            leased = metadata.incrementReadLease(current, operationContext)
        }
        try { return internalSteps.continueGraphTransition(errorUtils.catchExternalThrow(
            () => transform(current, { present: propertyVersions.placementPresent(baseline), baseline, originalPlacement, preserveBaseline }), operationContext,
            errorUtils.ERROR_KIND.PropertyMutationFailed), operationContext, normalize) }
        finally { current = undefined }
    }
    if (!languageValues.isPending(readiness, operationContext)) return publish(readiness)
    readPrevious()
    const failure = errorUtils.catchExternalThrow(() => {
        const captured = propertyVersions.capturePlacement(parent, key, operationContext, target.sourceVersion)
        gate = propertyVersions.installPlacementGate(parent, key, operationContext, captured, target.sourceVersion)
        const evidence = target.operation.publicationEvidence(target.pathDepth)
        if (evidence) gate.version.transition.errorEvidence = evidence
        target.publication.suspend()
    }, operationContext, errorUtils.ERROR_KIND.PropertyMutationFailed)
    if (errorUtils.isPoisonError(failure)) {
        if (!repair) target.replaceReceiver(failure)
        return internalSteps.continueGraphTransition(readiness, operationContext, outcome => finish({
            failure, result: includePublicationFailure(outcome.result, failure, operationContext),
        }))
    }
    // Publication finishes this transition. A restored or assigned Promise is
    // ordinary property availability and does not extend the operation result.
    return internalSteps.continueGraphTransition(readiness, operationContext, publish)

    // A controlled write can preserve the same logical baseline in another
    // representation. Select ordinary COW without this operation's own lease,
    // restore it before capture, then transfer it before any write can occur.
    function preserveBaseline(selectCapture) {
        // Once a gate displaced the receiver, its remaining incoming edges may
        // all belong to other uses. The operation's lease is then its only
        // receiver authority; ordinary private materialization preserves it.
        if (gate) return false
        let capture
        if (leased) metadata.decrementReadLease(baseline.value, operationContext)
        try { capture = selectCapture(baseline.value) }
        finally { if (leased) metadata.incrementReadLease(baseline.value, operationContext) }
        if (!capture) return false
        const value = capture()
        metadata.incrementReadLease(value, operationContext)
        if (leased) metadata.decrementReadLease(baseline.value, operationContext)
        leased = true
        baseline = { ...baseline, value }
        return true
    }

    function normalize(outcome) {
        releasePublication = outcome.releasePublication
        if (errorUtils.isPoisonError(outcome))
            outcome = { failure: outcome, result: outcome }
        // A private child and its selected owner publish over different baselines.
        // Carry the cause until the owning transition has accepted it.
        if (outcome.failure) {
            readPrevious()
            outcome.placement = { ...baseline, ownFailure: outcome.failure }
            outcome.published = true
        }
        if (outcome.published === false) outcome.placement = baseline
        return outcome
    }
    function publish(outcome) {
        let placement, publication, destinationVersion, structure
        try {
            // Status clearing publishes a successor over the same current data.
            placement = outcome.placement
            let published = originalPlacement.ownFailure && !baseline.ownFailure && placement !== originalPlacement
                ? true : outcome.published ?? placement !== originalPlacement
            // Result holders and assigned inputs are different placements. Only
            // this destination's preceding presence determines its insertion order.
            publication = { ...placement, position: propertyVersions.placementPresent(originalPlacement) ? originalPlacement.position : Infinity }
            destinationVersion = gate?.version ?? target.sourceVersion
            structure = gate?.structure ?? target.structure
            const failure = errorUtils.catchExternalThrow(() => {
                if (gate || placement !== originalPlacement) {
                    const statusOnly = outcome.published === false || placement.ownFailure || repair && (placement === baseline || placement === originalPlacement)
                    const failure = propertyVersions.transferPlacement(publication, parent, key, operationContext, destinationVersion,
                        errorUtils.ERROR_KIND.AssignmentValueFailed, !statusOnly && (target.operation.controlledArray ? propertyVersions.CACHE_WRITE : true), structure)
                    return failure
                }
            }, operationContext, errorUtils.ERROR_KIND.PropertyMutationFailed)
            if (errorUtils.isPoisonError(failure)) {
                readPrevious()
                const poison = propertyVersions.combinePublicationErrors(placement.value, failure)
                const restoring = repair && (placement === baseline || placement === originalPlacement)
                outcome = { failure: poison, result: includePublicationFailure(outcome.result, poison, operationContext) }
                if (restoring) {
                    published = false
                    // A failed repair leaves the prior data and status intact.
                    if (destinationVersion) propertyVersions.commitPlacementVersion(parent, key, destinationVersion,
                        originalPlacement, operationContext, false, structure)
                } else if (destinationVersion) propertyVersions.publishPlacementFailure(parent, key, destinationVersion,
                    poison, baseline, operationContext, structure)
                else target.publishFailure(poison, baseline, outcome)
                if (!restoring) published = true
            }
            target.publication.record(published)
            return finish(outcome)
        } finally { placement = publication = destinationVersion = structure = undefined }
    }

    function readPrevious() {
        if (!unread) return
        unread = false
        baseline = originalPlacement = propertyVersions.capturePlacement(parent, key, operationContext, target.sourceVersion)
    }

    function finish(outcome) {
        if (gate) {
            target.publication.finish()
            gate.resolve()
        }
        releasePublication?.()
        if (leased) metadata.decrementReadLease(baseline.value, operationContext)
        target = parent = transform = baseline = originalPlacement = gate = releasePublication = beforeWait = undefined
        delete outcome.releasePublication
        delete outcome.published
        return outcome
    }
}

// Publication and an independent result can both fail. Waiting for the result
// does not extend the completed publication's owner or receiver protection.
function includePublicationFailure(result, publishedValue, operationContext) {
    if (!errorUtils.isPoisonError(publishedValue) || result === publishedValue) return result
    return internalSteps.continueGraphTransition(
        result,
        operationContext,
        value => propertyVersions.combinePublicationErrors(value, publishedValue),
    )
}

// Failure marks the selected path over its current data. Reconstruction carries
// that complete placement; it does not retain a predecessor for later repair.
function pathFailure(next, flagged, current) {
    return flagged ?? (errorUtils.isPoisonError(next) && !errorUtils.isPoisonError(current.value)
        ? { ...current, ownFailure: next } : undefined)
}

// path identifies the complete mutation target. The walk starts at the private
// holder, where an empty path targets its value key, and write-back
// continuations install copied branches into their enclosing keys. External
// selection observes the prefix, preparing writable parents only on failure.
// Route and authority belong to the operation, independently of this holder.
function walkMutationPath(
    rootState,
    operation,
    onTarget,
    {
        start = 0,
        end = operation.route.path.length,
        deletesTarget = false,
        observeTarget = false,
        beforeWait,
        targetArrayStructure = false,
        preserveOnFailure = false,
        onExternal,
        onTargetCaptured,
        preservePoint,
        publication: parentPublication,
    } = {},
) {
    const { operationContext } = operation
    const publication = new IdentityPublication(operationContext,
        parentPublication ?? metadata.metaOf(rootState, operationContext)?.entryPublication)
    let preserveDescendants = false
    let pathSelectionComplete = false
    let operationResult
    let publicationValue
    // Each path copy attaches in this graph transition; pending publication
    // has its own writer hold. No read lease spans the rest of the walk.
    const outcome = walk(rootState, 0, () => {})
    if (languageValues.isPending(outcome, operationContext)) publication.suspend()
    return internalSteps.continueGraphTransition(outcome, operationContext, result => {
        try {
            publication.finish()
            return result
        } finally {
            // A returned Error may keep this walk's frames: drop its spent graph roots.
            operationResult = publicationValue = rootState = operation = onTarget = onExternal = beforeWait = undefined
        }
    })

    // Target callbacks return a mutation outcome, poison, or no result. Keep
    // an independent result inside its outcome when reconstruction also fails;
    // publishing the graph failure must not wait for that result.
    function includePathFailure(failure) {
        return internalSteps.continueGraphTransition(operationResult, operationContext, outcome =>
            outcome && !errorUtils.isPoisonError(outcome)
                ? { failure, result: includePublicationFailure(outcome.result, failure, operationContext) }
                : includePublicationFailure(outcome, failure, operationContext))
    }

    function combinePathFailure(failure) {
        return propertyVersions.combinePublicationErrors(publicationValue, operationResult?.failure, failure)
    }

    function fail(writeBack, failure) {
        if (preserveOnFailure) return failure
        publication.published = true
        return complete(writeBack, failure, includePathFailure(failure))
    }

    // Completion follows synchronous reconstruction through every enclosing
    // write-back continuation. Keeping this outside walk avoids allocating it
    // for every recursive frame.
    function complete(writeBack, next, targetResult = undefined, flagged = undefined) {
        pathSelectionComplete = true
        if (!languageValues.isPending(next, operationContext)) languageValues.admitReadyValue(next, operationContext)
        const outcome =
            targetResult === undefined && errorUtils.isPoisonError(next)
                ? next
                : targetResult
        publicationValue = next
        operationResult = outcome
        writeBack(next, flagged)
        return operationResult
    }

    function completeTarget(target, writeBack) {
        let nextReceiver = target.receiver
        const result = onTarget({
            pathDepth: end,
            ...target,
            operation,
            publication,
            replaceReceiver(next) { nextReceiver = next; publication.published = true },
            publishFailure(failure, baseline, outcome) {
                // Preserve both outcomes before fallible copying/reconstruction.
                operationResult = outcome
                // The holder is private. Other containers may have aliases:
                // preserve them while replacing only this path's failed scope.
                const owner = target.parent === rootState ? rootState :
                    shallowCopyPathContainer(target.parent, operationContext)
                if (owner !== rootState) publication.capture(owner)
                propertyVersions.publishPlacementFailure(owner, target.key, undefined, failure, baseline, operationContext)
                nextReceiver = owner
            },
        })
        // Reconstruct the path once. Pending work publishes through its captured
        // placement; replaying this writeback would restore obsolete COW parents.
        const outcome = complete(writeBack, nextReceiver, result)
        onTargetCaptured?.()
        return outcome
    }

    function walk(value, index, writeBack, placement = undefined) {
        if (placement) {
            const publish = writeBack
            const version = placement.sourceVersion ?? propertyVersions.getPlacementVersion(placement.parent, placement.key, operationContext)
            const current = version ? propertyVersions.capturePlacementFromVersion(version) :
                { value, present: placement.present !== false }
            writeBack = (next, flagged) => publish(next, pathFailure(next, flagged, current))
        }
        try { return errorUtils.catchExternalThrow(
            () => walkReady(value, index, writeBack, placement),
            operationContext,
            errorUtils.ERROR_KIND.PropertyMutationFailed,
            failure => {
                const failedValue = combinePathFailure(failure)
                return fail(writeBack, failedValue)
            },
        ) } finally { value = placement = writeBack = undefined }
    }

    function walkReady(value, index, writeBack, placement) {
        if (errorUtils.isPoisonError(value)) {
            return complete(writeBack, value, { result: value })
        }
        // Strings may expose intrinsic length; all other terminal prefixes
        // fail before the next path segment is consumed.
        if (typeof value !== "string" && !languageValues.isTraversable(value, operationContext)) {
            const external = metadata.metaOf(value, operationContext)?.type === languageValues.TYPE.External
            if (external && onExternal) {
                const selected = onExternal(start + index - 1)
                if (selected !== undefined) return complete(writeBack, value, selected)
            }
            const failure = external ? externalLocationError(operationContext) : errorUtils.pathAccessError(value, operationContext)
            return fail(writeBack, failure)
        }
        const key = index > 0 ? selectKey(value, start + index - 1) : "value"
        if (!languageValues.isPending(key, operationContext)) return walkKey(value, index, writeBack, placement, key)
        return waitForKey(value, index, writeBack, placement, key)
    }

    function selectKey(parent, index) {
        // An undecided virtual address can still fail at the Array itself.
        // Use the same publication gate as a pending key before descending.
        return consumeSegment(operation, index, key => {
            if (typeof key === "string" && ArrayView.mayHaveVirtualIndex(parent, key, operationContext))
                return internalSteps.continueGraphTransition(ArrayView.captureInRange(parent, Number(key), operationContext),
                    operationContext, () => key)
            return key
        })
    }

    function waitForKey(value, index, writeBack, placement, key) {
        beforeWait?.()
        let captured = propertyVersions.capturePlacement(placement.parent, placement.key, operationContext, placement.sourceVersion)
        const leased = metadata.incrementReadLease(value, operationContext)
        let gate = propertyVersions.installPlacementGate(placement.parent, placement.key, operationContext, captured, placement.sourceVersion)
        // Structural Array selection can target this receiver placement itself.
        // Its private baseline must not consume the selection gate it will publish.
        placement = { ...placement, sourceVersion: { ...captured, sourceVersion: undefined } }
        publication.suspend()
        writeBack(gate.promise)
        const publish = (next, flagged) => {
            flagged = pathFailure(next, flagged, captured)
            propertyVersions.transferPlacement(flagged ?? { ...captured, value: next, sourceVersion: undefined },
                placement.parent, placement.key, operationContext, gate.version,
                errorUtils.ERROR_KIND.AssignmentValueFailed, !flagged, gate.structure)
            gate.resolve()
            gate = undefined
        }
        const result = internalSteps.continueGraphTransition(key, operationContext, key => {
            try {
                const result = errorUtils.catchExternalThrow(() => walkKey(value, index, publish, placement, key),
                    operationContext, errorUtils.ERROR_KIND.PropertyMutationFailed,
                    failure => fail(publish, combinePathFailure(failure)))
                if (gate) publish(captured.value, captured.ownFailure ? captured : undefined)
                return result
            } finally {
                if (leased) metadata.decrementReadLease(value, operationContext)
                value = placement = captured = writeBack = undefined
            }
        })
        key = undefined
        return result
    }

    function walkKey(value, index, writeBack, placement, key) {
        if (errorUtils.isPoisonError(key)) {
            return fail(writeBack, key)
        }
        const atTarget = index === end - start
        if (atTarget && deletesTarget && languageValues.isTraversable(value, operationContext) &&
            languageProperties.classifyLanguageProperty(value, key, operationContext) === languageProperties.ORDINARY_PROPERTY &&
            !languageProperties.hasLanguageProperty(value, key, operationContext))
            return complete(writeBack, value, { result: undefined })
        if (atTarget) pathSelectionComplete = true
        const propertyKind = languageProperties.classifyLanguageProperty(
            value,
            key,
            operationContext,
        )
        if (targetArrayStructure && index > 0 && isLogicalArray(value, operationContext) &&
            propertyKind !== languageProperties.ORDINARY_PROPERTY) {
            return completeTarget({ ...placement, receiver: placement.parent,
                propertyKind: languageProperties.ORDINARY_PROPERTY, pathDepth: start + index - 1 }, parent => {
                    // Failed publication may have copied the parent to hold poison.
                    const current = propertyVersions.capturePlacement(parent, placement.key, operationContext, placement.sourceVersion)
                    writeBack(propertyVersions.placementValue(current), current.transition || current.ownFailure ? current : undefined)
                })
        }
        if (propertyKind === languageProperties.INVALID_ARRAY_KEY) {
            const error = languageProperties.propertyValidationError(
                "Arrays support only indexes and length",
                operationContext,
            )
            return fail(writeBack, error)
        }
        if (propertyKind !== languageProperties.ORDINARY_PROPERTY) {
            if (atTarget) {
                // Publish intrinsic replacement through the captured edge;
                // its original Promise version may since have detached.
                return completeTarget({
                    ...placement,
                    propertyKind,
                    receiver: value,
                }, writeBack)
            }
            return walk(
                languageProperties.readLanguageProperty(value, key, operationContext),
                index + 1,
                () => writeBack(value),
                { parent: value, key },
            )
        }
        if (!languageValues.isTraversable(value, operationContext)) {
            return fail(writeBack, errorUtils.pathAccessError(value, operationContext))
        }

        let parent = value
        // Capture inherited protection before descent: failure-only copying
        // reconstructs upward and must not make the private holder look shared.
        const preserveParent = preserveDescendants || metadata.requiresCopyOnWrite(value, operationContext)
        if (observeTarget && preserveParent) preserveDescendants = true
        if (!observeTarget) {
            parent = prepareParent(value, key, atTarget, preserveParent)
            if (index > 0) publication.capture(parent)
        }
        if (atTarget) {
            return completeTarget({
                parent,
                key,
                propertyKind,
                receiver: parent,
            }, writeBack)
        }

        const captured = languageProperties.readLanguagePlacement(parent, key, operationContext)
        const present = propertyVersions.placementPresent(captured)
        const child = present ? propertyVersions.placementValue(captured) : undefined
        if (propertyVersions.blockedPlacement(captured))
            return complete(writeBack, value, { result: propertyVersions.resolvePlacementTransition(captured,
                operationContext, propertyVersions.placementValue) })
        if (languageValues.isPending(child, operationContext)) {
            beforeWait?.()
            // Selecting a native target can still fail at this managed prefix.
            // Order that publication here. Native access has its own reservation.
            let source = captured.sourceVersion
            if (observeTarget && preserveParent) {
                parent = prepareParent(value, key, atTarget, preserveParent)
                publication.capture(parent)
                source = propertyVersions.getPlacementVersion(parent, key, operationContext)
            }
            const onValue = (propertyValue, promiseVersion, structure) => {
                const result = walk(
                    promiseVersion.ownFailure ? propertyVersions.placementValue(promiseVersion) : propertyValue,
                    index + 1,
                    (next, flagged) => {
                        if (next !== propertyValue && next !== promiseVersion.value) {
                            publicationValue = next
                            // This version is runtime-owned: ordinary mutation
                            // copies imported parents before descent; external
                            // prefixes wait only at runtime scope gates because
                            // initial authority paths are directly ready.
                            const publicationFailure = errorUtils.catchExternalThrow(
                                () => propertyVersions.transferPlacement(flagged ?? { value: next, present: true },
                                    parent, key, operationContext, promiseVersion,
                                    errorUtils.ERROR_KIND.AssignmentValueFailed, !flagged && (operation.controlledArray ? propertyVersions.CACHE_WRITE : true), structure),
                                operationContext, errorUtils.ERROR_KIND.PropertyMutationFailed)
                            if (errorUtils.isPoisonError(publicationFailure)) {
                                publication.published = true
                                const failure = combinePathFailure(publicationFailure)
                                const baseline = flagged ?? { value: propertyValue, present }
                                propertyVersions.publishPlacementFailure(parent, key, promiseVersion,
                                    failure, baseline, operationContext, structure, promiseVersion.position)
                                operationResult = includePathFailure(failure)
                            }
                        }
                    },
                    { parent, key, sourceVersion: promiseVersion, present: promiseVersion.present !== false, structure },
                )
                // Finish identity in the same transition as the resumed path,
                // before its ready placement can reach an earlier observer.
                if (!languageValues.isPending(result, operationContext)) publication.finish()
                return result
            }
            const pending = propertyVersions.installMutationVersion(parent, key, source, operationContext, onValue)
            if (!pathSelectionComplete) writeBack(parent)
            if (languageValues.isPending(pending, operationContext)) publication.suspend()
            return pending
        }

        return walk(
            child,
            index + 1,
            (next, flagged) => {
                if (next === child) {
                    writeBack(value)
                    return
                }
                // A structural transition can already have installed its gate
                // at this placement. Reconstruct parents without replacing that
                // version and losing its presence or recovery state.
                if (propertyVersions.getPlacementVersion(parent, key, operationContext)?.value === next) {
                    writeBack(parent)
                    return
                }
                publicationValue = next
                if (observeTarget) {
                    parent = prepareParent(value, key, atTarget, preserveParent)
                    if (index > 0) publication.capture(parent)
                }
                if (flagged || operation.controlledArray) propertyVersions.transferPlacement(flagged ?? { value: next, present: true },
                    parent, key, operationContext, undefined, errorUtils.ERROR_KIND.AssignmentValueFailed, !flagged && propertyVersions.CACHE_WRITE)
                else propertyVersions.assignProperty(parent, key, next, operationContext)
                writeBack(parent)
            },
            { parent, key, present },
        )

    }

    // Shared across path frames: a failed preflight need not retain that frame's
    // value, placement or reconstruction closures through its diagnostic stack.
    function prepareParent(value, key, atTarget, preserveParent) {
        if (atTarget && preservePoint?.(value, key)) return value
        if (atTarget && !deletesTarget && !preserveOnFailure &&
            isLogicalArray(value, operationContext) && isArrayIndex(key) &&
            (metadata.requireMeta(value, operationContext).arrayRange || operation.scopeDepth < operation.route.path.length)) {
            const growth = Number(key) + 1 - ArrayView.minimumLength(value, operationContext)
            const extended = growth > 0 && ArrayView.tryExtendEnd(value, growth, operationContext)
            if (extended) {
                inheritIdentity(value, extended, operationContext)
                preserveDescendants = true
                refcounts.indexValueIfSourceIndexed(value, extended, operationContext)
                return extended
            }
        }
        if (preserveParent || languageProperties.requiresRepresentationCopyForPropertyMutation(
            value, key, operationContext,
            atTarget && deletesTarget
                ? languageProperties.PROPERTY_MUTATION_MODE.Delete
                : languageProperties.PROPERTY_MUTATION_MODE.Assign)) {
            const parent = shallowCopyPathContainer(value, operationContext)
            preserveDescendants = true
            return parent
        }
        return value
    }
}

export {
    createMutationOutcome,
    transformProperty,
    walkMutationPath,
    shallowCopyPathContainer,
}
