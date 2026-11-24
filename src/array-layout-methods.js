import { checkArrayCapacity, retainElement } from "./array-methods.js"
import { ArrayView } from "./array-view.js"
import { CHAIN_MODE } from "./chain.js"
import { retainPlacement } from "./property-versions.js"
import { releaseOnClose } from "./operation-lifecycle.js"
import { readLanguagePlacement } from "./language-properties.js"
import { capacitySequence, captureSequence, concatSequence, denseSequence, fixed, inRange, publishLayout, publishSequence, reversedSequence,
    takeSequence, trimmedSequence } from "./array-sequence.js"
import { continueGraphTransition } from "./internal-step.js"
import { anyPresent, MAX_ARRAY_LENGTH, MAX_COUNT, capacityError, capacityFailure, captureLayout, layoutFromRemap, join,
    possibleWrites, projectCapacity, restrict, reverseLayout, span } from "./array-layout.js"
import { arrayInput, copyPhysicalArray } from "./array-remap.js"

function inputCapacity(method, count) {
    if (method === "push" || method === "unshift") return MAX_ARRAY_LENGTH - count
    if (method === "pop" || method === "shift") return MAX_ARRAY_LENGTH + 1
    return MAX_ARRAY_LENGTH
}

function partialEndpoint(work) {
    const { receiver, operationContext: ctx } = work
    return work.missingOutput || !work.receiverCapture &&
        (ArrayView.region(receiver, ctx)?.pending || ArrayView.hasPendingLength(receiver, ctx))
}

function reverseWrites(node, ctx) {
    const half = Math.floor(node.length / 2)
    return possibleWrites(join(restrict(node, 0, half), restrict(node, node.length - half, node.length)), ctx)
}

function applyEndpoint(args, work, finish, reportWrites) {
    const ctx = work.operationContext
    const appending = work.mutation && work.method === "push" && args.length > 0
    if (appending && ArrayView.minimumLength(work.receiver, ctx) === MAX_COUNT) {
        reportWrites(false)
        return finish(work.receiver, undefined, capacityError(ctx))
    }
    const append = work.method === "push" || work.method === "unshift" && !args.length
    const removes = work.method === "pop" || work.method === "shift"
    let range = (append || removes) && ArrayView.borrowPrefix(work.receiver, ArrayView.readyLength(work.receiver, ctx), ctx)
    let skip = range?.length ?? 0, sourceStart = 0, removed, lastPhysical
    if (range && removes) {
        if (work.method === "shift") {
            sourceStart = 1
            if (work.mutation) removed = readLanguagePlacement(work.receiver, 0, ctx)
            range = { ...range, start: range.start + 1, length: range.length - 1 }
        } else if (range.length === ArrayView.minimumLength(work.receiver, ctx)) {
            // An empty suffix makes the last physical slot the removed value.
            skip--
            lastPhysical = true
            range = { ...range, length: skip }
        }
    }
    const source = captureSequence(work.receiver, ctx, { omitEnd: skip })
    // Until the width is known this one slot can belong to the retained
    // Array or to the removed result. Each keeps it through its own handoff.
    const edge = lastPhysical ? source.point(skip, false) : removed
    if (work.mutation && edge) releaseOnClose(work, retainPlacement(edge, ctx))
    const release = lastPhysical ? retainPlacement(edge, ctx) : undefined
    const borrowed = range?.length ? { source: work.receiver, range, sourceStart } : undefined
    let output, result
    switch (work.method) {
    case "push": case "unshift": {
        if (appending && source.maximum === MAX_COUNT)
            reportWrites(continueGraphTransition(inRange(source, MAX_COUNT - 1, ctx), ctx, full => !full))
        const inserted = fixed(work.missingOutput ? args : layoutFromRemap(args))
        output = work.method === "push" ? concatSequence(source, inserted, ctx) : concatSequence(inserted, source, ctx)
        result = () => output.length
        break
    }
    case "pop": case "shift": {
        const tail = work.method === "pop"
        output = trimmedSequence(source, tail ? 0 : 1, tail ? 1 : 0, ctx)
        result = () => continueGraphTransition(removed ?? source.point(0, tail), ctx, p =>
            retainElement(p, work), undefined, work)
        break
    }
    case "reverse":
        output = reversedSequence(source, ctx)
        if (work.mutation) {
            const half = Math.floor(source.minimum / 2)
            const ends = join(restrict(source.head, 0, Math.min(half, source.head.length)),
                restrict(source.tail, Math.max(0, source.tail.length - half), source.tail.length))
            const early = possibleWrites(ends, ctx)
            if (early === true || source.maximum < 2) reportWrites(early === true)
            else reportWrites(anyPresent([early, continueGraphTransition(source.ready, ctx, node => reverseWrites(node, ctx))], ctx))
        }
        break
    }
    if (output.maximum <= MAX_ARRAY_LENGTH) return finish(publishSequence(output, ctx, release, borrowed), result)
    let loss
    const cause = () => loss ??= capacityError(ctx)
    const view = publishSequence(capacitySequence(output, ctx, cause), ctx, release, borrowed)
    if (!work.mutation) return finish(view)
    const lossInTail = () => continueGraphTransition(output.ready, ctx, node => capacityFailure(node, ctx, cause))
    const grows = (work.method === "push" || work.method === "unshift") && args.length
    const pushLimit = work.missingOutput ? MAX_COUNT : MAX_ARRAY_LENGTH
    const error = appending ?
        continueGraphTransition(inRange(source, pushLimit - args.length, ctx), ctx, lost => lost ? cause() : undefined) :
        grows ? continueGraphTransition(inRange(source, MAX_COUNT - args.length, ctx), ctx,
            clipped => clipped ? cause() : lossInTail()) : lossInTail()
    return finish(view, result, error)
}

// A dense copy can publish a selected slot while another is still being
// chosen. Only the replacement index and complete-mode capacity gate its root.
function copyDense(args, work, finish) {
    const ctx = work.operationContext
    const copy = () => publish(ArrayView.readyLength(work.receiver, ctx))
    return work.mode === CHAIN_MODE.Complete ? checkArrayCapacity(MAX_ARRAY_LENGTH, work, copy) : copy()

    function publish(length) {
        const receiver = work.receiver
        const replacement = work.method === "with" ? arrayInput(args[1], ctx) : undefined
        if (length !== undefined) {
            const [relative] = args
            const copy = work.method === "toReversed" ? copyPhysicalArray(work, length, finish) :
                copyPhysicalArray(work, length, finish, relative < 0 ? length + relative : relative, 1, [replacement])
            if (copy !== undefined) return copy
        }
        let mapped
        if (work.method === "toReversed") mapped = reversedSequence(captureSequence(receiver, ctx), ctx)
        else {
            const [relative] = args, back = relative < 0, index = back ? -1 - relative : relative
            const at = back && length !== undefined ? length + relative : relative
            const source = captureSequence(receiver, ctx, { omitStart: at, omitEnd: at + 1 })
            const near = takeSequence(source, index, back, ctx)
            const far = trimmedSequence(source, back ? 0 : index + 1, back ? index + 1 : 0, ctx)
            mapped = concatSequence(concatSequence(back ? far : near, fixed(span(1, replacement)), ctx), back ? near : far, ctx)
        }
        return finish(publishSequence(capacitySequence(denseSequence(mapped, ctx), ctx), ctx))
    }
}

// The selected extent is exact. Map its captured ranges without expanding
// compressed holes, repeated values or the virtual tail.
function applyLayoutMethod(args, work, finish, reportWrites) {
    const { method, operationContext: ctx, mode, mutation, arrayLength: length } = work
    const complete = mode === CHAIN_MODE.Complete
    const capture = (first, end) => captureLayout(work.receiver, ctx, length, first, end)
    let node
    switch (method) {
    case "reverse":
        node = reverseLayout(capture(0, length))
        if (mutation) return writeLayout(node, reverseWrites(node, ctx))
        if (complete && length > MAX_ARRAY_LENGTH) return capacityError(ctx)
        break
    case "slice": {
        const [first, end] = args
        if (complete && end - first > MAX_ARRAY_LENGTH) return capacityError(ctx)
        node = capture(first, end)
        break
    }
    case "fill": {
        const [placement, first, end] = args
        if (first === end && mutation) { reportWrites(false); return finish(work.receiver) }
        const replacement = span(end - first, placement)
        node = join(join(capture(0, first), replacement), capture(end, length))
        if (mutation) return writeLayout(node, true)
        break
    }
    case "copyWithin": {
        const [target, start, end] = args, count = Math.min(end - start, length - target)
        if (!count && mutation) { reportWrites(false); return finish(work.receiver) }
        const source = capture(0, length), replacement = restrict(source, start, start + count)
        node = join(join(restrict(source, 0, target), replacement), restrict(source, target + count, length))
        if (mutation) return writeLayout(node, possibleWrites(join(replacement, restrict(source, target, target + count)), ctx))
        break
    }
    }
    if (complete && node.length > MAX_ARRAY_LENGTH) return capacityError(ctx)
    const projected = projectCapacity(node, ctx)
    return finish(publishLayout(projected.node, ctx), undefined, projected.failure)

    function writeLayout(node, writes) {
        if (complete && length > MAX_ARRAY_LENGTH) return continueGraphTransition(writes, ctx, effective => {
            if (effective) return capacityError(ctx)
            reportWrites(false)
            return finish(work.receiver)
        })
        reportWrites(writes)
        if (writes === false) return finish(work.receiver)
        const projected = projectCapacity(node, ctx)
        return finish(publishLayout(projected.node, ctx), undefined, projected.failure)
    }
}

export { copyDense, applyLayoutMethod, applyEndpoint, partialEndpoint, inputCapacity }
