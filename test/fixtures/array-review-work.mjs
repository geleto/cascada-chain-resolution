import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"

let counts
let sortWork
let cursorWork
globalThis.__cursorWork = key => { if (cursorWork) cursorWork[key]++ }
globalThis.__sortProofVisit = key => { if (sortWork) sortWork[key]++ }
globalThis.__arrayWindowChecks = 0
globalThis.__withWidthQuestions = 0
globalThis.__concatOperandVisits = 0
globalThis.__directionalResumes = 0
globalThis.__arrayReviewWork = key => { if (counts) counts[key]++ }
const count = (anchor, key) => [anchor, anchor + `\n    globalThis.__arrayReviewWork("${key}")`]
const loaded = instrumentRuntime([
    ["array-methods.js", [
        ["function visitOperand(i, query, first, end, before, after, steps) {", "$&\n            globalThis.__concatOperandVisits++"],
        ["    function classify(p, n) {", "$&\n        globalThis.__sortProofVisit('groups')"],
        ["function knownSortPoison(p) {", "$&\n    globalThis.__sortProofVisit('classified')"],
    ]],
    ["language-conversion.js", [["function joinArrayText(array, separator, ancestry, operation) {",
        "$&\n    globalThis.__sortProofVisit('keys')"]]],
    ["array-search.js", [
        ["markPromiseHandled(transition(comparison, equal => {", "$&\n    globalThis.__directionalResumes++"],
        ["ready => captureIdentity(ready.value, ctx)",
            "ready => { if (globalThis.__searchUses) globalThis.__searchUses.reads++; return captureIdentity(ready.value, ctx) }"],
    ]],
    ["captured-identity.js", [
        ["function waitIdentities(left, right, owner) {",
            "$&\n    const uses = globalThis.__searchUses; if (uses) uses.queries++"],
        ["close() {\n            this.detach()", "close() {\n            if (uses) uses.queries--; this.detach()"],
    ]],
    ["internal-step.js", [count("function continueGraphTransition(value, operationContext, onFulfilled, onRejected = unexpectedRejection, owner) {", "transitions")]],
    ["array-sequence.js", [count("while (value instanceof PointReference) {", "points"), count("const crop = source.crop", "crops"),
        ["        if (count >= part.maximum) {", '        globalThis.__arrayReviewWork("masks")\n$&'],
        ["const update = () => { if (inspect()) release() }", "const update = () => { globalThis.__arrayWindowChecks++; if (inspect()) release() }"]]],
    ["array-sequence-layout.js", [["const [part, source] = stack.pop()", '$&\n        if (read) globalThis.__arrayReviewWork("readers")']]],
    ["array-region.js", [count("const [part, first, end] = todo.pop()", "membership")]],
    ["array-width.js", [["function registerQuestion(questions, index, deliver) {", "$&\n    globalThis.__withWidthQuestions++"]]],
    ["property-versions.js", [
        ["const captured = capturePlacementFromVersion(version)\n        copyPlacement(captured,",
            'globalThis.__arrayReviewWork("overlays"); $&'],
        ["placements.set(key, version)", '$&\n    globalThis.__cursorWork("installed")'],
        ["function capturePlacementFromVersion(version) {", '$&\n    globalThis.__cursorWork("captured")'],
    ]],
], !process.argv.includes("--no-op-loader"))
const r = await import("../../src/index.js")
const { verifyRefCounts } = await import("../verify-refcounts.js")
loaded("Array review history counters")
const mutation = { mutationScopeDepth: 0 }, tick = () => new Promise(setImmediate)
const sizes = [32, 64, 128], samples = []

for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
    for (const pattern of ["reverseSplice", "fillSearch", "copyCursor", "slice", "entries", "pointHistory", "managedFront", "appendRear"]) {
        for (const n of sizes) {
            const ctx = { execution: new r.Execution(), errorContext: "Array review work" }
            let model = pattern === "managedFront" ? [{ tag: "A" }, { tag: "B" }, "C", "D"] : ["A", "B", "C"]
            let a = new r.Chain(model.slice(), ctx, mode)
            const controls = [], bodies = [], answers = [], expectedAnswers = []
            const input = value => {
                const deferred = Promise.withResolvers()
                controls.push(() => deferred.resolve(value))
                return deferred.promise
            }
            if (pattern === "appendRear") {
                // This fixed prefix contains real data the rear captures must discard.
                a = new r.Chain(r.run(new r.Chain([], ctx, mode), [], "concat", [model.slice(), input(["open"])], ctx, {}), ctx, mode)
                model.push("open")
            }
            counts = { transitions: 0, points: 0, membership: 0, crops: 0, masks: 0, overlays: 0, readers: 0 }
            for (let i = 0; i < n; i++) {
                if (pattern === "reverseSplice") {
                    r.run(a, [], "reverse", [], ctx, mutation)
                    r.run(a, [], "splice", [input(1), 1, i], ctx, mutation)
                    model.reverse(); model.splice(1, 1, i)
                } else if (pattern === "fillSearch") {
                    r.run(a, [], "push", [i], ctx, mutation)
                    r.run(a, [], "fill", [i, input(-1 - i % 3), -1], ctx, mutation)
                    model.push(i); model.fill(i, -1 - i % 3, -1)
                } else if (pattern === "copyCursor") {
                    r.run(a, [], "push", [i], ctx, mutation)
                    r.run(a, [], "copyWithin", [input(i % 3), 0, 1], ctx, mutation)
                    model.push(i); model.copyWithin(i % 3, 0, 1)
                } else if (pattern === "slice") {
                    r.run(a, [], "push", [i, -i], ctx, mutation)
                    const previous = a
                    a = new r.Chain(r.run(a, [], "slice", [input(1)], ctx, {}), ctx, mode)
                    r.deletePath(previous, [], ctx)
                    model.push(i, -i); model = model.slice(1)
                } else if (pattern === "entries") {
                    r.run(a, [], "push", [input(i)], ctx, mutation); model.push(i)
                    // Two captures of growing data are linear. Recopying their
                    // pending overlays on each intervening push is quadratic.
                    if (i === 0 || i === n / 2) {
                        const body = Promise.withResolvers(); bodies.push(body)
                        r.enter(a, [i], ctx, true, () => body.promise)
                    }
                } else if (pattern === "appendRear") {
                    r.run(a, [], "push", [i], ctx, mutation)
                    model.push(i)
                    const tail = new r.Chain(r.run(a, [], "slice", [-1], ctx, {}), ctx, mode)
                    answers.push(r.run(a, [], "at", [-1], ctx, {}), r.run(a, [], "at", [-2], ctx, {}), r.export(tail, [], ctx))
                    expectedAnswers.push(i, model.at(-2), [i])
                    r.deletePath(tail, [], ctx)
                } else {
                    r.run(a, [], "copyWithin", [input(2), 0, 2], ctx, mutation)
                    model.copyWithin(2, 0, 2)
                    if (pattern === "managedFront") {
                        const child = new r.Chain(r.lookupPath(a, [0], ctx), ctx, mode)
                        assert.equal(r.lookupPath(child, ["tag"], ctx), "A")
                        r.deletePath(child, [], ctx)
                    } else {
                        answers.push(r.lookupPath(a, [0], ctx), r.lookupPath(a, [2], ctx))
                        expectedAnswers.push(model[0], model[2])
                    }
                }
            }
            const frontReaderVisits = pattern === "managedFront" ? counts.readers : 0
            let reader
            if (pattern === "reverseSplice") reader = r.hasError(a, [], ctx)
            if (pattern === "fillSearch") reader = r.run(a, [], "includes", ["C"], ctx, {})
            if (pattern === "copyCursor") {
                const cursor = r.iterate(a, [], ctx), values = []
                reader = (async () => {
                    for (;;) {
                        const step = await cursor.next()
                        if (step.done) return values.sort((a, b) => a.index - b.index).map(item => item.value)
                        values.push({ index: await (step.index ?? values.length), value: await r.export(step.value, [], ctx) })
                        r.deletePath(step.value, [], ctx)
                    }
                })()
            }
            for (const body of bodies.toReversed()) body.resolve()
            for (const deliver of controls.toReversed()) deliver()
            await tick()
            assert.deepEqual(await Promise.all(answers), expectedAnswers)
            if (pattern === "reverseSplice") assert.equal(await reader, false)
            if (pattern === "fillSearch") assert.equal(await reader, model.includes("C"))
            if (pattern === "copyCursor") assert.deepEqual(await reader, model)
            assert.deepEqual(await r.export(a, [], ctx), model)
            const measured = { ...counts }; counts = undefined
            verifyRefCounts(ctx, a._state)
            r.deletePath(a, [], ctx)
            samples.push({ mode, pattern, n, ...measured, frontReaderVisits })
        }
    }
}
for (const rows of Map.groupBy(samples, row => `${row.mode}:${row.pattern}`).values()) {
    for (let i = 1; i < rows.length; i++) for (const key of ["transitions", "points", "membership", "crops", "masks", "overlays", "frontReaderVisits"]) {
        assert(rows[i][key] < 3 * rows[i - 1][key] + 32,
            `${rows[i].mode}:${rows[i].pattern} ${key} at ${rows[i - 1].n}/${rows[i].n}: ${rows[i - 1][key]}/${rows[i][key]}`)
    }
}
// Many independent one-slot captures share the numeric control. New data in
// one capture must only wake its own readers.
let previous
for (const n of sizes) {
    const ctx = { execution: new r.Execution(), errorContext: "interval window observers" }
    const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
    const call = (holder, name, args) => r.run(holder, [], name, args, ctx, {})
    const data = Promise.withResolvers(), start = Promise.withResolvers(), end = Promise.withResolvers()
    const source = wrap(call(wrap([]), "concat", [data.promise]))
    const edit = wrap(call(source, "copyWithin", [0, start.promise, end.promise]))
    const queries = Array.from({ length: n }, () => r.hasError(wrap(call(edit, "slice", [0, 1])), [], ctx))
    globalThis.__arrayWindowChecks = 0
    data.resolve(["A", "B", "D"])
    start.resolve(1)
    await tick()
    end.resolve(2)
    assert((await Promise.all(queries)).every(value => value === false))
    const checks = globalThis.__arrayWindowChecks
    assert(checks >= n && (previous === undefined || checks < 3 * previous), `${n} windows: ${checks} observer visits`)
    previous = checks
}
// The first pending comparison subscribes. The remainder use the delivered
// needle in the same transition, even when the only match is the last one.
for (const method of ["indexOf", "lastIndexOf"]) for (const n of [16, 256]) {
    const ctx = { execution: new r.Execution(), errorContext: "directional search work" }
    const array = new r.Chain(Array.from({ length: n }, (_, index) => index), ctx)
    const at = method === "indexOf" ? n - 1 : 0, needle = Promise.withResolvers()
    globalThis.__directionalResumes = 0
    const answer = r.run(array, [], method, [needle.promise], ctx, {})
    needle.resolve(at)
    assert.equal(await answer, at)
    assert.equal(globalThis.__directionalResumes, 1)
}
// Each search owns its readers, even when another search observes the same
// unfinished generation. Excluding one candidate can precede the final answer.
{
    const ctx = { execution: new r.Execution(), errorContext: "conditional search lifetime" }
    const original = new r.Chain({ x: 1 }, ctx), fork = r.capturePath(original, [], ctx)
    const needle = r.lookupPath(original, [], ctx), entry = Promise.withResolvers()
    const open = r.enter(fork, ["x"], ctx, true, () => entry.promise)
    const late = Promise.withResolvers(), winner = Promise.withResolvers(), bound = Promise.withResolvers()
    const array = new r.Chain([r.lookupPath(fork, [], ctx), late.promise, winner.promise], ctx)
    const uses = globalThis.__searchUses = { queries: 0, reads: 0 }
    const any = r.run(array, [], "includes", [needle, bound.promise], ctx, {})
    const first = r.run(array, [], "indexOf", [needle], ctx, {})
    await tick()
    assert.equal(uses.queries, 2)
    bound.resolve(2)
    await tick()
    assert.equal(uses.queries, 1)
    winner.resolve(needle)
    assert.equal(await any, true)
    const reads = uses.reads
    late.resolve({ unrelated: true })
    await tick()
    assert.equal(uses.reads, reads)
    entry.resolve()
    await open
    assert.equal(await first, 0)
    assert.equal(uses.queries, 0)
    globalThis.__searchUses = undefined
}
for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const readers of [1, 8]) {
    const ctx = { execution: new r.Execution(), errorContext: "shared cursor suffix" }
    const wrap = value => new r.Chain(value, ctx, mode)
    const tail = Promise.withResolvers(), payload = Promise.withResolvers(), size = 32
    const source = wrap(r.run(wrap(["first"]), [], "concat", [Array(size).fill(0), tail.promise], ctx, {}))
    cursorWork = { installed: 0, captured: 0 }
    for (let i = 1; i <= size; i++) r.assignPath(source, [i], payload.promise, ctx)
    assert.equal(cursorWork.installed, size)
    cursorWork = { installed: 0, captured: 0 }
    const cursors = Array.from({ length: readers }, () => r.iterate(source, [], ctx, { windowEnd: 1 }))
    for (const cursor of cursors) {
        assert.equal(r.lookupPath((await cursor.next()).value, [], ctx), "first")
        if (readers > 1) { await tick(); global.gc?.() }
    }
    assert.deepEqual(cursorWork, { installed: 0, captured: size }, `unread edits for ${readers} bounded readers`)
    cursorWork = undefined
    const waiting = cursors.map(cursor => cursor.next())
    r.assignPath(source, [1], "new", ctx)
    for (const cursor of cursors) cursor.setWindow(1, 2)
    const old = await Promise.all(waiting)
    const fresh = r.iterate(source, [], ctx, { windowEnd: 1 })
    await fresh.next()
    fresh.setWindow(1, 2)
    const changed = await fresh.next()
    assert.equal(r.lookupPath(changed.value, [], ctx), "new")
    payload.resolve("old")
    for (const step of old) assert.equal(await r.lookupPath(step.value, [], ctx), "old")
    for (const cursor of [...cursors, fresh]) await cursor.return()
    tail.resolve([])
}
// Forward delivery over edited children releases each captured subtree at
// most once. Rebuilding the remaining tree after every pull adds log N work.
for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const size of [32, 128]) {
    const ctx = { execution: new r.Execution(), errorContext: "cursor edit release work" }
    const wrap = value => new r.Chain(value, ctx, mode), tail = Promise.withResolvers()
    const source = wrap(r.run(wrap(["prefix"]), [], "concat", [Array(size).fill(0), tail.promise], ctx, {}))
    for (let i = 1; i <= size; i++) r.assignPath(source, [i], { i }, ctx)
    const cursor = r.iterate(source, [], ctx)
    assert.equal(r.lookupPath((await cursor.next()).value, [], ctx), "prefix")
    r.assignPath(source, [], null, ctx)
    counts = { transitions: 0, points: 0, membership: 0, crops: 0, overlays: 0, readers: 0 }
    for (let i = 1; i <= size; i++) {
        const item = await cursor.next()
        assert.equal(r.lookupPath(item.value, ["i"], ctx), i)
        r.assignPath(item.value, [], null, ctx)
    }
    assert(counts.readers <= 6 * size, `reader operand visits for ${size} edits: ${counts.readers}`)
    counts = undefined
    tail.resolve([])
    assert((await cursor.next()).done)
}
{
    const ctx = { execution: new r.Execution(), errorContext: "fixed comparator demand" }
    const late = Promise.withResolvers(), keys = Array.from({ length: 32 }, (_, i) => i)
    const array = new r.Chain([...keys, late.promise], ctx)
    sortWork = { keys: 0, groups: 0, classified: 0 }
    const failed = await r.run(array, [], "toSorted", [42], ctx, {})
    assert.equal(failed.kind, r.ERROR_KIND.NotAFunction)
    assert.equal(sortWork.classified, keys.length + 1)
    sortWork = undefined
    late.resolve("last")
}
// Opening a copy costs no speculative key conversions. Concurrent Boolean
// readers share one proof, and successful sorting reuses its prepared keys.
for (const separate of [false, true]) {
    const size = 32, costs = []
    for (const readers of [0, 1, 8]) {
        const ctx = { execution: new r.Execution(), errorContext: "demand for sort certainty" }
        const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
        const tail = Promise.withResolvers(), key = ["key"]
        const source = wrap(Array.from({ length: size }, () => separate ? ["key"] : key))
        const open = wrap(r.run(source, [], "concat", [tail.promise], ctx, {}))
        sortWork = { keys: 0, groups: 0, classified: 0 }
        const sorted = wrap(r.run(open, [], "toSorted", [], ctx, {}))
        await tick()
        assert.deepEqual(sortWork, { keys: 0, groups: 0, classified: 0 })
        const waiting = Array.from({ length: readers }, () => r.isPoisoned(sorted, [], ctx))
        await tick()
        costs.push({ ...sortWork })
        tail.resolve([])
        assert((await Promise.all(waiting)).every(poisoned => poisoned === false))
        assert.equal(await r.lookupPath(sorted, ["length"], ctx), size)
        assert.equal(sortWork.keys, separate ? size : 1)
        sortWork = undefined
    }
    assert(costs[1].groups > costs[0].groups)
    assert.equal(costs[1].keys, separate ? size : 1)
    assert.deepEqual(costs[2], costs[1])
}
// Only the nearest unresolved operand can prove an endpoint until it
// supplies a width. Other subtrees share their boundary question.
for (const size of [32, 128, 512]) for (const index of [0, -1]) {
    const ctx = { execution: new r.Execution(), errorContext: "concat endpoint demand" }
    const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Complete)
    const inputs = Array.from({ length: size }, () => Promise.withResolvers())
    const joined = wrap(r.run(wrap([]), [], "concat", inputs.map(input => input.promise), ctx, {}))
    const point = wrap(r.run(joined, [], "at", [index], ctx, {})), member = r.createPoisonError("edge", ctx)
    globalThis.__concatOperandVisits = 0
    const status = r.hasError(point, [], ctx)
    assert.equal(globalThis.__concatOperandVisits, 1)
    inputs.at(index).resolve([member])
    assert.equal(await Promise.race([status, tick()]), true)
    for (const input of inputs) input.resolve([])
    assert.equal(await r.getErrors(point, [], ctx), member)
}
// Knowing the signed index already selects the only necessary width threshold.
{
    const ctx = { execution: new r.Execution(), errorContext: "with width demand" }
    const a = new r.Chain([], ctx, r.CHAIN_MODE.Sequential), gate = Promise.withResolvers()
    const entry = r.enter(a, [], ctx, { maximumCount: 3, mayPoisonScope: false }, () => gate.promise)
    globalThis.__withWidthQuestions = 0
    const copies = Array.from({ length: 16 }, (_, i) => r.run(a, [], "with", [i % 2 ? -2.8 : 1.8, "x"], ctx, {}))
    assert.equal(globalThis.__withWidthQuestions, copies.length)
    gate.resolve()
    await entry
    for (const copy of copies) assert.equal((await copy).kind, r.ERROR_KIND.InvalidArrayOperation)
}
console.log(JSON.stringify(samples))
