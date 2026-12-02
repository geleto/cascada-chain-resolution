import { isLogicalArray } from "./array-view.js"
import { join, mapLayout, MAX_COUNT, placementCounts, span, structuralPlacement } from "./array-layout.js"
import { PendingFailure, placementValue, resolvePlacementPresence, resolvePresentPlacement, resolveVisiblePlacement } from "./property-versions.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import * as steps from "./internal-step.js"
import * as values from "./language-values.js"
import * as errors from "./error.js"

const UNREAD = 0, PRESENCE_PENDING = 1, PRESENCE_READY = 2, VALUE_PENDING = 3, VALUE_READY = 4
const discarded = { value: undefined, present: true }

// One physical representation has one placement capture. Depth requests only
// extend which captured roots must be classified. Available discovery is FIFO,
// so short ready paths establish their larger depth budget before longer paths.
class FlatCapture {
    sources = new WeakMap()
    nodes = []
    queue = []
    waiting = 0
    draining = false
    finished = false

    constructor(work, read, output) { this.work = work; this.read = read; this.output = output }

    start(array, depth) {
        this.root = this.receive(array, depth)
        this.drain()
        if (this.finished) return this.root
        this.completion = Promise.withResolvers()
        return this.completion.promise
    }

    receive(array, depth) {
        let node = this.sources.get(array)
        if (!node) {
            node = { source: array, depth }
            this.sources.set(array, node)
            this.nodes.push(node)
            this.enqueue(node)
        } else this.request(node, depth)
        return node
    }

    request(node, depth) {
        if (depth <= node.depth) return
        node.depth = depth
        this.enqueue(node)
    }

    enqueue(node) {
        if (node.queued) return
        node.queued = true
        this.queue.push(node)
    }

    follow(result, callback) {
        const { work } = this
        const transition = steps.continueGraphTransition(result, work.operationContext, callback, undefined, work)
        if (!values.isPending(transition, work.operationContext)) return
        this.waiting++
        const drained = steps.continueGraphTransition(transition, work.operationContext, () => {
            this.waiting--
            this.drain()
        }, undefined, work)
        markPromiseHandled(drained, work.operationContext)
        return drained
    }

    drain() {
        if (this.draining || this.finished || !this.work.open) return
        this.draining = true
        try {
            for (let index = 0; index < this.queue.length; index++) {
                const node = this.queue[index]
                this.queue[index] = undefined
                node.queued = false
                if (node.parts) this.extend(node)
                else if (node.source) this.initialize(node)
            }
            this.queue.length = 0
            if (!this.waiting) {
                for (const node of this.nodes) {
                    node.parts = node.parts.filter(record => record.present)
                    for (const record of node.parts) record.input = record.wait = record.visibleWait = undefined
                }
                this.finished = true
                this.completion?.resolve(this.root)
            }
        } finally { this.draining = false }
    }

    initialize(node) {
        const input = this.read(node.source)
        node.source = undefined
        const parts = new Map()
        node.parts = []
        const slot = p => {
            let record = parts.get(p)
            if (!record) {
                record = errors.isPoisonError(p) ? { error: p, present: true, state: VALUE_READY } : { input: p, state: UNREAD }
                parts.set(p, record)
                node.parts.push(record)
            }
            return record
        }
        if (input.partialOrder) {
            node.open = true
            node.order = input.partialOrder(slot, (signal, select) => {
                if (!values.isPending(signal, this.work.operationContext)) return select(signal)
                const region = {}
                region.wait = this.follow(signal, value => {
                    if (!node.open) return
                    region.order = select(value)
                    this.enqueue(node)
                })
                return span(1, { region })
            })
            this.enqueue(node)
        }
        node.wait = this.follow(input.partialOrder ? input.ready : input, captured => {
            const layout = errors.isPoisonError(captured) ? span(1, captured) : captured
            for (const [p, count] of placementCounts(layout)) if (p) slot(p).count = count
            node.order = mapLayout(layout, leaf => leaf.left ? undefined :
                parts.has(leaf.placement) ? span(leaf.length, parts.get(leaf.placement)) : span(0))
            node.open = false
            this.enqueue(node)
        })
    }

    extend(node) {
        const { work } = this
        const first = node.extendedDepth === node.depth ? node.extended : 0
        node.extendedDepth = node.depth
        for (let index = first; index < node.parts.length; index++) {
            const record = node.parts[index]
            if (node.depth > 0 && record.state < VALUE_PENDING) {
                record.state = VALUE_PENDING
                record.wait = this.follow(resolvePresentPlacement(record.input, work.operationContext, p => p), placement => {
                    record.state = VALUE_READY
                    record.present = placement.present !== false
                    // A pending version has now selected its terminal value.
                    if (record.present) record.placement = this.output(placement) ?? discarded
                    record.input = undefined
                    if (!record.present) return
                    // The same captured slot can also occur at depth zero.
                    // Collect its visible cause without replacing repair data.
                    if (placement.ownFailure instanceof PendingFailure) {
                        record.visibleWait = this.follow(resolveVisiblePlacement(placement, work.operationContext, p => placementValue(p)), error => {
                            record.error = error
                        })
                        return
                    }
                    const value = placementValue(placement)
                    if (errors.isPoisonError(value)) record.error = value
                    else if (isLogicalArray(value, work.operationContext)) record.child = this.receive(value, node.depth - 1)
                })
            } else if (record.state === UNREAD) {
                record.state = PRESENCE_PENDING
                record.wait = this.follow(resolvePlacementPresence(record.input, work.operationContext, p => p), placement => {
                    record.present = placement.present !== false
                    if (record.state === PRESENCE_PENDING) {
                        record.state = PRESENCE_READY
                        if (record.present) record.placement = this.output(placement) ?? discarded
                    }
                    if (this.root.depth <= 1) record.input = undefined
                })
            } else if (record.child) this.request(record.child, node.depth - 1)
        }
        node.extended = node.parts.length
    }

    release() {
        this.nodes.length = this.queue.length = 0
        this.root = this.sources = this.completion = this.read = this.output = undefined
    }
}

function finiteFlatLayout(array, depth, spent, work, read, output) {
    const capture = new FlatCapture(work, read, output)
    let plan, position, memo, saturated
    const markers = new Set()
    const root = capture.start(array, depth - spent)
    const ready = steps.continueGraphTransition(root, work.operationContext, root => {
        try { return flatLayout(root, depth, spent) }
        finally { capture.release(); plan = memo = undefined; markers.clear() }
    }, undefined, work)
    if (!values.isPending(root, work.operationContext)) return { ready }
    function prefix(offset) {
        let layout = span(0)
        while (!capture.finished) {
            if (!plan) {
                plan = flatLayout(capture.root, depth, spent, work.operationContext, markers).layout
                saturated = plan.length === MAX_COUNT
                position = offset + layout.length
                memo = new Map()
            }
            const part = readFlatWord(restrictWord(plan, position, plan.length), memo)
            layout = join(layout, part.layout)
            position += part.consumed
            if (part.refine) {
                // Replace only this opaque occurrence. Its known prefix has
                // already been published; later occurrences keep their budgets.
                plan = join(part.refine, restrictWord(plan, position + 1, plan.length))
                position = 0
                continue
            }
            if (!part.wait && position === plan.length && saturated && offset + layout.length < MAX_COUNT) {
                // Opaque terms can disappear. A formerly saturated word may
                // then expose output beyond its old abstract-symbol limit.
                plan = memo = undefined
                continue
            }
            if (!part.rebuild) return { layout, markers, wait: part.wait }
            // A formerly opaque edge exposed new depth-sensitive structure.
            // Everything before it has already produced a stable output.
            plan = memo = undefined
        }
        return { layout, markers }
    }
    return { ready, prefix }
}

// The word is a shared rope. Memoize completed subwords and resume at the
// first unfinished term without rescanning earlier or unrelated placements.
function readFlatWord(word, memo, offset = []) {
    let entry = memo.get(word)
    if (!entry) {
        memo.set(word, entry = { dynamic: wordHasTerms(word), results: new Map() })
    }
    const key = entry.dynamic ? offset.join("") : ""
    if (entry.stable && (!entry.stable.limit || compareDepth(offset, entry.stable.limit) <= 0)) return entry.stable
    if (entry.results.has(key)) return entry.results.get(key)
    let result
    const shifted = word.placement?.flatShift
    if (shifted) {
        const next = addDepth(offset, shifted.offset), length = shifted.word.length
        const count = Math.floor(word.length / length), rest = word.length % length
        const part = readFlatWord(count ? shifted.word : restrictWord(shifted.word, 0, rest), memo, next)
        if (part.consumed < (count ? length : rest)) return part
        const tail = count && rest ? readFlatWord(restrictWord(shifted.word, 0, rest), memo, next) :
            { layout: span(0), consumed: 0, stable: true }
        const limit = minimumDepth(part.limit, tail.limit)
        result = { ...tail, layout: join(repeatLayout(part.layout, count || 1), tail.layout),
            consumed: count ? count * length + tail.consumed : rest,
            stable: part.stable && tail.stable,
            limit: limit && subtractDepth(limit, shifted.offset) }
    }
    else if (word.left) {
        const left = readFlatWord(word.left, memo, offset)
        if (left.consumed < word.left.length) return left
        const right = readFlatWord(word.right, memo, offset)
        result = { ...right, layout: join(left.layout, right.layout), consumed: left.consumed + right.consumed,
            stable: left.stable && right.stable, limit: minimumDepth(left.limit, right.limit) }
    } else if (word.placement?.flatTerm) {
        const term = word.placement.flatTerm(offset)
        if (!term.layout) return { ...term, layout: span(0), consumed: 0 }
        result = { layout: repeatLayout(term.layout, word.length), consumed: word.length, stable: term.stable, limit: term.limit }
    } else result = { layout: word, consumed: word.length, stable: true }
    if (result.consumed === word.length) {
        entry.results.set(key, result)
        if (result.stable) entry.stable = result
    }
    return result
}

function shiftWord(word, offset) {
    if (!word.length) return word
    if (!wordNeedsOffset(word)) return word
    const previous = word.placement?.flatShift
    if (previous && word.length === previous.word.length) {
        offset = addDepth(previous.offset, offset)
        word = previous.word
    }
    const result = { ...word, placement: { flatShift: { word, offset } } }
    if (word.left) {
        let left, right
        // A shifted subtree keeps its real height. The ordinary rope joins
        // may split it while balancing; transfer the same offset to each side.
        Object.defineProperties(result, {
            left: { get: () => left ??= shiftWord(word.left, offset) },
            right: { get: () => right ??= shiftWord(word.right, offset) },
        })
    }
    return result
}

function wordHasSymbols(word) {
    return word.flatSymbols ??= word.placement?.flatShift ? wordHasSymbols(word.placement.flatShift.word) :
        word.left ? wordHasSymbols(word.left) || wordHasSymbols(word.right) : Boolean(word.placement?.flatNode)
}
function wordHasTerms(word) {
    return word.flatTerms ??= word.placement?.flatShift ? wordHasTerms(word.placement.flatShift.word) :
        word.left ? wordHasTerms(word.left) || wordHasTerms(word.right) : Boolean(word.placement?.flatTerm)
}
function wordNeedsOffset(word) {
    return word.flatFuture ??= word.placement?.flatShift ? wordNeedsOffset(word.placement.flatShift.word) :
        word.left ? wordNeedsOffset(word.left) || wordNeedsOffset(word.right) : Boolean(word.placement?.flatTerm || word.placement?.flatFuture)
}

function restrictWord(word, first, end) {
    if (!first && end === word.length) return word
    if (end <= first) return span(0)
    const shifted = word.placement?.flatShift
    if (shifted) {
        const length = shifted.word.length, start = first % length
        let result = span(0)
        if (start) {
            const taken = Math.min(length - start, end - first)
            result = shiftWord(restrictWord(shifted.word, start, start + taken), shifted.offset)
            first += taken
        }
        const count = Math.floor((end - first) / length), rest = (end - first) % length
        result = join(result, repeatLayout(shiftWord(shifted.word, shifted.offset), count))
        return rest ? join(result, shiftWord(restrictWord(shifted.word, 0, rest), shifted.offset)) : result
    }
    if (!word.left) return span(end - first, word.placement)
    const middle = word.left.length
    if (end <= middle) return restrictWord(word.left, first, end)
    if (first >= middle) return restrictWord(word.right, first - middle, end - middle)
    return join(restrictWord(word.left, first, middle), restrictWord(word.right, 0, end - middle))
}

// A Number depth can exceed the safe integer range. Keep its binary digits
// while composing consumed descents, just as the substitution loop does, so
// a late child still receives the exact low bits of its remaining depth.
function depthDigits(value) {
    const bits = []
    for (; value; value = Math.floor(value / 2)) bits.push(value % 2)
    return bits
}
function addDepth(left, right) {
    const result = []
    let carry = 0
    for (let i = 0; i < Math.max(left.length, right.length) || carry; i++) {
        const digit = (left[i] ?? 0) + (right[i] ?? 0) + carry
        result.push(digit % 2)
        carry = Math.floor(digit / 2)
    }
    return result
}
function subtractDepth(left, right) {
    const result = []
    let borrow = 0
    for (let i = 0; i < left.length; i++) {
        let digit = left[i] - (right[i] ?? 0) - borrow
        borrow = digit < 0 ? 1 : 0
        if (borrow) digit += 2
        result.push(digit)
    }
    while (result.at(-1) === 0) result.pop()
    return result
}
function depthNumber(bits) {
    let value = 0
    for (let i = bits.length - 1; i >= 0; i--) value = value * 2 + bits[i]
    return value
}
function compareDepth(left, right) {
    if (left.length !== right.length) return left.length - right.length
    for (let i = left.length - 1; i >= 0; i--) if (left[i] !== right[i]) return left[i] - right[i]
    return 0
}
function minimumDepth(left, right) {
    return !left ? right : !right || compareDepth(left, right) < 0 ? left : right
}

function repeatLayout(part, count) {
    if (count === 1) return part
    let result = span(0)
    for (let n = count; n; n = Math.floor(n / 2)) {
        if (n % 2) result = join(result, part)
        if (n > 1) part = join(part, part)
    }
    return result
}

// A back edge has infinite height and always leaves an occurrence at a finite
// depth boundary. All other facts follow directly from the captured children.
function flatGraphFacts(root) {
    const facts = new Map()
    visit(root)
    return facts

    function visit(node) {
        if (facts.has(node)) return facts.get(node)
        const fact = { height: Infinity, productive: true }
        facts.set(node, fact)
        let height = 0, productive = false
        for (const part of node.parts ?? []) {
            if (part.present === false) continue
            const { child } = part
            if (!child) {
                productive = true
                if (part.present === undefined || part.state === VALUE_PENDING || part.visibleWait && !part.error) height = Infinity
                else if (part.error && part.placement) height = Math.max(height, 1)
            } else {
                const next = visit(child)
                height = Math.max(height, next.height + 1)
                productive ||= next.productive
            }
        }
        Object.assign(fact, { height: node.order && !node.open ? height : Infinity, productive: !node.order || node.open || productive })
        return fact
    }
}

// One descent can take a single child once every other branch is empty.
function prepareUnarySteps(facts) {
    for (const [node, fact] of facts) {
        if (node.open) continue
        let next, minimum = 1
        for (const { child, count, present } of node.parts ?? []) {
            if (present === false) continue
            if (node.parts.length > 1 && child && !facts.get(child).productive) {
                minimum = Math.max(minimum, facts.get(child).height + 1)
            } else if (child && count === 1 && !next) next = child
            else { next = undefined; break }
        }
        if (next) fact.steps = [{ target: next, minimum }]
    }
}

// Finite cyclic production is a substitution of captured occurrences. Double
// the number of expansions per pass. Once empty exits have disappeared, every
// remaining symbol emits at least one slot, so keeping the first K is exact.
function flatLayout(root, depth, spent = 0, ctx, markers = new Set(), remainingBits) {
    const bits = remainingBits ?? subtractDepth(depthDigits(depth), depthDigits(spent))
    const facts = flatGraphFacts(root)
    if (ctx) {
        const parents = new Map(), pending = []
        for (const [node, fact] of facts) {
            fact.pending = !node.order || node.open || node.parts?.some(part => part.present === undefined ||
                part.state === VALUE_PENDING || part.visibleWait && !part.error)
            if (fact.pending) pending.push(node)
            for (const part of node.parts ?? []) if (part.child) {
                let uses = parents.get(part.child)
                if (!uses) parents.set(part.child, uses = [])
                uses.push(node)
            }
        }
        for (let i = 0; i < pending.length; i++) for (const parent of parents.get(pending[i]) ?? []) {
            const fact = facts.get(parent)
            if (!fact.pending) { fact.pending = true; pending.push(parent) }
        }
    }
    // Adjacent uses of one symbol can coalesce into a repeated leaf. Keep its
    // pending-reachability fact on the shared placement, which survives that
    // ordinary rope normalization.
    const symbol = node => {
        const fact = facts.get(node)
        return span(1, fact.symbol ??= { flatNode: node, flatFuture: Boolean(fact.pending) })
    }
    let transient = 0
    let structure = facts.size
    for (const fact of facts.values()) {
        if (!fact.productive || ctx && Number.isFinite(fact.height)) transient = Math.max(transient, fact.height)
    }
    for (const node of facts.keys()) structure += node.parts?.length ?? 0
    if (transient) prepareUnarySteps(facts)
    const empty = span(0)
    function order(node) {
        const gap = region => span(1, { present: true, region })
        if (!node.order) return gap(node)
        if (!node.open) return node.order
        const memo = new Map()
        const replace = part => part.region ? part.region.order ? substitute(part.region.order, replace, memo) : gap(part.region) : undefined
        return substitute(node.order, replace, memo)
    }
    function terminal(part, n) {
        if (part.error && (n || !part.placement)) {
            const marker = part.marker ??= structuralPlacement(part.error)
            markers.add(marker)
            return span(1, marker)
        }
        return span(1, part.placement ?? structuralPlacement(part.error))
    }
    function leaf(part, n) {
        if (part.region) return span(1, { flatTerm(offset) {
            const region = part.region
            if (!region.order) return { wait: region.wait }
            const node = { depth: 0, order: region.order, open: true,
                parts: [...placementCounts(region.order).keys()].filter(Boolean) }
            const remaining = n === Infinity ? subtractDepth(addDepth(bits, [1]), offset) : depthDigits(n)
            return { refine: flatLayout(node, 0, 0, ctx, markers, remaining).layout }
        } })
        if (!ctx || part.present !== undefined && (!n || part.state !== VALUE_PENDING && (!part.visibleWait || part.error)))
            return terminal(part, n)
        if (!n && part.input) {
            const retained = {}
            const wait = resolvePlacementPresence(part.input, ctx, p => { retained.layout = p.present === false ? empty : span(1, p) })
            return retained.layout ?? span(1, { flatTerm: () => retained.layout ? retained : { wait } })
        }
        const projections = new Map()
        return span(1, { flatTerm(offset) {
            if (part.present === false) return { layout: empty, stable: true }
            if (part.present === undefined || part.state === VALUE_PENDING || part.visibleWait && !part.error)
                return { wait: part.visibleWait ?? part.wait }
            if (!part.child) return { layout: terminal(part, n), stable: true }
            const key = n === Infinity ? offset.join("") : ""
            let projection = projections.get(key)
            if (!projection) {
                // A newly known cycle may occur at many different budgets.
                // Recompile after local expansions have paid for another
                // capture-sized pass; never enumerate a Number-sized depth.
                if (projections.size >= structure) return { rebuild: true }
                const remaining = n === Infinity ? subtractDepth(bits, offset) : depthDigits(n - 1)
                const height = flatGraphFacts(part.child).get(part.child).height
                const stable = n !== Infinity || Number.isFinite(height) && depthNumber(remaining) >= height
                projection = { word: flatLayout(part.child, 0, 0, ctx, markers, remaining).layout, memo: new Map(), stable,
                    limit: stable && n === Infinity ? subtractDepth(bits, depthDigits(height)) : undefined }
                projections.set(key, projection)
            }
            if (wordHasTerms(projection.word)) return { refine: projection.word }
            return { layout: readFlatWord(projection.word, projection.memo).layout, stable: projection.stable, limit: projection.limit }
        } })
    }
    // Each cached step spans twice as many descents as its predecessor. The
    // second half must still have enough depth left to discard its empty exits.
    function step(node, k) {
        const steps = facts.get(node).steps
        if (!steps) return
        while (steps.length <= k) {
            const level = steps.length - 1, first = steps[level]
            if (!first) return
            const second = step(first.target, level)
            steps.push(second && { target: second.target, minimum: Math.max(first.minimum, 2 ** level + second.minimum) })
        }
        return steps[k]
    }
    function initial(node, n) {
        let fact = facts.get(node)
        n = Math.min(fact.height, n)
        for (let k = Math.floor(Math.log2(n)); k >= 0 && n && fact.steps; k--) {
            const jump = step(node, k)
            if (jump && jump.minimum <= n) {
                node = jump.target
                fact = facts.get(node)
                n -= 2 ** k
            }
        }
        if (!fact.productive && n >= fact.height) return empty
        n = Math.min(fact.height, n)
        const uses = fact.layouts ??= new Map()
        if (uses.has(n)) return uses.get(n)
        const word = substitute(order(node), part => part.present !== false ?
            n && part.child ? initial(part.child, n - 1) : leaf(part, n) : empty, new Map())
        uses.set(n, word)
        return word
    }
    const remaining = depthNumber(bits)
    if (remaining <= transient || Number.isFinite(facts.get(root).height))
        return { layout: initial(root, remaining), markers }
    // Inside a rule, a captured Array node stands for its next expansion.
    // Ordinary placement records are already terminal.
    let rules = new Map()
    for (const [node, fact] of facts) {
        if (!fact.productive) continue
        const rule = substitute(order(node), part => part.present === false ? empty : !part.child ?
            leaf(part, Infinity) : facts.get(part.child).productive ? symbol(part.child) : empty, new Map())
        rules.set(node, ctx ? shiftWord(rule, [1]) : rule)
    }
    function substitute(word, replacement, memo, symbols = false) {
        if (!word.length) return word
        // Partial plans repeatedly compose unresolved terms. Their symbol
        // shortcut avoids revisiting completed branches. A complete plan uses
        // its ordinary per-pass memo without retaining flags on every rope.
        if (symbols && ctx && !wordHasSymbols(word)) return word
        if (memo.has(word)) return memo.get(word)
        let result
        const shifted = word.placement?.flatShift
        if (shifted) {
            const length = shifted.word.length, count = Math.floor(word.length / length), rest = word.length % length
            result = repeatLayout(shiftWord(substitute(shifted.word, replacement, memo, symbols), shifted.offset), count)
            if (rest) result = join(result, shiftWord(substitute(restrictWord(shifted.word, 0, rest), replacement, memo, symbols), shifted.offset))
        }
        else if (word.left) {
            const left = substitute(word.left, replacement, memo, symbols), right = substitute(word.right, replacement, memo, symbols)
            result = left === word.left && right === word.right ? word : join(left, right)
        } else {
            const part = replacement(word.placement)
            result = part === undefined ? word : repeatLayout(part, word.length)
        }
        memo.set(word, result)
        return result
    }
    let word = symbol(root)
    const exponent = subtractDepth(bits, depthDigits(transient))
    for (let i = 0; i < exponent.length; i++) {
        const memo = new Map(), replace = part => rules.get(part?.flatNode)
        if (exponent[i]) word = substitute(word, replace, memo, true)
        if (i + 1 < exponent.length) {
            const squared = new Map()
            for (const [node, rule] of rules) squared.set(node, substitute(rule, replace, memo, true))
            rules = squared
        }
    }
    return { layout: substitute(word, part => part?.flatNode ? initial(part.flatNode, transient) : undefined, new Map(), true), markers }
}

export { finiteFlatLayout }
