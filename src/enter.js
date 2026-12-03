import { runOutsideGraphTransition, runReceivingCommand } from "./ownership.js"
import { CHAIN_MODE, chainFromPlacement } from "./chain.js"
import { OpenAppend } from "./array-append.js"
import { ArrayView } from "./array-view.js"
import { MAX_ARRAY_LENGTH } from "./array-layout.js"
import * as externalTree from "./external-mutation-tree.js"
import { captureRoute } from "./path-context.js"
import { createExternalReservationView, ExternalEffect, pendingExternalEffects } from "./external-operation.js"
import * as errors from "./error.js"
import * as steps from "./internal-step.js"
import * as properties from "./language-properties.js"
import * as metadata from "./meta.js"
import * as values from "./language-values.js"
import { shallowCopyPathContainer } from "./mutations.js"
import * as versions from "./property-versions.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { receiveValue } from "./input-preparations.js"
import { IdentityPublication } from "./captured-identity.js"
import { OperationOwner } from "./operation-lifecycle.js"
import { enterMetadata } from "./external-metadata.js"
import { resultEvidence, supplyArrayPrefixEvidence } from "./error-evidence.js"

// Selection consumes no unavailable suffix. The same anchor/rebased reference
// represents missing, poisoned, pending, intrinsic, and native destinations.
function captureReference(chain, route, mutable, operationContext) {
    const staticDepth = route.dynamicDepth - route.origin
    const publication = mutable ? new IdentityPublication(operationContext,
        metadata.metaOf(chain._state, operationContext)?.entryPublication) : undefined
    return capture(chain._state, "value", versions.capturePlacement(chain._state, "value", operationContext), 0)

    function capture(parent, key, placement, depth) {
        let value = versions.placementValue(placement)
        if (metadata.metaOf(value, operationContext)?.type === metadata.TYPE.External) {
            const scope = route.externalScope
            if (scope) {
                publication?.finish(false)
                return {
                    placement: { value: scope[externalTree.TREE_NODE].identity, present: true },
                    depth: scope[externalTree.TREE_NODE].depth - route.origin,
                    node: scope,
                }
            }
        }
        const segment = route.path[depth]
        if (!values.isPending(value, operationContext) && values.isTraversable(value, operationContext) &&
            !(route.externalBoundary && depth >= staticDepth) && depth < route.path.length &&
            (typeof segment === "string" || typeof segment === "number")) {
            const capturedAncestors = publication?.captures.length
            const selected = errors.catchExternalThrow(() => {
                const nextKey = String(segment)
                if (properties.classifyLanguageProperty(value, nextKey, operationContext) !== properties.ORDINARY_PROPERTY) return
                // If this key proves invalid, a contained edit can fail at the
                // Array itself. Keep that reference without consuming its suffix.
                if (ArrayView.mayHaveVirtualIndex(value, nextKey, operationContext) &&
                    Number(nextKey) >= ArrayView.minimumLength(value, operationContext)) return
                let next = properties.readLanguagePlacement(value, nextKey, operationContext)
                if (mutable && (metadata.requiresCopyOnWrite(value, operationContext) ||
                    properties.requiresRepresentationCopyForPropertyMutation(value, nextKey, operationContext,
                        properties.PROPERTY_MUTATION_MODE.AssignOrDelete))) {
                    const copy = shallowCopyPathContainer(value, operationContext)
                    const copied = { ...placement, value: copy }
                    versions.replacePlacement(parent, key, copied, operationContext, false)
                    placement = copied
                    value = copy
                    next = versions.capturePlacement(copy, nextKey, operationContext)
                }
                publication?.capture(value)
                // Keep child gate preparation inside discovery's guard too.
                // A supported read failure leaves this enclosing reference usable.
                return capture(value, nextKey, next, depth + 1)
            }, operationContext, errors.ERROR_KIND.LookupReflectionFailed, () => undefined)
            if (selected) return selected
            // Failed optional discovery selects this enclosing placement. Its
            // value belongs to the private prefix, not the public ancestor future.
            if (publication) publication.captures.length = capturedAncestors
        }
        const gate = mutable ? versions.installPlacementGate(parent, key, operationContext, placement) : undefined
        if (gate) {
            gate.publication = publication
            publication.suspend()
        }
        return { key, placement, depth, gate, node: route.nodes[depth] }
    }
}

function enter(chain, path, operationContext, mutable, onEntered, firstDynamicSegment = path.length, delivery) {
    chain._assertOperationContext(operationContext)
    if (mutable && chain._readOnly) throw new Error("Cannot mutate through a read-only Chain")
    if (mutable && chain._appendOnly && path.length) throw new Error("Cannot mutate a descendant of a push-only reference")
    let append = mutable && (typeof mutable === "object" ? { ...mutable } : chain._appendOnly)
    let enclosing = append && chain._openAppend
    const remaining = append && enclosing?.remainingCount()
    if (append && remaining !== undefined && (append.maximumCount === undefined || append.maximumCount > remaining))
        append = { ...append, maximumCount: remaining }
    let route = captureRoute(chain, path, firstDynamicSegment)
    let { key, placement, depth, node, gate } = captureReference(chain, route, mutable, operationContext)
    let effect = node ? new ExternalEffect(node, mutable, chain._externalReservationView, operationContext) : undefined
    let metadataEntry = node ? enterMetadata(node, chain._externalMetadataView, mutable) : undefined
    let entered = chainFromPlacement(placement, operationContext, chain._mode)
    entered._readOnly = !mutable
    entered._appendOnly = append
    entered._rootKey = depth ? key ?? route.path[depth - 1] : chain._rootKey
    entered._rootPath = route.path.slice(depth)
    entered._externalMutationTree = node
    // A negative boundary preserves a computed ancestor before this anchor.
    entered._firstDynamicSegment = route.dynamicDepth - route.origin - depth
    entered._externalReservationView = node ? createExternalReservationView(node) : chain._externalReservationView
    entered._externalMetadataView = metadataEntry?.view ?? chain._externalMetadataView
    chain = route = path = undefined
    let leasedValue, appendPublication, releasePrefix
    return versions.resolvePlacementTransition(placement, operationContext, captured => {
        // The private root holder has one placement, whose publication
        // authority is already captured by the entry's gate.
        if (gate) {
            const holderMeta = metadata.requireMeta(entered._state, operationContext)
            holderMeta.entryGate = gate
            holderMeta.entryPublication = gate.publication
            if (append && append.mayPoisonScope === false && !node && !entered._rootPath.length && !captured.ownFailure) {
                function promote(selected) {
                    const value = selected.value
                    if (selected.present === false || selected.ownFailure ||
                        metadata.metaOf(value, operationContext)?.type !== metadata.TYPE.Array) return
                    const open = errors.catchExternalThrow(() => {
                        let limit = append.maximumCount
                        // An earlier private gate can reveal spent slots
                        // after the child inherited its issuance-time bound.
                        const available = enclosing?.remainingCount(value)
                        if (available !== undefined) limit = Math.min(limit ?? available, available)
                        if (entered._mode === CHAIN_MODE.Complete && (append.mayEmitMissingOutput ||
                            !(limit <= MAX_ARRAY_LENGTH - ArrayView.maximumLength(value, operationContext)))) {
                            releasePrefix = supplyArrayPrefixEvidence(resultEvidence(gate.version.transition), value)
                            return
                        }
                        return new OpenAppend(value, limit, operationContext)
                    }, operationContext, errors.ERROR_KIND.LookupReflectionFailed, () => undefined)
                    if (open) {
                        appendPublication = new IdentityPublication(operationContext, gate.publication)
                        publishGate({ value: open.output, present: true })
                        holderMeta.entryGate = undefined
                        holderMeta.entryPublication = appendPublication
                    }
                    return open
                }
                entered._openAppend = selectAppend(captured, operationContext, promote)
            }
        }
        if (!mutable && !values.isPending(captured.value, operationContext) &&
            metadata.incrementReadLease(captured.value, operationContext)) leasedValue = captured.value
        captured = undefined
        return steps.continueGraphTransition(effect?.readiness, operationContext, () => {
            let result
            try { result = runOutsideGraphTransition(operationContext, () => onEntered(entered)) }
            finally { onEntered = undefined }
            if (operationContext.execution.fatalError) throw operationContext.execution.fatalError
            const receive = result => runReceivingCommand(operationContext, () =>
                receiveValue(result, operationContext, { kind: errors.ERROR_KIND.OperationInputFailed }, complete))
            return steps.continueOperation(result, operationContext, receive, reason => {
                if (!errors.isPoisonError(reason)) throw reason
                return receive(reason)
            })
        })

        function complete(result) {
            delivery?.capture(result)
            entered._closed = true
            if (leasedValue !== undefined) metadata.decrementReadLease(leasedValue, operationContext)
            leasedValue = undefined
            const final = (gate || entered._openAppend) && versions.capturePlacement(entered._state, "value", operationContext)
            // A closed issuer can still own an earlier child's unselected
            // placement. Keep its allowance available until that selection.
            const publication = gate && entered._openAppend ?
                versions.resolvePlacementTransition(final, operationContext, publish) : publish(final)
            function publish(selected) {
                entered._openAppend?.seal(selected)
                entered._openAppend = undefined
                appendPublication?.finish()
                const published = gate && publishGate(selected)
                releasePrefix?.()
                return published
            }
            const external = node ? pendingExternalEffects(entered._externalReservationView) : undefined
            metadataEntry?.close()
            metadataEntry = node = undefined
            entered._externalMutationTree = entered._externalReservationView = entered._externalMetadataView = entered._rootPath = undefined
            markPromiseHandled(steps.collectInputs([publication, external], operationContext, () => {
                // Stop mirroring before deleting the spent private placement.
                const meta = metadata.requireMeta(entered._state, operationContext)
                meta.entryGate = meta.entryPublication = undefined
                versions.releaseHolder(entered._state, operationContext)
                effect?.complete()
                gate = entered = effect = undefined
            }), operationContext)
            return result
        }
    })

    function publishGate(selected) {
        const current = gate, parent = enclosing
        gate = enclosing = undefined
        // Only the live private version can advance the enclosing prefix.
        // Later commands already follow the publication they captured.
        const latest = parent && versions.getOwnPlacementVersion(current.owner, current.key, operationContext) === current.version
        const publication = versions.completePlacementGate(current, selected, operationContext)
        if (latest) parent.update(versions.capturePlacementFromVersion(current.version))
        return publication
    }
}

// Private commands can issue before receiver classification. Forward their
// latest placement when the captured receiver admits an append region.
function selectAppend(placement, ctx, promote) {
    if (!values.isPending(placement.value, ctx)) return promote(placement)
    const selection = new OperationOwner(ctx)
    let current, latest
    const pending = versions.resolveVisiblePlacement(placement, ctx, selected => {
        current = promote(selected)
        promote = undefined
        if (current && latest) current.update(latest)
        latest = undefined
        selection.close()
    }, selection)
    markPromiseHandled(pending, ctx)
    return {
        get maximum() { return current?.maximum },
        remainingCount(source) { return current?.remainingCount(source) },
        update(placement) {
            if (current) current.update(placement)
            else if (selection.open) latest = placement
        },
        seal(placement) {
            selection.close()
            current?.seal(placement)
            current = latest = promote = undefined
        },
    }
}

export { enter }
