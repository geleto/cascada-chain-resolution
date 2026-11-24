import { ArrayRegion } from "./array-region.js"
import { ArrayView } from "./array-view.js"
import { capacityError, capacityPlacement, captureLayout, compactLayout, denseLayout, flagPositions, join, layoutAt, LayoutBuilder, MAX_ARRAY_LENGTH, MAX_COUNT,
    projectCapacity, closedLayout, restrict, reverseLayout, span, structuralPlacement } from "./array-layout.js"
import { combineErrors, isPoisonError } from "./error.js"
import { collectInputs, continueGraphTransition } from "./internal-step.js"
import { readArrayPlacement } from "./array-remap.js"
import { isPending } from "./language-values.js"
import { requireMeta } from "./meta.js"
import { createLeaseLedger } from "./ownership.js"
import { capturePlacementFromVersion, densePlacement, ownPlacementVersionEntries, retainPlacement } from "./property-versions.js"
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

// Borrowed prefix data stays in storage. Point writes in the open region
// replace numeric slots without changing disjoint occurrence identities.
function captureOrder(owner, ctx) {
    const sequence = ArrayView.region(owner, ctx)?.sequence
    if (!sequence) return
    const start = requireMeta(owner, ctx).arrayRange?.start ?? 0
    const minimum = ArrayView.minimumLength(owner, ctx), maximum = ArrayView.maximumLength(owner, ctx)
    const source = takeSequence(trimmedSequence(sequence, start, 0, ctx), maximum, false, ctx)
    const prefix = ArrayView.prefixLength(owner, ctx)
    const entries = ownPlacementVersionEntries(owner, ctx).filter(([key]) => Number(key) >= prefix)
    if (!entries.length && minimum === source.minimum && maximum === source.maximum) return source
    // A still-conditional index write can extend the Array independently of
    // the old end. Capture its bounded length questions before handoff.
    const growth = maximum > Math.max(minimum, source.maximum) ||
        entries.length && Number(entries.at(-1)[0]) >= minimum
    const width = (n, first, end) => Math.max(0, Math.min(end, n) - first)
    function extent(first, end) {
        const lo = width(minimum, first, end), hi = width(maximum, first, end)
        if (lo === hi) return lo
        const captured = ArrayView.captureLength(owner, ctx, undefined, undefined, end)
        return continueGraphTransition(captured.read ? captured.read() : captured, ctx, n => width(n, first, end))
    }
    let output = fixed(empty), first = 0
    const append = part => { output = concatSequence(output, part, ctx) }
    function gap(end) {
        if (end <= first) return
        const part = takeSequence(trimmedSequence(source, first, 0, ctx), end - first, false, ctx)
        const lo = width(minimum, first, end), hi = width(maximum, first, end)
        append(growth && lo !== hi ? padSequence(part, lo, ctx, hi, extent(first, end)) : padSequence(part, lo, ctx))
    }
    for (let i = 0; i < entries.length;) {
        const index = Number(entries[i][0]), run = new LayoutBuilder()
        gap(index)
        first = index
        do {
            run.append(span(1, capturePlacementFromVersion(entries[i++][1])))
            first++
        } while (i < entries.length && Number(entries[i][0]) === first)
        const node = run.finish(), count = extent(index, first)
        if (typeof count === "number") append(fixed(restrict(node, 0, count)))
        else {
            const kept = width(minimum, index, first)
            append(fixed(restrict(node, 0, kept)))
            append(pendingSequence(count, n => fixed(restrict(node, kept, n)), ctx, 0, node.length - kept))
        }
    }
    gap(maximum)
    owner = undefined
    return output
}

// Growth pads the captured extent with holes. The final width can be known
// before the boundary between original occurrences and padding is known.
function padSequence(source, minimum, ctx, maximum, length) {
    if (length === undefined && source.minimum >= minimum) return source
    if (length === undefined && source.node) return fixed(join(source.node, span(minimum - source.minimum)))
    if (minimum > source.maximum) {
        // Positions past the old maximum have fixed coordinates. A search
        // starting there can match a hole while the old end is still open.
        const prefix = padSequence(source, source.maximum, ctx)
        let extra = fixed(span(minimum - source.maximum))
        if (maximum > minimum) extra = concatSequence(extra,
            pendingSequence(length, n => fixed(span(n - minimum)), ctx, 0, maximum - minimum), ctx)
        return concatSequence(prefix, extra, ctx)
    }
    const size = n => Math.max(n, minimum)
    const extent = length ?? (minimum >= source.maximum ? minimum : continueGraphTransition(source.length, ctx, size))
    const output = { minimum, maximum: maximum ?? size(source.maximum), head: source.head, tail: empty, length: extent,
        ready: continueGraphTransition(source.ready, ctx, node =>
            continueGraphTransition(extent, ctx, n => join(node, span(n - node.length)))),
        point(index, back) {
            const read = i => i < 0 || i >= source.maximum ? hole : source.point(i, false)
            return back ? continueGraphTransition(output.length, ctx, n => read(n - index - 1)) : read(index)
        },
        split() {
            const count = collectInputs([extent, source.length], ctx, ([n, used]) => n - used)
            const padding = pendingSequence(count, n => fixed(span(n)), ctx, 0, output.maximum - source.minimum)
            return [source, padding]
        } }
    watch(source, (lo, hi, pending) => refine(output, Math.max(output.minimum, size(lo)),
        Math.min(output.maximum, maximum ?? size(hi)), pending), ctx)
    return output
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
    const order = captureOrder(array, ctx)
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
        point: (index, back) => sequencePoint(output, index, back, ctx) }
    if (clips) output.cappedEnd = () => endAtCap() ?? (endQuestion ??= Promise.withResolvers()).promise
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
}

// A chain of concat commands can be deep even when its final Array has one
// element. Walk determined joins directly and resume at the undecided one.
function sequencePoint(part, index, back, ctx, loss) {
    while (part.parts || part.capacityInput) {
        if (index >= part.maximum) return hole
        if (part.capacityInput) {
            const input = part.capacityInput
            if (back ? input.maximum - 1 - index >= MAX_ARRAY_LENGTH : index >= MAX_ARRAY_LENGTH) {
                const virtual = !back || inRange(input, MAX_ARRAY_LENGTH + index, ctx)
                if (typeof virtual !== "boolean")
                    return continueGraphTransition(virtual, ctx, () => sequencePoint(part, index, back, ctx, loss))
                if (index >= input.minimum)
                    return continueGraphTransition(inRange(input, index, ctx), ctx, present =>
                        present ? sequencePoint(part, index, back, ctx, loss) : hole)
                // An inner loss is earlier. A permanent marker at the leaf
                // keeps its original cause even when several commands clip it.
                if (virtual) loss = part.capacityCause
            }
            part = input
            continue
        }
        if (back && part.cappedEnd) {
            const capped = part.cappedEnd()
            if (typeof capped !== "boolean") return continueGraphTransition(capped, ctx, () => sequencePoint(part, index, back, ctx, loss))
            if (capped) { index = MAX_COUNT - 1 - index; back = false }
        }
        const first = part.parts[back ? 1 : 0], next = part.parts[back ? 0 : 1]
        if (index < first.minimum) {
            part = first
        } else if (index >= first.maximum) {
            if (first.minimum !== first.maximum)
                return continueGraphTransition(first.length, ctx, n => sequencePoint(next, index - n, back, ctx, loss))
            index -= first.minimum
            part = next
        } else {
            return continueGraphTransition(inRange(first, index, ctx), ctx, () => sequencePoint(part, index, back, ctx, loss))
        }
    }
    const selected = part.point(index, back)
    return loss ? continueGraphTransition(selected, ctx, p => capacityPlacement(p, loss, ctx)) : selected
}

function reversedSequence(source, ctx) { return mappedSequence(source, true, false, ctx) }
function denseSequence(source, ctx) { return mappedSequence(source, false, true, ctx) }

// Reversal and making holes present commute. Compose them once, stopping
// at each command that can discard data or change an occurrence's status.
function mappedSequence(source, reversed, dense, ctx) {
    if (source.mappedInput && !source.capacityInput) {
        reversed = reversed !== source.reversed
        dense ||= source.dense
        source = source.mappedInput
    }
    if (!reversed && !dense) return source
    const map = node => {
        if (reversed) node = reverseLayout(node)
        return dense ? denseLayout(node, ctx) : node
    }
    if (source.node) return fixed(map(source.node))
    const output = { minimum: source.minimum, maximum: source.maximum, length: source.length,
        mappedInput: source, reversed, dense, head: map(reversed ? source.tail : source.head),
        tail: map(reversed ? source.head : source.tail), ready: continueGraphTransition(source.ready, ctx, map),
        point(index, back) {
            const p = source.point(index, back !== reversed)
            return dense ? continueGraphTransition(p, ctx, ready => densePlacement(ready, ctx)) : p
        } }
    if (source.parts || source.split) output.split = () => {
        const parts = splitSequence(source, ctx)
        return parts && [mappedSequence(parts[reversed ? 1 : 0], reversed, dense, ctx),
            mappedSequence(parts[reversed ? 0 : 1], reversed, dense, ctx)]
    }
    watch(source, (lo, hi, pending) => refine(output, lo, hi, pending), ctx)
    return output
}

function trimmedSequence(source, first, last, ctx) {
    if (!first && !last) return source
    if (first && last) return trimmedSequence(trimmedSequence(source, first, 0, ctx), 0, last, ctx)
    const output = cropSequence(source, first, last, ctx)
    if (!output.node && (source.parts || source.split)) {
        output.split = () => {
            const parts = splitSequence(source, ctx)
            if (!parts) return
            const back = Boolean(last), count = first || last
            const [near, far] = back ? [parts[1], parts[0]] : parts
            const trim = (part, n) => trimmedSequence(part, back ? 0 : n, back ? n : 0, ctx)
            const pair = (a, b) => back ? [b, a] : [a, b]
            if (count <= near.minimum) return pair(trim(near, count), far)
            const spill = count - near.minimum
            if (spill >= far.maximum) return
            if (near.minimum === near.maximum) return pair(fixed(empty), trim(far, spill))
            const fringe = takeSequence(far, spill, back, ctx)
            // Only this fringe can cross the cut as the near side grows.
            const uncertain = back ? concatSequence(fringe, near, ctx) : concatSequence(near, fringe, ctx)
            return pair(trim(uncertain, count), trim(far, spill))
        }
    }
    return output
}

function cropSequence(source, first, last, ctx) {
    const size = n => Math.max(0, n - first - last)
    const crop = node => restrict(node, first, node.length - last)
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
    let pieces, result
    for (;;) {
        if (!count) { result = fixed(empty); break }
        if (count >= source.maximum) { result = source; break }
        if (!back && count <= MAX_ARRAY_LENGTH && source.capacityInput) { source = source.capacityInput; continue }
        const edge = back ? source.tail : source.head
        if (edge.length >= count) {
            result = fixed(back ? restrict(edge, edge.length - count, edge.length) : restrict(edge, 0, count))
            break
        }
        const current = !back && source.current
        if (current && count <= current.minimum) { source = current; continue }
        if (source.parts && !(back && source.cappedEnd)) {
            const side = back ? 1 : 0, first = source.parts[side]
            if (count <= first.minimum) { source = first; continue }
            if (first.minimum === first.maximum) {
                ;(pieces ??= []).push(first)
                count -= first.minimum
                source = source.parts[1 - side]
                continue
            }
        }
        result = boundedSequence(source, count, back, ctx)
        if (source.parts || source.split) result.split = () => {
            const parts = !back && source.parts || splitSequence(source, ctx)
            return parts && splitBounded(parts, count, back, ctx)
        }
        break
    }
    while (pieces?.length) {
        const part = pieces.pop()
        result = back ? concatSequence(result, part, ctx) : concatSequence(part, result, ctx)
    }
    return result
}

function boundedSequence(source, count, back, ctx) {
    const crop = node => back ? restrict(node, Math.max(0, node.length - count), node.length) :
        restrict(node, 0, Math.min(node.length, count))
    const edge = back ? source.tail : source.head
    if (edge.length >= count) return fixed(crop(edge))
    const size = n => Math.min(n, count), minimum = size(source.minimum)
    const output = { minimum, maximum: size(source.maximum), head: back ? empty : edge, tail: back ? edge : empty,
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

// A plain join stores its operands. Other mappings expose two disjoint,
// ordered contributions on demand. Their widths can depend on the same cut.
function splitSequence(source, ctx) {
    // A cut from the back consumes the retained K positions, even if the
    // original join would have placed additional occurrences beyond K.
    return source.cappedEnd && source.parts ? splitBounded(source.parts, MAX_COUNT, false, ctx) :
        source.parts ?? source.split?.()
}

function splitBounded(parts, count, back, ctx) {
    const [near, far] = back ? [parts[1], parts[0]] : parts
    const room = Math.max(0, count - near.maximum)
    const kept = takeSequence(near, count, back, ctx)
    if (count <= near.minimum) return back ? [fixed(empty), kept] : [kept, fixed(empty)]
    if (far.maximum <= room) return back ? [far, kept] : [kept, far]
    const common = takeSequence(far, room, back, ctx)
    const fringe = trimmedSequence(far, back ? 0 : room, back ? room : 0, ctx)
    const rest = pendingSequence(near.length, n => takeSequence(fringe, Math.max(0, count - n - room), back, ctx),
        ctx, 0, Math.min(fringe.maximum, Math.max(0, count - near.minimum - room)))
    return back ? [concatSequence(rest, common, ctx), kept] : [kept, concatSequence(common, rest, ctx)]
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
        ready: continueGraphTransition(input.ready, ctx, project), point: (index, back) => sequencePoint(output, index, back, ctx),
        split: () => [takeSequence(input, MAX_ARRAY_LENGTH, false, ctx), cropSequence(output, MAX_ARRAY_LENGTH, 0, ctx)] }
    watch(input, (lo, hi, pending) => refine(output, lo, hi, pending), ctx)
    return output
}

export { captureSequence, captureOrder, fixed, concatSequence, reversedSequence, trimmedSequence, publishLayout, publishSequence, refine, watch, SelectionQuestions,
    takeSequence, boundedSequence, denseSequence, pendingSequence, appendContribution, joinContributions, capacitySequence, inRange, afterFailedWidth, obstructedSequence }
