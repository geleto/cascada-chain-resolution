import { capacityError, captureLayout, join, layoutAt, MAX_ARRAY_LENGTH, possibleWrites, projectCapacity, restrict, span, structuralPlacement } from "./array-layout.js"
import { capacitySequence, captureOrder, captureSequence, fixed, inRange, obstructedSequence, publishSequence, refine, SelectionQuestions,
    takeSequence, boundedSequence, trimmedSequence, watch } from "./array-sequence.js"
import { ArrayView } from "./array-view.js"
import { CHAIN_MODE } from "./chain.js"
import { combineErrors, isPoisonError } from "./error.js"
import { collectInputs, continueGraphTransition } from "./internal-step.js"
import { isPending } from "./language-values.js"
import { OperationOwner, releaseOnClose } from "./operation-lifecycle.js"
import { createLeaseLedger } from "./ownership.js"
import { arrayInput } from "./array-remap.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { checkArrayCapacity, numericInput, runArrayStep } from "./array-methods.js"

const hole = Object.freeze({ present: false, value: undefined })
const empty = span(0)

function broadRange(width, receiver, length, ctx) {
    return width > 64 && width > Math.min(length, ArrayView.storedIndexes(receiver, ctx)) / 4
}

function rangeBounds(values, length) {
    const low = n => typeof n === "number" ? n : 0
    const high = n => typeof n === "number" ? n : length
    return { t: low(values[0]), T: high(values[0]), s: low(values[1]), S: high(values[1]),
        e: low(values[2]), E: high(values[2]) }
}

function canSelect({ t, T, s, S, E }, length, copying) {
    if (s >= E) return false
    if (!copying) return true
    const lastStart = Math.min(S, E - 1), lastTarget = Math.min(T, length - 1)
    return t <= lastTarget && !(t === lastTarget && s === lastStart && s === t)
}

function normalizeIndex(value, length) {
    return typeof value !== "number" ? value : value < 0 ? Math.max(0, length + value) : Math.min(length, value)
}

// The clamped endpoints are piecewise linear in length. Range width changes
// slope only where an endpoint hits a boundary. Test both sides when a write
// also depends on strict inequality or unequal starts.
function lengthSamples(values, minimum, maximum) {
    const samples = new Set([minimum, maximum])
    for (const value of values) if (typeof value === "number") {
        const knee = Math.abs(value)
        for (const n of [knee - 1, knee, knee + 1]) if (n > minimum && n < maximum) samples.add(n)
    }
    return samples
}

function sliceSequence(source, start, end, ctx) {
    if (start >= 0) return end < 0 ? trimmedSequence(source, start, -end, ctx) :
        trimmedSequence(takeSequence(source, end, false, ctx), start, 0, ctx)
    if (end < 0) return trimmedSequence(takeSequence(source, -start, true, ctx), 0, -end, ctx)
    if (end >= source.maximum) return takeSequence(source, -start, true, ctx)
    if (-start >= source.maximum) return takeSequence(source, end, false, ctx)
    // A positive end and a negative start approach from opposite ends.
    // The common point evaluator retains both anchors for this intersection.
}

// Possible source indexes for one destination. All sums stay below the
// captured length, even when the logical Array has Number.MAX_SAFE_INTEGER slots.
function copiedIndexes(i, { t, T, s, S, E }) {
    const nearest = Math.min(T, i)
    if (t > nearest || i - nearest >= E - s) return
    const cap = E - 1, base = Math.min(S, cap)
    return [s + (i - nearest), base + Math.min(i - t, cap - base)]
}

function sameSelector(left, right) {
    left ??= hole
    right ??= hole
    return left === right || left.present === right.present && left.ownFailure === right.ownFailure &&
        left.role === right.role && left.discoveryBlocked === right.discoveryBlocked &&
        left.pendingPresence === right.pendingPresence && left.sourceVersion === right.sourceVersion && Object.is(left.value, right.value)
}

function uniform(node, selected, seen = new Set()) {
    if (!node.length || seen.has(node)) return true
    if (!node.left) return sameSelector(node.placement, selected)
    seen.add(node)
    return uniform(node.left, selected, seen) && uniform(node.right, selected, seen)
}

// A failing raw selector can always choose an empty operation. For copyWithin
// retain the old slot wherever every candidate is that same captured selector.
// Split only at stored runs or where the monotone source interval changes answer.
function uncertainCopy(source, bounds, marker) {
    const length = source.length
    const last = Math.min(length, bounds.T + Math.min(length - bounds.T, bounds.E - bounds.s))
    if (last <= bounds.t) return source
    const visit = (node, first) => {
        const end = first + node.length
        const low = copiedIndexes(first, bounds), high = copiedIndexes(end - 1, bounds)
        if (!low && !high || !node.length) return node
        if (!node.left && low && high) {
            const relevant = restrict(source, low[0], high[1] + 1)
            if (uniform(relevant, node.placement)) return node
            if (high[0] <= low[1] && !uniform(restrict(source, high[0], low[1] + 1), node.placement))
                return span(node.length, marker)
            if (node.length === 1) return span(1, marker)
        }
        const middle = node.left?.length ?? Math.floor(node.length / 2)
        return join(visit(restrict(node, 0, middle), first), visit(restrict(node, middle, node.length), first + middle))
    }
    return join(join(restrict(source, 0, bounds.t), visit(restrict(source, bounds.t, last), bounds.t)),
        restrict(source, last, length))
}

class IntervalSelection extends SelectionQuestions {
    constructor(method, minimum, maximum, ctx) {
        super()
        this.method = method
        this.minimum = minimum
        this.maximum = maximum
        this.ctx = ctx
        this.values = []
        this.indexes = method === "copyWithin" ? [0, 1, 2] : [1, 2]
    }

    bounds(length) {
        return rangeBounds(this.values.map(value => normalizeIndex(value, length)), length)
    }

    arguments(length, payload) {
        const [target, start, end] = this.values.map(value => normalizeIndex(value, length))
        return this.method === "slice" ? [start, Math.max(start, end)] : [this.method === "fill" ? payload : target, start, end]
    }

    consider() {
        this.empty = true
        let low = Infinity, high = 0, guaranteed = true
        for (const length of lengthSamples(this.values, this.minimum, this.maximum)) {
            const b = this.bounds(length)
            const possible = canSelect(b, length, this.method === "copyWithin")
            if (possible) this.empty = false
            if (b.e <= b.S) guaranteed = false
            low = Math.min(low, Math.max(0, b.e - b.S))
            high = Math.max(high, Math.max(0, b.E - b.s))
        }
        this.done = this.empty || this.indexes.every(i => this.values[i] !== undefined)
        this.guaranteed = guaranteed
        const failures = this.done && !this.empty && this.values.filter(isPoisonError)
        this.failure = failures?.length ? this.failure ?? combineErrors(failures) : undefined
        this.sliceMinimum = low
        this.sliceMaximum = high
        this.settlePayload()
        if (this.done && this.controls) {
            this.controls.close()
            this.controls = undefined
        }
        this.updateBounds?.()
        this.changed()
    }

    settlePayload(published = false) {
        if (this.empty || this.controls?.failed || this.values.some(isPoisonError)) {
            this.payload = undefined
            this.payloadInput?.close()
        } else if (published) this.payloadInput?.release()
        else return
        this.payloadInput = undefined
    }

    publish(work, finish, reportWrites) {
        const { ctx, method } = this
        const receiver = work.receiver
        const slice = method === "slice"
        if (this.empty && work.mutation) { reportWrites(false); return finish() }
        if (this.empty && slice) return finish(publishSequence(fixed(empty), ctx))
        const [, start, end] = this.values
        const limit = slice && typeof start === "number" && start >= 0 && typeof end === "number" && end >= 0 ? end : undefined
        const low = this.bounds(this.minimum)
        const omitStart = method === "fill" ? this.bounds(this.maximum).S : 0
        const omitEnd = slice ? low.s : method === "fill" ? low.e : 0
        const source = captureSequence(receiver, ctx, { limit, omitStart, omitEnd })
        const complete = work.mode === CHAIN_MODE.Complete
        const update = (lo, hi) => { this.minimum = lo; this.maximum = hi; this.consider() }
        watch(source, update, ctx)
        const done = this.read(() => this.done || undefined)
        if (complete && (!this.done || this.failure)) {
            // A failed control belongs to the complete root only if the
            // eventual extent actually permits that operation.
            return continueGraphTransition(done, ctx, () => this.failure ? continueGraphTransition(source.length, ctx, n =>
                canSelect(this.bounds(n), n, method === "copyWithin") ? this.failure : finishEmpty()) :
                this.publishSelected(source, work, finish, reportWrites))
        }
        return this.publishSelected(source, work, finish, reportWrites)

        function finishEmpty() {
            if (work.mutation) { reportWrites(false); return finish(receiver) }
            return finish(publishSequence(slice ? fixed(empty) : source, ctx))
        }
    }

    publishSelected(source, work, finish, reportWrites) {
        const { ctx, method } = this
        const slice = method === "slice", fill = method === "fill", complete = work.mode === CHAIN_MODE.Complete
        if (this.empty && work.mutation) { reportWrites(false); return finish() }
        const done = this.read(() => this.done || undefined)
        const safe = source.maximum <= MAX_ARRAY_LENGTH
        if (slice && this.done) {
            const [, s, e] = this.values, from = typeof s === "number" ? s : 0, to = typeof e === "number" ? e : Infinity
            let selected = this.empty ? fixed(empty) : sliceSequence(source, from, to, ctx)
            if (selected) {
                if (this.failure) selected = obstructedSequence(selected, this.failure, ctx)
                const output = () => finish(publishSequence(capacitySequence(selected, ctx), ctx))
                return complete ? continueGraphTransition(inRange(selected, MAX_ARRAY_LENGTH, ctx), ctx,
                    over => over ? capacityError(ctx) : output()) : output()
            }
        }
        const leases = createLeaseLedger(ctx), receiver = work.receiver
        leases.acquire(receiver)
        const release = () => { leases.release(); this.settlePayload(true) }
        const initial = this.bounds(source.minimum), limit = b => Math.max(0, b.E - b.s)
        const length = slice ? this.read(() => this.sliceMinimum === this.sliceMaximum ? this.sliceMaximum :
            this.done && source.minimum === source.maximum ? limit(this.bounds(source.minimum)) : undefined) : source.length
        let wrote = false, lost, capacity, settled
        const cause = () => capacity ??= capacityError(ctx)
        const project = node => {
            const extent = node.length, b = this.bounds(extent), marker = this.failure && structuralPlacement(this.failure)
            if (!canSelect(b, extent, !slice && !fill)) return slice ? empty : node
            if (slice) {
                if (!marker) return restrict(node, b.s, b.E)
                // A failed raw boundary spans [0,L]; the guaranteed intersection is empty.
                return span(limit(b), marker)
            }
            let mapped
            if (fill) {
                mapped = join(join(restrict(node, 0, b.s), span(b.E - b.s, marker ?? this.payload)),
                    restrict(node, b.E, extent))
                wrote = true
            } else if (marker) {
                mapped = uncertainCopy(node, b, marker)
                const reach = b.T + Math.min(extent - b.T, Math.max(0, b.E - b.s))
                wrote = possibleWrites(join(restrict(node, b.t, reach), restrict(node, b.s, b.E)), ctx)
            } else {
                const count = Math.min(b.E - b.s, extent - b.t)
                const replacement = restrict(node, b.s, b.s + count)
                wrote = possibleWrites(join(replacement, restrict(node, b.t, b.t + count)), ctx)
                mapped = join(join(restrict(node, 0, b.t), replacement), restrict(node, b.t + count, extent))
            }
            const projected = projectCapacity(mapped, ctx, false, cause)
            lost = projected.failure
            return projected.node
        }
        const ready = collectInputs([done, source.ready], ctx, ([, node]) => {
            settled = project(node)
            this.changed()
            this.updateBounds = undefined
            return settled
        })
        const point = (index, back) => this.read(() => {
            const lo = source.minimum, hi = source.maximum
            if (!slice && index >= hi) return hole
            const min = this.bounds(lo), max = this.bounds(hi)
            const b = {}
            for (const key of ["t", "T", "s", "S", "e", "E"]) {
                const lower = key === key.toLowerCase()
                b[key] = back ? (lower ? max[key] - hi : min[key] - lo) : lower ? min[key] : max[key]
            }
            const i = back ? -1 - index : index
            const at = (j, fromEnd = back) => source.point(fromEnd ? -1 - j : j, fromEnd)
            const admitted = read => index < lo ? read() : continueGraphTransition(inRange(source, index, ctx), ctx,
                member => member ? read() : hole)
            if (slice) {
                if (index >= this.sliceMaximum) return hole
                if (!this.failure) {
                    if (!back && b.s === b.S && index < b.e - b.s) return at(b.s + index)
                    if (back && b.e === b.E && index < b.e - b.S) return at(b.e - 1 - index)
                }
            } else if (fill) {
                if (i < b.s || i >= b.E || this.empty) return at(i)
                if (b.S <= i && i < b.e) return admitted(() => this.payload)
            } else {
                const range = copiedIndexes(i, b)
                if (!range || range[0] === i && range[1] === i || this.empty) return at(i)
                if (b.T <= i && i - b.t < b.e - b.S && range[0] === range[1]) return admitted(() => at(range[0]))
                if (!back && source.node && uniform(restrict(source.node, range[0], range[1] + 1), layoutAt(source.node, i)))
                    return at(i)
            }
            if (settled) return fixed(settled).point(index, back)
        })
        let seq
        if (isPending(ready, ctx)) {
            const head = slice ? empty : restrict(source.head, 0, Math.min(source.head.length, fill ? initial.s : initial.t))
            seq = { minimum: slice ? this.sliceMinimum : source.minimum,
                maximum: slice ? this.sliceMaximum : source.maximum, length, head, tail: empty, ready, point }
            if (!slice) {
                const reach = (b, n) => fill ? b.E : b.T + Math.min(n - b.T, Math.max(0, b.E - b.s))
                const samples = lengthSamples(this.values, source.minimum, source.maximum)
                let last = 0, suffix = source.tail.length
                for (const n of samples) {
                    const end = reach(this.bounds(n), n)
                    last = Math.max(last, end)
                    suffix = Math.min(suffix, n - end)
                }
                seq.tail = restrict(source.tail, source.tail.length - suffix, source.tail.length)
                if (last < source.maximum) seq.split = () =>
                    [boundedSequence(seq, last, false, ctx), trimmedSequence(source, last, 0, ctx)]
            }
            this.updateBounds = () => refine(seq, slice ? this.sliceMinimum : source.minimum, slice ? this.sliceMaximum : source.maximum)
        } else seq = fixed(ready)
        const selection = this
        if (complete && seq.maximum > MAX_ARRAY_LENGTH) {
            return continueGraphTransition(inRange(seq, MAX_ARRAY_LENGTH, ctx), ctx, over => {
                if (!over) return completeOutput()
                return continueGraphTransition(work.mutation ? requiredWrites() : true, ctx, writes => {
                    release()
                    if (!writes) { reportWrites(false); return finish(receiver) }
                    return capacityError(ctx)
                })
            })
        }
        return completeOutput()
        function requiredWrites() {
            return fill && (safe || complete) ? selection.read(() => selection.empty ? false : selection.guaranteed ? true :
                selection.done ? continueGraphTransition(source.length, ctx, n => canSelect(selection.bounds(n), n, false)) : undefined) :
                continueGraphTransition(ready, ctx, () => wrote)
        }
        function completeOutput() {
            const output = publishSequence(complete ? seq : capacitySequence(seq, ctx, cause), ctx, release)
            if (!work.mutation) return finish(output)
            const writes = requiredWrites()
            if (writes === false) { reportWrites(false); return finish() }
            reportWrites(writes)
            const direct = continueGraphTransition(writes, ctx, effective => {
                const failed = effective ? selection.failure : undefined
                return continueGraphTransition(lost, ctx, loss => failed && loss ? combineErrors([failed, loss]) : failed ?? loss)
            })
            return finish(output, undefined, direct)
        }
    }
}

// An unused control may never deliver. Its continuation keeps only this
// conversion owner after a different bound proves the range empty.
function readBound(raw, index, controls) {
    const ctx = controls.operationContext
    const input = numericInput(raw, controls)
    markPromiseHandled(continueGraphTransition(input, ctx, value => {
        const selection = controls.selection
        selection.values[index] = value ?? (index === 2 ? Infinity : 0)
        selection.consider()
    }, undefined, controls), ctx)
}
function prepareInterval(work) {
    const ctx = work.operationContext, method = work.method
    let args = work.args
    const minimum = work.arrayLength ?? ArrayView.minimumLength(work.receiver, ctx)
    const maximum = work.arrayLength ?? ArrayView.maximumLength(work.receiver, ctx)
    if (minimum === maximum) work.arrayLength = minimum
    const selection = new IntervalSelection(method, minimum, maximum, ctx), controls = new OperationOwner(ctx)
    selection.controls = controls
    controls.selection = selection
    controls.release = function () { this.selection = this.preparationFailed = undefined }
    // Once conversion fails, the only successful Complete slice is empty.
    // Its captured exact shape suffices while diagnostics finish collecting.
    if (method === "slice" && work.mode === CHAIN_MODE.Complete && minimum === maximum)
        controls.preparationFailed = () => work.preparationFailed()
    if (method === "fill") controls.preparationFailed = function () {
        this.failed = true
        this.selection.settlePayload()
    }
    const argIndex = index => method === "slice" ? index - 1 : index
    const primitive = index => { const value = args[argIndex(index)]; return value === null ||
        typeof value !== "object" && typeof value !== "function" }
    const order = [...selection.indexes.filter(primitive), ...selection.indexes.filter(i => !primitive(i))]
    selection.consider()
    for (const index of order) {
        if (selection.done) break
        readBound(work.takeArgument(argIndex(index), args), index, controls)
    }
    if (selection.empty) {
        for (let i = 0; i < args.length; i++) work.discardArgument(i)
        args = undefined
        return minimum !== maximum ? selection : method === "slice" ? [0, 0] : [0, 0, 0]
    }
    if (selection.failure && minimum === maximum && work.mode === CHAIN_MODE.Complete) {
        work.preparationFailed()
        return selection.failure
    }
    const filling = method === "fill"
    const usesPayload = filling && !controls.failed && !selection.values.some(isPoisonError)
    const payload = usesPayload ? arrayInput(work.prepareArgument(0, args), ctx) : undefined
    if (filling && !usesPayload) work.discardArgument(0)
    args = undefined
    if (selection.done && !selection.failure && minimum === maximum)
        return selection.arguments(minimum, payload)
    if (selection.done && !selection.failure) {
        const [target, start, end] = selection.values, width = end - start
        const prefix = ArrayView.prefixLength(work.receiver, ctx)
        if (start >= 0 && end <= prefix && width >= 0 &&
            (method === "slice" || !broadRange(width, work.receiver, minimum, ctx) &&
                (method !== "copyWithin" || target >= 0 && target + width <= prefix))) {
            const selected = selection.arguments(minimum, payload)
            if (method === "slice" || work.mode !== CHAIN_MODE.Complete || maximum <= MAX_ARRAY_LENGTH) return selected
            if (method === "fill" || !work.mutation) return checkArrayCapacity(MAX_ARRAY_LENGTH, work, () => selected)
            // Even on an oversized receiver a copy between two hole ranges
            // is a no-op. Only those two ranges can prescribe a write.
            return ArrayView.resolveInRange(work.receiver, MAX_ARRAY_LENGTH, work, over => !over ? selected : runArrayStep(work, () => {
                const read = first => captureLayout(work.receiver, ctx, minimum, first, first + width)
                const writes = possibleWrites(join(read(start), read(target)), ctx)
                return continueGraphTransition(writes, ctx, effective => effective ? capacityError(ctx) : [0, 0, 0])
            }))
        }
    }
    if (usesPayload) {
        // A partial result owns its input after the invocation hands it out.
        // Fixed Complete ranges finish control preparation inside the call.
        selection.payloadInput = work.argumentInput(0, work.mode !== CHAIN_MODE.Complete || minimum !== maximum)
        selection.payload = payload
        selection.settlePayload()
    }
    if (work.mode === CHAIN_MODE.Complete && !selection.done) {
        if (minimum !== maximum) {
            const update = (lo, hi) => {
                selection.minimum = lo
                selection.maximum = hi
                selection.consider()
            }
            const sequence = captureOrder(work.receiver, ctx)
            if (sequence) {
                const release = watch(sequence, update, ctx)
                if (release) releaseOnClose(controls, release)
            }
            else markPromiseHandled(ArrayView.resolveLength(work.receiver, controls, n => update(n, n)), ctx)
        }
        return selection.read(() => {
            if (!selection.done) return
            if (selection.minimum !== selection.maximum) return selection
            work.arrayLength = selection.minimum
            if (selection.empty) return method === "slice" ? [0, 0] : [0, 0, 0]
            if (selection.failure) { work.preparationFailed(); return selection.failure }
            return minimum === maximum ? selection.arguments(minimum, selection.payload) : selection
        })
    }
    return selection
}

export { IntervalSelection, prepareInterval, broadRange, normalizeIndex }
