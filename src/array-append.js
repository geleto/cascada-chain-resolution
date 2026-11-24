import { captureIdentity, reserveEntryIdentity } from "./captured-identity.js"
import { captureLayout, join, MAX_COUNT, span } from "./array-layout.js"
import { ArrayView } from "./array-view.js"
import { captureSequence, fixed, publishSequence, refine, SelectionQuestions, watch } from "./array-sequence.js"
import { continueGraphTransition } from "./internal-step.js"
import { createLeaseLedger } from "./ownership.js"
import { resolveVisiblePlacement } from "./property-versions.js"
import { markPromiseHandled } from "./thenable-subscription.js"

const hole = Object.freeze({ value: undefined, present: false })

// Inside the entry each command sees its own prefix. The reserved public
// version grows from that prefix and closes over the last issued version.
class OpenAppend extends SelectionQuestions {
    constructor(source, bound, ctx) {
        super()
        this.ctx = ctx
        this.leases = createLeaseLedger(ctx)
        const range = ArrayView.borrowPrefix(source, ArrayView.readyLength(source, ctx), ctx)
        this.current = captureSequence(source, ctx, { omitEnd: range?.length })
        this.leases.acquire(source)
        this.head = this.current.head
        this.tail = span(0)
        this.minimum = this.current.minimum
        this.maximum = this.current.maximum + Math.min(bound ?? MAX_COUNT, MAX_COUNT - this.current.maximum)
        this.completion = Promise.withResolvers()
        this.ready = continueGraphTransition(this.completion.promise, ctx, final => final.ready)
        this.length = continueGraphTransition(this.completion.promise, ctx, final => final.length)
        this.output = publishSequence(this, ctx, () => this.leases.release(), range && { source, range })
        this.forwardIdentity = reserveEntryIdentity(source, this.output, ctx)
        this.observe(this.current)
    }

    observe(current) {
        this.unwatch?.()
        const update = (_lo, _hi, pending) => {
            if (current !== this.current) return
            refine(this, current.minimum, this.closed ? current.maximum : this.maximum, pending)
            this.changed()
        }
        update()
        this.unwatch = watch(current, update, this.ctx)
    }

    update(placement) {
        const ctx = this.ctx
        // Later issuance can replace a pending private capture. Only the
        // latest one can become the public end of this contribution.
        this.placement = placement
        const wait = resolveVisiblePlacement(placement, ctx, selected => {
            if (this.placement !== placement) return
            const value = selected.value
            const prior = this.current, length = ArrayView.readyLength(value, ctx)
            const retained = createLeaseLedger(ctx)
            retained.acquire(value)
            this.leases.release()
            this.leases = retained
            // A push-only issuer preserves every earlier coordinate.
            const current = this.current = prior.node && length !== undefined && !ArrayView.region(value, ctx)?.pending ?
                fixed(join(prior.node, captureLayout(value, ctx, length, prior.node.length, length))) :
                captureSequence(value, ctx, { omitEnd: ArrayView.prefixLength(this.output, ctx) })
            this.final = this.closed
            this.observe(current)
            if (this.closed) {
                this.forwardIdentity(captureIdentity(value, ctx))
                this.completion.resolve(current)
                this.forwardIdentity = this.completion = this.placement = this.output = undefined
            }
        })
        markPromiseHandled(wait, ctx)
    }

    point(index, back) {
        return this.read(() => {
            if (index >= this.maximum) return hole
            if (this.final || (!back || this.minimum === this.maximum) && index < this.current.minimum)
                return this.current.point(index, back)
        })
    }

    seal(placement) {
        this.closed = true
        this.update(placement)
        this.changed()
    }
}

export { OpenAppend }
