import { releaseOnClose } from "./operation-lifecycle.js"

// A pending result or publication can prove a Boolean Error query before it
// can supply a value or a cause. Only a Boolean observer runs the inspection.
// A handoff forwards the inspection without reading through the publication.
export const certainPoison = query => query.found()

export function resultEvidence(delivery) {
    return delivery.errorEvidence ??= {}
}

export function supplySuccessorEvidence(work, inspect) {
    supplyErrorEvidence(work.mutation ? work.scopeEvidence : work.resultEvidence, query => inspect?.(query))
    return () => { inspect = undefined }
}

// A push-only gate preserves the old prefix on every successful path. Readers
// of a later intrinsic may restrict the proof to positions they also preserve.
export function supplyArrayPrefixEvidence(evidence, array) {
    const inspect = query => inspect.range(query, 0, Infinity)
    inspect.range = (query, first, end) => { if (array) query.inspectArrayRange(array, first, end) }
    supplyErrorEvidence(evidence, inspect)
    return () => { array = undefined }
}

// A selected value contributes its own evidence. An intermediate placement
// can prove the result failed only when that placement itself is poisoned.
export function forwardResultEvidence(operation, delivery) {
    operation.receiveEvidence = (inspect, terminal, queue) => {
        if (terminal || inspect === certainPoison) supplyErrorEvidence(resultEvidence(delivery), inspect, queue)
    }
}

export function supplyErrorEvidence(evidence, inspect, queue) {
    if (evidence.inspect === inspect) return
    evidence.inspect = inspect
    if (!evidence.listeners?.size) return
    const pending = queue ?? []
    for (const receive of evidence.listeners) pending.push([receive, inspect])
    if (!queue) for (let i = 0; i < pending.length; i++) {
        const [receive, read] = pending[i]
        pending[i] = undefined
        receive(read, pending)
    }
}

export function followErrorEvidence(evidence, owner, receive) {
    if (!evidence) return
    if (evidence.inspect) receive(evidence.inspect)
    if (!owner.open || evidence.inspect === certainPoison) return
    const listeners = evidence.listeners ??= new Set()
    listeners.add(receive)
    releaseOnClose(owner, () => listeners.delete(receive))
}

// The exact outward Promise belongs to this execution. Native Promise
// composition creates a new value and carries its ordinary settlement only.
export function publishResultEvidence(result, evidence, ctx) {
    const pending = ctx.execution._pendingErrorEvidence ??= new WeakMap()
    pending.set(result, evidence)
    return () => { pending.delete(result); evidence.inspect = evidence.listeners = undefined }
}
