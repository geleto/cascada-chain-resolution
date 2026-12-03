import { LinkedWidth } from "./array-width.js"
import { continueGraphTransition, decideInputs } from "./internal-step.js"
import { ArrayView, hole } from "./array-view.js"
import { readLanguagePlacement } from "./language-properties.js"
import { anyPresent, capacityPlacement, captureLayout, span, layoutAt, matchingLength, MAX_ARRAY_LENGTH, MAX_COUNT, projectLoss, replaceLayoutRange, restrict, searchRuns, skippedRun } from "./array-layout.js"
import { guaranteedOldWindow, captureOrder, fixed, inRange, markerSequence, sequenceExtent, splitSequence, dropSequence, watch } from "./array-sequence.js"
import { markPromiseHandled } from "./thenable-subscription.js"
import { releaseOnClose } from "./operation-lifecycle.js"
import { insertionRun, InsertionThreshold } from "./array-insertion-ranks.js"

const add = (a, b) => a + Math.min(MAX_COUNT - a, b)

const empty = span(0)
const COUNTED_GROUPS = 2

function unorderedOccurrences(source, ctx, wake, unrestrictedSearch = false, sequence = captureOrder(source, ctx)) {
    const part = currentPart(sequence)
    if (part?.parts || part?.split || part?.origins || part?.obstructions || part?.awaitSelection || part && !part.node && part.tail.length)
        return new JoinedOccurrences(sequence, ctx, wake, source, unrestrictedSearch)
}

class InsertionOccurrences {
    constructor(run, ctx, wake, unrestrictedSearch) {
        this.run = run
        this.ctx = ctx
        this.wake = wake
        this.unrestrictedSearch = unrestrictedSearch
        this.used = []
        this.firstGroup = this.scan = 0
        this.changed = () => {
            this.scan = this.firstGroup
            this.wake?.()
        }
        const initial = run.groups[0].base
        if (initial) this.base = new JoinedOccurrences(initial, ctx, this.changed, undefined, unrestrictedSearch)
    }
    threshold(previous, bound, needed) {
        if (!needed) { previous?.close(); return }
        if (previous) { previous.move(bound); return previous }
        return new InsertionThreshold(this.run.coordinates(), bound, this.changed)
    }
    window(first, end) {
        if (first !== this.first) {
            this.lower = this.threshold(this.lower, first, first > 0)
            this.first = first
        }
        if (end !== this.end) {
            this.upper = this.threshold(this.upper, end, end < this.run.length)
            this.end = end
        }
        this.scan = this.firstGroup
    }
    next(first, end, search, splitRanks) {
        const { groups, length } = this.run
        const ranks = !search || !this.unrestrictedSearch ? this.run.coordinates() : undefined
        const use = search && !this.unrestrictedSearch && (this.searchUse ??= {})
        let single
        if (!search && end === first + 1 && first >= 0 && first < length) {
            this.lower?.close(); this.upper?.close()
            this.lower = this.upper = this.first = this.end = undefined
            single = ranks.groupAt(first)
            if (this.pointCut !== single.cut) {
                this.unwatchPoint?.()
                this.pointCut = single.cut
                this.unwatchPoint = single.cut && watch(single.cut, this.changed)
            }
            if (single.cut) return
            this.scan = single.group
        } else {
            this.unwatchPoint?.()
            this.pointCut = this.unwatchPoint = undefined
            if (first !== this.first || end !== this.end) this.window(first, end)
        }
        while (this.scan < (single ? single.group + 1 : groups.length)) {
            const i = this.scan, { node, width, cut } = groups[i], local = this.used[i] ?? 0
            if (local === width) { this.scan++; continue }
            const start = single?.local ?? Math.max(0, this.lower?.edge(i, true) ?? 0)
            const stop = single ? start + 1 : Math.min(width, this.upper?.edge(i, false) ?? width)
            if (!node) {
                const item = this.base.next(start, stop, search, !this.unrestrictedSearch)
                if (this.base.done(Math.max(0, this.lower?.edge(i, false) ?? 0))) {
                    this.base.close(); this.base = undefined; this.consume(i, width)
                }
                if (!item) { this.scan++; continue }
                const ctx = this.ctx
                const index = (delta = 0) => continueGraphTransition(item.position(delta), ctx, n => ranks.position(i, n))
                return { ...item, high: length - 1, position: index, ranks,
                    eligible: (bound, delta, work) => ranks.eligible(bound, i, item.low + delta, item.high + delta,
                        () => item.position(delta), work, use),
                    first: () => both(item.first(), ranks.endpoint(i), ctx),
                    last: () => both(item.last(), ranks.reversed().endpoint(i), ctx),
                    fromEnd: () => continueGraphTransition(item.fromEnd(), ctx, n => ranks.reversed().position(i, n)) }
            }
            if (local < start || local >= stop) { this.scan++; continue }
            // Search visits captured runs without assigning their occurrences
            // consecutive numeric positions across a later insertion.
            const group = search && restrict(node, local, width)
            const position = (delta = 0) => ranks.position(i, local + delta)
            let markers
            if (!search && node.skipped) {
                position()
                markers = skippedRun(node, local, local + (splitRanks ? 1 : ranks.contiguous(i, local, stop - local)))
            }
            this.consume(i, group ? width : local + (markers?.length ?? 1))
            return { low: (cut?.minimum ?? 0) + local, high: length - width + local, position, group, markers, ranks,
                eligible: (bound, delta, work) => ranks.eligible(bound, i, local + delta, local + delta, undefined, work, use),
                first: () => !local && ranks.endpoint(i),
                last: () => local + 1 === width && ranks.reversed().endpoint(i),
                fromEnd: () => ranks.reversed().position(i, width - 1 - local),
                read: () => layoutAt(node, local) ?? { present: false, value: undefined } }
        }
    }
    consume(i, count) {
        this.used[i] = count
        const { groups } = this.run
        while (this.firstGroup < groups.length && this.used[this.firstGroup] === groups[this.firstGroup].width)
            this.firstGroup++
    }
    done() { return this.firstGroup === this.run.groups.length }
    close() {
        this.unwatchPoint?.()
        this.pointCut = this.unwatchPoint = undefined
        this.lower?.close()
        this.upper?.close()
        this.base?.close()
        this.base = undefined
        this.run = this.wake = this.used = this.lower = this.upper = undefined
    }
}

function both(a, b, ctx) {
    if (a === false || b === false) return false
    if (a === true || b === true) return a === true ? b : a
    return decideInputs([a, b], ctx, (_inputs, present, remaining) => !present ? false : remaining ? undefined : true)
}

// A shrinking old width exposes holes to the left of previously delivered
// holes. The ordinary balanced run layout records delivered intervals in
// the enclosing Array's coordinates, including gaps between sparse pulls.
const delivered = { present: true, value: true }
const issuedCount = node => node.covered
const unreadCount = node => node.length - node.covered

class PaddingPositions {
    constructor(range, placement) {
        this.range = range
        this.issued = span(range.extent.maximum)
        this.layout = span(range.extent.maximum, placement)
    }
    next(from, to) {
        const start = Math.max(from, this.range.first), end = Math.min(to, this.range.end)
        if (start >= end) return
        const first = start + matchingLength(this.issued, start, end, issuedCount)
        if (first < end) return { first, end: first + matchingLength(this.issued, first, end, unreadCount) }
    }
    consume({ first }, count) {
        const old = this.issued, end = first + count
        const before = matchingLength(old, 0, first, issuedCount, true)
        const after = matchingLength(old, end, old.length, issuedCount)
        const width = before + count + after
        this.issued = replaceLayoutRange((a, b) => restrict(old, a, b), old.length, first - before, width, span(width, delivered))
    }
    get frontier() {
        const first = this.range.earliest, end = this.range.extent.maximum
        const unread = first + matchingLength(this.issued, first, end, issuedCount)
        return unread < end ? unread : MAX_COUNT
    }
    get remainingEnd() {
        const first = this.range.earliest, end = this.range.extent.maximum
        const unreadEnd = end - matchingLength(this.issued, first, end, issuedCount, true)
        return unreadEnd > first ? unreadEnd : 0
    }
}

// Each leaf owns its local occurrences. Prefix and suffix widths determine
// their coordinates independently. A demand skips unavailable or spent runs.
class JoinedOccurrences {
    constructor(sequence, ctx, wake, source, unrestrictedSearch) {
        this.prefixLength = source ? ArrayView.prefixLength(source, ctx) : 0
        if (this.prefixLength) this.source = source
        this.ctx = ctx
        this.unrestrictedSearch = unrestrictedSearch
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
            this.wake?.()
        })
        if (release) { leaf.unwatch = release; this.releases.add(release) }
        return leaf
    }
    unwatch(leaf) {
        if (!leaf.unwatch) return
        leaf.unwatch()
        this.releases.delete(leaf.unwatch)
        leaf.unwatch = undefined
    }
    expand(node, parts, current) {
        const source = node.part
        this.unwatch(node)
        // A shared contribution can represent exponentially many occurrences.
        // Open each occurrence only when demand reaches it. Rebalance unique
        // command history iteratively so it cannot deepen the delivery stack.
        this.branches ??= new WeakSet()
        this.shared ??= new WeakSet()
        indexBranches(current ?? source, parts, this.branches, this.shared)
        node.capacityCause = source.capacityCause
        node.width = source.length
        // Cropped and padded siblings can have correlated widths. Keep an
        // exact enclosing width even while its internal boundary is pending.
        if (source.minimum === source.maximum) node.exactWidth = source.minimum
        if (current?.padding) {
            const gap = this.leaf(parts[1])
            gap.padding = new PaddingPositions(current.padding, parts[1].uniform ?? parts[1].node?.placement)
            refresh(gap)
            return branch(node, this.leaf(parts[0]), gap)
        }
        const leaves = [], todo = [[parts[1], false], [parts[0], true]]
        while (todo.length) {
            const [part, prefix, inherited] = todo.pop()
            // Appending does not move the earlier prefix. Its native capacity
            // boundary has the same origin in this balanced occurrence tree.
            const input = prefix && part.capacityInput?.parts ? part.capacityInput : part
            if (input.parts && !this.shared.has(part)) {
                const boundary = input === part ? inherited : { scope: node, cause: part.capacityCause }
                todo.push([input.parts[1], false, boundary], [input.parts[0], prefix, boundary])
            } else {
                const leaf = this.leaf(part)
                if (inherited) leaf.prefixCapacity = inherited
                leaves.push(leaf)
            }
        }
        function build(first, end, parent = {}) {
            if (end - first === 1) return leaves[first]
            const middle = first + Math.floor((end - first) / 2)
            return branch(parent, build(first, middle), build(middle, end))
        }
        build(0, leaves.length, node)
    }
    // Sorting can consume whole runs without knowing their ranks. Each
    // occurrence must retain its actual presence and be counted exactly once.
    nextGroup() { return this.next(0, MAX_COUNT, COUNTED_GROUPS) }
    next(first, end, search = false, splitRanks = false) {
        const { ctx, root } = this, todo = [[root, first, end, 0, 0]]
        const counting = search === COUNTED_GROUPS
        while (todo.length) {
            const [node, from, to, low, high, origin] = todo.pop()
            if (!node.available || to <= 0 || (node.padding?.range.extent.maximum ?? node.maximum) <= from) continue
            if (search === true && this.unrestrictedSearch && node.part && !origin && low >= this.prefixLength &&
                root.maximum <= MAX_ARRAY_LENGTH && from <= 0 && to >= node.maximum) {
                // An unrestricted Boolean search owes one comparison per
                // distinct choice. Repeated occurrences have identical causes.
                const seen = this.searched ??= new WeakMap(), prior = seen.get(node.part)
                if (prior && prior !== node) {
                    this.unwatch(node)
                    node.width = node.part.length
                    node.used = node.maximum
                    refresh(node)
                    continue
                }
                if (!prior) seen.set(node.part, node)
            }
            const current = currentPart(node.part)
            if (current?.awaitSelection && !current.pointBeforeSelection && !current.origins && !current.parts && !current.split &&
                node.used >= current.head.length && !current.tail.length) {
                if (!node.resumeChoice) {
                    let release
                    release = current.awaitSelection(() => {
                        this.releases.delete(release)
                        node.resumeChoice = undefined
                        this.wake?.()
                    })
                    if (release) {
                        this.releases.add(release)
                        node.resumeChoice = release
                    }
                }
                if (node.resumeChoice) continue
            }
            if (!node.used && !node.inner && current?.origins && !origin && !node.part.capacityInput &&
                root.maximum < MAX_COUNT && low >= this.prefixLength && high <= MAX_ARRAY_LENGTH - current.maximum) {
                const run = insertionRun(current, currentPart)
                if (run) {
                    node.inner = new InsertionOccurrences(run, ctx, this.wake, this.unrestrictedSearch)
                    ;(this.inners ??= new Set()).add(node.inner)
                }
            }
            if (node.inner) {
                const inner = node.inner, part = node.part
                const item = inner.next(Math.max(0, from), to, search, splitRanks)
                if (inner.done()) {
                    this.inners.delete(inner)
                    inner.close()
                    node.inner = undefined
                    this.unwatch(node)
                    node.width = part.length
                    node.used = node.maximum
                    refresh(node)
                }
                if (item) return node === root ? item : occurrence(node, sequenceExtent(part), low, high, item, root, ctx)
                continue
            }
            // Every comparison in this contribution needs the same earlier
            // status. Resume once and compare its actual runs.
            if (search && current?.status) {
                if (!this.waiting?.has(current.status)) {
                    (this.waiting ??= new WeakSet()).add(current.status)
                    markPromiseHandled(continueGraphTransition(current.status, ctx, () => this.wake?.()), ctx)
                }
                continue
            }
            const fixedLayout = !search && !origin && low + node.used >= this.prefixLength &&
                (root.maximum <= MAX_ARRAY_LENGTH || high <= MAX_ARRAY_LENGTH - node.maximum) && node.part?.node
            if (fixedLayout?.left && (fixedLayout.stored || fixedLayout.shared) && fixedLayout.skipped < fixedLayout.length) {
                // A cursor only needs the unread side of a fixed data branch.
                // Split on demand so a paused pull cannot keep a spent child.
                this.unwatch(node)
                node.width = node.part.length
                const [left, right] = cursorBranches(fixedLayout), used = node.used
                branch(node, contribution(fixed(left), Math.min(used, left.length)),
                    contribution(fixed(right), Math.max(0, used - left.length)))
            }
            let parts = !node.used && !current?.origins && (current && (current.parts ?? splitSequence(current, ctx)))
            const head = node.part?.capacityInput ? node.part.head : current?.head
            // Related cuts can prove more of the prefix than the independent
            // widths of their split parts. Keep those guaranteed occurrences.
            if (parts && head.length > parts[0].minimum + parts[1].minimum)
                parts = [fixed(head), dropSequence(node.part, head.length, false, ctx)]
            if (!node.used && current?.origins) {
                const { source, added, cut } = current.origins
                this.unwatch(node)
                node.cut = cut
                node.length = node.part.length
                node.widths = sequenceExtent(node.part)
                node.capacityCause = node.part.capacityCause
                branch(node, this.leaf(source), this.leaf(fixed(added)))
                const release = watch(cut, () => {
                    for (let parent = node; parent; parent = parent.parent) summarize(parent)
                    this.wake?.()
                })
                if (release) this.releases.add(release)
            } else if (parts) this.expand(node, parts, current)
            else if (current?.parts && node.used) {
                // This leaf previously delivered a numeric prefix. Its newly
                // available structure can expose only the remaining occurrences.
                this.unwatch(node)
                node.width = node.part.length
                branch(node, contribution(fixed(span(node.used)), node.used),
                    this.leaf(dropSequence(node.part, node.used, false, ctx)))
            } else if (!node.used && current && !current.node && !current.origins && !current.status &&
                !current.uniform && !node.padding && !node.part.capacityInput && current.tail.length) {
                // These final occurrences survive even if their numeric indexes
                // depend on an earlier contribution that never closes.
                this.expand(node, [dropSequence(current, current.tail.length, true, ctx), fixed(current.tail)])
            }
            if (node.left) {
                if (node.cut) {
                    const { minimum, maximum } = node.cut, width = node.right.maximum
                    todo.push([node.right, from - minimum, to - maximum, low, high, origin ?? node],
                        [node.left, ...guaranteedOldWindow(from, to, node.cut, width), low, high, origin ?? node])
                } else if (node.right.padding) {
                    todo.push([node.right, from, to, low, high, origin], [node.left, from, to, low, high, origin])
                } else {
                    todo.push([node.right, from - node.left.minimum, to - node.left.maximum,
                        origin ? low : add(low, node.left.minimum), origin ? high : add(high, node.left.maximum), origin],
                        [node.left, from, to, low, high, origin])
                }
                continue
            }
            const { part, padding } = node
            const band = padding?.next(from, to)
            if (padding && !band) continue
            const used = band?.first ?? node.used, coordinate = padding ? node.parent : node
            if (used < from || used >= to) continue
            const absolute = low + used, physical = !origin && low === high && absolute < this.prefixLength
            // Compare the first physical slot directly. A sparse miss can
            // then skip whole hole runs without expanding the backing.
            if (physical && search && absolute && !this.prefixLayout && ArrayView.hasSparsePrefix(this.source, this.prefixLength, ctx))
                this.prefixLayout = captureLayout(this.source, ctx, this.prefixLength)
            const layout = physical ? this.prefixLayout ? restrict(this.prefixLayout, low, this.prefixLength) : empty : padding ? padding.layout : part.capacityInput ? part.head :
                current.node ?? current.head
            // Each contiguous skip earns the next position, including when
            // the whole run still has a pending numeric starting position.
            const stop = Math.min(band?.end ?? node.minimum, layout.length, splitRanks && !search ? used + 1 : MAX_COUNT, search || origin ? to : MAX_COUNT - high)
            const projection = origin || root.maximum > MAX_ARRAY_LENGTH && Math.max(stop, used + 1) > MAX_ARRAY_LENGTH - high
                ? projectionAt(coordinate, used, origin) : undefined
            const limit = Math.min(stop, projection?.end ?? stop,
                !search && projection?.crossesCut ? used + 1 : MAX_COUNT), loss = projection?.cause
            let group, markers, start = used, provisional = false
            // A permanent cause survives a move across the native boundary.
            // Every other occurrence needs one side of that boundary proved.
            if (used < stop && layout.errors === layout.length) {
                group = markers = restrict(layout, used, origin ? limit : stop)
            } else if (loss && used < limit) {
                const lost = projectLoss(restrict(layout, used, limit), loss, ctx, !search)
                group = lost
                if (!search || lost.errors === lost.length) markers = lost
            } else if (projection?.uncertain) {
                const range = used < limit && restrict(layout, used, limit)
                if (search && !counting && range?.errors) {
                    if (range.errors === range.length) group = markers = range
                    else {
                        // Permanent causes are eligible on either side of the
                        // native limit. Search them together; healthy slots in
                        // this same run still need their capacity outcome.
                        start = Math.max(used, node.reportedEnd ?? 0)
                        if (start < limit) {
                            node.reportedEnd = limit
                            group = markers = restrict(layout, start, limit)
                            provisional = true
                        }
                    }
                } else if (range?.errors) {
                    const leading = searchRuns(range, used, false).next().value.node
                    if (leading.errors === leading.length) group = markers = leading
                }
                if (!group) {
                    if (band) {
                        if (limit < to && limit > used) todo.push([node, limit, to, low, high, origin])
                        continue
                    }
                    // The undecided occurrence cannot hold up permanent causes or
                    // a definitely virtual suffix of the same fixed contribution.
                    if (!range || node.minimum !== node.maximum || layout.length !== node.minimum) continue
                    const split = (!search || counting) && range.errors ? used + range.left.length : limit
                    if (split === layout.length || split >= to) continue
                    const left = contribution(fixed(restrict(layout, 0, split)), used)
                    left.reportedEnd = node.reportedEnd
                    branch(node, left, contribution(fixed(restrict(layout, split, layout.length))))
                    todo.push([node, from, to, low, high, origin])
                    continue
                }
            } else if (used < limit) {
                if (search) group = restrict(layout, used, limit)
                else if (layout.skipped) markers = skippedRun(layout, used, limit)
            }
            // Each contiguous proved skip opens the next place in the window.
            // Stay on the same side of every capacity boundary and insertion.
            let capturedMarkers
            if (!counting && !splitRanks && current.obstructions && !physical && !origin && !markers && !group && !loss && !projection?.uncertain) {
                const boundary = projection ?? (root.maximum > MAX_ARRAY_LENGTH ? projectionAt(coordinate, used) : undefined)
                const limit = Math.min(node.minimum, MAX_ARRAY_LENGTH - high, boundary?.end ?? MAX_COUNT)
                if (!boundary?.cause && !boundary?.uncertain && used + 1 < limit) {
                    const end = current.obstructions.end(used, limit)
                    if (end > used + 1) capturedMarkers = markerSequence(current, used, end, ctx)
                }
            }
            if (!provisional) {
                const count = group?.length ?? markers?.length ?? capturedMarkers?.length ?? 1
                if (band) padding.consume(band, count)
                node.used += count
                refresh(node)
            }
            const read = () => {
                if (physical) return readLanguagePlacement(this.source, absolute, ctx)
                if (capturedMarkers) return capturedMarkers.point(0, false)
                if (markers) return layoutAt(markers, 0)
                const p = padding ? padding.layout.placement ?? hole : part.point(used, false)
                return loss ? continueGraphTransition(p, ctx, selected => capacityPlacement(selected, loss, ctx)) : p
            }
            const bounds = origin && start !== used ? projectionAt(coordinate, start, origin) : projection
            const position = (delta = 0) => origin ? insertionPosition(coordinate, origin, start + delta, ctx) : start + delta
            return occurrence(origin ?? coordinate, origin?.widths ?? padding?.range.extent ?? sequenceExtent(part), low, high,
                { low: bounds?.localLow ?? start, high: bounds?.localHigh ?? start, position, group, markers, capturedMarkers, read,
                    operands: part.operands }, root, ctx)
        }
    }
    done(first = 0) { return this.root.frontier === MAX_COUNT || this.root.remainingEnd <= first }
    get firstUnread() { return this.root.frontier }
    releasePrefix() { this.prefixLength = 0; this.source = this.prefixLayout = undefined }
    close() {
        for (const release of this.releases) release()
        for (const inner of this.inners ?? []) inner.close()
        this.inners = undefined
        this.root = this.releases = this.wake = this.shared = this.branches = this.searched = this.source = this.prefixLayout = undefined
    }
}

// Translate a local occurrence once. Prefix and suffix metadata can settle
// independently, including for an insertion whose precise rank is pending.
const positiveShape = n => n > 0
const absentShape = present => !present
function addShape(a, b, ctx) {
    return continueGraphTransition(a, ctx, n => continueGraphTransition(b, ctx, i => n + i))
}
function noShape(value, ctx) { return continueGraphTransition(value, ctx, absentShape) }
function laterInShape(position, extent, ctx) {
    return continueGraphTransition(position, ctx, i => inRange(extent, i + 1))
}
function reverseShape(suffix, extent, localIndex, clips, high, absolute, ctx) {
    return continueGraphTransition(suffix, ctx, n => continueGraphTransition(extent, ctx, width =>
        continueGraphTransition(localIndex, ctx, i => {
            const after = add(n, width - i - 1)
            return !clips || after <= MAX_COUNT - 1 - (high + i) ? after :
                continueGraphTransition(absolute, ctx, at => Math.min(after, MAX_COUNT - 1 - at))
        })))
}
function occurrence(node, part, low, high, local, root, ctx) {
    const before = () => node.prefix ??= outsideWidth(node, false, ctx)
    const position = !high ? local.position : local.ranks ? delta =>
        local.ranks.shifted(local.position(delta), low === high ? low : before()) :
        delta => addShape(low === high ? low : before(), local.position(delta), ctx)
    return { ...local, low: low + local.low, high: high + local.high, position,
        eligible: local.eligible && ((bound, delta, work) => local.eligible(
            low === high && typeof bound === "number" ? bound - low :
                node.searchBound ??= relativeSearchBound(node, bound, work), delta, work)),
        first: () => local.first ? both(local.first(), noShape(outsidePresent(node, false, ctx), ctx), ctx) :
            !local.low && noShape(either(continueGraphTransition(local.position(), ctx, positiveShape),
            outsidePresent(node, false, ctx), ctx), ctx),
        last: () => local.last ? both(local.last(), noShape(outsidePresent(node, true, ctx), ctx), ctx) :
            local.high < node.minimum - 1 ? false : noShape(either(
            laterInShape(local.position(), part, ctx), outsidePresent(node, true, ctx), ctx), ctx),
        fromEnd() {
            // An exact enclosing length and absolute position also determine
            // the reverse index when the two sides share an unresolved cut.
            if (root.minimum === root.maximum && low === high && local.low === local.high)
                return root.minimum - 1 - (low + local.low)
            const suffix = node.suffix ??= outsideWidth(node, true, ctx)
            if (local.fromEnd) return local.ranks.shifted(local.fromEnd(), suffix)
            const extent = node.minimum === node.maximum ? node.minimum : part.length
            return reverseShape(suffix, extent, local.position(), root.clips, high, root.clips ? position() : undefined, ctx)
        } }
}

// A search in a joined contribution needs its fromIndex relative to that
// contribution. Track the widths still able to move the threshold. Keep
// this question alive after discovery releases its tree and until the
// comparison or its owner finishes.
function relativeSearchBound(node, bound, work) {
    const ctx = work.operationContext, terms = [], stack = []
    let minimum = 0, maximum = 0
    for (let parent = node.parent; parent; node = parent, parent = node.parent)
        if (node === parent.right) stack.push(parent.left)
    while (stack.length) {
        const side = stack.pop()
        if (side.minimum !== side.maximum && side.left) {
            stack.push(side.left, side.right)
            continue
        }
        minimum += side.minimum
        maximum += side.maximum
        if (side.minimum !== side.maximum) terms.push(sequenceExtent(side.part))
    }
    let start = typeof bound === "number" ? bound : bound.minimum
    let end = typeof bound === "number" ? bound : bound.maximum
    const low = Math.max(0, start - maximum), high = Math.max(0, end - minimum)
    if (low === high) return low
    const result = LinkedWidth.pending(low, high, ctx), releases = []
    let unregister
    const release = () => {
        for (const remove of releases) remove()
        releases.length = 0
        unregister?.()
    }
    const update = active => {
        if (!work.open || result.minimum === result.maximum) return
        const lo = Math.max(0, start - maximum), hi = Math.max(0, end - minimum)
        result.narrow(lo, hi, active)
        if (lo === hi) release()
    }
    for (const term of terms) {
        let low = term.minimum, high = term.maximum
        const remove = watch(term, (lo, hi, active) => {
            minimum += lo - low
            maximum += hi - high
            low = lo; high = hi
            update(active)
        })
        if (remove) releases.push(remove)
    }
    if (typeof bound !== "number") {
        const remove = watch(bound, (lo, hi, active) => { start = lo; end = hi; update(active) })
        if (remove) releases.push(remove)
    }
    if (result.minimum !== result.maximum) unregister = releaseOnClose(work, release)
    return result
}

// Rank follows the path only when a consumer asks for the numeric index.
function insertionPosition(node, origin, index, ctx) {
    while (node !== origin) {
        const parent = node.parent, cut = parent.cut
        if (cut && node === parent.left) {
            const width = parent.right.maximum
            index = continueGraphTransition(index, ctx, i => continueGraphTransition(inRange(cut, i), ctx,
                before => before ? i : i + width))
        } else if (node === parent.right) {
            const offset = cut ? cut.minimum === cut.maximum ? cut.minimum : cut.length : width(parent.left, ctx)
            index = continueGraphTransition(index, ctx, i => continueGraphTransition(offset, ctx, n => add(n, i)))
        }
        node = parent
    }
    return index
}

function currentPart(sequence) {
    let part = sequence?.capacityInput ?? sequence
    while (part && !part.parts && !part.origins) {
        const child = part.current
        if (!child) break
        part = child
    }
    return part
}

// Lift a run through each enclosing command. Split it at cut knees and
// native boundaries so its coordinate bounds advance uniformly across it.
function projectionAt(node, used, origin) {
    let low = used, high = used, room = MAX_COUNT - used, cause, uncertain, localLow, localHigh, crossesCut, prefix
    for (let parent = node.parent; parent; node = parent, parent = node.parent) {
        prefix ??= node.prefixCapacity
        const cut = parent.cut
        if (cut && node === parent.left) {
            const width = parent.right.maximum
            if (low < cut.maximum) room = Math.min(room, cut.maximum - low)
            else low = add(low, width)
            if (high < cut.minimum) room = Math.min(room, cut.minimum - high)
            else high = add(high, width)
            // A cursor's skip credit must name a contiguous range. A cut
            // inside it can separate consecutive old slots.
            if (cut.minimum !== cut.maximum && low !== high) crossesCut = true
        } else if (node === parent.right) {
            low = add(low, (cut ?? parent.left).minimum)
            high = add(high, (cut ?? parent.left).maximum)
        }
        if (parent === origin) { localLow = low; localHigh = high }
        let capacity = parent.capacityCause
        if (prefix?.scope === parent) { capacity = prefix.cause; prefix = undefined }
        if (!capacity || cause || uncertain) continue
        if (low >= MAX_ARRAY_LENGTH) cause = capacity
        else if (high >= MAX_ARRAY_LENGTH) { uncertain = true; room = Math.min(room, MAX_ARRAY_LENGTH - low) }
        else room = Math.min(room, MAX_ARRAY_LENGTH - high)
    }
    return { end: used + room, cause, uncertain, localLow, localHigh, crossesCut }
}

function indexBranches(root, parts, visited, shared) {
    if (visited.has(root)) return
    visited.add(root)
    const todo = [...parts]
    // Count materialized branches. A deferred occurrence opens only when
    // the cursor reaches it, including when it already has a known prefix.
    while (todo.length) {
        const part = todo.pop(), children = (part.capacityInput ?? part).parts
        if (!children) continue
        if (visited.has(part)) shared.add(part)
        else { visited.add(part); todo.push(...children) }
    }
}
function contribution(part, used = 0) {
    return { part: used < part.maximum ? part : undefined, used, minimum: part.minimum, maximum: part.maximum, available: used < part.minimum,
        frontier: used < part.maximum ? used : MAX_COUNT, remainingEnd: used < part.maximum ? part.maximum : 0 }
}
const skippedPositions = node => node.skipped
function cursorBranches(layout) {
    const { left, right } = layout
    if (left.skipped && right.skipped) {
        // One contiguous skip keeps its credit and ordered causes even if it
        // straddles this storage boundary. Split beside it on either side.
        const before = matchingLength(left, 0, left.length, skippedPositions, true)
        const after = before && matchingLength(right, 0, right.length, skippedPositions)
        if (after) {
            const at = after < right.length ? left.length + after : left.length - before
            return [restrict(layout, 0, at), restrict(layout, at, layout.length)]
        }
    }
    return [left, right]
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
    const extent = right.padding?.range.extent
    const minimum = extent?.minimum ?? node.exactWidth ?? add(left.minimum, right.minimum)
    const maximum = extent?.maximum ?? node.exactWidth ?? add(left.maximum, right.maximum)
    node.minimum = minimum
    node.maximum = maximum
    node.clips = left.clips || right.clips || right.maximum > MAX_COUNT - left.maximum
    node.available = left.available || right.available
    if (node.cut) {
        const { minimum: cutMin, maximum: cutMax } = node.cut, width = right.maximum
        node.frontier = Math.min(left.frontier < cutMax ? left.frontier : add(left.frontier, width), add(cutMin, right.frontier))
        node.remainingEnd = Math.max(left.remainingEnd <= cutMin ? left.remainingEnd : add(left.remainingEnd, width),
            right.remainingEnd ? add(cutMax, right.remainingEnd) : 0)
    } else if (extent) {
        node.frontier = Math.min(left.frontier, right.frontier)
        node.remainingEnd = Math.max(left.remainingEnd, right.remainingEnd)
    } else {
        node.frontier = Math.min(left.frontier, add(left.minimum, right.frontier))
        node.remainingEnd = right.remainingEnd ? add(left.maximum, right.remainingEnd) : left.remainingEnd
    }
    // Correlated pieces, such as data and its padding, cannot leave an
    // unread occurrence beyond the enclosing sequence's known end.
    node.remainingEnd = Math.min(node.remainingEnd, maximum)
}
function refresh(leaf) {
    leaf.available = leaf.used < leaf.minimum
    leaf.frontier = leaf.used === leaf.maximum ? MAX_COUNT : leaf.padding?.frontier ?? leaf.used
    leaf.remainingEnd = leaf.used < leaf.maximum ? leaf.padding?.remainingEnd ?? leaf.maximum : 0
    if (leaf.frontier === MAX_COUNT) leaf.part = undefined
    for (let node = leaf.parent; node; node = node.parent) summarize(node)
}
function outsideWidth(node, suffix, ctx) {
    let total = 0
    for (let parent = node.parent; parent; node = parent, parent = node.parent) {
        const other = suffix ? parent.right : parent.left
        if (node !== other) {
            const n = width(other, ctx)
            if (total === 0) total = n
            else if (n !== 0) total = continueGraphTransition(total, ctx, a => continueGraphTransition(n, ctx, b => add(a, b)))
        }
    }
    return total
}
function width(node, ctx) {
    if (node.minimum === node.maximum) return node.minimum
    if (node.cut) return node.length
    if (!node.left) return node.width ?? node.part.length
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
        inRange(node.part, 0)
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

export { JoinedOccurrences, unorderedOccurrences }
