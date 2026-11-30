import { continueGraphTransition } from "./internal-step.js"
import { releaseOnClose } from "./operation-lifecycle.js"
import { captureWidth, fixedWidth, LinkedWidth, projectedCount } from "./array-width.js"

const isQuestion = node => node.deliver !== undefined || node.width !== undefined

// Contributions and questions share program order. A source outcome can feed
// several captured sequences, but later additions belong to only one sequence.
class LengthState {
    constructor(baseline, widths) {
        this.baseline = baseline
        this.widths = widths
        // Outcomes invalidate only retained sequences that contain them. The
        // counter has no reference back to the sequence or its Array.
        this.outcomes = { revision: 0 }
        this.revision = 0
        this.retentions = 0
    }

    retain() {
        if (this.retentions++ !== 0 || this.widths) return
        this.outcomes.revision++ // An inactive sequence may have missed outcomes.
        this.refresh()
        for (let node = this.head; node; node = node.next)
            node.source?.consumers.set(this.outcomes, undefined)
    }

    release() {
        if (--this.retentions !== 0) return
        for (let node = this.head; node; node = node.next)
            node.source?.consumers.delete(this.outcomes)
    }

    get minimum() { if (this.widths) return this.widths.minimum; this.refresh(); return this.tail?.minimum ?? this.baseline }
    get maximum() { if (this.widths) return this.widths.maximum; this.refresh(); return this.tail?.maximum ?? this.baseline }

    observeWidths() {
        const widths = this.widths
        if (!widths) return
        this.widths = undefined
        this.baseline = widths.minimum
        const source = this.add(widths.maximum)
        if (source) widths.watch((lo, hi) => source.refine(lo, hi))
    }

    currentAnswer(index, limit) {
        if (this.widths) return LengthState.lengthAnswer(this.widths.minimum, this.widths.maximum, index, limit)
        return LengthState.lengthAnswer(this.tail?.minimum ?? this.baseline, this.tail?.maximum ?? this.baseline, index, limit)
    }

    answer(index, limit) {
        // Outcomes only tighten these bounds. An already conclusive answer
        // needs neither fresh outcomes nor a scan of the captured sequence.
        const answer = this.currentAnswer(index, limit)
        if (answer !== undefined) return answer
        this.refresh()
        return this.currentAnswer(index, limit)
    }

    static lengthAnswer(minimum, maximum, index, limit, floor) {
        if (index === undefined) return maximum <= floor ? floor : minimum >= limit ? limit : minimum === maximum ? minimum : undefined
        return index < minimum ? true : index >= maximum ? false : undefined
    }

    append(node) {
        if (isQuestion(node)) this.retain()
        node.state = this
        node.previous = this.tail
        if (this.tail) this.tail.next = node
        else this.head = node
        this.tail = node
        const minimum = node.previous?.minimum ?? this.baseline
        const maximum = node.previous?.maximum ?? this.baseline
        node.minimum = Math.max(minimum, node.value ?? node.source?.minimum ?? 0)
        node.maximum = Math.max(maximum, node.source?.bound ?? node.value ?? 0)
        if (node.source && this.retentions) node.source.consumers.set(this.outcomes, undefined)
        if (isQuestion(node)) {
            // Earlier active questions already observe their prefix. Subscribe only
            // the new interval, leaving the unobserved tail lazy.
            for (let previous = node.previous; previous && previous !== this.lastActiveQuestion; previous = previous.previous)
                previous.source?.consumers.set(this.outcomes, previous)
            this.lastActiveQuestion = node
        }
        return node
    }

    remove(node) {
        if (node === this.lastActiveQuestion) {
            let previous = node.previous
            while (previous && !isQuestion(previous)) {
                previous.source?.consumers.set(this.outcomes, undefined)
                previous = previous.previous
            }
            this.lastActiveQuestion = previous
        }
        if (node.previous) node.previous.next = node.next
        else this.head = node.next
        if (node.next) node.next.previous = node.previous
        else this.tail = node.previous
        node.source?.consumers.delete(this.outcomes)
        node.state = node.previous = node.next = undefined
        if (isQuestion(node)) this.release()
    }

    releaseQuestion(node) {
        const next = node.next
        this.remove(node)
        this.compact(next)
    }

    grow(length, ctx) {
        if (length <= this.minimum) return
        if (this.widths) {
            // A committed index raises only this fork's floor. Earlier captures
            // keep the original width and its own outstanding questions.
            this.widths = projectedCount(this.widths, 0, ctx, length)
            return
        }
        const node = this.append({ value: length })
        this.compact(node)
    }

    add(bound) {
        this.observeWidths()
        if (bound <= this.minimum) return undefined
        const source = {
            // One contribution per sequence: its counter always invalidates,
            // and an optional node requests active notification of its prefix.
            bound, minimum: 0, consumers: new Map(),
            complete(length) {
                if (source.value !== undefined) return
                source.value = length
                notify(true)
            },
            refine(minimum, maximum) {
                if (source.value !== undefined || source.minimum === minimum && source.bound === maximum) return
                if (minimum === maximum) return source.complete(minimum)
                source.minimum = minimum
                source.bound = maximum
                notify(false)
            },
        }
        function notify(complete) {
            const active = []
            for (const [counter, node] of source.consumers) {
                counter.revision++
                if (node) active.push(node)
            }
            if (complete) source.consumers.clear()
            for (const node of active) node.state?.refresh(node)
        }
        this.append({ source })
        return source
    }

    refresh(start = this.head) {
        if (this.retentions && this.revision === this.outcomes.revision) return
        this.revision = this.outcomes.revision
        const ready = []
        // A subscribed node's preceding sources are subscribed too, so that
        // prefix is current. Lazy readers instead refresh the whole sequence.
        let minimum = start?.previous?.minimum ?? this.baseline
        let maximum = start?.previous?.maximum ?? this.baseline
        for (let node = start; node;) {
            const next = node.next
            if (node.source && node.source.bound <= minimum) {
                this.remove(node)
                node = next
                continue
            }
            if (node.source?.value !== undefined) {
                node.value = node.source.value
                node.source.consumers.delete(this.outcomes)
                node.source = undefined
            }
            minimum = Math.max(minimum, node.value ?? node.source?.minimum ?? 0)
            maximum = Math.max(maximum, node.source?.bound ?? node.value ?? 0)
            node.minimum = minimum
            node.maximum = maximum
            if (node.width) {
                const low = Math.min(minimum, node.limit), high = Math.min(maximum, node.limit)
                const width = node.width
                if (low !== width.low || high !== width.high) ready.push(() => width.narrow(low, high))
                if (low === high) this.remove(node)
            } else if (node.deliver) {
                const answer = LengthState.lengthAnswer(minimum, maximum, node.index, node.limit, node.floor)
                if (answer !== undefined) {
                    const deliver = node.deliver
                    ready.push(() => deliver(answer))
                    this.remove(node)
                }
            } else this.compact(node)
            node = next
        }
        // Finish all list changes before exposing any answer to continuations.
        for (const deliver of ready) deliver()
    }

    compact(node) {
        if (!node || node.source || isQuestion(node)) return
        // Later growth can subsume earlier contributions, but an intervening
        // question still observes its own prefix without that growth.
        while (node.previous && !isQuestion(node.previous) &&
            (node.previous.source?.bound ?? node.previous.value) <= node.value)
            this.remove(node.previous)
        if (node.value <= (node.previous?.minimum ?? this.baseline)) {
            this.remove(node)
        } else if (!node.previous) {
            this.baseline = Math.max(this.baseline, node.value)
            this.remove(node)
        }
    }

    resolve(work, onAnswer, index) {
        const captured = this.capture(work, index)
        return continueGraphTransition(captured?.read ? captured.read() : captured,
            work.operationContext, onAnswer, undefined, work)
    }

    captureExtent(limit, ctx) {
        if (this.widths) return projectedCount(this.widths, 0, ctx, 0, limit)
        const minimum = Math.min(this.minimum, limit), maximum = Math.min(this.maximum, limit)
        if (minimum === maximum) return fixedWidth(minimum)
        if (this.tail?.width && this.tail.limit === limit) return this.tail.width
        const width = LinkedWidth.pending(minimum, maximum, ctx)
        this.append({ width, limit })
        return width
    }

    // Shape has its own completion: deletion can remove a pending placement
    // without deciding whether its preceding entry grew the Array. Capture one
    // ordered question; later contributions cannot change its answer.
    capture(owner, index, limit) {
        let answer = this.answer(index, limit)
        if (answer !== undefined) return answer
        if (this.widths) return captureWidth(this.widths, index, limit, owner)
        const { promise, resolve } = Promise.withResolvers()
        let unregister
        const node = this.append({ index, limit, deliver(value) {
            answer = value
            release()
            resolve(value)
        } })
        function release() {
            unregister?.()
            unregister = undefined
            node.state?.releaseQuestion(node)
        }
        if (owner) unregister = releaseOnClose(owner, release)
        return { read(floor) {
            if (floor > 0 && answer === undefined) {
                node.floor = floor
                if (node.maximum <= floor) node.deliver(floor)
            }
            return answer ?? promise
        }, release }
    }

    fork() {
        if (this.minimum === this.maximum) return this.minimum
        if (this.widths) return new LengthState(this.minimum, this.widths)
        const copy = new LengthState(this.baseline)
        for (let node = this.head; node; node = node.next) {
            if (node.source) copy.append({ source: node.source })
            else if (!isQuestion(node)) copy.compact(copy.append({ value: node.value }))
        }
        return copy
    }
}

export { LengthState }
