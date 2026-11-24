import { ArrayView } from "./array-view.js"
import { createArrayFromRemap, readArrayPlacement } from "./array-remap.js"
import { combineErrors, ERROR_KIND, isPoisonError, validationError } from "./error.js"
import { enumerableLanguageKeyCandidates } from "./language-properties.js"
import { PlacementConstruction } from "./parent-placements.js"
import { densePlacement, placementPresent, projectPlacement, resolvePlacement, resolvePlacementTransition,
    STRUCTURAL_ERROR, transferPlacement } from "./property-versions.js"
import { collectInputs, continueGraphTransition, decideInputs } from "./internal-step.js"
import { isPending } from "./language-values.js"
import { isObjectLike } from "./meta.js"

const MAX_ARRAY_LENGTH = 0xffffffff
const MAX_COUNT = Number.MAX_SAFE_INTEGER
const MIXED_SELECTION = 1

// Leaves describe repeated placements or holes. Joins share captured
// subtrees; restriction and reversal never enumerate their occurrences.
function span(length, placement) {
    if (placement?.present === false && !placement.ownFailure && !placement.sourceVersion) placement = undefined
    const structural = placement?.role === STRUCTURAL_ERROR && !placement.transition
    const scalar = placement && !placement.sourceVersion && (!isObjectLike(placement.value) || isPoisonError(placement.value))
    const shared = Boolean(placement?.layoutChild)
    const implicit = structural || scalar || shared
    const stored = Boolean(placement) && !implicit
    return { length, placement, height: 1, errors: structural ? length : 0,
        poison: implicit && (placement.ownFailure || isPoisonError(placement.value)) ? length : 0,
        skipped: implicit && (placement.ownFailure || structural) ? length : 0,
        covered: implicit ? length : 0, selection: placement?.transition, stored, shared }
}
function branch(left, right) {
    if (!left.length) return right
    if (!right.length) return left
    if (!left.left && !right.left && left.placement === right.placement) return span(left.length + right.length, left.placement)
    return { left, right, length: left.length + right.length, height: 1 + Math.max(left.height, right.height),
        errors: left.errors + right.errors, poison: left.poison + right.poison, skipped: left.skipped + right.skipped,
        covered: left.covered + right.covered, selection: left.selection === right.selection ? left.selection : MIXED_SELECTION,
        stored: left.stored || right.stored, shared: left.shared || right.shared }
}
function balanced(left, right) {
    if (left.height > right.height + 1) {
        if (left.right.height > left.left.height)
            return branch(branch(left.left, left.right.left), branch(left.right.right, right))
        return branch(left.left, branch(left.right, right))
    }
    if (right.height > left.height + 1) {
        if (right.left.height > right.right.height)
            return branch(branch(left, right.left.left), branch(right.left.right, right.right))
        return branch(branch(left, right.left), right.right)
    }
    return branch(left, right)
}
function join(left, right) {
    const room = MAX_COUNT - left.length
    if (right.length > room) right = restrict(right, 0, room)
    if (!left.length || !right.length) return left.length ? left : right
    if (left.height > right.height + 1) return balanced(left.left, join(left.right, right))
    if (right.height > left.height + 1) return balanced(join(left, right.left), right.right)
    return branch(left, right)
}
// Build a balanced layout in one pass. Each completed pair of equally
// tall runs merges once instead of rebuilding the left prefix per slot.
class LayoutBuilder {
    parts = []
    append(node) {
        if (!node.length) return
        const parts = this.parts
        while (parts.length && parts[parts.length - 1].height <= node.height)
            node = join(parts.pop(), node)
        parts.push(node)
    }
    finish() {
        let node = span(0)
        for (let i = this.parts.length - 1; i >= 0; i--) node = join(this.parts[i], node)
        return node
    }
}
function restrict(node, first, end) {
    if (first === 0 && end === node.length) return node
    if (end <= first) return span(0)
    if (!node.left) return span(end - first, node.placement)
    const middle = node.left.length
    if (end <= middle) return restrict(node.left, first, end)
    if (first >= middle) return restrict(node.right, first - middle, end - middle)
    return join(restrict(node.left, first, middle), restrict(node.right, 0, end - middle))
}
function layoutAt(node, index) {
    while (node.left) {
        if (index < node.left.length) node = node.left
        else { index -= node.left.length; node = node.right }
    }
    return node.placement
}

// Identity depends on prescribed writes. A known present placement or flag
// settles that question even when another selected presence never settles.
function possibleWrites(node, ctx) {
    return anyPlacement(node, ctx, part => {
        if (part.covered) return true
        if (!part.stored) return false
        if (!part.left) return resolvePlacementTransition(part.placement, ctx, placementPresent)
    })
}

function anyPlacement(node, ctx, prove) {
    const waits = [], seen = new Set()
    function visit(part) {
        if (seen.has(part)) return false
        seen.add(part)
        const answer = prove(part)
        if (answer === undefined) return visit(part.left) || visit(part.right)
        if (typeof answer === "boolean") return answer
        waits.push(answer)
        return false
    }
    if (visit(node)) return true
    return anyPresent(waits, ctx)
}

function anyPresent(inputs, ctx) {
    if (inputs.length < 2) return inputs[0] ?? false
    return decideInputs(inputs, ctx, (_inputs, present, remaining) => present || (remaining ? undefined : false))
}

// Count each captured placement across leaves and shared subtrees. Child
// counts add to the captured length, which is already bounded by MAX_COUNT.
function placementCounts(node, include, placements = new Map()) {
    const order = [], copies = new Map()
    function visit(part) {
        if (copies.has(part) || include && !include(part)) return
        copies.set(part, 0)
        if (part.left) { visit(part.left); visit(part.right) }
        order.push(part)
    }
    visit(node)
    copies.set(node, 1)
    for (let i = order.length - 1; i >= 0; i--) {
        const part = order[i], n = copies.get(part)
        if (part.left) for (const child of [part.left, part.right])
            copies.set(child, (copies.get(child) ?? 0) + n)
        else if (part.length) placements.set(part.placement, (placements.get(part.placement) ?? 0) + n * part.length)
    }
    return placements
}

// Publish a repeated placement once, including its managed parent relationships.
// An open prefix leaves repeated producers in the region until they settle.
function compactLayout(node, ctx, prefix = false) {
    if (!node.stored) return node
    const replacements = new Map(), waits = []
    for (const [p, count] of placementCounts(node, part => part.stored)) {
        if (count === 1) continue
        if (!p.sourceVersion) { replacements.set(p, { ...p, layoutChild: true }); continue }
        if (prefix) return span(0)
        const wait = resolvePlacementTransition(p, ctx, selected => resolvePlacement(selected, ctx, ready => {
            const layoutChild = isObjectLike(ready.value) && !isPoisonError(ready.value)
            replacements.set(p, { ...ready, sourceVersion: undefined, ownFailure: p.ownFailure ?? ready.ownFailure, layoutChild })
        }))
        if (isPending(wait, ctx)) waits.push(wait)
    }
    if (!waits.length && !replacements.size) return node
    const finish = () => mapLayout(node, part => part.left ? !part.stored && part : replacements.has(part.placement) ?
        span(part.length, replacements.get(part.placement)) : part)
    return waits.length ? collectInputs(waits, ctx, finish) : finish()
}
function mapLayout(node, select, reverse = false, cache = new Map()) {
    const replacement = select(node)
    if (replacement) return replacement
    if (cache.has(node)) return cache.get(node)
    const left = mapLayout(node.left, select, reverse, cache), right = mapLayout(node.right, select, reverse, cache)
    const result = reverse ? branch(right, left) :
        left === node.left && right === node.right ? node : branch(left, right)
    cache.set(node, result)
    return result
}
function reverseLayout(node) { return mapLayout(node, part => !part.left && part, true) }
function denseLayout(node, ctx) {
    const present = { present: true, value: undefined }
    return mapLayout(node, part => {
        if (part.left) return
        const p = part.placement
        const next = p ? densePlacement(p, ctx) : present
        return next === p ? part : span(part.length, next)
    })
}
function flagPositions(node, cause, ctx) {
    if (!cause) return node
    const flagged = mapLayout(node, part => {
        if (part.flaggedBy === cause || part.errors === part.length) return part
        if (part.left) return
        const p = part.placement ?? { value: undefined, present: false }
        const next = projectPlacement(p, ctx, selected => {
            if (selected.role === STRUCTURAL_ERROR || selected.ownFailure === cause) return selected
            const failure = selected.ownFailure ? combineErrors([selected.ownFailure, cause]) : cause
            return { ...selected, ownFailure: failure }
        })
        return next === p ? part : span(part.length, next)
    })
    // A later enclosing join can apply the same cause to this entire result.
    if (flagged !== node) flagged.flaggedBy = cause
    return flagged
}
function capacityError(ctx) { return validationError("Invalid Array length", ctx, ERROR_KIND.InvalidArrayLength) }
function structuralPlacement(cause) { return { value: cause, present: true, role: STRUCTURAL_ERROR } }
function layoutFromRemap(entries) {
    const output = new LayoutBuilder()
    let next = 0
    for (const key of Object.keys(entries)) {
        const index = Number(key)
        if (next < index) output.append(span(index - next))
        output.append(span(1, entries[key]))
        next = index + 1
    }
    if (next < entries.length) output.append(span(entries.length - next))
    return output.finish()
}

// A command introduces loss only where the virtual tail still contains an
// unmarked slot. Its direct result can ask this without rebuilding the layout.
function capacityFailure(node, ctx, cause) {
    if (node.length <= MAX_ARRAY_LENGTH) return
    const tail = restrict(node, MAX_ARRAY_LENGTH, node.length)
    const unmarked = anyPlacement(tail, ctx, part => {
        if (part.errors === part.length) return false
        if (!part.selection) return true
        if (part.selection !== MIXED_SELECTION)
            return resolvePlacementTransition(layoutAt(part, 0), ctx, p => p.role !== STRUCTURAL_ERROR)
    })
    return continueGraphTransition(unmarked, ctx, lost => lost ? cause() : undefined)
}

function projectCapacity(node, ctx, exceeded = false, cause) {
    let loss
    cause ??= () => loss ??= capacityError(ctx)
    if (node.length <= MAX_ARRAY_LENGTH) return { node, failure: exceeded ? cause() : undefined }
    const tail = restrict(node, MAX_ARRAY_LENGTH, node.length)
    const output = projectLoss(tail, cause, ctx)
    return { node: output === tail ? node : join(restrict(node, 0, MAX_ARRAY_LENGTH), output),
        get failure() { return exceeded ? cause() : capacityFailure(node, ctx, cause) } }
}

function capacityPlacement(p, cause, ctx) {
    const select = selected => selected?.role === STRUCTURAL_ERROR ? selected : structuralPlacement(cause())
    const projected = p?.transition ? projectPlacement(p, ctx, select) : select(p)
    if (projected.transition) projected.transition.structuralError = true
    return projected
}

function projectLoss(node, cause, ctx, firstRun = false) {
    // Copies sharing a structural predecessor select the same marker. One
    // cursor credit covers that run even if its cause is still pending.
    if (firstRun) while (node.selection === MIXED_SELECTION) node = node.left
    let marker
    return mapLayout(node, part => {
        if (part.errors === part.length) return part
        if (!part.selection && !part.errors) return span(part.length, marker ??= structuralPlacement(cause()))
        if (part.selection && part.selection !== MIXED_SELECTION)
            return span(part.length, capacityPlacement(layoutAt(part, 0), cause, ctx))
    })
}

function collectCauses(node, causes, seen) {
    if (!node.poison || seen.has(node)) return
    seen.add(node)
    if (!node.left) causes.add(node.placement.ownFailure ?? node.placement.value)
    else { collectCauses(node.left, causes, seen); collectCauses(node.right, causes, seen) }
}

function layoutCause(node) {
    const causes = new Set()
    collectCauses(node, causes, new Set())
    return combineErrors(causes)
}

// Export observes own status. Its hidden payload can remain pending forever
// without becoming a dependency of an already failed visible placement.
function visibleLayout(node) {
    return mapLayout(node, part => part.left ? !part.stored && part : part.placement?.ownFailure ?
        span(part.length, { value: part.placement.ownFailure, present: true }) : part)
}

// A structural subtree has no comparable payload. Keep the subtree so a
// deferred search bound can still restrict the exact set of required causes.
function* searchRuns(node, first, backwards, seen, groupErrors = true) {
    if (!node.length || seen?.has(node)) return
    seen?.add(node)
    if (!node.left || groupErrors && node.errors === node.length) { yield { node, first }; return }
    const middle = first + node.left.length
    if (backwards) yield* searchRuns(node.right, middle, true, seen, groupErrors)
    yield* searchRuns(node.left, first, backwards, seen, groupErrors)
    if (!backwards) yield* searchRuns(node.right, middle, false, seen, groupErrors)
}

function skippedRun(layout, first, limit) {
    const range = restrict(layout, first, limit)
    let count = 0
    const scan = part => {
        if (part.skipped === part.length) { count += part.length; return true }
        return part.skipped > 0 && scan(part.left) && scan(part.right)
    }
    scan(range)
    if (count > 1) return restrict(range, 0, count)
}

// A skipped position contributes its visible failure as permanent output.
// Its own flag may hide either healthy data or an older structural Error.
function missingOutputMarkers(range) {
    return mapLayout(range, part => {
        if (!part.left) return part.placement.ownFailure
            ? span(part.length, structuralPlacement(part.placement.ownFailure)) : part
    })
}

// Terminals without graph edges can stay in the layout. Managed and pending
// placements use normal backing publication, parent indexing and COW.
class LayoutRegion {
    implicit = true
    pending = false
    start = 0
    constructor(layout) { this.layout = layout; this.end = layout.length }
    versionAt(index) { return index >= this.start && index < this.end ? layoutAt(this.layout, index) : undefined }
    counts(first, end) { return restrict(this.layout, first, end) }
    copyIndividualSlots(first, end, slots, offset) {
        const range = this.counts(first, end)
        return !range.shared && visitIndividualPlacements(range, first - offset, false, (p, i) => { slots[i] = p })
    }
    *keys(first, end) {
        yield* visit(restrict(this.layout, first, end), first)
        function* visit(node, offset) {
            if (!node.covered) return
            if (node.covered === node.length) {
                for (let i = 0; i < node.length; i++) yield offset + i
            } else { yield* visit(node.left, offset); yield* visit(node.right, offset + node.left.length) }
        }
    }
    skippedRun(index, limit) { return skippedRun(this.layout, index, limit) }
    children(range, visit) {
        if (!this.layout?.shared) return
        const counts = new Map()
        const collect = (first, end) => placementCounts(restrict(this.layout, first, end), part => part.shared, counts)
        if (range) range.intervals(collect)
        else collect(0, this.layout.length)
        for (const [p, count] of counts) visit(p, count)
    }
    visitChildKeys(placement, first, end, visit) {
        if (!this.layout?.shared) return
        const found = new Map()
        function contains(part) {
            if (!part.shared) return false
            if (!part.left) return part.placement === placement
            if (!found.has(part)) found.set(part, contains(part.left) || contains(part.right))
            return found.get(part)
        }
        const walk = (part, offset) => {
            if (offset >= end || offset + part.length <= first || !contains(part)) return
            if (part.left) {
                if (walk(part.left, offset) === false) return false
                return walk(part.right, offset + part.left.length)
            }
            if (part.placement === placement)
                for (let i = Math.max(offset, first), stop = Math.min(offset + part.length, end); i < stop; i++)
                    if (visit(i) === false) return false
        }
        return walk(this.layout, 0)
    }
    visit(range, owner, visit, fail, needsOutput) {
        const ctx = owner.operationContext, waits = []
        const seen = new Set(), causes = new Set()
        range.intervals((first, end) => collectCauses(restrict(this.layout, first, end), causes, seen))
        for (const cause of causes) fail(cause)
        if (needsOutput?.()) range.intervals((first, end) => write(restrict(this.layout, first, end), first))
        if (!needsOutput?.()) this.children(range, p => { if (owner.open && !p.ownFailure) record(p) })
        if (waits.length) return collectInputs(waits, ctx, () => undefined, owner)
        function record(p, key) {
            const result = visit(p, key)
            if (isPending(result, ctx)) waits.push(result)
        }
        function write(node, offset) {
            if (node.covered === node.poison || !needsOutput()) return
            if (node.left) { write(node.left, offset); write(node.right, offset + node.left.length); return }
            for (let i = 0; i < node.length && needsOutput(); i++) record(node.placement, String(offset + i - range.offset))
        }
    }
}

function captureLayout(array, ctx, length, first = 0, end = length, inspect) {
    if (first >= end) return span(0)
    const view = ArrayView.region(array, ctx)
    let base = span(end - first)
    for (const range of ArrayView.implicitRanges(array, ctx)) {
        const layout = range.region.layout ?? range.region.placements
        if (!layout) continue
        const low = Math.max(first, range.first - range.offset), high = Math.min(end, range.end - range.offset)
        if (high > low) {
            const occupied = restrict(layout, range.offset + low, range.offset + high)
            base = join(join(restrict(base, 0, low - first), occupied), restrict(base, high - first, end - first))
        }
    }
    const output = new LayoutBuilder()
    let next = 0
    for (const key of enumerableLanguageKeyCandidates(array, ctx, first, end, undefined, !view?.pending || Boolean(view.placements))) {
        const index = Number(key) - first
        const placement = readArrayPlacement(array, key, ctx, inspect)
        if (next < index) output.append(restrict(base, next, index))
        output.append(span(1, placement))
        next = index + 1
    }
    if (next < end - first) output.append(restrict(base, next, end - first))
    return output.finish()
}

function storedPlacements(node, visit, start = 0) {
    function write(part, index) {
        if (!part.stored) return
        if (part.left) { write(part.left, index); write(part.right, index + part.left.length); return }
        for (let offset = 0; offset < part.length; offset++) visit(index + offset, part.placement)
    }
    write(node, start)
}
function implicitLayout(node) {
    return mapLayout(node, part => !part.stored ? part : !part.covered ? span(part.length) : undefined)
}
// Dense materialization must also bound runs of holes. A sparse destination
// can skip an entire empty range. Both keep repeated spans and branches compact.
function visitIndividualPlacements(node, first, sparse, visit) {
    const seen = new Set()
    return walk(node, first)

    function walk(part, index) {
        if (!part.length || sparse && !part.covered && !part.stored) return true
        if (!part.left) {
            if (part.length !== 1) return false
            if (part.placement) visit(part.placement, index)
            return true
        }
        if (seen.has(part)) return false
        seen.add(part)
        return walk(part.left, index) && walk(part.right, index + part.left.length)
    }
}
function closedLayout(node, ctx) {
    // Materialize isolated occurrences directly. Shared subtrees and repeated
    // spans remain compact regardless of their logical width.
    if (node.length <= MAX_ARRAY_LENGTH && !node.skipped && !node.shared) {
        const entries = []
        if (visitIndividualPlacements(node, 0, true, (p, i) => { entries[i] = p })) {
            entries.length = node.length
            return createArrayFromRemap(entries, ctx)
        }
    }
    const backing = createArrayFromRemap([], ctx)
    const producers = ArrayView.attachRegion(backing, new LayoutRegion(implicitLayout(node)), ctx)
    storedPlacements(node, (index, p) => transferPlacement(p, producers, String(index), ctx, undefined, undefined, false))
    return PlacementConstruction.initializeAndPublish(new ArrayView(backing, ctx, 0, node.length), ctx, () => {})
}

export { LayoutBuilder, MAX_ARRAY_LENGTH, MAX_COUNT, capacityError, capacityFailure, capacityPlacement, structuralPlacement, projectLoss, skippedRun, missingOutputMarkers, span, join, restrict, layoutFromRemap,
    layoutAt, layoutCause, searchRuns, mapLayout, reverseLayout, denseLayout, flagPositions, projectCapacity, captureLayout, closedLayout, LayoutRegion, storedPlacements, implicitLayout, placementCounts, compactLayout, possibleWrites, anyPresent, visibleLayout }
