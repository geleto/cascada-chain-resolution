import { continueGraphTransition } from "./internal-step.js"
import { ArrayView } from "./array-view.js"
import { readLanguagePlacement } from "./language-properties.js"
import { anyPresent, capacityPlacement, captureLayout, span, layoutAt, MAX_ARRAY_LENGTH, MAX_COUNT, projectLoss, restrict, searchRuns, skippedRun } from "./array-layout.js"
import { isPoisonError } from "./error.js"
import { isPending } from "./language-values.js"
import { consumePlacementTransition, STRUCTURAL_ERROR } from "./property-versions.js"
import { captureOrder, fixed, inRange, trimmedSequence, watch } from "./array-sequence.js"
import { markPromiseHandled } from "./thenable-subscription.js"

const add = (a, b) => a + Math.min(MAX_COUNT - a, b)

const empty = span(0)

function unorderedOccurrences(source, ctx, wake) {
    const sequence = captureOrder(source, ctx)
    const part = currentPart(sequence)
    if (part?.parts || part?.split || part?.origins || part && !part.node && part.tail.length)
        return new JoinedOccurrences(sequence, ctx, wake, source)
}

// The old and inserted runs have independent membership. Only their numeric
// positions depend on the cut. Keep progress at the leaf, even inside a join.
function nextInsertion(node, origins, first, end, search, projected, cursor) {
    const { source, added, start } = origins, { ctx } = cursor
    const length = source.length, width = added.length, pending = isPending(start, ctx)
    const runs = node.runs ??= [source, added].map((layout, i) => ({ layout, added: i === 1, first: 0, end: layout.length }))
    if (node.revision !== cursor.revision) {
        for (const run of node.deferred ?? []) runs.push(run)
        node.deferred = undefined
        node.revision = cursor.revision
    }
    for (let i = 0; i < runs.length;) {
        const run = runs[i], inserted = run.added
        const at = (cut, index) => {
            if (isPoisonError(cut)) cut = length
            return inserted ? cut + index : index < cut ? index : index + width
        }
        while (run.first < run.end) {
            const offset = run.first
            const low = pending ? offset : at(start, offset)
            const high = pending ? offset + (inserted ? length : width) : low
            if (low < first || high >= end) break
            let count = 1, group, markers
            if (search) {
                count = Math.min(run.end - offset, end - high)
                if (!pending && !inserted && offset < start) count = Math.min(count, start - offset)
                const projection = projected && projectionAt(node, low)
                if (projection) {
                    const upper = low === high ? projection : projectionAt(node, high)
                    count = Math.min(count, projection.end - low, upper.end - high)
                }
                group = restrict(run.layout, offset, offset + count)
                if (group.errors < count && projection && (projection.uncertain || high >= projection.end)) {
                    // Revisit this entire shared range when its capacity is
                    // known. Its permanent markers can be credited now.
                    ;(node.deferred ??= []).push({ ...run, end: offset + count })
                    if (!group.errors) { run.first += count; continue }
                    markers = group
                } else if (projection?.cause) group = projectLoss(group, projection.cause, ctx)
            }
            run.first += count
            if (!markers) node.used += count
            const position = (delta = 0) => pending ? continueGraphTransition(start, ctx, cut => at(cut, offset + delta)) : at(start, offset + delta)
            const p = group ? undefined : layoutAt(run.layout, offset) ?? { value: undefined, present: false }
            return { low, high, group, markers, position, read: () => p }
        }
        if (run.first < run.end) i++
        else { runs[i] = runs[runs.length - 1]; runs.pop() }
    }
    if (!node.waitingCut && pending) {
        node.waitingCut = true
        markPromiseHandled(continueGraphTransition(start, ctx, cursor.changed), ctx)
    }
}

// Each leaf owns its local occurrences. Prefix and suffix widths determine
// their coordinates independently. A demand skips unavailable or spent runs.
class JoinedOccurrences {
    revision = 0
    changed = () => { this.revision++; this.wake?.() }
    constructor(sequence, ctx, wake, source) {
        this.prefixLength = ArrayView.prefixLength(source, ctx)
        if (this.prefixLength) this.source = source
        this.ctx = ctx
        this.wake = wake
        this.releases = new Set()
        this.root = this.leaf(sequence)
    }
    leaf(part) {
        const leaf = contribution(part)
        const release = watch(part, (minimum, maximum) => {
            if (!this.wake || leaf.part !== part) return
            leaf.minimum = minimum
            leaf.maximum = maximum
            if (minimum === maximum) this.unwatch(leaf)
            refresh(leaf)
            this.changed()
        }, this.ctx)
        if (release) { leaf.unwatch = release; this.releases.add(release) }
        return leaf
    }
    unwatch(leaf) {
        if (!leaf.unwatch) return
        leaf.unwatch()
        this.releases.delete(leaf.unwatch)
        leaf.unwatch = undefined
    }
    expand(node, parts) {
        const source = node.part
        this.unwatch(node)
        // A shared contribution can represent exponentially many occurrences.
        // Open each occurrence only when demand reaches it. Rebalance unique
        // command history iteratively so it cannot deepen the delivery stack.
        this.shared ??= sharedBranches(source)
        node.capacityCause = source.capacityCause
        node.width = source.length
        // Cropped and padded siblings can have correlated widths. Keep an
        // exact enclosing width even while its internal boundary is pending.
        if (source.minimum === source.maximum) node.exactWidth = source.minimum
        const leaves = [], todo = [parts[1], parts[0]]
        while (todo.length) {
            const part = todo.pop()
            if (part.parts && !this.shared.has(part)) todo.push(part.parts[1], part.parts[0])
            else leaves.push(this.leaf(part))
        }
        function build(first, end, parent = {}) {
            if (end - first === 1) return leaves[first]
            const middle = first + Math.floor((end - first) / 2)
            return branch(parent, build(first, middle), build(middle, end))
        }
        build(0, leaves.length, node)
    }
    next(first, end, search = false) {
        const { ctx, root } = this, todo = [[root, 0, 0]]
        while (todo.length) {
            const [node, low, high] = todo.pop()
            if (!node.available || high >= end || low + node.maximum <= first) continue
            const current = currentPart(node.part)
            // Every comparison in this contribution needs the same earlier
            // status. Resume once and compare its actual runs.
            if (search && current?.status) {
                if (!this.waiting?.has(current.status)) {
                    (this.waiting ??= new WeakSet()).add(current.status)
                    markPromiseHandled(continueGraphTransition(current.status, ctx, () => this.wake?.()), ctx)
                }
                continue
            }
            const parts = !node.used && (current?.parts ?? current?.split?.())
            if (parts) this.expand(node, parts)
            else if (current?.parts && node.used && !node.runs) {
                // This leaf previously delivered a numeric prefix. Its newly
                // available structure can expose only the remaining occurrences.
                this.unwatch(node)
                node.width = node.part.length
                branch(node, contribution(fixed(span(node.used)), node.used),
                    this.leaf(trimmedSequence(node.part, node.used, 0, ctx)))
            } else if (!node.used && current && !current.node && !current.origins && !current.status &&
                !node.part.capacityInput && current.tail.length) {
                // These final occurrences survive even if their numeric indexes
                // depend on an earlier contribution that never closes.
                this.expand(node, [trimmedSequence(current, 0, current.tail.length, ctx), fixed(current.tail)])
            }
            if (node.left) {
                todo.push([node.right, add(low, node.left.minimum), add(high, node.left.maximum)], [node.left, low, high])
                continue
            }
            const { used, part } = node
            if (current?.origins && (!used || node.runs)) {
                const native = high + node.maximum <= MAX_ARRAY_LENGTH
                const item = nextInsertion(node, current.origins, first - low, end - high,
                    search, !native, this)
                if (!item) continue
                refresh(node)
                if (!search && !native) {
                    const p = item.read(), projection = projectionAt(node, item.low)
                    if ((p.transition || p.role !== STRUCTURAL_ERROR) && (projection.uncertain || item.high >= projection.end || projection.cause))
                        item.read = () => !projection.uncertain && item.high < projection.end ? capacityPlacement(p, projection.cause, ctx) :
                            projectInsertion(node, item.position(), p, ctx)
                }
                return occurrence(node, part, low, high, item, root, ctx)
            }
            if (low + used < first || high + used >= end) continue
            const absolute = low + used, physical = low === high && absolute < this.prefixLength
            // Compare the first physical slot directly. A sparse miss can
            // then skip whole hole runs without expanding the backing.
            if (physical && search && absolute && !this.prefixLayout && ArrayView.hasSparsePrefix(this.source, this.prefixLength, ctx))
                this.prefixLayout = captureLayout(this.source, ctx, this.prefixLength)
            const layout = physical ? this.prefixLayout ? restrict(this.prefixLayout, low, this.prefixLength) : empty : part.capacityInput ? part.head :
                current.node ?? current.head
            // Each contiguous skip earns the next position, including when
            // the whole run still has a pending numeric starting position.
            const stop = Math.min(node.minimum, layout.length, (search ? end : MAX_COUNT) - high)
            const projection = root.maximum > MAX_ARRAY_LENGTH && Math.max(stop, used + 1) > MAX_ARRAY_LENGTH - high
                ? projectionAt(node, used) : undefined
            const limit = Math.min(stop, projection?.end ?? stop), loss = projection?.cause
            let group, markers
            // A permanent cause survives a move across the native boundary.
            // Every other occurrence needs one side of that boundary proved.
            if (used < stop && layout.errors === layout.length) {
                group = markers = restrict(layout, used, stop)
            } else if (loss && used < limit) {
                const lost = projectLoss(restrict(layout, used, limit), loss, ctx, !search)
                group = lost
                if (!search || lost.errors === lost.length) markers = lost
            } else if (projection?.uncertain) {
                const range = used < limit && restrict(layout, used, limit)
                const leading = range?.errors && searchRuns(range, used, false).next().value.node
                if (leading && leading.errors === leading.length) group = markers = leading
                else {
                    // The undecided occurrence cannot hold up permanent causes or
                    // a definitely virtual suffix of the same fixed contribution.
                    if (!range || node.minimum !== node.maximum || layout.length !== node.minimum) continue
                    const split = range.errors ? used + range.left.length : used + range.length
                    if (split === layout.length || split >= end - high) continue
                    branch(node, contribution(fixed(restrict(layout, 0, split)), used),
                        contribution(fixed(restrict(layout, split, layout.length))))
                    todo.push([node, low, high])
                    continue
                }
            } else if (used < limit) {
                if (search) group = restrict(layout, used, limit)
                else if (layout.skipped) markers = skippedRun(layout, used, limit)
            }
            node.used += group?.length ?? markers?.length ?? 1
            refresh(node)
            const read = () => {
                if (physical) return readLanguagePlacement(this.source, absolute, ctx)
                if (markers) return layoutAt(markers, 0)
                const p = part.point(used, false)
                return loss ? continueGraphTransition(p, ctx, selected => capacityPlacement(selected, loss, ctx)) : p
            }
            return occurrence(node, part, low, high, { low: used, high: used, position: (delta = 0) => used + delta, group, markers, read }, root, ctx)
        }
    }
    done(first = 0) { return this.root.frontier === MAX_COUNT || this.root.remainingEnd <= first }
    close() {
        for (const release of this.releases) release()
        this.root = this.releases = this.wake = this.shared = this.source = this.prefixLayout = undefined
    }
}

// Translate a local occurrence once. Prefix and suffix metadata can settle
// independently, including for an insertion whose precise rank is pending.
function occurrence(node, part, low, high, local, root, ctx) {
    const before = () => node.prefix ??= outsideWidth(node, false, ctx)
    const position = delta => low === high ? continueGraphTransition(local.position(delta), ctx, i => low + i) :
        continueGraphTransition(before(), ctx, n => continueGraphTransition(local.position(delta), ctx, i => n + i))
    const none = value => continueGraphTransition(value, ctx, present => !present)
    return { ...local, low: low + local.low, high: high + local.high, position,
        first: () => !local.low && none(either(continueGraphTransition(local.position(), ctx, i => i > 0),
            outsidePresent(node, false, ctx), ctx)),
        last: () => local.high < node.minimum - 1 ? false : none(either(
            continueGraphTransition(local.position(), ctx, i => inRange(part, i + 1, ctx)), outsidePresent(node, true, ctx), ctx)),
        fromEnd() {
            const extent = node.minimum === node.maximum ? node.minimum : part.length
            const suffix = node.suffix ??= outsideWidth(node, true, ctx)
            return continueGraphTransition(suffix, ctx, n => continueGraphTransition(extent, ctx, width =>
                continueGraphTransition(local.position(), ctx, i => {
                    const after = add(n, width - i - 1)
                    return !root.clips || after <= MAX_COUNT - 1 - (high + i) ? after :
                        continueGraphTransition(position(), ctx, at => Math.min(after, MAX_COUNT - 1 - at))
                })))
        } }
}

// An insertion can straddle several enclosing commands' native boundaries.
// Each projection consumes its own coordinate and preserves an earlier loss.
function projectInsertion(node, index, placement, ctx) {
    for (let parent = node.parent; parent; node = parent, parent = node.parent) {
        if (node === parent.right) {
            const offset = width(parent.left, ctx)
            index = continueGraphTransition(index, ctx, i => continueGraphTransition(offset, ctx, n => add(n, i)))
        }
        if (parent.capacityCause) {
            const at = index, cause = parent.capacityCause
            placement = continueGraphTransition(placement, ctx, p => consumePlacementTransition(p, ctx, selected =>
                selected.role === STRUCTURAL_ERROR ? selected :
                    continueGraphTransition(at, ctx, i => i < MAX_ARRAY_LENGTH ? selected : capacityPlacement(selected, cause, ctx))))
        }
    }
    return placement
}

function currentPart(sequence) {
    let part = sequence?.capacityInput ?? sequence
    while (part && !part.parts) {
        const child = part.current
        if (!child) break
        part = child
    }
    return part
}

// Apply every enclosing concat's projection at its own coordinates. Once an
// inner command loses this occurrence, later projections preserve that cause.
function projectionAt(node, used) {
    let low = 0, high = 0, end = MAX_COUNT
    for (let parent = node.parent; parent; node = parent, parent = node.parent) {
        if (node === parent.right) {
            low = add(low, parent.left.minimum)
            high = add(high, parent.left.maximum)
        }
        if (!parent.capacityCause) continue
        if (used >= MAX_ARRAY_LENGTH - low) return { end, cause: parent.capacityCause }
        if (used >= MAX_ARRAY_LENGTH - high) return { end: Math.min(end, MAX_ARRAY_LENGTH - low), uncertain: true }
        end = Math.min(end, MAX_ARRAY_LENGTH - high)
    }
    return { end }
}

function sharedBranches(root) {
    const visited = new Set(), shared = new WeakSet(), todo = [root]
    // Count materialized branches. A deferred occurrence opens only when
    // the cursor reaches it, including when it already has a known prefix.
    while (todo.length) {
        const part = todo.pop(), children = (part.capacityInput ?? part).parts
        if (!children) continue
        if (visited.has(part)) shared.add(part)
        else { visited.add(part); todo.push(...children) }
    }
    return shared
}
function contribution(part, used = 0) {
    return { part, used, minimum: part.minimum, maximum: part.maximum, available: used < part.minimum,
        frontier: used < part.maximum ? used : MAX_COUNT, remainingEnd: used < part.maximum ? part.maximum : 0 }
}
function branch(node, left, right) {
    node.left = left
    node.right = right
    node.part = undefined
    left.parent = right.parent = node
    summarize(node)
    return node
}
function summarize(node) {
    const { left, right } = node
    node.minimum = node.exactWidth ?? add(left.minimum, right.minimum)
    node.maximum = node.exactWidth ?? add(left.maximum, right.maximum)
    node.clips = left.clips || right.clips || right.maximum > MAX_COUNT - left.maximum
    node.available = left.available || right.available
    node.frontier = Math.min(left.frontier, add(left.minimum, right.frontier))
    node.remainingEnd = right.remainingEnd ? add(left.maximum, right.remainingEnd) : left.remainingEnd
}
function refresh(leaf) {
    leaf.available = leaf.used < leaf.minimum
    leaf.frontier = leaf.used === leaf.maximum ? MAX_COUNT : leaf.used
    leaf.remainingEnd = leaf.used < leaf.maximum ? leaf.maximum : 0
    if (leaf.frontier === MAX_COUNT) leaf.part = leaf.runs = undefined
    for (let node = leaf.parent; node; node = node.parent) summarize(node)
}
function outsideWidth(node, suffix, ctx) {
    let total = 0
    for (let parent = node.parent; parent; node = parent, parent = node.parent) {
        const other = suffix ? parent.right : parent.left
        if (node !== other) {
            const n = width(other, ctx)
            total = continueGraphTransition(total, ctx, a => continueGraphTransition(n, ctx, b => add(a, b)))
        }
    }
    return total
}
function width(node, ctx) {
    if (node.minimum === node.maximum) return node.minimum
    if (!node.left) return node.part.length
    if (node.width === undefined) {
        const a = width(node.left, ctx), b = width(node.right, ctx)
        node.width = continueGraphTransition(a, ctx, n => continueGraphTransition(b, ctx, m => add(n, m)))
    }
    return node.width
}

// A single nonempty sibling proves a Boolean endpoint even if the total
// width of other siblings never settles. Numeric metadata still needs width.
function either(a, b, ctx) {
    if (a === true || b === true) return true
    if (a === false || b === false) return a === false ? b : a
    return anyPresent([a, b], ctx)
}
function present(node, ctx) {
    if (node.minimum) return true
    if (!node.maximum) return false
    return node.present ??= node.left ? either(present(node.left, ctx), present(node.right, ctx), ctx) :
        inRange(node.part, 0, ctx)
}
function outsidePresent(node, suffix, ctx) {
    const sides = []
    for (let parent = node.parent; parent; node = parent, parent = node.parent) {
        const other = suffix ? parent.right : parent.left
        if (node === other) continue
        if (other.minimum) return true
        if (other.maximum) sides.push(other)
    }
    return sides.reduce((answer, side) => either(answer, present(side, ctx), ctx), false)
}

export { unorderedOccurrences }
