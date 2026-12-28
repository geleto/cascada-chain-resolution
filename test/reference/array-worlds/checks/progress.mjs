// Surviving progress claims behind the Nov 24 reconstruction. Use bounded
// push-only entry (D30), a second alias for copyWithin! (D24) and one real
// limit (D12). Historical assertions are never imported here.
import assert from "node:assert/strict"
import { views, view, call, run, edit, worlds, append, missing, contribute, omit, openings, read, nativeExport,
    Proofs, REQUIRED, restrict, traversal, query } from "../index.mjs"
import { E, F, arr, cells, atOnce, uncertain, expectErrors } from "./helpers.mjs"

const last = a => call(a, "at", -1)
const tail = (a, max, variants) => {
    const events = Array.from({ length: max }, (_, i) => "K" + i)
    return openings(a, { events, maximumCount: max }, Object.fromEntries(events.map(k => [k, variants])))
}
const map = (rows, select) => rows.map(row => ({ ...row, result: select(row.result.issued) }))

function ends(policy) {
    const held = tail(view(arr("A", "B"), policy), 2, [omit, append("M"), missing(E)])
    const rows = map(held, a => {
        const push = run(a, "push", ["Z"])
        const b = push.after
        return { a, b, answer: push.result, slice: call(b, "slice", -1),
            copied: edit(b, "copyWithin", -2, -1), filled: edit(b, "fill", "Y", -1) }
    })
    for (const i of [-Infinity, -9]) atOnce(rows, r => call(r.a, "at", i), "bounds", undefined)
    uncertain(rows, r => call(r.a, "at", -4))
    uncertain(rows, r => last(r.a))
    uncertain(rows, r => r.answer)
    atOnce(rows, r => last(r.b), "bounds", "Z")
    atOnce(rows, r => nativeExport(r.slice), "bounds", ["Z"])
    uncertain(rows, r => call(r.b, "at", -2))
    atOnce(rows, r => call(r.copied, "at", -2), "copy", "Z")
    atOnce(rows, r => last(r.filled), "copy", "Y")
    atOnce(rows, r => read(r.filled, 0), "held", "A")
    for (const { result: r } of rows) {
        assert.equal(r.answer, r.a.length + 1)
        assert.equal(r.b.length, r.answer)
        assert.equal(r.copied.length, r.answer)
        assert.equal(r.filled.length, r.answer)
        assert.equal(last(r.b), "Z")
    }
    const parent = map(tail(view(arr("A"), policy), 2, [omit, append("B"), missing(E)]),
        before => ({ before, push: run(before, "push", ["D"]) }))
    atOnce(parent, r => last(r.push.after), "bounds", "D")
    atOnce(parent, r => read(r.before, 3), "bounds", undefined)
    uncertain(parent, r => read(r.push.after, 3))
    const { before, push } = parent.find(r => r.controls.K0.value === "B" && r.controls.K1.value === E).result
    assert.deepEqual(cells(before), ["A", "B", "<E>"])
    assert.equal(push.result, 4)
    assert.equal(read(push.after, 2).error, E.error)
    return rows.length + parent.length
}

function spliced(policy) {
    const a = view(arr("A", "B"), policy)
    const rows = worlds({ K: [0, 1, 2, E] }, ({ K }) => {
        const cut = run(a, "splice", [0, K])
        const push = run(cut.after, "push", ["Z"])
        const suffix = call(push.after, "slice", -1)
        const flipped = edit(push.after, "reverse")
        return { cut, push, suffix, flipped }
    })
    atOnce(rows, r => last(r.push.after), "bounds", "Z")
    atOnce(rows, r => read(r.flipped, 0), "copy", "Z")
    atOnce(rows, r => nativeExport(r.suffix), "bounds", ["Z"])
    uncertain(rows, r => r.push.result)
    uncertain(rows, r => r.flipped.length)
    uncertain(rows, r => r.cut.result)
    for (const { controls: { K }, result: r } of rows) {
        assert.equal(r.push.result, K === E ? 2 : 3 - K)
        if (K === E) {
            assert.deepEqual(cells(r.flipped), ["Z", "<E>"])
            expectErrors(r.cut.result, E)
            expectErrors(query(r.flipped), E)
            assert.equal(!!traversal(r.flipped).refused, policy === "complete")
        } else {
            assert.deepEqual(nativeExport(r.cut.result), ["A", "B"].slice(0, K))
            assert.deepEqual(nativeExport(r.flipped), ["A", "B"].slice(K).concat("Z").reverse())
        }
        assert.deepEqual(nativeExport(a), ["A", "B"])
    }
    return rows.length
}

function crops(policy) {
    const abc = arr("A", "B", "C")
    let n = 0
    for (const front of [true, false]) {
        const rows = worlds({ k: [0, 1, 2, 3] }, ({ k }) => {
            const open = view(arr(...[1, 2, 3].slice(0, k)), policy)
            return front ? call(call(open, "concat", abc), "slice", 3)
                : call(call(view(abc, policy), "concat", open), "slice", 0, -3)
        })
        const edge = front ? "C" : "A", point = front ? last : a => read(a, 0)
        uncertain(rows, point)
        for (let k = 1; k <= 3; k++) {
            const remaining = rows.filter(r => r.controls.k >= k)
            atOnce(remaining, point, "bounds", edge)
            atOnce(remaining, a => call(a, "includes", edge), "member", true)
            if (k === 1) uncertain(remaining, a => call(a, "includes", "B"))
            else atOnce(remaining, a => call(a, "includes", "B"), "member", true)
            const [selected] = restrict(rows, { k })
            assert.deepEqual(cells(selected.result), ["A", "B", "C"].slice(front ? 3 - k : 0, front ? 3 : k))
            n++
        }
    }
    return n
}

function capacity(policy) {
    // Replace the former virtual tail with actual overflow of the producer.
    // End relative to the natural extent is already known while the prefix
    // can still force overflow. The next demand sees the proved failure.
    const M = 4
    const marker = contribute(arr(), missing(E))
    for (const count of [0, 1]) for (const body of [2, 3]) {
        const p = new Proofs({ count: [0, 1] }, M)
        const producer = p.produce("joined", x => x.count + body + 1)
        const end = p.observe("end", x => {
            const a = view(arr(...Array(x.count).fill(10)), policy)
            return last(call(a, "concat", arr(...Array(body).fill(F)), marker))
        }, "capacity")
        assert.equal(end.timing, REQUIRED)
        assert.equal(end.value.error, E.error)
        p.refine("close", { count })
        assert.equal(p.observe("end", () => producer.error, "capacity"), end)
        const ready = view(arr(...Array(count + body).fill("x")), policy)
        const settled = run(ready, "concat", [marker], { source: "joined", limit: M })
        const now = producer.error || last(settled.result)
        if (count + body >= M) {
            assert.equal(now.error.kind, "ArrayCapacityExceeded")
            assert.equal(now.error.source, "joined")
            assert.equal(settled.result.error.kind, now.error.kind)
        } else assert.equal(now.error, E.error)
    }
    const mixed = worlds({ P: [0, 1], K: [arr(), arr(20), E] }, ({ P, K }) => {
        const a = view(P ? arr(10, 30) : arr(10), policy)
        const joined = call(a, "concat", K, arr(40))
        return { joined, copy: call(joined, "with", 0, 9), reversed: call(joined, "toReversed"),
            prefixed: call(view(arr(5), policy), "concat", joined) }
    })
    atOnce(mixed, x => last(x.joined), "bounds", 40)
    for (const [field, first] of [["copy", 9], ["reversed", 40], ["prefixed", 5]]) {
        atOnce(mixed, x => read(x[field], 0), "bounds", first)
        uncertain(mixed, x => x[field].length)
    }
    return mixed.length + 4
}

export function progressChecks() {
    let rows = 0
    for (const p of views) rows += ends(p) + spliced(p) + crops(p) + capacity(p)
    return { rows, views: views.length, historicalGroups: 7 }
}
if (import.meta.main) console.log(progressChecks())
