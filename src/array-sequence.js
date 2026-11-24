import { ArrayRegion } from "./array-region.js"
import { ArrayView } from "./array-view.js"
import { capacityError, capacityPlacement, captureLayout, compactLayout, denseLayout, flagPositions, join, layoutAt, MAX_ARRAY_LENGTH, MAX_COUNT,
    projectCapacity, closedLayout, restrict, reverseLayout, span, structuralPlacement } from "./array-layout.js"
import { combineErrors, isPoisonError } from "./error.js"
import { collectInputs, continueGraphTransition } from "./internal-step.js"
import { readArrayPlacement } from "./array-remap.js"
import { isPending } from "./language-values.js"
import { createLeaseLedger } from "./ownership.js"
import { densePlacement, retainPlacement } from "./property-versions.js"
import { markPromiseHandled } from "./thenable-subscription.js"

const hole = Object.freeze({ value: undefined, present: false })
const empty = span(0)

// A selection may become provable before all of its controls settle.
class SelectionQuestions {
    read(prove) {
        const answer = prove()
        if (answer !== undefined) return answer
        const { promise, resolve } = Promise.withResolvers()
        const pending = this.pending ??= new Set()
        const decide = () => {
            const answer = prove()
            if (answer !== undefined) { pending.delete(decide); resolve(answer) }
        }
        pending.add(decide)
        return promise
    }
    changed() { for (const decide of this.pending ?? []) decide() }
}

function refine(sequence, minimum, maximum, active) {
    if (minimum === sequence.minimum && maximum === sequence.maximum) return
    sequence.minimum = minimum
    sequence.maximum = maximum
    const pending = active ?? []
    for (const update of sequence.listeners ?? []) pending.push([update, minimum, maximum])
    if (minimum === maximum) sequence.listeners = undefined
    if (!active) for (let i = 0; i < pending.length; i++) {
        const [update, lo, hi] = pending[i]
        pending[i] = undefined
        update(lo, hi, pending)
    }
}
function watch(sequence, update, ctx) {
    if (sequence.minimum === sequence.maximum) return
    if (!sequence.listeners) {
        sequence.listeners = new Set([update])
        markPromiseHandled(continueGraphTransition(sequence.length, ctx, n => refine(sequence, n, n)), ctx)
    } else sequence.listeners.add(update)
    return () => sequence.listeners?.delete(update)
}
function inRange(sequence, index, ctx) {
    const answer = () => index < sequence.minimum ? true : index >= sequence.maximum ? false : undefined
    const known = answer()
    if (known !== undefined) return known
    const { promise, resolve } = Promise.withResolvers()
    let release
    release = watch(sequence, () => {
        const value = answer()
        if (value !== undefined) { release?.(); resolve(value) }
    }, ctx)
    return promise
}
function fixed(node) {
    return { node, minimum: node.length, maximum: node.length, length: node.length, ready: node,
        head: node, tail: node, point(index, back) {
            return index >= node.length ? hole : layoutAt(node, back ? node.length - 1 - index : index) ?? hole
        } }
}

// A sequence has two independent questions: its extent and a selected
// placement. Both ends can be used before the absolute coordinates are known.
function captureSequence(array, ctx, { limit = MAX_COUNT, omitStart = 0, omitEnd = 0, inspect } = {}) {
    // Borrowed storage and discarded inputs both keep their width without a
    // descriptor read. Only the consumer knows which source range it needs.
    const capture = (array, first, end) => {
        const from = Math.max(first, omitStart), to = Math.min(end, omitEnd)
        if (from >= to) return captureLayout(array, ctx, end, first, end, inspect)
        return join(join(captureLayout(array, ctx, end, first, from, inspect), span(to - from)),
            captureLayout(array, ctx, end, to, end, inspect))
    }
    const region = ArrayView.region(array, ctx)
    if (region?.placements && !ArrayView.hasPendingLength(array, ctx))
        return fixed(capture(array, 0, Math.min(limit, ArrayView.minimumLength(array, ctx))))
    const order = ArrayView.order(array, ctx)
    if (order) {
        const prefix = ArrayView.prefixLength(array, ctx)
        if (!prefix || omitStart === 0 && omitEnd >= prefix) return takeSequence(order, limit, false, ctx)
        const node = capture(array, 0, Math.min(limit, prefix))
        return limit <= prefix ? fixed(node) : takeSequence(replacePrefix(order, node, ctx), limit, false, ctx)
    }
    const minimum = Math.min(limit, ArrayView.minimumLength(array, ctx)), maximum = Math.min(limit, ArrayView.maximumLength(array, ctx))
    if (minimum === maximum && !region?.pending) return fixed(capture(array, 0, minimum))
    return captureOpenSequence(array, ctx, limit, region, minimum, maximum, capture, (array, index) =>
        index >= omitStart && index < omitEnd ? hole : readArrayPlacement(array, index, ctx, inspect))
}

// Borrowing keeps the leftmost fixed contribution in backing storage. Only a
// consumer that needs its data rebuilds that spine, retaining each enclosing
// command's own overflow projection and its already-ordered right operand.
function replacePrefix(order, node, ctx) {
    const path = []
    let part = order
    while (part.capacityInput || part.parts && part.parts[0].minimum >= node.length) {
        path.push(part)
        part = part.capacityInput ?? part.parts[0]
    }
    let output = part.node ? fixed(join(node, restrict(part.node, node.length, part.node.length))) :
        concatSequence(fixed(node), trimmedSequence(part, node.length, 0, ctx), ctx)
    while (path.length) {
        const parent = path.pop()
        output = parent.capacityInput ? capacitySequence(output, ctx, parent.capacityCause) :
            concatSequence(output, parent.parts[1], ctx)
    }
    return output
}

function captureOpenSequence(array, ctx, limit, region, minimum, maximum, capture, read) {
    const shape = ArrayView.captureLength(array, ctx, undefined, undefined, limit)
    const length = shape.read ? shape.read() : shape, end = Math.min(minimum, region?.start ?? minimum)
    const head = capture(array, 0, end)
    const lease = createLeaseLedger(ctx)
    lease.acquire(array)
    const ready = collectInputs([length, region?.settlement], ctx, ([count]) => {
        try { return join(head, capture(array, head.length, count)) }
        finally { lease.release(); array = undefined }
    })
    return { minimum, maximum, length, ready, head, tail: empty, point(index, back) {
        if (!back && index < head.length) return layoutAt(head, index) ?? hole
        if (array && !back && index < minimum) return read(array, index)
        return continueGraphTransition(ready, ctx, node => fixed(node).point(index, back))
    } }
}

function concatSequence(left, right, ctx) {
    if (left.minimum === MAX_COUNT) return left
    if (left.node && right.node) return fixed(join(left.node, right.node))
    if (!left.maximum) return right
    if (!right.maximum) return left
    if (left.parts?.[1].node && right.node)
        return concatSequence(left.parts[0], fixed(join(left.parts[1].node, right.node)), ctx)
    const sum = (a, b) => b > MAX_COUNT - a ? MAX_COUNT : a + b
    const minimum = sum(left.minimum, right.minimum), maximum = sum(left.maximum, right.maximum)
    const clips = right.maximum > MAX_COUNT - left.maximum
    let endQuestion
    function endAtCap() {
        if (right.maximum <= MAX_COUNT - left.maximum) return false
        if (right.minimum >= MAX_COUNT - left.minimum) return true
    }
    const ready = continueGraphTransition(left.ready, ctx, a => a.length === MAX_COUNT ? a :
        continueGraphTransition(right.ready, ctx, b => join(a, b)))
    const output = { minimum, maximum, length: minimum === maximum ? minimum :
        continueGraphTransition(left.length, ctx, a => a === MAX_COUNT ? a : continueGraphTransition(right.length, ctx, b => sum(a, b))),
        ready, parts: [left, right],
        head: left.node ? join(left.node, right.head) : left.head,
        tail: clips ? empty : right.node ? join(left.tail, right.node) : right.tail,
        point(index, back) {
            if (back && clips) {
                if (index >= MAX_COUNT) return hole
                const end = endAtCap() ?? (endQuestion ??= Promise.withResolvers()).promise
                return continueGraphTransition(end, ctx, full =>
                    full ? select(MAX_COUNT - 1 - index, false) : select(index, true))
            }
            return select(index, back)
        } }
    const update = (_lo, _hi, pending) => {
        refine(output, sum(left.minimum, right.minimum), sum(left.maximum, right.maximum), pending)
        if (endQuestion) {
            const end = endAtCap()
            if (end !== undefined) { endQuestion.resolve(end); endQuestion = undefined }
        }
    }
    watch(left, update, ctx)
    watch(right, update, ctx)
    return output

    function select(index, back) {
        const first = back ? right : left, next = back ? left : right
        // Only a point in the next operand needs the first one's exact width.
        return continueGraphTransition(inRange(first, index, ctx), ctx, present => present ? first.point(index, back) :
            continueGraphTransition(first.minimum === first.maximum ? first.minimum : first.length, ctx,
                n => next.point(index - n, back)))
    }
}

function reversedSequence(source, ctx) {
    if (source.node) return fixed(reverseLayout(source.node))
    const output = { minimum: source.minimum, maximum: source.maximum, length: source.length,
        head: reverseLayout(source.tail), tail: reverseLayout(source.head),
        ready: continueGraphTransition(source.ready, ctx, reverseLayout),
        point: (index, back) => source.point(index, !back) }
    watch(source, (lo, hi, pending) => refine(output, lo, hi, pending), ctx)
    return output
}

function trimmedSequence(source, first, last, ctx) {
    if (!first && !last) return source
    const size = n => Math.max(0, n - first - last)
    const crop = node => restrict(node, Math.min(first, node.length), Math.max(first, node.length - last))
    if (source.node) return fixed(crop(source.node))
    const minimum = size(source.minimum), maximum = size(source.maximum)
    if (!maximum) return fixed(empty)
    const output = { minimum, maximum, length: continueGraphTransition(source.length, ctx, size),
        head: restrict(source.head, Math.min(first, source.head.length), Math.min(source.head.length, first + minimum)),
        tail: restrict(source.tail, Math.max(0, source.tail.length - last - minimum), Math.max(0, source.tail.length - last)),
        ready: continueGraphTransition(source.ready, ctx, crop),
        point(index, back) {
            if (index < output.minimum || !(back ? first : last)) return source.point(index + (back ? last : first), back)
            return continueGraphTransition(source.length, ctx, n =>
                index < size(n) ? source.point(index + (back ? last : first), back) : hole)
        } }
    watch(source, (lo, hi, pending) => refine(output, size(lo), size(hi), pending), ctx)
    return output
}

function takeSequence(source, count, back, ctx) {
    if (!count) return fixed(empty)
    if (count >= source.maximum) return source
    const crop = node => back ? restrict(node, Math.max(0, node.length - count), node.length) :
        restrict(node, 0, Math.min(node.length, count))
    const edge = back ? source.tail : source.head
    if (edge.length >= count) return fixed(crop(edge))
    if (!back && source.current && count <= source.current.minimum) return takeSequence(source.current, count, back, ctx)
    if (source.parts) {
        const side = back ? 1 : 0, first = source.parts[side]
        if (count <= first.minimum) return takeSequence(first, count, back, ctx)
        if (first.minimum === first.maximum) {
            const rest = takeSequence(source.parts[1 - side], count - first.minimum, back, ctx)
            return back ? concatSequence(rest, first, ctx) : concatSequence(first, rest, ctx)
        }
    }
    const size = n => Math.min(n, count), minimum = size(source.minimum)
    const output = { minimum, maximum: count, head: back ? empty : edge, tail: back ? edge : empty,
        length: minimum === count ? count : continueGraphTransition(source.length, ctx, size),
        ready: continueGraphTransition(source.ready, ctx, crop),
        point(index, fromEnd) {
            if (index >= count) return hole
            if (fromEnd === back) return source.point(index, back)
            return continueGraphTransition(output.minimum === count ? count : output.length, ctx, length =>
                index < length ? source.point(length - 1 - index, back) : hole)
        } }
    watch(source, (lo, hi, pending) => refine(output, size(lo), size(hi), pending), ctx)
    return output
}

function denseSequence(source, ctx) {
    const dense = node => denseLayout(node, ctx)
    if (source.node) return fixed(dense(source.node))
    const output = { minimum: source.minimum, maximum: source.maximum, length: source.length,
        head: dense(source.head), tail: dense(source.tail),
        ready: continueGraphTransition(source.ready, ctx, dense),
        point: (index, back) => continueGraphTransition(source.point(index, back), ctx,
            p => densePlacement(p, ctx)) }
    watch(source, (lo, hi, pending) => refine(output, lo, hi, pending), ctx)
    return output
}

function publishLayout(node, ctx) { return publishSequence(fixed(node), ctx) }

function publishSequence(sequence, ctx, releaseInputs, borrowed) {
    let compact
    if (sequence.node && !borrowed) {
        compact = compactLayout(sequence.node, ctx)
        if (!isPending(compact, ctx)) {
            try { return closedLayout(compact, ctx) } finally { releaseInputs?.() }
        }
    }
    const releases = [], held = new Set()
    function protect(node) {
        if (!node.stored && !node.shared || held.has(node)) return
        held.add(node)
        if (node.left) { protect(node.left); protect(node.right) }
        else releases.push(retainPlacement(node.placement, ctx))
    }
    try {
        // A repeated unfinished producer stays in the open region. Point
        // selection can already read it without publishing it at every key.
        const head = compact ? empty : compactLayout(sequence.head, ctx, true)
        const prefix = borrowed ? join(span(borrowed.range.length),
            restrict(head, Math.min(head.length, borrowed.range.length), head.length)) : head
        if (borrowed || head.length < sequence.head.length) protect(sequence.head)
        protect(sequence.tail)
        held.clear()
        const { region, output } = ArrayRegion.open(sequence, prefix, ctx, borrowed)
        if (region.shape) watch(sequence, (lo, hi) => region.refine(lo, hi), ctx)
        let publication
        if (compact) {
            region.placements = sequence.node
            publication = continueGraphTransition(compact, ctx, node => region.publish(node))
        } else publication = continueGraphTransition(sequence.ready, ctx, node => {
            const suffix = restrict(node, prefix.length, node.length)
            return region.finishLayout(join(span(prefix.length), suffix))
        })
        if (region.pending) region.settlement = publication
        markPromiseHandled(continueGraphTransition(publication, ctx, () => {
            for (const release of releases) release()
            releases.length = 0
            releaseInputs?.()
        }), ctx)
        return output
    } catch (failure) { for (const release of releases) release(); releaseInputs?.(); throw failure }
}

function pendingSequence(input, select, ctx, minimum = 0, maximum = MAX_COUNT, openForRead) {
    if (!isPending(input, ctx)) return select(input)
    let chosen
    const part = continueGraphTransition(input, ctx, value => {
        chosen ??= select(value)
        select = openForRead = undefined
        return chosen
    })
    function current() {
        if (openForRead) {
            chosen = openForRead()
            select = openForRead = undefined
        }
        return chosen
    }
    const output = { minimum, maximum, head: empty, tail: empty,
        length: minimum === maximum ? minimum : continueGraphTransition(part, ctx, child => child.length),
        ready: continueGraphTransition(part, ctx, child => child.ready),
        widthFailure: continueGraphTransition(part, ctx, child => child.widthFailure),
        point(index, back) {
            const child = current()
            return child ? child.point(index, back) : continueGraphTransition(part, ctx, child => child.point(index, back))
        } }
    // Copying bounds or projecting capacity does not inspect the interior.
    Object.defineProperty(output, "current", { get: current })
    markPromiseHandled(continueGraphTransition(part, ctx, child => {
        const update = (lo, hi, pending) => refine(output, lo, hi, pending)
        update(child.minimum, child.maximum)
        watch(child, update, ctx)
    }), ctx)
    return output
}

function obstructedSequence(source, cause, ctx) {
    const placement = structuralPlacement(cause)
    if (source.minimum === source.maximum) return fixed(span(source.minimum, placement))
    const output = { minimum: source.minimum, maximum: source.maximum, length: source.length,
        head: span(source.minimum, placement), tail: span(source.minimum, placement),
        ready: continueGraphTransition(source.length, ctx, n => span(n, placement)),
        point: index => continueGraphTransition(inRange(source, index, ctx), ctx, present => present ? placement : hole) }
    watch(source, (lo, hi, pending) => refine(output, lo, hi, pending), ctx)
    return output
}

function afterFailedWidth(sequence, failure, ctx) {
    if (!failure) return sequence
    let output
    if (isPending(failure, ctx)) {
        output = pendingSequence(failure, cause => afterFailedWidth(sequence, cause, ctx), ctx, sequence.minimum, sequence.maximum)
        output.status = failure
        output.length = sequence.length
    } else {
        const flag = node => flagPositions(node, failure, ctx)
        const ready = continueGraphTransition(sequence.ready, ctx, flag)
        if (!isPending(ready, ctx)) return fixed(ready)
        output = { minimum: sequence.minimum, maximum: sequence.maximum, length: sequence.length,
            head: flag(sequence.head), tail: flag(sequence.tail), ready, status: ready,
            point: (index, back) => continueGraphTransition(sequence.point(index, back), ctx, p => flag(span(1, p)).placement) }
        // Every selected position fails. An any-match search can collect the
        // compact causes together while it compares independent contributions.
        markPromiseHandled(continueGraphTransition(ready, ctx, node => {
            output.current = fixed(node)
            output.status = undefined
        }), ctx)
    }
    watch(sequence, (lo, hi, pending) => refine(output, lo, hi, pending), ctx)
    return output
}

function combineWidthFailures(left, right, ctx) {
    return left && right ? collectInputs([left, right], ctx, ([a, b]) =>
        a && b ? combineErrors([a, b]) : a ?? b) : left ?? right
}

function appendContribution(output, part, sequential, ctx) {
    const joined = concatSequence(output, sequential ? afterFailedWidth(part, output.widthFailure, ctx) : part, ctx)
    if ((output.widthFailure || part.widthFailure) && joined !== output && joined !== part)
        joined.widthFailure = combineWidthFailures(output.widthFailure, part.widthFailure, ctx)
    return joined
}

// Concat flags later operands only for a failed argument root of this call.
// Previously published Arrays contribute their actual slots and flags.
function joinContributions(inputs, asSequence, sequential, ctx) {
    const parts = inputs.map(input => pendingSequence(input, asSequence, ctx))
    const failures = sequential && inputs.length > 1 && inputs.map(input =>
        continueGraphTransition(input, ctx, value => isPoisonError(value) ? value : undefined))
    for (let width = 1; width < parts.length; width *= 2) {
        for (let i = 0; i + width < parts.length; i += 2 * width) {
            let right = parts[i + width]
            if (failures) {
                right = afterFailedWidth(right, failures[i], ctx)
                if (i + width * 2 < parts.length) failures[i] = combineWidthFailures(failures[i], failures[i + width], ctx)
            }
            parts[i] = concatSequence(parts[i], right, ctx)
            parts[i + width] = undefined
        }
    }
    return parts[0] ?? fixed(empty)
}

function capacitySequence(input, ctx, cause) {
    if (input.capacityInput || input.maximum <= MAX_ARRAY_LENGTH) return input
    let failure
    cause ??= () => failure ??= capacityError(ctx)
    const project = node => projectCapacity(node, ctx, false, cause).node
    if (input.node) return fixed(project(input.node))
    const output = { ...input, listeners: undefined, parts: undefined, capacityInput: input, capacityCause: cause, head: project(input.head), tail: empty,
        ready: continueGraphTransition(input.ready, ctx, project), point(index, back) {
            if (!back && index < MAX_ARRAY_LENGTH || back && input.maximum - 1 - index < MAX_ARRAY_LENGTH)
                return input.point(index, back)
            // A back-relative point is virtual precisely when its absolute
            // coordinate reaches the native limit. Bounds can decide that
            // question before the exact coordinate is available.
            const virtual = !back || inRange(input, MAX_ARRAY_LENGTH + index, ctx)
            return continueGraphTransition(virtual, ctx, over => continueGraphTransition(inRange(input, index, ctx), ctx, present => {
                if (!present) return hole
                const point = input.point(index, back)
                return over ? continueGraphTransition(point, ctx, p => capacityPlacement(p, cause, ctx)) : point
            }))
        } }
    watch(input, (lo, hi, pending) => refine(output, lo, hi, pending), ctx)
    return output
}

export { captureSequence, fixed, concatSequence, reversedSequence, trimmedSequence, publishLayout, publishSequence, refine, watch, SelectionQuestions,
    takeSequence, denseSequence, pendingSequence, appendContribution, joinContributions, capacitySequence, inRange, afterFailedWidth, obstructedSequence }
