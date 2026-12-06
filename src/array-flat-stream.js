import { captureIdentity } from "./captured-identity.js"
import { flatFailureProof, inputWithKnownFailure } from "./array-failure-observer.js"
import { ArrayRegion } from "./array-region.js"
import { activeAncestors, pushAncestor, findAncestor } from "./array-ancestry.js"
import { finiteFlatLayout } from "./array-flat.js"
import { capacityError, captureLayout, MAX_ARRAY_LENGTH, mapLayout, missingOutputMarker, restrict, span } from "./array-layout.js"
import { appendContribution, capacitySequence, captureSequence, fixed, inRange, pendingSequence, publishFixedCopy, publishLayout, publishSequence, splitSequence, takeSequence } from "./array-sequence.js"
import { layoutOperands, SelectedOperands } from "./array-sequence-layout.js"
import { ArrayView, isLogicalArray } from "./array-view.js"
import { sliceOutput } from "./array-remap.js"
import { CHAIN_MODE } from "./chain.js"
import { combineErrors, ERROR_KIND, isPoisonError, intrinsicValidationError } from "./error.js"
import { certainPoison, supplyErrorEvidence, supplySuccessorEvidence, wholeArrayEvidence } from "./error-evidence.js"
import { numericControl, PendingNumericError } from "./language-conversion.js"
import { collectInputs, continueGraphTransition, decideInputs } from "./internal-step.js"
import { isPending } from "./language-values.js"
import { decrementReadLease, incrementReadLease, isObjectLike } from "./meta.js"
import { OperationOwner, releaseOnClose } from "./operation-lifecycle.js"
import { createLeaseLedger } from "./ownership.js"
import { isKnownFailure, PendingFailure, placementValue, resolvePlacementTransition, resolveVisiblePlacement, STRUCTURAL_ERROR } from "./property-versions.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { numericInput, runArrayStep } from "./array-methods.js"

const empty = fixed(span(0))

function observeFlatResult(sequence, work) {
    return supplySuccessorEvidence(work, wholeArrayEvidence(query => ArrayRegion.inspectEvidence(sequence, undefined, query)))
}

// A newly revealed edge can immediately re-enter an earlier branch. Expire
// all affected depth/ancestry facts before that descent, even when several
// different roots could have triggered the first change.
function invalidate(first) {
    const pending = [first]
    while (pending.length) {
        const change = pending.pop()
        if (change.done) continue
        change.done = true
        for (const parent of change.parents ?? []) pending.push(parent)
        change.parents = undefined
        change.unlink?.()
        change.signal?.resolve()
        change.signal = undefined
    }
}

function flatStream(args, work) {
    const ctx = work.operationContext, producer = new OperationOwner(ctx)
    const sequential = work.mode === CHAIN_MODE.Sequential
    const append = (left, right) => appendContribution(left, right, sequential, ctx)
    const sources = new WeakMap(), receipts = new WeakMap(), domains = new WeakMap()
    const sharedPrefixes = new Map()
    let nextSource = 0
    const complete = work.mode === CHAIN_MODE.Complete
    const leases = createLeaseLedger(ctx)
    // A not-yet-classified input can deliver an earlier physical Array as a
    // back-edge. Preserve those sources through the last such discovery. The
    // initial use covers synchronous expansion and publication of its operands.
    let discoveries = 1
    const finishDiscovery = () => { if (!--discoveries) leases.release() }
    let terminals = complete ? [] : undefined
    // Complete has to release successful input even while another branch is
    // collecting Errors. Hand deferred captures to their remaining discovery
    // work before dropping the whole-result lease.
    let deferred, stopEvidence
    const marker = error => {
        if (error instanceof PendingNumericError) error.retainDiagnostic()
        if (terminals) {
            stopEvidence?.()
            stopEvidence = undefined
            for (const p of terminals) p.value = p.sourceVersion = p.transition = p.ownFailure = undefined
            terminals = undefined
            const held = deferred
            deferred = undefined
            for (const open of held ?? []) open()
            leases.release()
            supplyErrorEvidence(work.resultEvidence, certainPoison)
            work.preparationFailed()
        }
        return { ...fixed(span(1, missingOutputMarker(error, ctx))), widthFailure: error }
    }
    const inspect = action => runArrayStep(producer, action)
    let depth, consulted = false
    function readDepth() {
        if (!consulted) {
            consulted = true
            depth = numericInput(work.takeArgument(0, args), producer, undefined, numericControl)
            args = undefined
            markPromiseHandled(continueGraphTransition(depth, ctx, d => { depth = d === undefined ? 1 : d }), ctx)
        }
        return depth
    }

    function repeat(part, n) {
        let output = empty
        while (n) {
            if (n % 2) output = append(output, part)
            n = Math.floor(n / 2)
            if (n) part = append(part, part)
        }
        return output
    }
    function map(node, select, memo = new Map()) {
        if (!node.length) return empty
        if (memo.has(node)) return memo.get(node)
        const output = node.left ? append(map(node.left, select, memo), map(node.right, select, memo)) :
            node.placement ? repeat(select(node.placement), node.length) : empty
        memo.set(node, output)
        return output
    }
    // Complete output can be discarded while other occurrences still require
    // discovery. Clear only private terminal placements that can retain data.
    function outputPlacement(p) {
        if (!complete || !p) return p
        if (!terminals) return
        if (!p.sourceVersion && !p.ownFailure && !isObjectLike(p.value))
            return p
        const copy = { ...p }
        terminals.push(copy)
        return copy
    }
    // The same captured expansion serves every depth that reaches all its
    // current leaves. A pending classification can change that threshold.
    function requireDepth(frame, height, change) {
        if (frame?.height === undefined) return
        frame.height = Math.max(frame.height, height)
        if (change) (frame.changes ??= new Set()).add(change)
    }
    // Reprojection consumes the captured delivery, including a synchronous
    // one, without subscribing to a settled native Promise again.
    function receive(key, read) {
        let receipt = receipts.get(key)
        if (!receipt) {
            receipts.set(key, receipt = {})
            captureReceipt(receipt, read)
        }
        return receipt
    }
    function captureReceipt(receipt, read) {
        receipt.value = read(value => {
            receipt.value = value
            invalidate(receipt)
            return value
        })
        return receipt
    }
    function firstChange(changes) {
        if (!changes) return
        if (changes.size === 1) return changes.values().next().value
        for (const change of changes) if (change.done) return change
        const change = {}
        for (const input of changes) (input.parents ??= new Set()).add(change)
        let unregister
        change.unlink = () => {
            unregister?.()
            for (const input of changes) input.parents?.delete(change)
            changes = change.unlink = unregister = undefined
        }
        unregister = releaseOnClose(producer, change.unlink)
        return change
    }
    function pendingDiscovery(input, project, { minimum = 0, maximum, openForRead, graphMember } = {}) {
        if (!isPending(input, ctx)) return project(input)
        if (!complete) discoveries++
        const onSelection = select => complete ? select : value => {
            try { return select(value) } finally { finishDiscovery() }
        }
        return pendingSequence(input, onSelection(project), ctx, minimum, maximum,
            (openForRead || graphMember) && { openForRead: openForRead && onSelection(openForRead), graphMember })
    }
    // Without any remaining depth, each present slot contributes one placement.
    // Learning that fact can release a later occurrence before presence settles.
    function pendingContribution(input, project, maximum, budget, spent, operands) {
        if (!isPending(input, ctx)) return project(input)
        const limit = budget ?? readDepth()
        const exhausted = depth => typeof depth === "number" && depth <= spent
        // At the depth boundary only geometry remains. A live reader owns the
        // possible placements until selection hands it the chosen operands.
        const bounded = () => pendingSequence(input, project, ctx, 0, maximum, {
            canFailWidth: false,
            operands: !complete && operands ? new SelectedOperands(operands) : undefined,
        })
        if (!isPending(limit, ctx)) return exhausted(limit) ? bounded() : pendingDiscovery(input, project)
        const choice = decideInputs([input, limit], ctx, ([value, depth]) => {
            if (!isPending(value, ctx)) return project(value)
            if (exhausted(depth)) return bounded()
        }, producer)
        return pendingDiscovery(choice, part => part)
    }
    function discoverPlacement(p, consume) {
        const root = placementValue(p)
        const read = () => resolveVisiblePlacement(p, ctx, ready => consume(placementValue(ready), ready))
        if (!ctx.execution._pendingErrorEvidence?.has(root)) return read()
        return continueGraphTransition(inputWithKnownFailure(root, producer), ctx,
            value => isKnownFailure(value) ? consume(value, p) : read(), undefined, producer)
    }
    function select(p, budget, spent, ancestry) {
        if (isPoisonError(p)) return marker(p)
        if (p.discovery) {
            const receipt = p.discovery
            if (!receipt.done) requireDepth(ancestry, 1, receipt)
            return pendingSequence(receipt.value, item => !item ? empty : item.child ?
                expandRecord(item.child, Infinity, spent + 1, ancestry) :
                item.failure ? marker(item.failure) : fixed(span(1, item.terminal)), ctx)
        }

        let resolved = p
        if (resolved.transition) {
            const presence = receive(resolved.transition, done => resolvePlacementTransition(resolved, ctx, done))
            resolved = presence.value
            if (!presence.done) {
                requireDepth(ancestry, typeof budget === "number" && budget > spent ? 1 : Infinity, presence)
                return pendingContribution(resolved, item => select(item, budget, spent, ancestry), 1, budget, spent,
                    layoutOperands(span(1, p)))
            }
        }
        if (resolved.present === false) return empty
        const leaf = () => fixed(span(1, outputPlacement(resolved)))
        // Every depth selects this same permanent missing occurrence. Only
        // ordered streams can flag later positions because of failed discovery.
        if (work.mode === CHAIN_MODE.Unordered && resolved.role === STRUCTURAL_ERROR && !resolved.ownFailure) return leaf()
        if (typeof budget === "number" && budget <= spent) {
            requireDepth(ancestry, Infinity)
            return leaf()
        }
        const prior = receipts.get(resolved)
        let root = prior ? prior.value : placementValue(resolved)
        const scalar = value => !isKnownFailure(value) && !isLogicalArray(value, ctx)
        if (!isPending(root, ctx) && scalar(root)) return leaf()
        const d = budget ?? readDepth()
        requireDepth(ancestry, typeof budget === "number" ? 1 : Infinity)
        const descend = (value, limit) => {
            if (scalar(value)) return leaf()
            if (isKnownFailure(limit)) return marker(limit)
            if ((limit ?? 1) <= spent) return leaf()
            if (isKnownFailure(value)) return marker(value)
            root = resolved = undefined
            return expand(value, limit ?? 1, spent + 1, ancestry)
        }
        if (typeof d === "number" && d <= spent) return leaf()
        const waitForMember = (input, project) => {
            if (!isPending(input, ctx)) return project(input)
            const p = resolved
            return pendingDiscovery(input, project, { graphMember: flatFailureProof(query => query.visitPlacement(p)) })
        }
        if (!isPending(root, ctx)) return waitForMember(d, limit => descend(root, limit))
        const receipt = prior ?? receive(resolved, done => discoverPlacement(resolved, done))
        if (!receipt.done) requireDepth(ancestry, 1, receipt)
        if (!isPending(d, ctx)) return waitForMember(receipt.value, value => descend(value, d))
        // Depth zero retains the payload immediately. A classified healthy
        // scalar also settles this occurrence at every depth.
        const choice = decideInputs([d, receipt.value], ctx, ([limit, value], _settled, remaining) => {
            if (typeof limit === "number" && limit <= spent || !isPending(value, ctx) && scalar(value)) return leaf()
            if (!remaining) return descend(value, limit)
        }, producer)
        return waitForMember(choice, part => part)
    }
    function sourceRecord(array) {
        let record = sources.get(array)
        if (!record) {
            const identity = captureIdentity(array, ctx)
            const index = nextSource++
            let domain = domains.get(identity.domain)
            if (domain === undefined) domains.set(identity.domain, domain = index)
            else markSharedDomain(domain)
            record = { identity, index, domain, source: array }
            sources.set(array, record)
        }
        return record
    }
    function expand(array, budget, spent, ancestry) {
        const record = sourceRecord(array)
        // Finite depth counts physical expansions. Logical identity is a
        // dependency only for the unlimited-depth cycle marker.
        if (budget !== Infinity && budget > spent && activeAncestors(ancestry?.path, record.index)) {
            requireDepth(ancestry, Infinity)
            return finiteCycle(array, budget, spent)
        }
        return expandRecord(record, budget, spent, ancestry)
    }
    function expandRecord(record, budget, spent, ancestry) {
        const ancestor = budget === Infinity && findAncestor(activeAncestors(ancestry?.path, record.domain), record.identity, producer)
        const pending = isPending(ancestor, ctx)
        if (pending) requireDepth(ancestry, Infinity)
        // Even after Complete discards its output, an undecided back-edge
        // may still need the old source. All occurrences share its one read.
        if (pending && !record.input) {
            if (!record.unreadWaiters) incrementReadLease(record.source, ctx)
            record.unreadWaiters = (record.unreadWaiters ?? 0) + 1
        }
        return pendingDiscovery(ancestor, cycle => {
            try {
                if (cycle) {
                    requireDepth(ancestry, Infinity)
                    return marker(intrinsicValidationError(producer, ERROR_KIND.InvalidArrayOperation,
                        "Cannot flat an Array cycle to unlimited depth"))
                }
                readRecord(record, budget)
                return isPoisonError(record.input) ? marker(record.input) : project(record, budget, spent, ancestry)
            } finally {
                if (pending && record.unreadWaiters && --record.unreadWaiters === 0)
                    decrementReadLease(record.source, ctx)
                record = undefined
            }
        })
    }
    function readRecord(record, budget) {
        if (!record.input) {
            leases.acquire(record.source)
            record.input = captureFlatInput(record.source, ctx, inspect)
            if (complete && budget === Infinity && !isPoisonError(record.input))
                record.input = unlimitedInput(record.input)
            if (record.unreadWaiters) {
                record.unreadWaiters = 0
                decrementReadLease(record.source, ctx)
            }
            record.source = undefined
        }
        return record.input
    }
    function markSharedDomain(domain) {
        // A leading bit encodes the prefix length. A complete domain can
        // also be a prefix of another, so preserve existing true markers.
        let bit = 1
        for (; bit <= domain; bit *= 2) {
            const prefix = bit + domain % bit
            if (!sharedPrefixes.has(prefix)) sharedPrefixes.set(prefix, false)
        }
        sharedPrefixes.set(bit + domain, true)
    }
    // Distinct physical Arrays in one lineage can have different fallible
    // reads. Cutting a logical back-edge must precede any cached descendant.
    function sameAncestry(left, right) {
        return !sharedPrefixes.size || comparePaths(left, right)
    }
    // Visit only divergent active paths that can lead to a shared domain.
    function comparePaths(left, right, key = 0, bit = 1) {
        if (left === right) return true
        const shared = sharedPrefixes.get(bit + key)
        if (shared === undefined) return true
        if (shared && left?.top !== right?.top) return false
        return comparePaths(left?.[0], right?.[0], key, bit * 2) &&
            comparePaths(left?.[1], right?.[1], key + bit, bit * 2)
    }
    function project(record, budget, spent, ancestry) {
        const key = typeof budget === "number" && budget !== Infinity ?
            budget > Number.MAX_SAFE_INTEGER ? spent : Math.max(0, budget - spent) : budget
        const exact = record.byDepth?.get(key)
        if (exact) {
            requireDepth(ancestry, Infinity)
            return exact
        }
        const deep = record.expansion
        if (deep && budget - spent >= deep.height && !deep.change?.done &&
            (budget !== Infinity || sameAncestry(deep.path, ancestry?.path))) {
            requireDepth(ancestry, deep.height + 1, deep.change)
            if (!deep.change || budget !== Infinity && key === deep.key) return deep.output
            if (budget !== Infinity && complete && !terminals) return build(record, budget, spent, ancestry, key)
            // The established slots and bounds agree. Resolve new discovery
            // at this occurrence's own depth and ancestry. An observation of
            // its current interior can open just this projection sooner.
            let opened
            const resume = action => {
                if (opened) return opened
                deferred?.delete(open)
                try { return opened = action(record, budget, spent, ancestry, key) }
                finally { record = ancestry = undefined }
            }
            const open = () => resume(build)
            if (complete && budget !== Infinity) (deferred ??= new Set()).add(open)
            const changed = deep.change.value ?? (deep.change.signal ??= Promise.withResolvers()).promise
            const part = pendingDiscovery(changed, () => resume(project), {
                minimum: deep.minimum, maximum: deep.maximum, openForRead: deep.minimum ? open : undefined,
            })
            part.head = deep.output.head
            part.tail = deep.output.tail
            if (isKnownFailure(deep.output.widthFailure)) part.widthFailure = deep.output.widthFailure
            return part
        }
        return build(record, budget, spent, ancestry, key)
    }
    function build(record, budget, spent, ancestry, key) {
        const next = { path: pushAncestor(ancestry?.path, budget === Infinity ? record.domain : record.index, record.identity), height: 0 }
        const output = flattenInput(record.input, p => select(p, budget, spent, next), budget, spent, next)
        const height = next.changes || output.node ? next.height : Infinity
        const change = Number.isFinite(height) ? firstChange(next.changes) : undefined
        next.height = next.changes = undefined
        requireDepth(ancestry, height + 1, change)
        if (Number.isFinite(height)) record.expansion = { key, output, height, change, path: budget === Infinity ? ancestry?.path : undefined,
            minimum: output.minimum, maximum: output.maximum }
        if (budget !== Infinity && (!Number.isFinite(height) || complete && !terminals)) (record.byDepth ??= new Map()).set(key, output)
        return output
    }
    // Capture only the input facts an unlimited-depth replay will consume.
    // Already classified Array edges refer to their capture, and successful
    // terminal payloads have the same lifetime as the operation's output.
    function unlimitedInput(input) {
        function slot(p) {
            if (!p || isPoisonError(p)) return p
            if (!p.transition && p.present === false) return
            if (!p.transition && !p.sourceVersion && !p.ownFailure && !isObjectLike(p.value)) return p
            const receipt = captureReceipt({}, done => resolvePlacementTransition(p, ctx, selected =>
                selected.present === false ? done() : discoverPlacement(selected, (value, ready) => {
                    return done(isKnownFailure(value) ? { failure: value } : isLogicalArray(value, ctx) ?
                        { child: sourceRecord(value) } : { terminal: outputPlacement(ready) })
                })))
            return { discovery: receipt }
        }
        const transform = layout => mapLayout(layout, part => {
            if (!part.left) return span(part.length, slot(part.placement))
        })
        if (input.node) return fixed(transform(input.node))
        return { head: transform(input.head), ready: continueGraphTransition(input.ready, ctx, transform) }
    }
    function finiteCycle(array, budget, spent) {
        const capture = finiteFlatLayout(array, budget, spent, producer, array => {
            const input = readRecord(sourceRecord(array), budget)
            if (complete || input.node || isPoisonError(input)) return input.ready ?? input
            return { ready: input.ready, partialOrder: (slot, suspend) =>
                flattenInput(input, p => fixed(span(1, slot(p))), budget, spent, undefined,
                    (signal, select) => fixed(suspend(signal, value => select(value).node))).node }
        }, outputPlacement)
        function publish(layout, markers) {
            if (!markers.size) return fixed(layout)
            if (complete) return marker(combineErrors([...markers].map(p => p.value), ctx))
            return map(layout, p => markers.has(p) ? marker(p.value) : fixed(span(1, p)))
        }
        function rest(offset) {
            const part = !complete && capture.prefix?.(offset)
            const count = offset + (part ? part.layout.length : 0)
            const tail = part?.wait ? pendingDiscovery(part.wait, () => rest(count)) :
                pendingDiscovery(capture.ready, ({ layout, markers }) =>
                    publish(restrict(layout, count, layout.length), markers))
            return part ? append(publish(part.layout, part.markers), tail) : tail
        }
        return rest(0)
    }
    function flattenInput(input, child, budget, spent, frame, suspend) {
        const mapped = new WeakMap()
        const defer = suspend ?? ((input, project, maximum, operands) => pendingContribution(input, project, maximum, budget, spent, operands))
        try {
            if (input.node) return map(input.node, child)
            if (budget === undefined) readDepth()
            return projectInput(input)
        } finally { input = undefined }

        // Map each distinct contribution once in this ancestry and depth.
        // Pending siblings never prevent capture of a determined contribution.
        function projectInput(root) {
            const todo = [{ part: root }]
            while (todo.length) {
                const step = todo.at(-1), { part } = step
                if (mapped.has(part)) { todo.pop(); continue }
                if (step.inputs) {
                    const [first, second] = step.inputs
                    const left = mapped.get(first)
                    mapped.set(part, second ? append(left, mapped.get(second)) : step.tail ? append(left, step.tail) : left)
                    continue
                }
                const node = part.node ?? part.layoutSource?.node
                if (node) mapped.set(part, map(node, child))
                else if (part.capacityInput) {
                    step.inputs = [takeSequence(part.capacityInput, MAX_ARRAY_LENGTH, false, ctx)]
                    const lost = Math.max(0, part.maximum - MAX_ARRAY_LENGTH)
                    step.tail = defer(inRange(part, MAX_ARRAY_LENGTH), over => over ?
                        defer(part.ready, node => map(restrict(node, MAX_ARRAY_LENGTH, node.length), child), lost, part.operands) :
                        empty, lost, part.operands)
                } else {
                    const selected = part.current
                    step.inputs = selected ? [selected] : part.widths && splitSequence(part, ctx)
                    if (!step.inputs) mapped.set(part, pendingInput(part))
                }
                if (step.inputs) for (let i = step.inputs.length - 1; i >= 0; i--) todo.push({ part: step.inputs[i] })
            }
            return mapped.get(root)
        }
        function pendingInput(part) {
            if (part.split && !part.minimum) {
                // A growing run has no occupied side to split at issuance.
                // Its first admitted position opens that split independently
                // of later entries and the final length.
                requireDepth(frame, Infinity)
                return defer(inRange(part, 0), present => {
                    if (!present) return empty
                    const pair = splitSequence(part, ctx)
                    if (pair) return append(projectInput(pair[0]), projectInput(pair[1]))
                    const child = part.current
                    return child ? projectInput(child) : remainder(part)
                }, part.maximum, part.operands)
            }
            if (part.awaitSelection) {
                const choice = Promise.withResolvers()
                if (part.awaitSelection(() => choice.resolve(part.current))) {
                    requireDepth(frame, Infinity)
                    return defer(choice.promise, next => next ? projectInput(next) : remainder(part), part.maximum, part.operands)
                }
            }
            return remainder(part)
        }
        function remainder(part) {
            const head = part.head
            const shape = receive(part, done => continueGraphTransition(part.ready, ctx, done, undefined, producer))
            if (!shape.done) requireDepth(frame, 1, shape)
            return append(map(head, child), defer(shape.value, node => map(restrict(node, head.length, node.length), child),
                Math.max(0, part.maximum - head.length), part.operands))
        }
    }
    function release() {
        stopEvidence?.()
        stopEvidence = undefined
        args = terminals = deferred = undefined
        leases.release()
        producer.close()
    }
    try {
        const budget = !args.length || args[0] === undefined ? 1 : typeof args[0] === "number" ?
            Math.max(0, Math.trunc(args[0]) || 0) : undefined
        const region = budget === 0 && ArrayView.region(work.receiver, ctx)
        if (budget === 0 && (region ? region.fixedCoordinates && ArrayView.readyLength(work.receiver, ctx) !== undefined :
            ArrayView.hasStoredVersions(work.receiver, ctx) && ArrayView.tryShareStorage(work.receiver, ctx))) {
            const captured = readRecord(sourceRecord(work.receiver), budget)
            if (captured.node?.dense && !captured.node.skipped) {
                try { return work.retainOutput(region ? publishFixedCopy(captured.node, ctx) :
                    sliceOutput(work.receiver, 0, captured.node.length, ctx)) }
                finally { release() }
            }
        }
        const result = expand(work.receiver, budget, 0)
        if (complete) {
            const cause = continueGraphTransition(result.widthFailure, ctx, PendingFailure.cause)
            const pending = collectInputs([result.ready, cause], ctx, ([node, failure]) => {
                try { return failure ?? (node.length > MAX_ARRAY_LENGTH ? capacityError(ctx) : work.retainOutput(publishLayout(node, ctx))) }
                finally { release() }
            }, work)
            if (isPending(pending, ctx) && work.resultEvidence.inspect !== certainPoison) {
                const stop = observeFlatResult(result, work)
                if (terminals && work.open) stopEvidence = stop
                else stop()
            }
            return pending
        }
        const output = work.retainOutput(publishSequence(capacitySequence(result, ctx), ctx, release))
        finishDiscovery()
        return output
    } catch (failure) { release(); throw failure }
}

// A descriptor failure is one failed discovery. Every other selected slot
// retains its own capture, including siblings encountered after the failure.
function captureFlatInput(array, ctx, inspect) {
    try {
        return inspect(() => {
            const region = ArrayView.region(array, ctx)
            if (region?.pending && !region.placements) return captureSequence(array, ctx, { inspect })
            const end = ArrayView.maximumLength(array, ctx)
            return fixed(captureLayout(array, ctx, end, 0, end, inspect))
        })
    } finally { array = undefined }
}

export { flatStream }
