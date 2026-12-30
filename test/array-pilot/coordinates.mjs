// Phase 2. Small, bounded coordinate model, then the long-history test of
// the same cancellation. No engine, model or host supplies a cached answer.
import assert from "node:assert/strict"
import { LIMIT, selection, counted, translation, translations } from "../../src/array/coordinates.js"
import { chains, coordinateCases, compare } from "../array-cases/coordinates.mjs"
import { derive } from "../array-worlds/ordinary.mjs"
import { REQUIRED, OPTIONAL, UNSAFE } from "../reference/array-worlds/index.mjs"

const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => i + lo)
const WAIT = Symbol("waiting")
function agree(xs) {
    return xs.every(v => Object.is(v, xs[0])) ? xs[0] : WAIT
}
function hull(xs) {
    const data = xs.filter(i => i !== undefined)
    return [...data.length ? range(Math.min(...data), Math.max(...data)) : [],
        ...xs.length !== data.length ? [undefined] : []]
}

function transfer(row, [action, ...args]) {
    if (action === "append") return [...row, ...args.map(i => [i])]
    const remove = action === "remove"
    const { i, j } = (remove ? counted : selection)(row.length, ...args)
    return remove ? [...row.slice(0, i), ...row.slice(j)] : row.slice(i, j)
}

// The small model keeps a row for each input length to expose the precision
// floor. The implementation under test for large N uses fixed-size proofs.
function fold(low, high, operations, reuse, ancestor) {
    let rows = range(low, high).map(n => range(0, n - 1).map(i => [i]))
    let breaks = 0
    for (const [index, request] of operations.entries()) {
        const [op, ...args] = request
        const lo = Math.min(...rows.map(row => row.length)), hi = Math.max(...rows.map(row => row.length))
        const cuts = op === "remove" ? [args[0], args[0] + args[1]] : op === "append" ? [] : args
        const old = reuse?.get(index)
        // Even an unchanged final width cannot validate this cache. The
        // incoming variables and active guards are part of the proof.
        const known = old && old.base === ancestor && old.lo === lo && old.hi === hi
        const active = known ? old.active : new Set(cuts.map(Math.abs).filter(t => lo < t && t < hi)).size
        if (reuse && !known) reuse.set(index, { base: ancestor, lo, hi, active })
        breaks += active
        if (breaks >= 2 && index > 0) {
            const possible = range(0, hi - 1).map(i =>
                hull(rows.flatMap(row => row[i] ?? [])))
            rows = range(lo, hi).map(n => possible.slice(0, n))
        }
        rows = rows.map(row => transfer(row, request))
    }
    const end = i => {
        const sources = rows.flatMap(r => r.at(i) ?? [undefined])
        return breaks >= 2 && operations.length > 1 ? hull(sources) : [...new Set(sources)]
    }
    return { breaks, rows, front: end(0), rear: end(-1), length: agree(rows.map(r => r.length)) }
}

function catalogue() {
    let proofs = 0, optional = 0, checks = 0, narrowed = 0
    const delays = new Set()
    for (const [name, , lo, hi, ops] of chains) {
        const warm = new Map()
        for (const n of range(lo, hi).reverse()) {
            const original = compare(lo, n, ops)
            const canonical = fold(lo, n, ops)
            for (const source of ["K", "K", "J"]) {
                const current = fold(lo, n, ops, warm, source)
                assert.deepEqual(current, canonical)
                for (const side of ["front", "rear"]) {
                    assert.deepEqual(current[side], original[side].interval, name)
                    for (const q of ["value", "presence", "error", "write"]) {
                        const read = i => q === "value" ? i : q === "presence" ? i != null && i % 2 === 0 :
                            q === "error" ? i === 1 : ops.some(([op]) => op === "remove")
                        const answer = agree(current[side].map(read))
                        if (answer !== WAIT) assert.equal(answer, agree(original[side].positions.map(read)))
                        proofs++
                    }
                }
                narrowed++
            }
        }
    }
    for (const p of coordinateCases()) {
        if (!p.coordinate) continue
        const [, , low, high, operations] = chains.find(([id]) => id === p.coordinate.id)
        const data = [...p.initial.a, ...p.initial.b]
        const model = derive(p, "Scatter", "direct")
        const cache = new Map()
        let ready = false, other = false
        for (const { when, values } of model.timeline) {
            if (when === "K") ready = true
            if (when === "J") other = true
            const lo = ready ? p.coordinate.n : low, hi = ready ? lo : high
            const current = fold(lo, hi, operations, cache, ready ? null : "K")
            assert.deepEqual(current, fold(lo, hi, operations))
            const failure = fold(high, high, operations)
            const bad = (i, failed = false) => failed && i >= low || data[i]?.error ? true :
                data[i]?.control ? other ? true : WAIT : false
            const bool = (row, failed) => {
                const bits = row.map(indices => agree(indices.map(i => bad(i, failed))))
                return bits.includes(true) || (bits.includes(WAIT) ? WAIT : false)
            }
            const value = i => i < 0 ? i : i === undefined ? { $: "undefined" } :
                data[i]?.error ? { error: data[i].error, kind: "OperationInputFailed", source: "leaf:" + data[i].error } : data[i]
            const checksHere = {
                n: current.length,
                bad: agree([...current.front.map(i => bad(i)), ...ready ? [] : failure.front.map(i => bad(i, true))]),
                any: agree([...current.rows.map(r => bool(r, false)), ...ready ? [] : failure.rows.map(r => bool(r, true))]),
                front: ready ? value(current.front[0]) : WAIT,
                rear: ready ? value(current.rear[0]) : WAIT
            }
            for (const [key, point] of Object.entries(values)) {
                const name = key.replace("fresh.", "")
                if (!Object.hasOwn(checksHere, name)) continue
                const got = checksHere[name], label = [p.id, when, key].join("/")
                if (got === WAIT) {
                    assert.notEqual(point.timing, REQUIRED, label)
                    if (point.timing === OPTIONAL) { optional++; delays.add(p.id) }
                } else {
                    assert.notEqual(point.timing, UNSAFE, label)
                    assert.deepEqual(got, point.value, label)
                }
                checks++
            }
        }
    }
    assert.equal(delays.size, 90)
    // Grouping on an unbounded receiver spuriously adds the clamp at 2.
    const ops = chains.find(([name]) => name === "group")[4]
    assert.equal(fold(0, 4, ops).breaks, 1)
    assert.equal(fold(0, 6, ops.slice(1)).breaks, 2)
    return { checks, proofs, narrowed, optional, delayedPrograms: delays.size }
}

function order(k, kind) {
    const indices = range(0, k - 1)
    if (kind === "reverse") indices.reverse()
    if (kind === "shuffle") {
        let seed = 17041
        for (let i = k - 1; i > 0; i--) {
            seed = Math.imul(1664525, seed) + 1013904223 >>> 0
            const j = seed % (i + 1)
            ;[indices[i], indices[j]] = [indices[j], indices[i]]
        }
    }
    return indices
}

// [0,1,2] ++ (P_i,U_i,V_i)* with two paid front drops per round.
// Each source label is distinct, including the missing-part marker.
// A prefix of variable width obscures this address until the prefix fits.
function measure(n, kind, readers, cache, variant) {
    const k = n / 4, permutation = order(k, kind)
    const input = Array(k).fill(null)
    const work = { canonical: 0, proofs: 0, folds: 0, invalidated: 0, seeks: 0,
        deliveries: 0, wakes: 0, peak: 0, live: 0, released: 0, queries: 0 }
    function leaf(i) {
        const part = input[i]
        work.proofs++
        const summary = part === null ? translation(2, LIMIT + 2, 2) :
            translation(2 + part.length, 2 + part.length, 2)
        return { summary, i, part }
    }
    const path = []
    function rebuild(t) {
        t.summary = translations(t.left.summary, t.right.summary)
        work.folds++
        work.proofs++
        assert.equal(t.summary.need, 0)
        return t
    }
    function build(lo, hi, parent) {
        const node = { parent }
        work.live++
        if (hi - lo === 1) {
            path[lo] = node
            return Object.assign(node, leaf(lo))
        }
        const mid = (lo + hi) >> 1
        node.left = build(lo, mid, node)
        node.right = build(mid, hi, node)
        return rebuild(node)
    }
    let root = build(0, k)
    work.peak = work.live
    // Rechecking proofs, not rebuilding the input graph, is the cold path.
    function ask(side) {
        work.queries++
        const { lo, hi, drop, peakLo } = root.summary
        work.proofs++
        if (3 + peakLo > LIMIT) return "overflow"
        if (side === "width") return lo === hi ? 3 + lo : WAIT
        const rear = side === "rear"
        let at = rear ? 0 : drop - 3, t = root
        if (at < 0) return at + 3
        while (t.left) {
            work.seeks++
            const first = rear ? t.right : t.left, second = rear ? t.left : t.right
            const { lo, hi, drop } = first.summary
            if (at < drop + lo) t = first
            else if (lo === hi) { at -= drop + lo; t = second }
            else return WAIT
        }
        if (rear) return "V" + t.i
        if (!t.part) return WAIT
        return t.part[at] ?? (at === t.part.length ? "U" : "V") + t.i
    }
    // Linear, ungrouped reference for each checkpoint. Track the first
    // unknown width and keep only the suffix it can no longer affect.
    function fresh() {
        let width = 3, point, uncertain = false, at = 2 * k - 3
        for (let i = 0; i < k; i++) {
            work.canonical += 4
            const p = input[i]
            uncertain ||= !p
            if (p) width += p.length
            if (point === undefined) {
                if (!p) point = WAIT
                else if (at < p.length) point = p[at]
                else if (at === p.length) point = "U" + i
                else if (at === p.length + 1) point = "V" + i
                else at -= p.length + 2
            }
        }
        return [uncertain ? WAIT : width, point, "V" + (k - 1)]
    }
    const demands = ["width", "front", "rear"]
    const live = new Set(readers ? demands : [])
    function observe() {
        const reference = fresh()
        for (const [i, name] of demands.entries()) {
            if (cache === "cold" || live.has(name)) {
                const result = ask(name)
                assert.equal(result, reference[i])
                if (result !== WAIT && live.delete(name)) work.deliveries += readers
            }
        }
    }
    observe()
    for (const i of permutation) {
        input[i] = variant === "empty" || i !== Math.floor(k / 2) ? [] : [variant]
        let node = path[i]
        Object.assign(node, leaf(i))
        path[i] = null
        while (node.parent) {
            work.invalidated++
            node = rebuild(node.parent)
        }
        work.released++ // discharged part dependency, independently of the span
        if (live.size) work.wakes++
        observe()
    }
    assert.equal(work.deliveries, 3 * readers)
    assert.equal(work.released, k)
    assert(work.folds <= k * (1 + Math.ceil(Math.log2(k))))
    assert(work.seeks <= 2 * (k + 1) * Math.ceil(Math.log2(k)))
    // Keep just the decided result at last use, drop the entire scratch index.
    root = null
    work.live = path.filter(Boolean).length
    return { n, kind, readers, cache, variant, ...work }
}

export function coordinateTrial(sizes = [500, 1000, 2000]) {
    const cases = catalogue()
    const rows = []
    for (const n of sizes) for (const kind of ["forward", "reverse", "shuffle"])
        for (const readers of [0, 1, n]) for (const cache of ["cold", "warm"])
            for (const variant of ["empty", "W", "missing"]) rows.push(measure(n, kind, readers, cache, variant))
    return { cases, seed: 17041, rows }
}
if (import.meta.main) console.log(JSON.stringify(coordinateTrial()))
