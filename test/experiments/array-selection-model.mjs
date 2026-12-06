// A bounded, independent design experiment. No runtime modules or Promise machinery.
import assert from "node:assert/strict"

const undecided = Symbol("undecided")
const outside = Symbol("outside")
const hole = Symbol("hole")
const payload = Symbol("known payload")

function span(slots) {
    return { kind: "span", min: slots.length, max: slots.length, slots }
}

function join(left, right) {
    return { kind: "join", min: left.min + right.min, max: left.max + right.max, left, right }
}

function reverse(source, dense) {
    return { kind: "reverse", min: source.min, max: source.max, source, dense }
}

function take(source, back, count) {
    return { kind: "take", min: Math.min(source.min, count), max: Math.min(source.max, count), source, back, count }
}

function nativeSlot(array, back, rank) {
    if (rank >= array.length) return outside
    const index = back ? array.length - 1 - rank : rank
    return Object.hasOwn(array, index) ? array[index] : hole
}

// A point demand can begin at either end. An unresolved width need only be
// consulted if the requested coordinate crosses that particular contribution.
function select(node, back, rank) {
    if (rank >= node.max) return outside
    switch (node.kind) {
    case "span": return nativeSlot(node.slots, back, rank)
    case "open": return undecided
    case "join": {
        const near = back ? node.right : node.left
        const far = back ? node.left : node.right
        if (rank < near.min) return select(near, back, rank)
        if (near.min === near.max) return select(far, back, rank - near.min)
        return undecided
    }
    case "reverse": {
        const value = select(node.source, !back, rank)
        return node.dense && value === hole ? undefined : value
    }
    case "take":
        if (back === node.back || node.source.max <= node.count) return select(node.source, back, rank)
        if (node.min === node.max) return select(node.source, node.back, node.max - rank - 1)
        return undecided
    default: throw Error("Unknown expression")
    }
}

const extra = [payload, , undefined]
const transforms = [
    [s => reverse(s, false), a => a.slice().reverse()],
    [s => reverse(s, true), a => a.toReversed()],
    [s => take(s, false, 2), a => a.slice(0, 2)],
    [s => take(s, true, 2), a => a.slice(-2)],
    [s => join(s, span(extra)), a => a.concat(extra)],
    [s => join(span(extra), s), a => extra.concat(a)],
]
const pointCounts = { histories: 0, demands: 0, decided: 0, conditional: 0, postponedInSample: 0 }

function compareHistories(node, completions, remaining) {
    pointCounts.histories++
    for (const back of [false, true]) {
        for (let rank = 0; rank <= 6; rank++) {
            pointCounts.demands++
            const predicted = select(node, back, rank)
            const values = completions.map(a => nativeSlot(a, back, rank))
            if (predicted !== undecided) {
                for (const actual of values) assert.equal(predicted, actual)
                pointCounts.decided++
            } else if (values.every(v => v === values[0])) pointCounts.postponedInSample++
            else pointCounts.conditional++
        }
    }
    if (!remaining) return
    for (const [build, apply] of transforms) compareHistories(build(node), completions.map(apply), remaining - 1)
}

const open = { kind: "open", min: 0, max: Infinity }
const unknownSamples = [[], [3], Array(2), [undefined, 3, 4], [3, , 4, 5], [3, 4, 5, 6, 7]]
for (const block of [[payload, , undefined], [undefined, payload, ,], [ , undefined, payload]]) {
    for (const back of [false, true]) {
        const node = back ? join(open, span(block)) : join(span(block), open)
        const completions = unknownSamples.map(a => back ? a.concat(block) : block.concat(a))
        for (let rank = 0; rank < block.length; rank++) {
            const expected = nativeSlot(block, back, rank)
            assert.equal(select(node, back, rank), expected)
            assert.equal(select(reverse(node, false), !back, rank), expected)
            assert.equal(select(reverse(node, true), !back, rank), expected === hole ? undefined : expected)
        }
        compareHistories(node, completions, 3)
    }
}

// Ready replacement, one unknown index, nonempty receiver. Index/root failure
// is one failing alternative. In range, each individual position can be removed.
const positions = [[], ["E"], ["F"], ["E", "F"]]
const overwriteCounts = { arrays: 0, guaranteed: 0 }
function checkOverwrite(input, remaining) {
    if (input.length) {
        const badPositions = input.filter(causes => causes.length > 0).length
        const everyChoiceFails = input.every((_, i) => input.with(i, []).some(causes => causes.length > 0))
        assert.equal(badPositions > 1, everyChoiceFails)
        overwriteCounts.arrays++
        if (everyChoiceFails) overwriteCounts.guaranteed++
    }
    if (remaining) for (const slot of positions) checkOverwrite([...input, slot], remaining - 1)
}
checkOverwrite([], 6)
console.log(JSON.stringify({ pointCounts, overwriteCounts }, null, 2))
