export const MAX_COUNT = Number.MAX_SAFE_INTEGER
import { collectInputs, continueGraphTransition } from "./internal-step.js"
import { releaseOnClose } from "./operation-lifecycle.js"
import { markPromiseHandled } from "./thenable-subscription.js"

const clamp = (n, low, high) => Math.max(low, Math.min(high, n))

// A membership question asks whether the width exceeds its index. Keep
// sorted runs of power-of-two capacity. Joining equal runs doubles that
// capacity, so a question moves O(log N) times across selecting a history.
// An offset translates an entire run without visiting its questions.
class WidthQuestions {
    runs = []
    insert(run, rank) {
        while (this.runs[rank]) {
            run = mergeRuns(this.runs[rank], run)
            this.runs[rank++] = undefined
        }
        run.owner = this
        run.rank = rank
        this.runs[rank] = run
        this.changed?.()
    }
    trim(run) {
        if (!run.live) {
            this.runs[run.rank] = undefined
            while (this.runs.length && !this.runs.at(-1)) this.runs.pop()
            if (!this.runs.length) this.onEmpty?.()
        } else if (2 * run.live < run.entries.length) {
            // A single open threshold must not keep a spent run's storage.
            run.entries = run.entries.slice(run.first, run.end).filter(q => q?.deliver)
            run.first = 0
            run.end = run.entries.length
        }
    }
    answer(minimum, maximum) {
        let ready
        for (const run of this.runs) {
            if (!run) continue
            const { entries, offset } = run
            while (run.first < run.end) {
                const q = entries[run.first]
                if (q.deliver && q.index + offset >= minimum) break
                entries[run.first++] = undefined
                if (q.deliver) take(q, true)
            }
            while (run.first < run.end) {
                const q = entries[run.end - 1]
                if (q.deliver && q.index + offset < maximum) break
                entries[--run.end] = undefined
                if (q.deliver) take(q, false)
            }
            this.trim(run)
        }
        // A completed projected length can release its other threshold.
        this.changed?.()
        for (const [deliver, answer] of ready ?? []) deliver(answer)
        function take(q, answer) {
            ;(ready ??= []).push([q.deliver, answer])
            q.run.live--
            q.run = q.deliver = undefined
        }
    }
}
function mergeRuns(a, b) {
    const run = { entries: [], first: 0, offset: 0 }
    while (a.first < a.end || b.first < b.end) {
        const from = b.first === b.end || a.first < a.end &&
            a.entries[a.first].index + a.offset <= b.entries[b.first].index + b.offset ? a : b
        const question = from.entries[from.first++]
        if (question.deliver) {
            question.index += from.offset
            question.run = run
            run.entries.push(question)
        }
    }
    run.end = run.live = run.entries.length
    return run
}

function questionsAt(root) {
    if (root.questions) return root.questions
    const questions = root.questions = new WidthQuestions()
    const remove = !(root instanceof LinkedWidth) && root.watch((lo, hi) => questions.answer(lo, hi))
    questions.release = root.cuts?.observeQuestions(root, questions)
    questions.onEmpty = () => { root.questions = undefined; if (remove) remove(); questions.release?.() }
    return questions
}

// Inside a projection's unsaturated interval, y > i means x > i - offset.
export function watchWidthIndex(width, index, deliver) {
    const root = width instanceof LinkedWidth ? width.root() : width
    if (root !== width) index -= width.offset
    if (root instanceof ConcatWidths) return root.watchIndex(index, deliver)
    return registerQuestion(questionsAt(root), index, deliver)
}

function registerQuestion(questions, index, deliver) {
    const q = { index, deliver }
    const run = q.run = { entries: [q], first: 0, end: 1, live: 1, offset: 0 }
    questions.insert(run, 0)
    return () => {
        if (!q.run) return
        const run = q.run
        q.run = q.deliver = undefined
        run.live--
        run.owner.trim(run)
        run.owner.changed?.()
    }
}

export function widthInRange(width, index, owner) {
    if (index < width.minimum) return true
    if (index >= width.maximum) return false
    if (owner) return captureWidth(width, index, undefined, owner).read()
    const { promise, resolve } = Promise.withResolvers()
    watchWidthIndex(width, index, resolve)
    return promise
}

function forwardQuestions(questions, width) {
    questions.release?.()
    questions.onEmpty = undefined
    questions.answer(width.minimum, width.maximum)
    if (!questions.runs.length) return
    const root = width instanceof LinkedWidth ? width.root() : width
    const target = questionsAt(root), offset = root === width ? 0 : width.offset
    for (const run of questions.runs) if (run) {
        run.offset -= offset
        target.insert(run, run.rank)
    }
    questions.runs.length = 0
}

// In coordinates relative to fixed appends/drops, a cut with deletion
// range [d,k] maps the lower bound to max(low,l-k) and the upper bound
// to clamp(h-d,base,high). An index write can supply a floor even to the
// upper bound. Without one, base is -Infinity. These maps compose into
// one numeric block per binary size without retaining any Array data.
class BlockQuestions extends WidthQuestions {
    byIndex = new Map()
    watch(index, read) {
        let waiting = this.byIndex.get(index)
        if (!waiting) {
            waiting = new Set()
            this.byIndex.set(index, waiting)
            const remove = registerQuestion(this, index, answer => {
                this.byIndex.delete(index)
                waiting.stop = undefined
                for (const ticket of waiting) {
                    const deliver = ticket.read
                    ticket.read = ticket.waiting = undefined
                    deliver(answer)
                }
                waiting.clear()
            })
            waiting.stop = () => { this.byIndex.delete(index); remove() }
        }
        const ticket = { read, waiting }
        waiting.add(ticket)
        return releaseBlockQuestion.bind(undefined, ticket)
    }
}

function releaseBlockQuestion(ticket) {
    const waiting = ticket.waiting
    if (!waiting) return
    ticket.read = ticket.waiting = undefined
    waiting.delete(ticket)
    if (!waiting.size) waiting.stop?.()
}

class CutBlock {
    constructor(low, high, loss, base = -Infinity) {
        this.low = low; this.high = high; this.loss = loss
        this.base = base
        this.removed = 0
        this.uses = 0
    }
    static join(left, right) {
        const block = new CutBlock()
        block.left = left; block.right = right
        block.compose()
        if (left.fixed && right.fixed) block.seal()
        return block
    }
    compose(pending) {
        const { left, right } = this
        this.update(Math.max(right.low, left.low - right.loss), clamp(left.high - right.removed, right.base, right.high),
            sumWidths(left.loss, right.loss), pending, sumWidths(left.removed, right.removed),
            clamp(left.base - right.removed, right.base, right.high))
    }
    // Reverse links exist only while an undecided capture uses the block.
    // A held early cut cannot keep obsolete branches or later readers alive.
    retain(parent) {
        if (parent) (this.parents ??= new Set()).add(parent)
        if (!this.uses++ && this.left) { this.left.retain(this); this.right.retain(this) }
    }
    release(parent) {
        if (parent) this.parents.delete(parent)
        if (--this.uses) return
        if (this.left) { this.left.release(this); this.right.release(this) }
        this.stop?.()
        this.stop = undefined
    }
    seal() {
        if (this.fixed) return
        this.fixed = true
        this.stop?.()
        this.stop = undefined
        if (this.left) {
            if (this.uses) { this.left.release(this); this.right.release(this) }
            this.left = this.right = undefined
        }
        for (const parent of this.parents ?? [])
            if (parent.left.fixed && parent.right.fixed) parent.seal()
    }
    update(low, high, loss, pending, removed, base) {
        if (low === this.low && high === this.high && loss === this.loss && removed === this.removed && base === this.base) return
        this.low = low; this.high = high; this.loss = loss; this.removed = removed
        this.base = base
        for (const parent of this.parents ?? []) parent.compose(pending)
        if (this.rangeQuestions?.runs.length || this.lossQuestions?.runs.length || this.baseQuestions?.runs.length || this.readers?.size)
            pending.push([() => {
                this.rangeQuestions?.answer(this.low, this.high)
                this.lossQuestions?.answer(this.removed, this.loss)
                this.baseQuestions?.answer(-Infinity, this.base)
                for (const read of this.readers ?? []) read(this.low, this.high, pending)
            }])
    }
    watch(read) {
        const readers = this.readers ??= new Set()
        readers.add(read)
        return () => readers.delete(read)
    }
}

class CutBounds {
    constructor(low, high, loss, previous, shift, source, floor = -Infinity) {
        this.source = previous && source
        this.shift = shift
        this.floor = floor - shift
        this.leaf = new CutBlock(low - shift, high - shift, loss, this.floor)
        let rest = previous?.blocks, bound = this.leaf, count = 1
        while (rest?.count === count) {
            bound = CutBlock.join(rest.bound, bound)
            count *= 2
            rest = rest.rest
        }
        this.blocks = { bound, count, rest }
        for (let b = this.blocks; b; b = b.rest) b.bound.retain()
    }
    get maximum() {
        let high = Infinity, base = -Infinity, removed = 0
        for (let block = this.blocks; block; block = block.rest) {
            high = clamp(block.bound.high - removed, base, high)
            base = clamp(block.bound.base - removed, base, high)
            removed = sumWidths(removed, block.bound.removed)
        }
        return high + this.shift
    }
    get minimum() {
        let low = -Infinity, loss = 0
        for (let block = this.blocks; block; block = block.rest) {
            low = Math.max(low, block.bound.low - loss)
            loss = sumWidths(loss, block.bound.loss)
        }
        return low + this.shift
    }
    record(low, high, active, loss = this.leaf.loss, removed = this.leaf.removed) {
        const pending = active ?? []
        this.leaf.update(low - this.shift, high - this.shift, loss, pending, removed, Math.min(high - this.shift, this.floor - removed))
        if (!active) drainWidthUpdates(pending)
    }
    select(width, active, knownLoss) {
        const source = this.source
        this.source = undefined
        for (let b = this.blocks; b; b = b.rest) b.bound.release()
        this.blocks = undefined
        if (!this.leaf.uses) return
        const lo = width.minimum, hi = width.maximum
        const fixedLoss = source && lo !== hi ? knownLoss ?? affineDeletion(source, width, lo, hi) : undefined
        this.record(lo, hi, active, fixedLoss ?? this.leaf.loss, fixedLoss ?? 0)
        if (lo === hi || fixedLoss !== undefined) this.leaf.seal()
        else this.leaf.stop = width.watch((lo, hi, queue) => {
            this.record(lo, hi, queue)
            if (lo === hi) this.leaf.seal()
        })
    }
    watch(update) {
        const removes = []
        for (let block = this.blocks; block; block = block.rest)
            if (!block.bound.fixed) removes.push(block.bound.watch(update))
        return () => { while (removes.length) removes.pop()() }
    }
    thresholds(update, first, last) {
        const removes = [], growth = [], shrink = [], terms = []
        const above = present => { if (present) update() }
        const below = present => { if (!present) update() }
        let laterLoss = 0, removed = 0, unknownLoss = false
        for (let block = this.blocks; block; block = block.rest) {
            const bound = block.bound
            const floor = first - this.shift + laterLoss
            const capRoom = bound.fixed ? 0 : bound.high - bound.low
            const gap = bound.high - removed - (last - this.shift)
            let allowance = thresholdAllowance(gap, [...growth, capRoom])
            const floorAllowance = unknownLoss ? Infinity :
                thresholdAllowance(floor - bound.low + 1, [...shrink, capRoom])
            const ceiling = bound.high - allowance - 1
            const rising = bound.low + floorAllowance
            const range = (index, read) => (bound.rangeQuestions ??= new BlockQuestions()).watch(index, read)
            if (capRoom > allowance)
                removes.push(range(ceiling, rising === ceiling ? update : below))
            if (capRoom > floorAllowance && rising !== ceiling) removes.push(range(rising, above))
            // A floor-raising write also clamps the upper projection. Its
            // floor can cease to cover the question before the cap is exact.
            const baseGap = bound.base - removed - (last - this.shift)
            if (baseGap > 0) {
                const share = thresholdAllowance(baseGap, [...growth, bound.fixed ? 0 : Infinity])
                if (!bound.fixed)
                    removes.push((bound.baseQuestions ??= new BlockQuestions()).watch(bound.base - share - 1, below))
                allowance = Math.min(allowance, share)
            }
            // Below the cap every deletion budget in the block is known.
            // An earlier floor then has a fixed translation through it.
            if (block.rest && !bound.fixed && laterLoss < MAX_COUNT && bound.loss === MAX_COUNT)
                removes.push((bound.lossQuestions ??= new BlockQuestions()).watch(MAX_COUNT - 1, below))
            // Before any affine deletion in this block, cap questions are
            // exact in their original coordinates. Wake once to rebase them.
            if (block.rest && !bound.fixed && !bound.removed && bound.loss)
                removes.push((bound.lossQuestions ??= new BlockQuestions()).watch(0, above))
            growth.push(bound.fixed || !bound.removed ? 0 : bound.loss - bound.removed)
            shrink.push(bound.fixed ? 0 : bound.loss - bound.removed)
            terms.push({ bound, allowance, floorAllowance })
            unknownLoss ||= bound.loss === MAX_COUNT
            laterLoss = sumWidths(laterLoss, bound.loss)
            removed = sumWidths(removed, bound.removed)
        }
        let allowance = Infinity, floorAllowance = Infinity
        while (terms.length) {
            const term = terms.pop(), { bound } = term
            if (growth.pop() > allowance)
                removes.push((bound.lossQuestions ??= new BlockQuestions()).watch(bound.removed + allowance, above))
            if (shrink.pop() > floorAllowance)
                removes.push((bound.lossQuestions ??= new BlockQuestions()).watch(bound.loss - floorAllowance - 1, below))
            allowance = Math.min(allowance, term.allowance)
            floorAllowance = Math.min(floorAllowance, term.floorAllowance)
        }
        return () => { while (removes.length) removes.pop()() }
    }
    observeQuestions(width, questions) {
        let release, first, last
        const stop = () => { release?.(); release = first = last = undefined }
        const check = () => { stop(); questions.answer(width.minimum, width.maximum) }
        questions.changed = () => {
            let lo = Infinity, hi = -Infinity
            for (const run of questions.runs) {
                if (!run) continue
                lo = Math.min(lo, run.entries[run.first].index + run.offset)
                hi = Math.max(hi, run.entries[run.end - 1].index + run.offset)
            }
            if (lo === first && hi === last) return
            stop()
            if (lo === Infinity) return
            first = lo; last = hi
            release = this.thresholds(check, lo, hi)
        }
        return () => { stop(); questions.changed = undefined }
    }
}

// A cap can fall or later guaranteed deletions can grow. Dually, a floor
// can rise or later possible deletions can shrink.
// Divide the available slack among changes that can still contribute. A
// smaller finite contribution can be ignored in full before redistributing
// its unused share. Only a crossed threshold needs another look at the prefix.
function thresholdAllowance(gap, rooms) {
    rooms.sort((a, b) => a - b)
    let slack = Math.max(0, gap - 1)
    for (let i = 0; i < rooms.length; i++) {
        const share = Math.floor(slack / (rooms.length - i))
        if (rooms[i] > share) return share
        slack -= rooms[i]
    }
    return Infinity
}

// Over the whole still-possible domain, two unsaturated offsets of the
// same producer differ by a constant. The selected cut can publish that
// deletion once even if its predecessor never becomes exact.
function affineDeletion(source, width, low, high) {
    const root = source instanceof LinkedWidth ? source.root() : source
    const target = width instanceof LinkedWidth ? width.root() : width
    const loss = source.minimum - low
    if (root === target && high - low === source.maximum - source.minimum &&
        loss === (root === source ? 0 : source.offset) - (root === width ? 0 : width.offset)) return loss
}

// A selected width and a clamped offset share one numeric source. Compose
// their projections when following a decided path. Neither bounds nor
// subscriptions need the layout or its values.
export class LinkedWidth {
    constructor(minimum, maximum) {
        this.low = minimum
        this.high = maximum
        this.offset = 0
    }
    static pending(minimum, maximum, ctx) {
        const width = new LinkedWidth(minimum, maximum)
        if (minimum === maximum) width.length = minimum
        else {
            const { promise, resolve } = Promise.withResolvers()
            publishWidthLength(width, promise, ctx)
            width.resolve = resolve
        }
        return width
    }
    project(n) { return clamp(n + this.offset, this.low, this.high) }
    root() {
        let part = this, path
        while (part.source instanceof LinkedWidth && part.source.source) {
            ;(path ??= []).push(part)
            part = part.source
        }
        while (path?.length) {
            const outer = path.pop(), inner = outer.source
            const low = outer.project(inner.low), high = outer.project(inner.high)
            // A nonconstant composite maps two legal adjacent widths to
            // legal adjacent widths, so its signed offset is a safe integer.
            outer.offset = low === high ? 0 : outer.offset + inner.offset
            outer.low = low
            outer.high = high
            outer.source = low === high ? undefined : inner.source
        }
        return this.source ?? this
    }
    get minimum() {
        const root = this.root()
        return root === this ? this.cuts?.minimum ?? this.low : this.project(root.minimum)
    }
    get maximum() {
        const root = this.root()
        return root === this ? this.cuts?.maximum ?? this.high : this.project(root.maximum)
    }
    inheritBounds(source, deletion, possibleFloor = 0) {
        const root = source instanceof LinkedWidth ? source.root() : source
        const previous = root.cuts
        const low = source.minimum, high = source.maximum
        const offset = root === source ? 0 : source.offset
        const shift = previous && previous.shift + offset
        // Keep translated endpoints, differences and threshold gaps exact.
        // A saturated or very large projection starts in its own coordinates.
        if (low === high || !previous || Math.abs(shift) > MAX_COUNT / 4 || high > MAX_COUNT / 4 ||
            high < root.maximum + offset) {
            this.cuts = new CutBounds(this.low, this.high, deletion(), undefined, 0, source)
            if (low === high) return
            return source.watch((lo, hi, active) => {
                this.narrow(Math.max(0, lo - deletion()), Math.max(hi, possibleFloor), active)
            })
        }
        const floor = low > root.minimum + offset ? low : -Infinity
        this.cuts = new CutBounds(this.low, this.high, deletion(), previous, shift, source, floor)
        return watchExactWidth(source, n => this.narrow(Math.max(0, n - deletion()), Math.max(n, possibleFloor)))
    }
    // An open indexed entry can raise the upper bound before it commits a
    // floor. It composes with the same cut history as a later splice.
    static indexGrowth(source, bound, ctx) {
        if (bound <= source.minimum) return { width: source, complete() {} }
        const width = LinkedWidth.pending(source.minimum, Math.max(source.maximum, bound), ctx)
        const stop = width.inheritBounds(source, () => 0, bound)
        const cuts = width.cuts, floor = cuts.floor
        cuts.floor = Math.max(floor, bound - cuts.shift)
        cuts.record(width.low, width.high)
        let open = true
        let stopFloor = source.maximum >= bound && watchWidthIndex(source, bound - 1, present => {
            if (present) complete(0)
        })
        function complete(length) {
            if (!open) return
            open = false
            stop?.()
            if (stopFloor) stopFloor()
            stopFloor = undefined
            cuts.floor = Math.max(floor, length ? length - cuts.shift : -Infinity)
            width.select(projectedCount(source, 0, ctx, length), undefined, 0)
        }
        return { width, complete }
    }
    refineDeletion(source, loss) {
        this.narrow(Math.max(0, source.minimum - loss), source.maximum, undefined, loss)
    }
    watch(update) {
        const reader = { width: this, update, low: this.minimum, high: this.maximum }
        reader.deliver = (lo, hi, pending) => {
            if (lo === reader.low && hi === reader.high) reader.update?.(lo, hi, pending)
        }
        attachReader(reader)
        return () => { reader.remove?.(); reader.update = undefined }
    }
    select(width, active, knownLoss) {
        const pending = active ?? []
        const low = width.minimum, high = width.maximum
        if (this.cuts) {
            const cuts = this.cuts
            this.cuts = undefined
            cuts.select(width, pending, knownLoss)
        }
        this.low = low
        this.high = high
        if (low !== high) this.source = width
        if (this.questions) {
            const questions = this.questions
            this.questions = undefined
            forwardQuestions(questions, width)
        }
        const waiting = this.waiting
        this.waiting = undefined
        for (const reader of waiting ?? []) {
            reader.remove?.()
            reader.remove = undefined
            if (!reader.update) continue
            attachReader(reader)
            notifyReader(reader, pending)
        }
        if (low === high) this.length = low
        this.resolve?.(low === high ? low : width.length)
        this.resolve = undefined
        if (!active) drainWidthUpdates(pending)
    }
    narrow(low, high, active, loss = this.cuts?.leaf.loss) {
        if (low === this.low && high === this.high && loss === this.cuts?.leaf.loss) return
        this.low = low
        this.high = high
        const pending = active ?? []
        if (this.cuts) this.cuts.record(low, high, pending, loss)
        else {
            this.questions?.answer(low, high)
            for (const reader of this.waiting ?? []) notifyReader(reader, pending)
        }
        if (low === high) { this.length = low; this.resolve?.(low); this.resolve = this.waiting = undefined }
        if (!active) drainWidthUpdates(pending)
    }
}

function attachReader(reader) {
    if (reader.width.minimum === reader.width.maximum) return
    const root = reader.width.root()
    if (root instanceof LinkedWidth) {
        const waiting = root.waiting ??= new Set()
        waiting.add(reader)
        const stop = root.cuts?.watch((_lo, _hi, active) => notifyReader(reader, active))
        reader.remove = () => { waiting.delete(reader); stop?.() }
    } else reader.remove = root.watch((_lo, _hi, active) => notifyReader(reader, active))
}

function notifyReader(reader, active) {
    if (!reader.update) return
    const low = reader.width.minimum, high = reader.width.maximum
    if (low === reader.low && high === reader.high) return
    reader.low = low
    reader.high = high
    if (low === high) reader.remove?.()
    if (active) active.push([reader.deliver, low, high])
    else reader.update(low, high)
}

export function drainWidthUpdates(pending) {
    for (let i = 0; i < pending.length; i++) {
        const [update, lo, hi] = pending[i]
        pending[i] = undefined
        update(lo, hi, pending)
    }
}

// Observe the numeric producer at its own boundary. An unrelated operation
// can remove its exact reader while the producer is still pending.
export function publishWidthLength(width, length, ctx) {
    width.length = length
    if (typeof length === "number") return
    const receipt = width.exact = {}
    markPromiseHandled(continueGraphTransition(length, ctx, n => {
        receipt.value = n
        const waiting = receipt.waiting
        receipt.waiting = undefined
        for (const read of waiting ?? []) read(n)
    }), ctx)
}

export function watchExactWidth(width, deliver) {
    if (width.observeExact) return width.observeExact(deliver)
    if (typeof width.length === "number") { deliver(width.length); return }
    const lo = width.minimum
    if (lo === width.maximum) { deliver(lo); return }
    const receipt = width.exact
    if (receipt.value !== undefined) { deliver(receipt.value); return }
    ;(receipt.waiting ??= new Set()).add(deliver)
    return () => receipt.waiting?.delete(deliver)
}

function watchProjectedLength(source, offset, floor, ceiling, deliver) {
    const lo = clamp(source.minimum + offset, floor, ceiling), hi = clamp(source.maximum + offset, floor, ceiling)
    if (lo === hi) { deliver(lo); return }
    let fromFloor, fromCeiling, fromLength
    if (source.minimum + offset < floor) fromFloor = watchWidthIndex(source, floor - offset, above => { if (!above) finish(floor) })
    if (source.maximum + offset > ceiling) fromCeiling = watchWidthIndex(source, ceiling - offset - 1, above => { if (above) finish(ceiling) })
    fromLength = watchExactWidth(source, n => finish(clamp(n + offset, floor, ceiling)))
    return release
    function finish(n) {
        if (!deliver) return
        const read = deliver
        release()
        read(n)
    }
    function release() {
        fromFloor?.(); fromCeiling?.(); fromLength?.()
        fromFloor = fromCeiling = fromLength = deliver = undefined
    }
}

export function widthAnswer(width, index, limit = MAX_COUNT, floor = 0) {
    const lo = width.minimum, hi = width.maximum
    if (index === undefined) return hi <= floor ? floor : lo >= limit ? limit : lo === hi ? lo : undefined
    return index < lo ? true : index >= hi ? false : undefined
}

export function resolveWidth(width, work, onAnswer, index) {
    const answer = widthAnswer(width, index)
    if (answer !== undefined) return onAnswer(answer)
    const captured = captureWidth(width, index, undefined, work)
    return continueGraphTransition(captured.read(), work.operationContext, onAnswer, undefined, work)
}

// The immutable numeric capture has its own use. A later write can fork or
// extend the Array's length state while this question follows the old width.
export function captureWidth(width, index, limit, owner) {
    const { promise, resolve } = Promise.withResolvers()
    let answer, unwatch, unregister
    const deliver = n => { answer = n; release(); resolve(n) }
    unwatch = index === undefined ? watchProjectedLength(width, 0, 0, limit ?? MAX_COUNT, deliver) :
        watchWidthIndex(width, index, deliver)
    if (owner && answer === undefined) unregister = releaseOnClose(owner, release)
    // A negative search bound can supply its floor after conversion. Reuse
    // the issued capture even if the original Array has since changed.
    return { read(floor) {
        if (floor > 0 && answer === undefined) {
            unwatch()
            if (width.maximum <= floor) deliver(floor)
            else unwatch = watchProjectedLength(width, 0, floor, limit ?? MAX_COUNT, deliver)
        }
        return answer ?? promise
    }, release }
    function release() {
        unwatch?.(); unregister?.()
        unwatch = unregister = undefined
    }
}

export function fixedWidth(n) { return { minimum: n, maximum: n, length: n, watch() {} } }

export function projectedCount(source, offset, ctx, floor = 0, ceiling = MAX_COUNT) {
    const lo = source.minimum, hi = source.maximum
    const minimum = clamp(lo + offset, floor, ceiling), maximum = clamp(hi + offset, floor, ceiling)
    if (minimum === maximum) return fixedWidth(minimum)
    const affine = maximum - minimum === hi - lo
    if (affine && !offset) return source
    const width = new LinkedWidth(minimum, maximum)
    width.source = source
    width.offset = offset
    width.observeExact = deliver => {
        const lo = width.minimum, hi = width.maximum
        if (lo === hi) { deliver(lo); return }
        return watchProjectedLength(width.root(), width.offset, width.low, width.high, deliver)
    }
    Object.defineProperty(width, "length", { configurable: true, get() {
        const lo = width.minimum
        if (lo === width.maximum) return lo
        const { promise, resolve } = Promise.withResolvers()
        Object.defineProperty(width, "length", { value: promise, writable: true, configurable: true })
        publishWidthLength(width, promise, ctx)
        width.observeExact(resolve)
        return promise
    } })
    return width
}

export const sumWidths = (a, b) => a + Math.min(MAX_COUNT - a, b)

// A prefix of an append history is a list of disjoint power-of-two blocks.
// One delivered width updates its enclosing blocks. Earlier captures can
// read their own total without subscribing every historical prefix.
class ConcatWidths {
    constructor(left, right, ctx) {
        let rest = left.blocks ?? { count: 1, width: left }
        let width = right, count = 1
        while (rest?.count === count) {
            width = sumExtent(rest.width, width, ctx)
            count *= 2
            rest = rest.rest
        }
        this.blocks = { count, width, rest }
        if (rest) publishWidthLength(this, prefixLength(this.blocks, ctx), ctx)
        else { this.length = width.length; this.exact = width.exact }
    }
    total(edge) {
        let n = 0
        for (let block = this.blocks; block && n < MAX_COUNT; block = block.rest) n = sumWidths(n, block.width[edge])
        return n
    }
    get minimum() { return this.total("minimum") }
    get maximum() { return this.total("maximum") }
    // A question about one prefix does not need every intermediate sum.
    // Subscribe the balanced blocks only to changes that could cross it.
    watchIndex(index, deliver) {
        const blocks = [], removes = []
        for (let block = this.blocks; block; block = block.rest) blocks.push(block.width)
        blocks.reverse()
        const clear = () => { while (removes.length) removes.pop()() }
        const check = () => {
            if (!deliver) return
            clear()
            const low = this.minimum, high = this.maximum
            if (index < low || index >= high) {
                const done = deliver
                deliver = undefined
                done(index < low)
                return
            }
            const rooms = blocks.map(w => w.maximum - w.minimum)
            const rise = thresholdAllowance(index - low + 1, rooms.slice())
            // A single large block can prevent the upper bound from crossing.
            // Prefer the oldest, largest shared block on a prefix history.
            const obstacle = blocks.find(w => w.maximum > index - (low - w.minimum))
            const fall = obstacle ? Infinity : thresholdAllowance(high - index, rooms)
            const above = yes => { if (yes) check() }
            const below = yes => { if (!yes) check() }
            for (const w of blocks) {
                const room = w.maximum - w.minimum
                if (room > rise) removes.push(watchWidthIndex(w, w.minimum + rise, above))
                if (w === obstacle) removes.push(watchWidthIndex(w, index - (low - w.minimum), below))
                else if (room > fall) removes.push(watchWidthIndex(w, w.maximum - fall - 1, below))
            }
        }
        check()
        return () => { deliver = undefined; clear() }
    }
    watch(update) {
        const removes = []
        let low = this.minimum, high = this.maximum
        const release = () => { update = undefined; while (removes.length) removes.pop()() }
        const changed = (_lo, _hi, active) => {
            const minimum = this.minimum, maximum = this.maximum
            if (!update || low === minimum && high === maximum) return
            low = minimum; high = maximum
            const notify = update
            if (low === high) release()
            notify(low, high, active)
        }
        for (let block = this.blocks; block && low !== high; block = block.rest) {
            const remove = block.width.watch(changed)
            if (remove) removes.push(remove)
        }
        return release
    }
}
function prefixLength(blocks, ctx) {
    let widths = []
    for (let block = blocks; block; block = block.rest) widths.push(block.width)
    if (widths.reduce((n, w) => sumWidths(n, w.maximum), 0) < MAX_COUNT)
        return collectInputs(widths.map(w => w.length), ctx, counts => counts.reduce(sumWidths, 0))
    const { promise, resolve } = Promise.withResolvers()
    const receipts = [], thresholds = []
    let remaining = widths.length, sum = 0
    for (const width of widths) {
        const remove = watchExactWidth(width, n => {
            sum = sumWidths(sum, n)
            if (!--remaining || sum === MAX_COUNT) finish(sum)
        })
        if (!widths) break
        if (remove) receipts.push(remove)
    }
    watchGrowth(true)
    return promise

    function finish(n) {
        if (!widths) return
        widths = undefined
        while (receipts.length) receipts.pop()()
        while (thresholds.length) thresholds.pop()()
        resolve(n)
    }
    // If the sum reaches the cap, at least one open block has grown by
    // its share of the remaining distance. Small changes below every
    // threshold cannot affect the answer for this historical prefix.
    function watchGrowth(reached) {
        if (!reached || !widths) return
        while (thresholds.length) thresholds.pop()()
        let minimum = 0, open = 0
        for (const w of widths) {
            minimum = sumWidths(minimum, w.minimum)
            if (w.minimum !== w.maximum) open++
        }
        if (minimum === MAX_COUNT || !open) return finish(minimum)
        const step = Math.ceil((MAX_COUNT - minimum) / open)
        for (const w of widths) if (w.maximum - w.minimum >= step)
            thresholds.push(watchWidthIndex(w, w.minimum + (step - 1), watchGrowth))
    }
}

export function sumExtent(a, b, ctx, trackPrefix = false, owner) {
    if (trackPrefix) return new ConcatWidths(a, b, ctx)
    if (a.minimum === a.maximum) return projectedCount(b, a.minimum, ctx)
    if (b.minimum === b.maximum) return projectedCount(a, b.minimum, ctx)
    const minimum = sumWidths(a.minimum, b.minimum), maximum = sumWidths(a.maximum, b.maximum)
    if (minimum === maximum) return fixedWidth(minimum)
    const count = LinkedWidth.pending(minimum, maximum, ctx)
    let unregister
    function changed(_lo, _hi, active) {
        if (!count.resolve) return
        const lo = sumWidths(a.minimum, b.minimum), hi = sumWidths(a.maximum, b.maximum)
        if (lo !== hi && a.minimum !== a.maximum && b.minimum !== b.maximum)
            return count.narrow(lo, hi, active)
        stopA?.(); stopB?.(); unregister?.()
        count.select(lo === hi ? fixedWidth(lo) : a.minimum === a.maximum ?
            projectedCount(b, a.minimum, ctx) : projectedCount(a, b.minimum, ctx), active)
    }
    const stopA = a.watch(changed), stopB = b.watch(changed)
    if (owner) unregister = releaseOnClose(owner, () => { stopA?.(); stopB?.() })
    return count
}
