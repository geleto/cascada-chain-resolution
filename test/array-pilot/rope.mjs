import assert from "node:assert/strict"
import * as old from "../../src/array-layout.js"
import * as next from "../../src/array/rope.js"
import { median, ratio } from "./budgets.mjs"

export function checkRope() {
    let seed = 1437
    const rand = n => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) % n
    const slots = [undefined, { present: false, ownFailure: {} }, { present: true },
        { value: 1, present: true }, { value: 1, present: true, structural: true }]
    let model = [], root = next.span(0), points = 0
    for (let i = 0; i < 4096; i++) {
        let start = rand(model.length + 1), end = start + rand(model.length - start + 1)
        const count = rand(19), slot = slots[rand(slots.length)]
        if (!i || (rand(5) && model.length < 512)) {
            model.splice(start, end - start, ...Array(count).fill(slot))
            root = next.join(next.restrict(root, 0, start),
                next.join(next.span(count, slot), next.restrict(root, end, root.length)))
        } else {
            model = model.slice(start, end)
            root = next.restrict(root, start, end)
        }
        if (rand(3)) { root = next.reverse(root); model.reverse() }
        assert.equal(model.length, root.length)
        assert.equal(root.marked, model.filter(s => s?.structural).length)
        assert.equal(root.present, model.filter(s => s?.present).length)
        assert(root.height <= 2 * Math.ceil(Math.log2(root.length + 1)) + 1)
        let seen = 0
        const handle = next.opaque(root)
        handle.visitRuns((p, n, at) => {
            assert.equal(at, seen)
            for (let j = at; j < at + n; j++) {
                assert.equal(model[j], p)
                assert.equal(next.at(root, j), p)
                assert.equal(next.at(root, root.length - 1 - j, true), p)
                points += 2
            }
            seen += n
        })
        assert.equal(seen, model.length)
        seen = 0
        handle.visitRuns(() => { seen++; return false })
        assert.equal(seen, +!!model.length)
    }
    let shared = next.join(next.span(1, slots[1]), next.span(1, slots[4]))
    for (let i = 0; i < 30; i++) shared = next.join(shared, shared)
    let folds = 0
    assert.equal(next.fold(shared, { run(p, n) { folds++; return n }, combine: (x,y) => x+y }), 2 ** 31)
    assert.equal(folds, 2)
    return { seed: 1437, points, folds }
}

export function exponent(rows, key) {
    const logs = rows.map(x => [Math.log(x.n), Math.log(key(x))])
    const avg = k => logs.reduce((s, x) => s + x[k], 0) / logs.length
    const a = avg(0), b = avg(1)
    return Math.round(1000 * logs.reduce((s,[n,t]) => s + (n-a)*(t-b), 0) /
        logs.reduce((s,[n]) => s + (n-a)**2, 0)) / 1000
}

// Matching API, placement inputs, two restrictions and a rejoin. The
// incumbent reads actual placement fields, as does its replacement.
function sample({ span, join, restrict, Builder = old.LayoutBuilder }, slots, n, batch) {
    let result
    const start = performance.now()
    for (let i = 0; i < batch; i++) {
        const builder = new Builder()
        for (const p of slots) builder.append(span(n / slots.length, p))
        const tree = builder.finish()
        const mid = n / 2
        result = join(restrict(tree, mid, n), restrict(tree, 0, mid))
    }
    const elapsed = (performance.now() - start) / batch
    assert.equal(result.length, n)
    const value = at => {
        let cursor = result
        while (cursor.left) {
            if (at < cursor.left.length) cursor = cursor.left
            else { at -= cursor.left.length; cursor = cursor.right }
        }
        return cursor.placement
    }
    for (const at of [0, n / 2 - 1, n / 2, n - 1])
        assert.equal(value(at), slots.length === 1 ? slots[0] : slots[(at + n / 2) % n])
    return Math.round(elapsed * 1e6) / 1e6
}

export function ropeTrial() {
    assert(global.gc)
    const jobs = []
    for (const repeated of [false, true]) {
        const rows = []
        for (const n of repeated ? [1e3,1e6,1e9] : [1e4,3e4,1e5]) {
            const batch = repeated ? 50000 : Math.max(1, Math.round(1e5/n))
            const slots = Array.from({length: repeated ? 1 : n}, (_, value) => ({ present: true, value }))
            const samples = [[], []]
            for (let i = -4; i < 9; i++) for (const which of i % 2 ? [0,1] : [1,0]) {
                global.gc()
                const ms = sample(which ? next : old, slots, n, batch)
                if (i >= 0) samples[which].push(ms)
            }
            const [before, after] = samples.map(median)
            rows.push({ n, batch, samples, before, after, ratio: ratio(after,before) })
        }
        const before = exponent(rows,r => r.before), after = exponent(rows,r => r.after)
        jobs.push({ repeated, rows, before, after })
        assert(rows.at(-1).ratio <= 1.25, JSON.stringify(jobs.at(-1)))
    }
    return jobs
}
if (import.meta.main) {
    console.log(JSON.stringify({ check: checkRope(), jobs: ropeTrial() }))
}
