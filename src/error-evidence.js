import { releaseOnClose } from "./operation-lifecycle.js"

// A pending result or publication can prove a Boolean Error query before it
// can supply a value or a cause. Only a Boolean observer runs the inspection.
// A handoff forwards the inspection without reading through the publication.
export const certainPoison = query => query.found()

export function inspectErrorProof(owner, inspect) {
    if (owner.inspectedEvidence?.has(inspect)) return
    ;(owner.inspectedEvidence ??= new WeakSet()).add(inspect)
    inspect(owner)
}

// Either fact can arrive first. An optional conversion cannot poison a scalar
// result until the consumer establishes that it needs the converted value.
export function requiredFailureEvidence(evidence) {
    let required = false, failed = false
    return {
        require() {
            required = true
            if (failed) supplyErrorEvidence(evidence, certainPoison)
        },
        fail(batch) {
            failed = true
            if (required) supplyErrorEvidence(evidence, certainPoison, batch)
        },
    }
}

export function resultEvidence(delivery) {
    return delivery.errorEvidence ??= {}
}

// Some retained members prove a deep Error without identifying a position.
function wholeRange(query, first, end) {
    if (first === 0 && end === Infinity) this(query)
}
export function wholeArrayEvidence(inspect) {
    if (inspect.range === wholeRange) return inspect
    const proof = query => inspect(query)
    proof.range = wholeRange
    if (inspect.root) proof.root = inspect.root
    if (inspect.flat) proof.flat = inspect.flat
    return proof
}

// Both at(i) and a final indexed path select the same member. A nested
// Error there proves a deep query, while only root failure propagates farther.
export function arrayIndexEvidence(source, index) {
    const point = query => source.range(query, index, index + 1)
    if (source.root) point.root = source.root
    return point
}

// A child permutation preserves membership in the enclosing value, but its
// positions are relative to the child. Only a scope-owned failure also
// invalidates a read of any other path through the enclosing publication.
export function enclosingErrorEvidence(source, owner, ownsFailure) {
    const enclosing = {}
    followErrorEvidence(source, owner, (inspect, queue) => {
        if (ownsFailure && inspect === certainPoison)
            return supplyErrorEvidence(enclosing, certainPoison, queue)
        const members = query => {
            inspect(query)
            if (query.open && !ownsFailure && inspect.root !== inspect) inspect.root?.(query)
        }
        if (ownsFailure && inspect.root) members.root = inspect.root
        supplyErrorEvidence(enclosing, members, queue)
    })
    return enclosing
}

export function supplySuccessorEvidence(work, inspect, requestRoot) {
    return supplyCapturedEvidence(work.mutation ? work.scopeEvidence : work.resultEvidence, inspect, requestRoot)
}

export function supplyCapturedEvidence(evidence, inspect, requestRoot) {
    const proof = query => inspect?.(query)
    if (inspect.range === wholeRange) proof.range = wholeRange
    else if (inspect.range) proof.range = (query, first, end) => inspect?.range(query, first, end)
    if (inspect.beforeEnd) proof.beforeEnd = (query, first, end, count) => inspect?.beforeEnd(query, first, end, count)
    if (inspect.flat) proof.flat = query => inspect?.flat(query)
    if (inspect.text) {
        const text = query => inspect?.text(query)
        text.root = text
        proof.text = text
    }
    if (requestRoot) {
        // A narrowed path can still fail at this root. Its root-only proof
        // survives further handoffs without exposing an unrelated member.
        const root = () => requestRoot?.()
        root.root = root
        proof.root = root
    }
    supplyErrorEvidence(evidence, proof)
    return () => { inspect = requestRoot = undefined }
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
        const proof = terminal || inspect === certainPoison ? inspect : inspect.root
        if (proof) supplyErrorEvidence(resultEvidence(delivery), proof, queue)
    }
}

export function supplyErrorEvidence(evidence, inspect, queue) {
    // An earlier listener can establish certainty before queued listeners see
    // the older membership proof. The captured result keeps its final status.
    if (evidence.inspect === certainPoison || evidence.inspect === inspect) return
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
    if (!evidence || !owner.open) return
    const inspect = evidence.inspect
    if (inspect !== certainPoison) {
        // Inspecting the current proof may synchronously publish certainty.
        const listeners = evidence.listeners ??= new Set()
        listeners.add(receive)
        releaseOnClose(owner, () => listeners.delete(receive))
    }
    if (inspect) receive(inspect)
}

// The exact outward Promise belongs to this execution. Native Promise
// composition creates a new value and carries its ordinary settlement only.
export function publishResultEvidence(result, evidence, ctx) {
    const pending = ctx.execution._pendingErrorEvidence ??= new WeakMap()
    pending.set(result, evidence)
    return () => { pending.delete(result); evidence.inspect = evidence.listeners = undefined }
}
