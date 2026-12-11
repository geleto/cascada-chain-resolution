import { captureIdentity, reserveEntryIdentity } from "./captured-identity.js"
import { captureLayout, join, MAX_ARRAY_LENGTH, MAX_COUNT, span } from "./array-layout.js"
import { LinkedWidth } from "./array-width.js"
import { ArrayView, hole } from "./array-view.js"
import { captureOrder, captureSequence, concatSequence, fixed, pendingSequence, publishSequence, sequenceExtent, useExtent, valueSignal, SelectionQuestions, dropSequence, watch } from "./array-sequence.js"
import { SelectedOperands, selectSequenceLayout } from "./array-sequence-layout.js"
import { resolveVisiblePlacement } from "./property-versions.js"
import { markPromiseHandled } from "./thenable-subscription.js"

// Inside the entry each command sees its own prefix. The reserved public
// version grows from that prefix and closes over the last issued version.
class OpenAppend extends SelectionQuestions {
    constructor(source, bound, ctx) {
        super()
        this.ctx = ctx
        const range = ArrayView.borrowPrefix(source, ArrayView.readyLength(source, ctx), ctx)
        this.prefix = captureSequence(source, ctx, { omitEnd: range?.length })
        this.prefixOperands = new SelectedOperands(this.prefix.operands)
        this.tail = span(0)
        const maximum = this.prefix.maximum + Math.min(bound ?? MAX_COUNT, MAX_COUNT - this.prefix.maximum)
        useExtent(this, LinkedWidth.pending(this.prefix.minimum, maximum, ctx))
        this.bound = bound
        if (bound !== undefined && this.minimum !== this.prefix.maximum) this.initial = this.prefix
        this.completion = Promise.withResolvers()
        selectSequenceLayout(this, this.prefixOperands, valueSignal(this.completion.promise, ctx), final => final, ctx)
        this.output = publishSequence(this, ctx, undefined, range && { source, range })
        this.forwardIdentity = reserveEntryIdentity(source, this.output, ctx)
        this.observe(this.prefix)
    }

    get head() { return this.prefix.head }
    get current() { return this.final || this.minimum === this.maximum ? this.prefix : undefined }

    // The private prefix can already contain occurrences with unresolved indexes. Its last
    // item and a search miss still depend on whatever the open issuer adds.
    split() {
        const prefix = this.prefix
        if (prefix.maximum) return [prefix, this.after(prefix)]
    }

    // Inherited sequence projections subscribe to the issuer that will seal.
    after = prefix => {
        const ctx = this.ctx
        if (prefix === this.prefix && this.remainder) return this.remainder
        const change = this.read(() => this.prefix !== prefix || this.current ? this.prefix : undefined)
        const remaining = pendingSequence(change, next => {
            const added = appendedAfter(prefix, next, ctx)
            return this.current === next ? added : concatSequence(added, this.after(next), ctx)
        }, ctx, 0, this.maximum - prefix.minimum)
        // All consumers of this issued prefix share one future contribution.
        if (prefix === this.prefix && !this.current) this.remainder = remaining
        return remaining
    }

    // A child issued before selection supplies its captured start. Later
    // commands on the enclosing holder cannot spend that earlier allowance.
    remainingCount(source, pending) {
        if (this.bound === undefined) return
        if (!source && this.final) return 0
        if (!this.initial || this.initial.minimum === this.initial.maximum) {
            const start = source ? ArrayView.minimumLength(source, this.ctx) : this.prefix.minimum
            return Math.max(0, this.initial ? this.bound - (start - this.initial.minimum) : this.maximum - start)
        }
        // Cancel the common predecessor even if its width is still open.
        let appended = source ? captureOrder(source, this.ctx) ?? ArrayView.captureExtent(source, this.ctx, MAX_COUNT) : this.prefix
        if (appended instanceof OpenAppend) appended = budgetPrefix(appended, pending)
        const [before, after] = relativeParts(this.initial, appended)
        const used = Math.max(0, after.minimum - (before?.maximum ?? 0))
        return Math.max(0, this.bound - used)
    }

    observe(current) {
        this.unwatch?.()
        this.unwatch = undefined
        const update = (_lo, _hi, pending) => {
            if (current !== this.prefix || !this.completion) return
            let maximum = this.maximum
            if (this.initial) {
                if (!this.remainingCount(undefined, pending)) this.final = true
                maximum = this.initial.maximum + Math.min(this.bound, MAX_COUNT - this.initial.maximum)
            }
            if (this.final || current.minimum === maximum) {
                // Numeric observers follow the final width directly. Only
                // surviving layout consumers need the selected prefix data.
                this.final = true
                this.unwatch?.()
                this.unwatch = undefined
                this.widths.select(sequenceExtent(current), pending)
                this.changed()
                this.completion.resolve(current)
                this.completion = this.initial = this.remainder = undefined
            } else {
                this.widths.narrow(current.minimum, maximum, pending)
                this.changed()
            }
        }
        update()
        if (this.completion) this.unwatch = watch(current, update)
    }

    update(placement) {
        if (!this.completion && !this.closed) return
        const ctx = this.ctx
        // Later issuance can replace a pending private capture. Only the
        // latest one can become the public end of this contribution.
        this.placement = placement
        const wait = resolveVisiblePlacement(placement, ctx, selected => {
            if (this.placement !== placement) return
            const value = selected.value
            if (this.completion) {
                const prior = this.prefix, length = ArrayView.readyLength(value, ctx)
                // A push-only issuer preserves every earlier coordinate.
                const current = this.prefix = prior.node && length !== undefined && !ArrayView.region(value, ctx)?.pending ?
                    fixed(join(prior.node, captureLayout(value, ctx, length, prior.node.length, length))) :
                    captureSequence(value, ctx, { omitEnd: ArrayView.prefixLength(this.output, ctx) })
                this.prefixOperands.select(current.operands, ctx)
                this.remainder = undefined
                this.final = this.closed
                this.observe(current)
            }
            if (this.closed) {
                // The final private placement fixes this link. Stop at any
                // nested issuer that can still select a different prefix.
                const part = this.prefix
                this.sealedPrefix = part instanceof OpenAppend ? part.sealedPrefix ?? part : part
                this.forwardIdentity(captureIdentity(value, ctx))
                this.forwardIdentity = this.placement = this.output = undefined
            }
        })
        markPromiseHandled(wait, ctx)
    }

    point = (index, back) => {
        return this.read(() => {
            if (index >= this.maximum) return hole
            if (this.final || (!back || this.minimum === this.maximum) && index < this.prefix.minimum)
                return this.prefix.point(index, back)
        })
    }

    seal(placement) {
        this.closed = true
        this.update(placement)
    }
}

// Numeric readers in one width update visit the inner issuers first. During
// that propagation the captures share the same innermost contribution.
function budgetPrefix(append, pending) {
    const cache = pending && (pending.appendPrefixes ??= new WeakMap())
    const visited = cache && []
    while (append instanceof OpenAppend) {
        const saved = cache?.get(append)
        if (saved) { append = saved; break }
        visited?.push(append)
        append = append.sealedPrefix ?? append.prefix
    }
    if (visited) for (const item of visited) cache.set(item, append)
    return append
}

// Push preserves its predecessor. A shared left operand cancels even before
// its length settles, including when concat coalesced the two fixed tails.
function relativeParts(prefix, next) {
    while (next.maximum <= MAX_ARRAY_LENGTH && next.parts) {
        if (next.parts[0] === prefix) return [undefined, next.parts[1]]
        if (next.parts[0] !== prefix.parts?.[0]) break
        prefix = prefix.parts[1]
        next = next.parts[1]
    }
    return [prefix, next]
}

function appendedAfter(prefix, next, ctx) {
    if (prefix === next) return fixed(span(0))
    if (next instanceof OpenAppend) return next.after(prefix)
    const [before, after] = relativeParts(prefix, next)
    if (!before) return after
    return pendingSequence(before.length, n => dropSequence(after, n, false, ctx), ctx,
        Math.max(0, after.minimum - before.maximum), after.maximum - before.minimum)
}

export { OpenAppend }
