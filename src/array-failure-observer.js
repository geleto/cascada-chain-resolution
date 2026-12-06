import { visitArrayRange } from "./array-region.js"
import { flatMembership, MAX_ARRAY_LENGTH } from "./array-layout.js"
import { isLogicalArray } from "./array-view.js"
import { arrayIndexEvidence, certainPoison, followErrorEvidence, inspectErrorProof, supplyErrorEvidence, wholeArrayEvidence } from "./error-evidence.js"
import { CHAIN_MODE } from "./chain.js"
import { catchExternalThrow, ERROR_KIND, isPoisonError } from "./error.js"
import { continueGraphTransition } from "./internal-step.js"
import { OperationOwner, releaseOnClose } from "./operation-lifecycle.js"
import { MARKER_SELECTION, observePlacement, PendingFailure, resolvePlacementPresence } from "./property-versions.js"
import { isTraversable } from "./language-values.js"
import { markPromiseHandled } from "./thenable-subscription.js"

// Read just the requested output range through a history of unpublished
// Array operations. Each projection emits ranges in its predecessor's
// coordinates. Empty ranges stop here, including after an earlier edit.
function projectArrayEvidence(source, project, wholeOnly = false) {
    const proof = query => proof.range(query, 0, Infinity)
    proof.selection = { source, project, wholeOnly }
    if (source.root) proof.root = source.root
    proof.range = (query, first, end) => {
        const pending = [[proof, first, end]]
        while (query.open && pending.length) {
            const [part, from, limit] = pending.pop()
            if (from >= limit) continue
            const selection = part.selection
            if (!selection) { part.range(query, from, limit); continue }
            if (selection.wholeOnly && (from || limit !== Infinity)) continue
            selection.project(from, limit, (a, b) => {
                if (a < b) pending.push([selection.source, a, b])
            })
        }
    }
    return proof
}

function absoluteIndex(value, defaultIndex) {
    if (value === undefined) return defaultIndex
    if (value === Infinity || Number.isSafeInteger(value) && value >= 0) return value
}

const allMembers = (_first, _end, add) => add(0, Infinity)

// Consecutive removals share one selection measured from the original end.
function beforeLast(source) {
    const count = (source.suffixRemoval?.count ?? 0) + 1
    source = source.suffixRemoval?.source ?? source
    const proof = query => proof.range(query, 0, Infinity)
    proof.suffixRemoval = { source, count }
    if (source.root) proof.root = source.root
    proof.range = (query, first, end) => source.beforeEnd?.(query, first, end, count)
    return proof
}

export function observeArrayCallInput(operation, method, args) {
    const grows = method === "push" || method === "unshift"
    const permutation = method === "sort" || method === "toSorted" || method === "reverse" || method === "toReversed"
    const interval = method === "fill" || method === "copyWithin"
    const fixedBounds = interval && (method === "fill" || absoluteIndex(args[0], 0) !== undefined) &&
        absoluteIndex(args[1], 0) !== undefined && absoluteIndex(args[2], Infinity) !== undefined
    const splice = method === "splice" || method === "toSpliced"
    const keepsPrefix = method === "with" || splice ||
        interval && (fixedBounds || operation.mode === CHAIN_MODE.Complete)
    // Upstream failure blocks the call. On success only retained members
    // and positions can answer a query before the receiver is available.
    const start = args[method === "fill" ? 1 : 0], end = args[2]
    const first = absoluteIndex(start, 0)
    const prefix = keepsPrefix && typeof start === "number" && start > 0 ? Math.trunc(start) : 0
    const suffix = method === "with" && first !== undefined ? first + 1 :
        method === "fill" && typeof end === "number" && end >= 0 ? Math.trunc(end) : Infinity
    const limit = method === "at" ? first + 1 : absoluteIndex(args[1], Infinity)
    const absolute = (method === "at" || method === "slice") && first !== undefined && limit !== undefined
    const removedEnd = splice && first !== undefined ? first + absoluteIndex(args[1], args.length === 1 ? Infinity : 0) : NaN
    operation.receiveEvidence = (inspect, terminal, queue) => {
        if (inspect === certainPoison) supplyErrorEvidence(operation.resultEvidence, inspect, queue)
        else if (terminal && method === "flat" && inspect.flat)
            supplyErrorEvidence(operation.resultEvidence, wholeArrayEvidence(inspect.flat), queue)
        else if (terminal && (method === "join" || method === "toString") && inspect.text)
            supplyErrorEvidence(operation.resultEvidence, inspect.text, queue)
        else if (terminal && absolute && inspect.range) {
            if (method === "slice" && !first && limit === Infinity)
                return supplyErrorEvidence(operation.resultEvidence, inspect, queue)
            const selected = method === "slice" ? projectArrayEvidence(inspect, (from, end, add) =>
                add(first + from, Math.min(first + end, limit))) : arrayIndexEvidence(inspect, first)
            supplyErrorEvidence(operation.resultEvidence, selected, queue)
        } else if (terminal && (grows || method === "pop" || method === "shift") && inspect.range) {
            // Growth keeps every member. A removal keeps the other end.
            // The mutating return has its own length or removed value.
            const target = operation.mutation ? operation.scopeEvidence : operation.resultEvidence
            if (target) {
                const members = method === "pop" ? beforeLast(inspect) :
                    projectArrayEvidence(inspect, grows ? allMembers : (a, b, add) => add(a + 1, b + 1), grows)
                supplyErrorEvidence(target, members, queue)
            }
            if (operation.mutation && method === "shift") {
                const removed = query => inspect.range(query, 0, 1)
                if (inspect.root) removed.root = inspect.root
                supplyErrorEvidence(operation.resultEvidence, removed, queue)
            } else if (operation.mutation && inspect.root) supplyErrorEvidence(operation.resultEvidence, inspect.root, queue)
        } else if (terminal && (permutation || method === "concat" || keepsPrefix) && inspect.range) {
            if (permutation || method === "concat") {
                const retained = permutation ? projectArrayEvidence(inspect, allMembers, true) : inspect
                if (permutation && inspect.flat) retained.flat = inspect.flat
                return supplyErrorEvidence(operation.resultEvidence, retained, queue)
            }
            const proof = projectArrayEvidence(inspect, (first, limit, add) => {
                if (prefix >= suffix) return add(first, limit)
                add(Math.max(suffix, first), limit)
                add(first, Math.min(prefix, limit))
            })
            const scope = operation.mutation && operation.scopeEvidence
            if (scope && scope !== operation.resultEvidence) supplyErrorEvidence(scope, proof, queue)
            if (operation.mutation && splice) {
                const removed = query => { if (removedEnd > first) inspect.range(query, first, removedEnd) }
                if (inspect.root) removed.root = inspect.root
                supplyErrorEvidence(operation.resultEvidence, wholeArrayEvidence(removed), queue)
            } else supplyErrorEvidence(operation.resultEvidence, proof, queue)
        } else if (inspect.root) supplyErrorEvidence(operation.resultEvidence, inspect.root, queue)
    }
}

// An input's root may already be failed while its producer still owes the
// exact cause. Child membership alone cannot establish a failed input.
export class ArrayFailureObserver extends OperationOwner {
    constructor(owner, onFailure) {
        super(owner.operationContext)
        this.onFailure = onFailure
        this.unregister = releaseOnClose(owner, () => this.close())
    }
    found() {
        if (!this.open) return
        const publish = this.onFailure
        this.close()
        publish(this.batch)
        return true
    }
    wait(value) { markPromiseHandled(value, this.operationContext) }
    receiveEvidence(inspect, _terminal, batch) {
        if (!this.open) return
        const previous = this.batch
        this.batch = batch
        try {
            if (inspect === certainPoison) this.found()
            else if (inspect.root) inspectErrorProof(this, inspect.root)
        } finally { this.batch = previous }
    }
    inspectArrayRange(array, first, end, visit = p => this.visitPlacement(p), members = this.members) {
        if (!this.open || first >= end) return
        // Only the selected execution of this conversion owns a reflection
        // failure. An optional proof can inspect successfully or abstain.
        catchExternalThrow(() => visitArrayRange(array, first, end, this, visit, members),
            this.operationContext, ERROR_KIND.ScalarConversionFailed, () => undefined)
    }
    release() {
        this.unregister?.()
        this.onFailure = this.unregister = this.inspectedEvidence = undefined
    }
}

// A present failed value survives any number of flattening steps. At each
// Array level a hole (including its flag) can disappear. A retained record
// keeps its full graph and uses the reader's ordinary deep query.
class FlatFailureObserver extends ArrayFailureObserver {
    members = flatMembership
    constructor(query) {
        super(query, () => query.found())
        this.query = query
    }
    inspectArrayRange(array, first, end) {
        super.inspectArrayRange(array, first, end, p => this.visitPlacement(p), this.members)
    }
    visitPlacement(p) {
        if (!this.open) return
        if (p.transition?.structuralError === MARKER_SELECTION) return this.found()
        const ctx = this.operationContext
        this.wait(resolvePlacementPresence(p, ctx, selected => {
            if (!this.open || selected.present === false) return
            return observePlacement(selected, ctx, value => {
                if (isPoisonError(value)) return this.found()
                if (!isLogicalArray(value, ctx)) {
                    if (isTraversable(value, ctx)) this.query.visitPlacement({ value, present: true })
                    return
                }
                const visited = this.visited ??= new WeakSet()
                if (visited.has(value)) return
                visited.add(value)
                this.inspectArrayRange(value, 0, Infinity)
            }, this, undefined, false)
        }))
    }
    release() {
        super.release()
        this.query = this.visited = undefined
    }
}

export function flatFailureProof(inspect) {
    const proof = query => inspect(new FlatFailureObserver(query))
    proof.flat = proof
    return proof
}

export function concatMembershipEvidence(inspect, bounded, textProof) {
    const proof = query => inspect(query)
    const range = (query, first, end, removed = 0) => {
        if (first >= end) return
        // Every successful Complete concat fits in a native Array.
        if (first >= MAX_ARRAY_LENGTH) return
        if (end >= MAX_ARRAY_LENGTH) end = Infinity
        if (!removed && !first && end === Infinity) inspect(query)
        else bounded(query, first, end, removed)
    }
    proof.range = proof.beforeEnd = range
    proof.flat = flatFailureProof(inspect)
    proof.text = textProof(inspect)
    return proof
}

export function observeInputFailure(value, owner, found) {
    const ctx = owner.operationContext, evidence = ctx.execution._pendingErrorEvidence?.get(value)
    if (!evidence || !owner.open) return
    if (evidence.inspect === certainPoison) { found(); return }
    const observer = new ArrayFailureObserver(owner, found)
    followErrorEvidence(evidence, observer, (inspect, batch) => observer.receiveEvidence(inspect, false, batch))
    if (observer.open)
        markPromiseHandled(continueGraphTransition(value, ctx, () => observer.close(), undefined, observer), ctx)
}

// Geometry and discovery can consume a failed control before its diagnostic.
// Both outcomes use the original producer, including after the control's last use.
export function inputWithKnownFailure(value, owner) {
    const ctx = owner.operationContext
    if (!ctx.execution._pendingErrorEvidence?.has(value)) return value
    let failure, signal
    observeInputFailure(value, owner, () => {
        failure = new PendingFailure(value, ctx)
        signal?.resolve(failure)
    })
    if (failure) return failure
    signal = Promise.withResolvers()
    markPromiseHandled(continueGraphTransition(value, ctx, signal.resolve, undefined, owner), ctx)
    return signal.promise
}
