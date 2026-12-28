// Input-side witnesses for §5.7. No engine costs are asserted on L0's
// explicit lists. The large measurements need the actual implementation.
import assert from "node:assert/strict"
import { M, views, call, view, read, edit, repair, traversal, loopLength, query, worlds,
    REQUIRED, UNSAFE, replay, literal, nativeExport, dataArray } from "../index.mjs"
import { pendingCut, pendingRepair, growingStarts, historyJobs, historySteps } from "../work-inputs.mjs"
import { arr, specimen, E, F, G, cells, gaps, uncertain, atOnce, expectErrors } from "./helpers.mjs"

function cuts() {
    const { u } = specimen()
    const out = []
    for (const n of [4, 8, 2000]) {
        const { cuts, length, at } = pendingCut(n)
        const marker = Symbol(), points = []
        const data = Array.from({ length: n }, (_, i) => i + 1)
        for (let k = 0; k <= n; k++) {
            // Independent tagged insertion check. All cuts are descending,
            // so at every original cut we can still use the original index.
            const native = data.slice(0, k)
            native.push(marker)
            while (native.length <= n) native.push(undefined)
            for (const cut of cuts) native.splice(cut + Number(cut > k), 0, "X")
            assert.equal(native.length - 1, length)
            points.push(native.indexOf(marker))
            assert.equal(points[k], at(k))
            if (n > 8) continue
            const source = arr(...data)
            let current = call(call(source, "slice", 0, k), "concat", u)
            const capture = current
            current = edit(current, "growTo", n)
            for (const cut of cuts) current = edit(current, "splice", cut, 0, "X")
            const final = edit(current, "fill", 0)
            assert.deepEqual(cells(final), Array(length).fill(0))
            assert.deepEqual(gaps(final), [points[k]])
            assert.deepEqual(gaps(capture), [k])
            assert.deepEqual(cells(capture), data.slice(0, k))
            const step = traversal(final).items[points[k]]
            assert.equal(step.source.errorPosition, points[k])
            assert.equal(step.value.error, E.error)
        }
        if (n === 4) assert.deepEqual(points, [0, 2, 3, 5, 6])
        out.push({ n, length, inputs: points.length, edits: cuts.length })
    }
    return out
}

function repairSteps(policy) {
    const { u } = specimen(), { chunk, expected } = pendingRepair
    const rows = worlds({ K: [...expected.keys(), G], P: [chunk[1], F] }, ({ K, P }) => {
        let z = call(view(u, policy), "concat", arr(chunk[0], P))
        for (let j = 1; j < pendingRepair.copies; j *= 2) z = call(z, "concat", z)
        const before = call(z, "slice", 0, K)
        const result = repair(before)
        const a = edit(result, "push", "T")
        const b = edit(call(a, "slice", 1), "reverse")
        const retained = repair(result)
        return { result, a, b, retained, before }
    })
    for (const { controls: { K, P }, result: { a, b, result, retained } } of rows) {
        const list = []
        for (let i = 0; i < (K === G ? 8 : K); i++) {
            if (!(i % 2)) list.push("<E>")
            if (K === G) list.push(i % 2 && P === F ? "<F+G>" : "<G>")
            else list.push(i % 2 ? P === F ? "<F>" : chunk[1] : chunk[0])
        }
        assert.equal(result.length, K === G ? 12 : expected[K])
        assert.deepEqual(gaps(result), [])
        assert.deepEqual(cells(result), list)
        assert.equal(retained, result)
        assert.deepEqual(cells(a), [...list, "T"])
        assert.deepEqual(cells(b), [...list, "T"].slice(1).reverse())
    }
    atOnce(rows, r => call(r.a, "at", -1), "bounds", "T")
    uncertain(rows, r => r.result.length)
    let stages = 0
    for (const { answers, known } of replay(rows, {
        length: [r => r.result.length, "bounds"], tail: [r => call(r.a, "at", -1), "bounds"],
        after: [r => read(r.b, 0), "copy"], captured: [r => read(r.before, 1), "held"],
    })) {
        assert.equal(answers.tail.value, "T")
        assert.equal(answers.length.timing, "K" in known ? REQUIRED : UNSAFE)
        assert.equal(answers.after.timing, "K" in known ? REQUIRED : UNSAFE)
        stages++
    }
    return stages
}

function distinct() {
    for (const n of [16, 32, 1024, 2048]) {
        const { counts, positions, afterReverse, pairs } = growingStarts(n)
        const expected = new Set()
        let sum = 0, explicit = arr()
        for (let i = 1; i <= n; i++) {
            // Previous starts move right together, a new interval opens at
            // the front. One new start per step regardless of the shared E.
            expected.add(i - 1)
            sum += i + 1
            assert.equal(counts[i - 1], expected.size + i)
            if (n <= 32) {
                explicit = edit(edit(explicit, "unshift", "X"), "splice", E, 0, "lost")
                assert.equal(loopLength(explicit), counts[i - 1])
                assert.equal(explicit.tokens.length, sum)
            }
        }
        assert.equal(sum, pairs)
        const actual = []
        for (const gap of expected) actual.push([actual.length + gap, gap])
        assert.deepEqual(actual, positions)
        if (n > 32) {
            assert.equal(pairs, n === 1024 ? 525824 : 2100224)
            continue
        }
        const reports = traversal(explicit).items.filter(x => !x.cell)
        assert.deepEqual(reports.map(x => [x.loop.index0, x.source.errorPosition]), positions)
        const reversed = edit(explicit, "reverse")
        assert.equal(loopLength(reversed), afterReverse)
        assert.equal(traversal(reversed).items[0].source.errorPosition, 0)
        expectErrors(query(reversed), E)
    }
}

function doubling() {
    const { u } = specimen()
    let equal = u, many = call(u, "concat", arr("X"), u)
    let n = 1, reports = 2
    const sameStart = new Set([0])
    for (let i = 0; i <= 53; i++) {
        if (i <= 6) {
            assert.equal(loopLength(equal), 1)
            assert.equal(loopLength(many), n + reports)
            const a = traversal(many).items
            const last = a.at(-1)
            assert.equal(last.source.errorPosition, n)
            assert.equal(last.loop.revindex0, 0)
            assert.equal(last.loop.index0, 2 * n)
            assert.deepEqual(cells(repair(many)), a.map(x => x.cell ? "X" : "<E>"))
            equal = call(equal, "concat", equal)
            many = call(many, "concat", many)
        }
        // Large, compact inputs have one group at a coincident seam. Do
        // not materialize exponentially many expanded copies for this check.
        if (i === 31) {
            assert.equal(n + reports, M + 2)
            const room = M - n
            assert.equal(room, n - 1)
            assert.equal(reports - room, 2)
        }
        // A copy of the marker-only operand also starts at zero.
        if (i < 53) for (const gap of [...sameStart]) sameStart.add(gap + u.length)
        if (i < 31) { reports = 2 * reports - 1; n *= 2 }
    }
    sameStart.add(u.length)
    assert.deepEqual([...sameStart], [0])
}

// A label is the promised value's source, including while its payload is
// unknown. Track which snapshots could be exported at each checkpoint.
function histories() {
    let jobs = 0, misses = 0, checkpoints = 0
    for (const {route,size,delivery,readers,order} of historyJobs()) {
        const sparse = route === 'sparse-assignment'
        const data = [0,,2,3], saved = [], values = new Map(), pending = []
        let current = literal(data)
        const first = current
        const settle = i => { values.set(pending[i],i+10) }
        for (let i=0;i<size;i++) {
            const value = { ordinal:i }
            pending.push(value)
            if (delivery === 'ready') settle(i)
            if (sparse) {
                const missed = edit(current,'assign',4,value)
                assert.equal(missed.length,4)
                expectErrors(missed,'assign')
                assert.deepEqual(nativeExport(repair(missed)),nativeExport(current))
                assert.equal(call(missed,'slice',1).length,3)
                misses++
            }
            for (const [op,...args] of historySteps(route,i,value)) {
                if (op === 'concat') current = call(current,op,literal(args[0]))
                else if (op === 'slice') current = call(current,op,...args)
                else current = edit(current,op,...args)
            }
            // Native window of four slots, independent of the issued calls.
            if (route === 'unshift-pop' || route === 'alternating-ends' && i%2) {
                data.unshift(value)
                data.pop()
            } else if (route === 'splice-window') data[1] = value
            else if (sparse || route.startsWith('concat') || route === 'alternating-ends') {
                data[4] = value
                data.shift()
            }
            assert.deepEqual(dataArray(current),data)
            if (readers && i%8 === 0) {
                saved.push([call(current,'slice'),data.slice()])
                if (saved.length > 3) saved.shift()
            }
        }
        const resolve = v => typeof v === 'object' ? values.get(v) : v
        const done = v => typeof v !== 'object' || values.has(v)
        for (const step of ['issue','half','end']) {
            if (step === 'half') order.slice(0,size/2).forEach(settle)
            if (step === 'end') order.slice(size/2).forEach(settle)
            for (const [a,expected] of [...saved,[current,data],[first,[0,,2,3]]]) {
                const list = dataArray(a)
                assert.equal(list.every(done),expected.every(done))
                if (step === 'end') assert(list.every(done))
                for (let i=0;i<list.length;i++) {
                    assert.equal(Object.hasOwn(list,i),Object.hasOwn(expected,i))
                    assert.equal(list[i],expected[i])
                }
                assert.deepEqual(list.map(resolve),expected.map(resolve))
                checkpoints++
            }
        }
        jobs++
    }
    assert.equal(jobs,96)
    return {jobs,misses,checkpoints}
}

export function workChecks() {
    let phases = 0
    for (const p of views) phases += repairSteps(p)
    distinct()
    doubling()
    return { phases, pending: cuts(), growing: [1024, 2048], histories:histories() }
}
if (import.meta.main) console.log(workChecks())
