import assert from "node:assert/strict"
import { promiseHooks } from "node:v8"
import { instrumentRuntime } from "../runtime-transform.js"

let measuring, operations = 0, retirement
let issuanceLimit = Infinity
let historyWork, activeReaders = 0, peakReaders = 0
let cutUses = 0
const spaced = process.argv.includes("--spaced")
const startHistories = process.argv.includes("--starts")
const mixedHistories = process.argv.includes("--mixed-history")
const schedule = process.argv.includes("--forward") ? "forward" : process.argv.includes("--interleaved") ? "interleaved" : "reverse"
const muted = process.argv.find(arg => arg.startsWith("--mute-lookup="))?.slice("--mute-lookup=".length)
globalThis.__liveHistoryReader = change => {
    if (!historyWork) return
    activeReaders += change
    peakReaders = Math.max(peakReaders, activeReaders)
}

globalThis.__historyVisit = () => {
    if (measuring && ++operations > issuanceLimit) throw new Error("An unchanged crop expanded repeatedly during issuance")
}
globalThis.__historyRetirement = execution => { if (retirement?.execution === execution) retirement.visits++ }
globalThis.__historyRecord = key => { if (historyWork && key !== muted) historyWork[key]++ }
globalThis.__cutUse = delta => { cutUses += delta }
const count = text => [text, text + "\n        globalThis.__historyVisit()"]
const countRecord = (anchor, key) => [anchor, anchor + "\n        globalThis.__historyRecord(" + JSON.stringify(key) + ")"]
const loaded = instrumentRuntime([
    ["array-occurrences.js", [count("const [node, from, to, low, high, origin] = todo.pop()"),
        ...(startHistories || mixedHistories ? [countRecord("function summarize(node) {", "cursorBranches")] : [])]],
    ["array-sequence.js", [count("function projectEdge(source, count, back, take, ctx, fold = false) {"),
        count("function watch(sequence, update) {"),
        ...(startHistories ? [countRecord("function useExtent(output, widths) {", "extents"),
            countRecord("const [part, width, rightAt] = pieces.pop()", "pieces"),
            countRecord("const crop = source.crop", "cropSteps"),
            countRecord("source = source.rearSource", "cropSteps")] : []),
        countRecord("while (value instanceof PointReference) {", "points"),
        countRecord("while (part.parts || part.capacityInput) {", "points"),
        ["while (pending && !pending.open) pending = pending.previous",
            "while (pending && !pending.open) { globalThis.__historyRecord('cuts'); pending = pending.previous }"],
        countRecord("while (cut !== pending) {", "cuts"),
        countRecord("if (layout || source.decisions && !undecidedCut(source.decisions)) {", "indexed"),
        ["waiting.set(key, value)", "$&\n    globalThis.__liveHistoryReader(1); globalThis.__historyRecord('questions')"],
        ["waiting.delete(key)", "$&\n        globalThis.__liveHistoryReader(-1)"],
    ]],
    ["array-width.js", [
        countRecord("narrow(low, high, active, loss = this.cuts?.leaf.loss) {", "narrowed"),
        ...(startHistories ? [
            ["retain(parent) {", "$&\n        globalThis.__cutUse(1); globalThis.__historyRecord('blocks')"],
            ["release(parent) {", "$&\n        globalThis.__cutUse(-1); globalThis.__historyRecord('blocks')"],
            ...["update(low, high, loss, pending, removed, base) {", "seal() {",
                "const bound = block.bound", "low = Math.max(low, block.bound.low - loss)",
                "const term = terms.pop(), { bound } = term", "const share = Math.floor(slack / (rooms.length - i))",
                "for (const run of questions.runs) {"].map(anchor => countRecord(anchor, "blocks")),
            ["rooms.sort((a, b) => a - b)", "rooms.sort((a, b) => { globalThis.__historyRecord('blocks'); return a - b })"],
            countRecord("high = clamp(block.bound.high - removed, base, high)", "blocks"),
        ] : []),
        countRecord("function notifyReader(reader, active) {", "notifications"),
        countRecord("const [update, lo, hi] = pending[i]", "dispatches"),
        countRecord("root() {", "width"),
        countRecord("const outer = path.pop(), inner = outer.source", "width"),
        countRecord("for (const run of this.runs) {", "width"),
        countRecord("for (const run of questions.runs) if (run) {", "width"),
        countRecord("const question = from.entries[from.first++]", "width"),
        countRecord("const q = entries[run.first]", "width"),
        countRecord("const q = entries[run.end - 1]", "width"),
    ]],
    ["array-splice.js", [
        ...(startHistories ? [countRecord("after = selectedExtent(cutResult, surviving, rest, ctx)", "pendingSuffixes")] : []),
        countRecord("function captureTrailingPoint(source, index, ctx) {", "trailing"),
        countRecord("const entry = { open: true, previous: undecidedCut(previous) }", "cutRecords"),
    ]],
    ["array-layout.js", [
        ...(startHistories ? [countRecord("const total = matches(part)", "matchedRuns")] : []),
        countRecord("function branch(left, right) {", "branches"),
        countRecord("function restrict(node, first, end) {", "ranges"),
        ["function layoutAt(node, index) {\n    while (node.left) {", "$&\n        globalThis.__historyRecord('slots')"],
    ]],
    ["array-sequence-layout.js", [
        ...(startHistories ? [countRecord("select(operands, ctx) {", "selections")] : []),
        countRecord("const part = stack[stack.length - 1], left = part.left, right = part.right", "assembly"),
        countRecord("const part = stack.pop()\n            if (!part || part.height) continue", "choices"),
        countRecord("const [part, source] = stack.pop()", "uses"),
    ]],
    ["array-interval.js", [count("const point = (index, back) => {")]],
    ["array-region.js", [count("const [part, first, end] = todo.pop()")]],
    ["ownership.js", [["const discover = (node, dependent) => {",
        "$&\n        globalThis.__historyRetirement(operationContext.execution)"]]],
    ["operand-retention-path.js", [countRecord("for (let node = this; node; node = node.up) {", "pathWork"),
        countRecord("rotate() {", "pathWork"),
        ["while (root.left) root = root.left", "while (root.left) { globalThis.__historyRecord('pathWork'); root = root.left }"]]],
])
const stopCounting = promiseHooks.createHook({ init() {
    if (measuring) operations++
    if (historyWork?.promises !== undefined) historyWork.promises++
} })
const r = await import("../../src/index.js")
const tick = () => new Promise(setImmediate)
const mutation = { mutationScopeDepth: 0 }
const context = () => ({ execution: new r.Execution(), errorContext: "pending history" })

if (mixedHistories) {
    for (const read of ["none", "hasError", "splice hasError", "cursor"]) for (const oldest of [false, true]) {
        const small = await refinementWork(64, read, oldest), large = await refinementWork(128, read, oldest)
        assert(small > 0 && large < 2.8 * small, `${read} oldest=${oldest} refinement work: ${small} -> ${large}`)
    }
    for (const mode of Object.values(r.CHAIN_MODE)) {
        const cases = [["two cuts", "none", false], ["two cuts", "none", true], ["reverse", "none", false],
            ["reverse", "lookup", true], ["reverse", "at", true], ["reverse", "indexOf", true]]
        if (mode === r.CHAIN_MODE.Sequential) cases.push(["reverse", "cursor", true], ["dense reverse", "lookup", true],
            ["open child", "none", false], ["settled child", "none", false])
        for (const [shape, reader, spaced] of cases) {
            const small = await mixedHistory(48, mode, shape, reader, spaced)
            const large = await mixedHistory(96, mode, shape, reader, spaced)
            for (const phase of Object.keys(small)) for (const key of Object.keys(small[phase]))
                assert(large[phase][key] <= 2.8 * small[phase][key] + 16,
                    `${shape}/${reader}/${mode}/${spaced} ${phase} ${key}: ${small[phase][key]} -> ${large[phase][key]}`)
        }
    }
    loaded("mixed histories")
    stopCounting()
    console.log("mixed edit histories verified")
    process.exit(0)
}

// One reader over concat or splice, or no readers over interleaved splice and entry.
// Settle on separate turns and count maintained facts before final export.
async function refinementWork(n, read, oldest) {
    const indexed = read === "none"
    const ctx = context(), wrap = v => new r.Chain(v, ctx, r.CHAIN_MODE.Unordered)
    let a = wrap(["A", "B", "C"]), controls = []
    for (let i = 0; i < n; i++) {
        const p = Promise.withResolvers()
        if (indexed) {
            const g = Promise.withResolvers()
            controls.push(() => { p.resolve(1); g.resolve() })
            r.run(a, [], "splice", [1, p.promise, i], ctx, mutation)
            r.enter(a, [6], ctx, true, () => g.promise)
        } else if (read === "splice hasError") {
            controls.push(() => p.resolve(0))
            r.run(a, [], "splice", [2, p.promise], ctx, mutation)
        } else {
            controls.push(() => p.resolve(read === "hasError" ? ["X"] : []))
            a = wrap(r.run(a, [], "concat", [p.promise, [i]], ctx, {}))
        }
    }
    const counts = startHistoryPhase()
    const query = read === "cursor" ? drain() : !indexed && r.hasError(a, [], ctx)
    for (const deliver of oldest ? controls : controls.reverse()) { deliver(); await tick() }
    if (!indexed) assert.equal(await query, read === "cursor" ? n + 3 : false)
    historyWork = undefined
    if (indexed) assert.deepEqual(await r.export(a, [], ctx), ["A", n - 1, "C"])
    return read === "cursor" ? counts.cursorBranches : counts.width + counts.dispatches + counts.notifications
    async function drain() {
        const cursor = r.iterate(a, [], ctx)
        let count = 0
        while (!(await cursor.next()).done) count++
        return count
    }
}

async function mixedHistory(n, mode, shape, reader, spaced) {
    const ctx = context()
    let expected = ["A", , "C", undefined]
    const input = expected.slice(), twoCuts = shape === "two cuts" || shape.endsWith("child")
    let childEnd
    if (shape.endsWith("child")) {
        childEnd = Promise.withResolvers()
        const prefix = new r.Chain([1], ctx, mode)
        const child = new r.Chain(r.run(prefix, [], "concat", [childEnd.promise], ctx, {}), ctx, mode)
        if (shape === "settled child") { childEnd.resolve([2]); await tick() }
        input[0] = { child: r.lookupPath(child, [], ctx) }
        expected[0] = { child: [1, 2] }
    }
    const a = new r.Chain(input, ctx, mode)
    const counts = [], reads = [], values = []
    function pending() {
        const control = Promise.withResolvers()
        counts.push(control)
        return control.promise
    }
    function reset() {
        retirement = { execution: ctx.execution, visits: 0 }
        return Object.assign(startHistoryPhase(), { pathWork: 0, promises: 0 })
    }
    function measured(phase) {
        const { uses, points, assembly, pathWork, promises } = phase
        return { uses, points, assembly, pathWork, promises, retirement: retirement.visits }
    }
    let phase = reset()
    for (let i = 0; i < n; i++) {
        if (twoCuts) {
            for (const at of [1, -1]) r.run(a, [], "splice", [at, pending()], ctx, mutation)
            continue
        }
        r.run(a, [], "unshift", [i], ctx, mutation); expected.unshift(i)
        if (shape === "dense reverse") {
            r.assignPath(a, [], r.run(a, [], "toReversed", [], ctx, {}), ctx)
            expected = expected.toReversed()
        } else {
            r.run(a, [], "reverse", [], ctx, mutation)
            expected.reverse()
        }
        r.run(a, [], "splice", [-1, pending()], ctx, mutation); expected.splice(-1, 1)
        if (reader === "none") continue
        if (reader === "cursor") {
            const cursor = r.iterate(a, [], ctx)
            reads.push(Promise.resolve(cursor.next()).then(step => r.lookupPath(step.value, [], ctx)))
            cursor.return()
            values.push(expected[0])
        } else {
            reads.push(reader === "lookup" ? r.lookupPath(a, [1], ctx) :
                r.run(a, [], reader, [reader === "at" ? 1 : "C"], ctx, {}))
            values.push(reader === "indexOf" ? expected.indexOf("C") : expected[1])
        }
    }
    const issue = measured(phase)
    phase = reset()
    for (const c of counts.reverse()) {
        c.resolve(twoCuts ? 0 : 1)
        if (spaced) await null
    }
    await tick()
    const settlement = measured(phase)
    phase = reset()
    assert.deepEqual(await Promise.all(reads), values)
    const output = r.export(a, [], ctx)
    if (shape === "open child") {
        assert(r.isPending(output, ctx))
        childEnd.resolve([2])
    }
    assert.deepEqual(await output, expected)
    r.deletePath(a, [], ctx)
    await tick()
    const finish = measured(phase)
    historyWork = retirement = undefined
    if (mode !== r.CHAIN_MODE.Complete) assert(issue.uses && settlement.assembly && settlement.retirement)
    return { issue, settlement, finish }
}

if (process.argv.includes("--retirement")) {
    for (const mode of Object.values(r.CHAIN_MODE))
        for (const [reverse, spaced, fork] of [[true, true, false], [true, false, false], [false, true, false], [true, true, true]]) {
            const small = await spliceRetirement(40, mode, reverse, spaced, fork)
            const large = await spliceRetirement(80, mode, reverse, spaced, fork)
            for (const phase of Object.keys(small)) assert(large[phase] <= 2.8 * small[phase] + 8,
                `retirement visits during ${phase} (mode=${mode}, reverse=${reverse}, spaced=${spaced}, fork=${fork}): ${small[phase]} -> ${large[phase]}`)
        }
    loaded("splice retirement")
    stopCounting()
    console.log("splice retirement work verified")
    process.exit(0)
}

async function spliceRetirement(n, mode, reverse, spaced, fork) {
    const ctx = context(), expected = [0, 1], array = new r.Chain(expected.slice(), ctx, mode), counts = []
    let snapshot, before
    retirement = { execution: ctx.execution, visits: 0 }
    for (let i = 0; i < n; i++) {
        const count = Promise.withResolvers()
        counts.push(count)
        r.run(array, [], "splice", [1, count.promise, i + 2], ctx, mutation)
        expected.splice(1, 1, i + 2)
        if (reverse) { r.run(array, [], "reverse", [], ctx, mutation); expected.reverse() }
        if (fork && i === n / 2) {
            snapshot = r.capturePath(array, [], ctx, mode)
            before = expected.slice()
        }
    }
    const issue = retirement.visits
    for (const count of counts.reverse()) {
        count.resolve(1)
        if (spaced) await tick()
    }
    await tick()
    const settled = retirement.visits
    assert.deepEqual(await r.export(array, [], ctx), expected)
    if (snapshot) assert.deepEqual(await r.export(snapshot, [], ctx), before)
    const observed = retirement.visits
    r.deletePath(array, [], ctx)
    if (snapshot) r.deletePath(snapshot, [], ctx)
    await tick()
    const release = retirement.visits - observed
    retirement = undefined
    assert(release > 0, "dropping the last Array holder must exercise the retirement counter")
    return { issue, settlement: settled - issue, observation: observed - settled, release }
}

if (startHistories) {
    const sizes = process.argv.includes("--large") ? [250, 500] : [64, 128]
    for (const openTail of [false, true]) {
        const shortRun = await indexedRun(4, 32, openTail)
        for (const first of [4, 1_000_000]) {
            const longRun = await indexedRun(first, 128, openTail)
            for (const [key, factor] of [["branches", 6], ["slots", 3], ["ranges", 3]]) {
                assert(shortRun[key] > 0 && longRun[key] > 0 && longRun[key] <= factor * shortRun[key],
                    `indexed run at ${first}, open tail=${openTail}, ${key}: ${shortRun[key]} -> ${longRun[key]}`)
            }
        }
    }
    for (const removed of [1, 2]) {
        const small = await growingPadding(24, removed), large = await growingPadding(48, removed)
        for (const key of ["cursorBranches", "matchedRuns"]) assert(small[key] > 0 && large[key] <= 2.7 * small[key],
            `revisiting delivered padding (${removed}) ${key}: ${small[key]} -> ${large[key]}`)
    }
    const ctx = context(), count = Promise.withResolvers(), control = new r.Chain(["A", "B"], ctx, r.CHAIN_MODE.Sequential)
    startHistoryPhase().pendingSuffixes = 0
    const removal = r.run(control, [], "splice", [1, count.promise], ctx, mutation)
    assert(historyWork.pendingSuffixes > 0, "an open suffix must exercise the pending-width counter")
    historyWork = undefined
    count.resolve(1)
    assert.deepEqual(await removal, ["B"])
    for (const rear of [false, true]) for (const included of [false, true]) {
        const small = await historicalCrops(sizes[0], rear, included)
        const large = await historicalCrops(sizes[1], rear, included)
        for (const phase of ["issued", "settled"]) {
            assert(small[phase] > sizes[0] && large[phase] <= 2.8 * small[phase],
                `nested crop work (rear=${rear}, included=${included}) ${phase}: ${small[phase]} -> ${large[phase]}`)
        }
    }
    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
        for (const shape of ["alternating count", "spaced start", "rear push", "rear unshift", "reverse", "interval points"]) {
            const small = await editSettlement(sizes[0], mode, shape)
            const large = await editSettlement(sizes[1], mode, shape)
            for (const key of Object.keys(small)) assert(large[key] <= 2.8 * small[key] + 8,
                `${shape} in mode ${mode}, ${key}: ${small[key]} -> ${large[key]}`)
        }
        const small = await writtenForks(sizes[0], mode), large = await writtenForks(sizes[1], mode)
        assert(small > sizes[0] && large <= 2.8 * small, `historical fork width work: ${small} -> ${large}`)
        for (const floors of [false, true]) {
            const small = await heldStartHistory(sizes[0], mode, floors)
            const large = await heldStartHistory(sizes[1], mode, floors)
            for (const key of floors ? ["narrowed"] : ["selections", "width"]) {
                assert(small[key] > 0 && large[key] <= 2.7 * small[key],
                    `held starts (floors=${floors}) ${key}: ${small[key]} -> ${large[key]}`)
            }
        }
        for (const [order, captures] of [["oldest", ["none", "tail", "points", "mixed"]],
            ["alternating", ["none", "points"]], ["newest", ["none", "lengths"]]]) for (const readers of captures) {
            const small = await startSettlement(sizes[0], mode, order, readers)
            const large = await startSettlement(sizes[1], mode, order, readers)
            for (const phase of ["issued", "counts", "settled"]) {
                const visits = p => p.width + p.blocks + p.notifications + p.dispatches
                assert(visits(large[phase]) <= 2.8 * visits(small[phase]) + sizes[1],
                    `splice width work ${mode}/${order}/${readers}/${phase}: ${visits(small[phase])} -> ${visits(large[phase])}`)
            }
            assert(small.issued.extents > 0 && small.settled.pieces > 0 && small.settled.blocks > 0)
            assert(large.settled.pieces <= 2.6 * small.settled.pieces)
            assert(large.settled.extents <= 2.6 * small.settled.extents + sizes[1])
            assert.equal(large.settled.pendingSuffixes, 0, "a delivered count rebuilt a pending suffix")
            const { notifications, blocks, width, pieces, extents } = large.settled
            console.log(JSON.stringify({ mode, order, readers, n: sizes[1], notifications, blocks, width, pieces, extents }))
        }
    }
    loaded("splice start history")
    stopCounting()
    process.exit(0)
}

// Capture pays for the explicit entries. Reading one middle slot and its
// one-slot crop follows the balanced run even after a large sparse prefix.
async function indexedRun(first, n, openTail) {
    const ctx = context(), wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
    const tail = Promise.withResolvers(), source = wrap(r.run(wrap(["A"]), [], "concat", [openTail ? tail.promise : []], ctx, {}))
    const middle = n / 2, index = first + middle
    const gates = Array.from({ length: n }, () => Promise.withResolvers())
    const entries = gates.map((gate, i) => r.enter(source, [first + i], ctx, true, child => gate.promise.then(() => {
        if (i === middle) return r.assignPath(child, [], "middle", ctx)
    })))
    const work = startHistoryPhase(), held = Symbol("held")
    const copy = wrap(r.run(source, [], "concat", [], ctx, {})), point = r.run(copy, [], "at", [index], ctx, {})
    const crop = wrap(r.run(copy, [], "slice", [index, index + 1], ctx, {})), output = r.export(crop, [], ctx)
    tail.resolve([])
    gates[middle].resolve()
    await entries[middle]
    await tick()
    assert.equal(await Promise.race([point, Promise.resolve(held)]), "middle")
    assert.deepEqual(await Promise.race([output, Promise.resolve(held)]), ["middle"])
    historyWork = undefined
    for (const gate of gates) gate.resolve()
    await Promise.all(entries)
    assert.equal(await r.lookupPath(copy, ["length"], ctx), index + 1)
    return work
}

// Pull once per refinement. Two newly proved holes per turn leave a gap
// between delivered positions until the cursor drains them at the end.
async function growingPadding(n, removed) {
    const width = n * removed + 1, ctx = context()
    const a = new r.Chain(Array.from({ length: width }, (_, i) => i), ctx, r.CHAIN_MODE.Unordered)
    const starts = Array.from({ length: n }, () => Promise.withResolvers()), fill = Promise.withResolvers()
    for (const start of starts) r.run(a, [], "splice", [start.promise, removed], ctx, mutation)
    r.run(a, [], "fill", ["kept", fill.promise, width], ctx, mutation)
    r.assignPath(a, ["length"], width, ctx)
    const cursor = r.iterate(a, [], ctx)
    const work = Object.assign(startHistoryPhase(), { cursorBranches: 0, matchedRuns: 0 }), seen = new Set(), held = Symbol("held")
    for (let i = 0; i < width - 1; i++) {
        const next = cursor.next()
        starts[i]?.resolve(0)
        await tick()
        const item = await Promise.race([next, Promise.resolve(held)])
        assert.notEqual(item, held)
        const index = await Promise.race([item.index, Promise.resolve(held)])
        assert(Number.isInteger(index) && index >= width - removed * Math.min(i + 1, n) && index < width)
        assert(!seen.has(index))
        seen.add(index)
    }
    historyWork = undefined
    await cursor.return()
    fill.resolve(0)
    await tick()
    return work
}

async function editSettlement(n, mode, shape) {
    const ctx = context(), expected = ["A", "B", "C", "D"], a = new r.Chain(expected.slice(), ctx, mode)
    const starts = [], counts = [], reads = [], values = []
    const pending = (list, value) => {
        const control = Promise.withResolvers()
        list.push([control, value])
        return control.promise
    }
    const mutate = (name, args) => r.run(a, [], name, args, ctx, mutation)
    const phase = () => Object.assign(startHistoryPhase(), { blocks: 0, pieces: 0, cropSteps: 0, extents: 0 })
    const issued = phase()
    for (let i = 0; i < n; i++) {
        if (shape === "interval points") {
            mutate("push", [i]); expected.push(i)
            if (i % 2) {
                mutate("fill", [i, pending(starts, -2), pending(counts, -1)])
                expected.fill(i, -2, -1)
            } else {
                mutate("copyWithin", [pending(starts, 0), pending(counts, -2)])
                expected.copyWithin(0, -2)
            }
            const at = 1 + i % 5
            reads.push(r.lookupPath(a, [at], ctx))
            values.push(expected[at])
        } else {
            const rear = shape.startsWith("rear")
            const at = rear ? -1 : shape === "reverse" ? 1 : i % 3
            if (shape === "reverse") { mutate("reverse", []); expected.reverse() }
            const append = shape === "rear unshift" ? "unshift" : "push", items = rear ? [i] : [i, i]
            mutate(append, items); expected[append](...items)
            mutate("splice", shape === "spaced start" ? [pending(starts, at), 1] : [at, pending(counts, 1)])
            expected.splice(at, 1)
        }
    }
    const settled = phase()
    if (shape === "alternating count" || shape === "interval points") counts.reverse()
    for (const [control, value] of counts) control.resolve(value)
    for (const [control, value] of starts.reverse()) {
        control.resolve(value)
        if (shape === "spaced start") await null
    }
    await tick()
    assert.deepEqual(await r.export(a, [], ctx), expected)
    assert.deepEqual(await Promise.all(reads), values)
    historyWork = undefined
    // Count the distinct kinds of work independently. A linear total on a
    // busy path must not mask repeated walks on another.
    assert(issued.uses > 0 && settled.uses > 0)
    if (shape === "interval points") assert(settled.points > n)
    if (shape === "alternating count" || shape === "spaced start") assert(settled.pieces > 0)
    return { issuanceUses: issued.uses, uses: settled.uses, choices: settled.choices, points: settled.points,
        pieces: settled.pieces, assembly: settled.assembly, notifications: settled.notifications }
}

// Reuse a live crop at each undecided edit. Count walked edges and actual
// operand/reader visits even when selecting the range discards no stored child.
async function historicalCrops(n, rear, included) {
    const ctx = context(), child = { id: 1 }
    const raw = included ? new Array(4) : ["A", child, "B", "C"]
    if (included) raw[rear ? 3 : 2] = child
    const bounds = rear ? [-1] : [2, 3], expected = included ? [child] : raw.slice(...bounds)
    const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
    const phases = () => Object.assign(startHistoryPhase(), { cropSteps: 0, pieces: 0 })
    const total = work => work.cropSteps + work.pieces + work.uses
    let owner = wrap(raw)
    const controls = [], results = [], issued = phases()
    for (let i = 0; i < n; i++) {
        const control = Promise.withResolvers()
        controls.push(control)
        const next = wrap(r.run(owner, [], "toSpliced", [0, control.promise], ctx, {}))
        r.assignPath(owner, [], undefined, ctx)
        owner = next
        const crop = wrap(r.run(owner, [], "slice", bounds, ctx, {}))
        results.push(r.export(crop, [], ctx))
        r.assignPath(crop, [], undefined, ctx)
    }
    const settled = phases()
    for (const control of controls.reverse()) control.resolve(0)
    for (const result of results) assert.deepEqual(await result, expected)
    historyWork = undefined
    return { issued: total(issued), settled: total(settled) }
}

// No fork asks for a length while the counts settle. Its own index write
// may impose a larger floor than the three-slot source will finally have.
async function writtenForks(n, mode) {
    const ctx = context(), source = new r.Chain(["A", "B", "C"], ctx, mode)
    const forks = [], counts = [], starts = []
    for (let i = 0; i < n; i++) {
        const count = Promise.withResolvers(), start = Promise.withResolvers()
        counts.push(count)
        starts.push(start)
        r.run(source, [], "splice", [start.promise, count.promise], ctx, mutation)
        const fork = r.capturePath(source, [], ctx)
        r.assignPath(fork, [i % 2 ? 0 : 4], i, ctx)
        forks.push(fork)
    }
    assert.equal(r.lookupPath(forks[0], ["length"], ctx), 5)
    const work = startHistoryPhase()
    work.blocks = 0
    for (const count of counts.reverse()) count.resolve(0)
    await tick()
    historyWork = undefined
    assert.deepEqual(r.export(source, [], ctx), ["A", "B", "C"])
    for (const [i, fork] of forks.entries()) {
        const expected = ["A", "B", "C"]
        expected[i % 2 ? 0 : 4] = i
        assert.deepEqual(r.export(fork, [], ctx), expected)
    }
    for (const start of starts) start.resolve(1)
    await tick()
    return work.width + work.blocks + work.notifications + work.dispatches
}

async function heldStartHistory(n, mode, floors) {
    const ctx = context(), model = ["A", "B", "C", "D"], chain = new r.Chain(model.slice(), ctx, mode)
    const gates = [], forks = []
    for (let i = 0; i < n; i++) {
        const item = { i }, gate = Promise.withResolvers()
        gates.push(gate)
        r.run(chain, [], "push", [item], ctx, mutation)
        r.run(chain, [], "splice", [gate.promise, floors ? 5 : 1], ctx, mutation)
        model.push(item)
        model.splice(floors ? 0 : i % 3, floors ? 5 : 1)
        if (floors) {
            r.assignPath(chain, [0], i, ctx)
            model[0] = i
        } else if (i % 4 === 0) forks.push([r.capturePath(chain, [], ctx, mode), model.slice()])
    }
    const work = startHistoryPhase()
    for (let j = 0; j < n; j++) {
        const i = floors ? j : n - 1 - j
        gates[i].resolve(floors ? 0 : i % 3)
        if (floors) await tick()
        else await Promise.resolve()
    }
    await tick()
    historyWork = undefined
    assert.deepEqual(await r.export(chain, [], ctx), model)
    for (const [fork, snapshot] of forks) assert.deepEqual(await r.export(fork, [], ctx), snapshot)
    return work
}

async function startSettlement(n, mode, order, readers) {
    const ctx = context(), model = ["A", "B", "C", "D"], a = new r.Chain(model.slice(), ctx, mode)
    const starts = [], counts = [], reads = [], expected = [], positions = []
    const phase = () => Object.assign(startHistoryPhase(), { blocks: 0, pieces: 0, extents: 0, pendingSuffixes: 0 })
    const issued = phase()
    for (let i = 0; i < n; i++) {
        const start = Promise.withResolvers(), count = order === "newest" && Promise.withResolvers()
        starts.push(start)
        if (count) counts.push(count)
        r.run(a, [], "push", [i, i], ctx, mutation)
        r.run(a, [], "splice", [start.promise, count ? count.promise : 1], ctx, mutation)
        model.push(i, i)
        const at = readers === "mixed" && i % 2 ? Infinity : i % 3
        positions.push(at)
        model.splice(at, 1)
        if (readers === "lengths") { reads.push(r.lookupPath(a, ["length"], ctx)); expected.push(model.length) }
        if (readers === "points" || readers === "mixed" || readers === "tail" && i === n - 1) {
            const index = 4 + Math.floor(1.5 * (i + 1))
            reads.push(r.lookupPath(a, [index], ctx))
            expected.push(model[index])
        }
    }
    const countPhase = phase()
    for (const count of counts.reverse()) count.resolve(1)
    await tick()
    const settled = phase()
    for (let i = 0; i < n; i++) {
        if (readers === "mixed" && i === n - 1) {
            await tick()
            assert(cutUses > 0 && cutUses <= 4 * Math.ceil(Math.log2(n + 1)), `spent cut links: ${cutUses}`)
        }
        let j = i
        if (order === "newest") j = n - 1 - i
        if (order === "alternating") j = i < n / 2 ? 2 * i + 1 : 2 * (i - n / 2)
        starts[j].resolve(positions[j])
    }
    await tick()
    historyWork = undefined
    assert.deepEqual(await Promise.all(reads), expected)
    assert.deepEqual(await r.export(a, [], ctx), model)
    assert.equal(cutUses, 0, "a settled history retained numeric block links")
    return { issued, counts: countPhase, settled }
}

async function measure(read) {
    operations = 0
    measuring = true
    try { await read(); return operations } finally { measuring = false }
}

async function insertions(n, open = false, interleave = false) {
    const ctx = context(), chain = new r.Chain(open ? ["A", "optional"] : ["A"], ctx), starts = [], issued = []
    const count = open && Promise.withResolvers()
    if (open) r.run(chain, [], "splice", [1, count.promise], ctx, mutation)
    const expected = ["A"]
    for (let i = 0; i < n; i++) {
        const d = Promise.withResolvers()
        starts.push(d)
        r.run(chain, [], "splice", [d.promise, 0, i], ctx, mutation)
        expected.splice(i % 3, 0, i)
        if (interleave) {
            r.run(chain, [], "push", [~i], ctx, mutation)
            expected.push(~i)
        }
    }
    const cost = await measure(async () => {
        assert.equal(r.run(chain, [], "includes", [n - 1], ctx, {}), true)
        const cursor = r.iterate(chain, [], ctx)
        for (let i = 0; i < expected.length; i++) {
            const { index, value } = await cursor.next()
            issued.push([index, r.lookupPath(value, [], ctx)])
        }
        if (!open) assert((await cursor.next()).done)
        await cursor.return()
    })
    for (let i = n - 1; i >= 0; i--) starts[i].resolve(i % 3)
    if (open) count.resolve(1)
    for (const [index, value] of issued) assert.equal(expected[await index], value)
    return cost
}

function history(n, shape) {
    const ctx = context(), chain = new r.Chain(["A", "B", "C"], ctx), count = Promise.withResolvers(), starts = []
    const expected = ["A", "C"]
    const call = (method, args) => r.run(chain, [], method, args, ctx, mutation)
    call("splice", [1, count.promise])
    for (let i = 0; i < n; i++) {
        if (shape === "queue") {
            call("push", [i, i]); call("shift", [])
            expected.push(i, i); expected.shift()
        } else {
            const d = Promise.withResolvers()
            starts.push(d)
            call("push", [i]); call("fill", [i, d.promise, 1])
            expected.push(i); expected.fill(i, i % 2, 1)
        }
    }
    return { ctx, chain, expected, settle() {
        for (let i = starts.length - 1; i >= 0; i--) starts[i].resolve(i % 2)
        count.resolve(1)
    } }
}

async function readers(n, shape) {
    const { ctx, chain, expected, settle } = history(n, shape), checks = []
    const cost = await measure(async () => {
        for (const mode of Object.values(r.CHAIN_MODE)) {
            const view = new r.Chain(r.lookupPath(chain, [], ctx), ctx, mode)
            const call = (method, args) => r.run(view, [], method, args, ctx, {})
            const cursor = r.iterate(view, [], ctx, { metadata: ["index0"] }), items = []
            checks.push((async () => {
                for (;;) {
                    const step = await cursor.next()
                    if (step.done) break
                    items.push([step.metadata.index0, r.lookupPath(step.value, [], ctx)])
                }
                const ordered = []
                for (const [index, value] of items) ordered[await index] = await value
                assert.deepEqual(ordered, expected)
            })())
            for (const [value, want] of [[r.lookupPath(view, [0], ctx), expected[0]],
                [r.lookupPath(view, [n - 1], ctx), expected[n - 1]], [r.getErrors(view, [], ctx), null],
                [call("at", [-1]), n - 1], [call("includes", [n - 1]), true],
                [call("includes", ["absent"]), false], [call("indexOf", [n - 1]), expected.indexOf(n - 1)]])
                checks.push(Promise.resolve(value).then(actual => assert.deepEqual(actual, want)))
        }
        await tick()
    })
    settle()
    await Promise.all(checks)
    return cost
}

for (const [name, run] of [["insertions", insertions], ["open insertions", n => insertions(n, true)],
    ["insertions and pushes", n => insertions(n, false, true)], ["queue", n => readers(n, "queue")],
    ["fill", n => readers(n, "fill")]]) {
    const small = await run(48), large = await run(144)
    assert(small > 0 && large < 4 * small + 128, `${name} pending reader work: ${small}, ${large}`)
}

async function completedReaders(chain, ctx) {
    const refs = []
    for (let i = 0; i < 25; i++) {
        const op = { execution: ctx.execution, errorContext: { reader: i } }
        const slice = r.run(chain, [], "slice", [-1], op, {})
        const cursor = r.iterate(chain, [], op)
        assert.equal(r.run(chain, [], "includes", [59], op, {}), true)
        assert.deepEqual(r.export(new r.Chain(slice, op), [], op), [59])
        await cursor.return()
        refs.push(new WeakRef(op), new WeakRef(cursor), new WeakRef(slice))
    }
    return refs
}
const live = history(60, "queue")
const refs = await completedReaders(live.chain, live.ctx)
const duplicates = new r.Chain(["X"], live.ctx), starts = []
for (const values of [["A"], ["B", "X"]]) {
    const start = Promise.withResolvers()
    starts.push(start)
    r.run(duplicates, [], "splice", [start.promise, 0, ...values], live.ctx, mutation)
}
function boundedSearches() {
    for (let i = 0; i < 24; i++) {
        const op = { execution: live.ctx.execution, errorContext: { search: i } }
        assert.equal(r.run(duplicates, [], "includes", ["X", 1], op, {}), true)
        refs.push(new WeakRef(op))
    }
}
boundedSearches()
async function mixedReaders() {
    const hold = Promise.withResolvers(), deliveries = []
    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
        const chain = new r.Chain(["A", "B", "optional"], live.ctx, mode)
        r.run(chain, [], "splice", [2, hold.promise], live.ctx, mutation)
        for (let i = 0; i < 24; i++) {
            const start = Promise.withResolvers(), value = Promise.withResolvers()
            deliveries.push(() => { start.resolve(0); value.resolve(i) })
            r.run(chain, [], "splice", [start.promise, 0, i === 7 ? "needle" : value.promise], live.ctx, mutation)
        }
        r.run(chain, [], "push", ["Z"], live.ctx, mutation)
        for (let i = 0; i < 16; i++) {
            const op = { execution: live.ctx.execution, errorContext: { mixed: i } }
            assert.equal(r.run(chain, [], "includes", ["Z", 1], op, {}), true)
            if (mode === r.CHAIN_MODE.Unordered) assert.equal(r.run(chain, [], "includes", ["needle"], op, {}), true)
            const cursor = r.iterate(chain, [], op, { windowEnd: 2 })
            await cursor.return()
            refs.push(new WeakRef(op), new WeakRef(cursor))
        }
    }
    return () => { hold.resolve(1); for (const deliver of deliveries) deliver() }
}
const settleMixed = await mixedReaders()
async function closedMetadataCursors() {
    for (let i = 0; i < 12; i++) {
        const op = { execution: live.ctx.execution, errorContext: { cursor: i } }
        const cursor = r.iterate(duplicates, [], op, { metadata: ["index", "revindex", "first", "last"] })
        while (!(await cursor.next()).done) {}
        await cursor.return()
        refs.push(new WeakRef(op), new WeakRef(cursor))
    }
}
await closedMetadataCursors()
for (let i = 0; i < 5; i++) { await tick(); globalThis.gc() }
assert.deepEqual(refs.flatMap((ref, i) => ref.deref() ? [i] : []), [], "completed readers retained while the count is pending")
assert.equal(r.run(live.chain, [], "includes", [59], live.ctx, {}), true)
live.settle()
settleMixed()
for (const start of starts) start.resolve(0)

// A transient reader releasing a managed candidate cannot re-prove every
// still-live layout between that candidate and the current Array owner.
async function noEffectRetirement(n, mode, payload, back, hold) {
    const ctx = context(), inputs = [], saved = []
    const rejected = payload === "rejected" && Promise.withResolvers()
    const value = payload === "managed" ? { n: 1 } :
        rejected ? r.validationError("rejected slot", ctx, r.ERROR_KIND.OperationInputFailed) : "A"
    const chain = new r.Chain([rejected ? rejected.promise : value], ctx, mode)
    retirement = { execution: ctx.execution, visits: 0 }
    for (let i = 0; i < n; i++) {
        const count = Promise.withResolvers()
        inputs.push(count)
        r.run(chain, [], "splice", [0, count.promise], ctx, mutation)
        if (hold) saved.push(r.capturePath(chain, [], ctx, mode))
    }
    await tick()
    const issued = retirement.visits
    retirement.visits = 0
    if (rejected) { rejected.reject(value); await tick() }
    if (back) inputs.reverse()
    for (const input of inputs) { input.resolve(0); await tick() }
    const settled = retirement.visits
    retirement = undefined
    const scenario = [n, mode, payload, back, hold].join("/")
    assert(issued > 0 && issued <= 20 * n, "no-effect issuance retirement visits " + scenario + ": " + issued)
    assert(settled <= 20 * n, "no-effect settlement retirement visits " + scenario + ": " + settled)
    for (const view of [chain, ...saved]) {
        assert.equal(r.lookupPath(view, ["length"], ctx), 1)
        assert.equal(await r.lookupPath(view, [0], ctx), value)
        r.assignPath(view, [], undefined, ctx)
    }
}
for (const mode of [r.CHAIN_MODE.Unordered, r.CHAIN_MODE.Sequential])
    for (const payload of ["scalar", "managed", "rejected"]) for (const back of [false, true])
        for (const hold of [false, true]) for (const n of [32, 64, 128])
            await noEffectRetirement(n, mode, payload, back, hold)

// A selector replaces its old operand path with a new path through the
// retained slots. Forward settlement makes the surviving ancestry longest.
for (const n of [64, 128, 256]) for (const search of [false, true]) {
    const ctx = context(), expected = ["A", "B", "C"], deliveries = []
    const chain = new r.Chain(expected.slice(), ctx, r.CHAIN_MODE.Sequential)
    for (let i = 0; i < n; i++) {
        const start = Promise.withResolvers(), payload = Promise.withResolvers()
        deliveries.push([start, i % 3], [payload, i])
        r.run(chain, [], "splice", [start.promise, 0, payload.promise], ctx, mutation)
        expected.splice(i % 3, 0, i)
    }
    const miss = search && r.run(chain, [], "includes", ["Q"], ctx, {})
    await tick()
    retirement = { execution: ctx.execution, visits: 0 }
    for (const [delivery, value] of deliveries) delivery.resolve(value)
    assert.equal(await miss, false)
    assert.deepEqual(await r.export(chain, [], ctx), expected)
    const { visits } = retirement
    retirement = undefined
    assert(visits > 0 && visits < 32 * n, `forward splice settlement visited ${visits} retirement nodes for ${n} insertions`)
}

// A later deletion can prove a range error while an earlier capture still
// needs its own delete count. Both consumers are issued before either input.
{
    const ctx = context(), mode = r.CHAIN_MODE.Sequential
    const source = new r.Chain(["A", "B", "C"], ctx, mode)
    const first = Promise.withResolvers(), last = Promise.withResolvers()
    r.run(source, [], "push", ["X", "Y"], ctx, mutation)
    r.run(source, [], "splice", [1, first.promise], ctx, mutation)
    const earlier = r.capturePath(source, [], ctx, mode)
    const oldCopy = new r.Chain(r.run(earlier, [], "with", [4, "Z"], ctx, {}), ctx, mode)
    const old = r.export(oldCopy, [], ctx)
    r.run(source, [], "push", ["U", "V"], ctx, mutation)
    r.run(source, [], "splice", [1, last.promise], ctx, mutation)
    const current = r.run(source, [], "with", [6, "Z"], ctx, {})
    let oldReady = false, rangeError
    Promise.resolve(old).then(() => { oldReady = true })
    Promise.resolve(current).then(value => { rangeError = value })
    last.resolve(1)
    await tick()
    assert.equal(rangeError?.kind, r.ERROR_KIND.InvalidArrayOperation)
    assert.equal(oldReady, false)
    first.resolve(0)
    assert.deepEqual(await old, ["A", "B", "C", "X", "Z"])
    assert.deepEqual(await r.export(source, [], ctx), ["A", "C", "X", "Y", "U", "V"])
}

// The baseline point hooks count forwarding records and join/capacity nodes.
// Charge a replacement index for each mapping examined during construction,
// query, update and release. Keep width and final output work separate.
function startHistoryPhase() {
    historyWork = { points: 0, width: 0, narrowed: 0, notifications: 0, dispatches: 0, branches: 0, ranges: 0, slots: 0, assembly: 0, choices: 0, uses: 0, cuts: 0, questions: 0, indexed: 0, trailing: 0, cutRecords: 0 }
    if (mixedHistories) historyWork.cursorBranches = 0
    if (startHistories) historyWork.selections = 0
    return historyWork
}

// A crossing can wait on one operand. Neither a search nor an Unordered
// pull may enter it again synchronously before a structural fact changes.
function issueOverCrop(read) {
    operations = 0
    issuanceLimit = 512
    measuring = true
    try { return read() } finally { measuring = false; issuanceLimit = Infinity }
}
for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
    for (const method of ["fill", "copyWithin"]) for (const query of ["hasError", "getErrors", "includes", "next"]) {
        const ctx = context(), count = Promise.withResolvers()
        const wrap = value => new r.Chain(value, ctx, mode)
        const a = wrap(["A", "B", "C"])
        r.run(a, [], "splice", [1, count.promise], ctx, mutation)
        const args = method === "fill" ? ["Y", -3, -1] : [-3, 1, 2]
        r.run(a, [], method, args, ctx, mutation)
        const b = wrap(r.run(a, [], "slice", [0, 1], ctx, {}))
        const read = () => query === "next" ? r.iterate(b, [], ctx).next() :
            query === "includes" ? r.run(b, [], query, ["Q"], ctx, {}) : r[query](b, [], ctx)
        const answer = issueOverCrop(read)
        count.resolve(0)
        if (query === "next") {
            const item = await answer
            assert.equal(item.done, false)
            assert.equal(await r.lookupPath(item.value, [], ctx), method === "fill" ? "Y" : "B")
        } else assert.equal(await answer, query === "getErrors" ? null : false)
    }
}
for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
    const ctx = context(), q = Promise.withResolvers(), s = Promise.withResolvers()
    const wrap = value => new r.Chain(value, ctx, mode)
    const a = wrap(r.run(wrap([0]), [], "concat", [q.promise], ctx, {}))
    r.run(a, [], "fill", ["X", s.promise, -1], ctx, mutation)
    r.assignPath(a, [2], "P", ctx)
    const answer = issueOverCrop(() => r.run(a, [], "includes", ["P"], ctx, {}))
    assert(operations > 0)
    await tick()
    assert.equal(await Promise.race([answer, Promise.resolve("held")]), true)
    q.resolve([]); s.resolve(0)
    assert.deepEqual(await r.export(a, [], ctx), [0, , "P"])
}
{
    const ctx = context(), q = Promise.withResolvers(), s = Promise.withResolvers()
    const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Unordered)
    const a = wrap(r.run(wrap([0, 1, 2, 3, 4, 5]), [], "concat", [q.promise], ctx, {}))
    r.run(a, [], "fill", ["X", s.promise, -5], ctx, mutation)
    const cropped = wrap(r.run(a, [], "slice", [0, -3], ctx, {}))
    const cursor = r.iterate(cropped, [], ctx)
    const first = issueOverCrop(() => cursor.next())
    s.resolve(0); q.resolve([])
    const results = []
    for (let step = await first; !step.done; step = await cursor.next())
        results[await step.index] = await r.lookupPath(step.value, [], ctx)
    assert.deepEqual(results, ["X", 1, 2])
}

// Every historical Array on this two-slot graph ultimately keeps the same
// second item. Each zero count settles on its own turn while all starts wait.
async function zeroDeletionWork(n, method, mode, readers) {
    const ctx = context(), starts = [], counts = [], answers = []
    const wrap = value => new r.Chain(value, ctx, mode)
    let a = wrap(["A", "B"])
    for (let i = 0; i < n; i++) {
        const s = Promise.withResolvers(), k = Promise.withResolvers()
        starts.push(s); counts.push(k)
        if (method === "splice!") r.run(a, [], "splice", [s.promise, k.promise], ctx, mutation)
        else a = wrap(r.run(a, [], method, [s.promise, k.promise], ctx, {}))
        if (readers === "all" || readers === "last" && i === n - 1) answers.push(r.lookupPath(a, [1], ctx))
    }
    const length = r.lookupPath(a, ["length"], ctx)
    const work = startHistoryPhase()
    for (const k of counts.reverse()) { k.resolve(0); await tick() }
    historyWork = undefined
    const early = await Promise.race([Promise.all(answers), tick().then(() => null)])
    assert.deepEqual(early, Array(answers.length).fill("B"))
    assert.equal(await Promise.race([length, Promise.resolve("held")]), 2)
    for (const s of starts) s.resolve(0)
    assert.deepEqual(await r.export(a, [], ctx), ["A", "B"])
    return work.width + work.points
}
for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) for (const method of ["splice!", "splice", "toSpliced"]) {
    const small = await zeroDeletionWork(24, method, mode, "all")
    const large = await zeroDeletionWork(48, method, mode, "all")
    const last = await zeroDeletionWork(48, method, mode, "last")
    const none = await zeroDeletionWork(48, method, mode, "none")
    assert(small > 0 && large < 3 * small, `zero deletions ${method}/${mode}: ${small} -> ${large}`)
    assert(none > 0 && last >= none && large >= last)
}

// The only reader needs the final length. A count can narrow its own cut
// while every start stays open, without walking the newer cuts again.
for (const n of [12, 24, 48]) {
    const ctx = context(), starts = [], counts = []
    const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
    let current = wrap(["A", "B", "C"])
    for (let i = 0; i < n; i++) {
        const start = Promise.withResolvers(), count = Promise.withResolvers()
        starts.push(start)
        counts.push(count)
        const next = wrap(r.run(current, [], "toSpliced", [start.promise, count.promise, i, i], ctx, {}))
        r.assignPath(current, [], undefined, ctx)
        current = next
    }
    const length = r.lookupPath(current, ["length"], ctx)
    const work = startHistoryPhase()
    for (const count of counts.reverse()) { count.resolve(1); await tick() }
    historyWork = undefined
    assert(work.narrowed <= 4 * n, `count-first width updates for ${n} open splices: ${work.narrowed}`)
    for (const start of starts) start.resolve(0)
    assert.equal(await length, 3 + n)
}

async function sameEndCropVisits(n, rear) {
    const ctx = context(), gap = Promise.withResolvers()
    const wrap = value => new r.Chain(value, ctx, r.CHAIN_MODE.Sequential)
    let current = wrap(r.run(wrap([]), [], "concat", [gap.promise], ctx, {})), wider
    for (let count = n; count > 0; count--) {
        const next = wrap(r.run(current, [], "slice", rear ? [-count] : [0, count], ctx, {}))
        if (count === 2) wider = r.capturePath(next, [], ctx, r.CHAIN_MODE.Sequential)
        await r.assignPath(current, [], undefined, ctx)
        current = next
    }
    const work = startHistoryPhase()
    const point = r.lookupPath(current, [0], ctx)
    assert(r.isPending(point, ctx))
    gap.resolve(["A", "B", "C"])
    assert.equal(await point, rear ? "C" : "A")
    historyWork = undefined
    assert.deepEqual(await r.export(wider, [], ctx), rear ? ["B", "C"] : ["A", "B"])
    return work.points
}

for (const rear of [false, true]) {
    const short = await sameEndCropVisits(2, rear), long = await sameEndCropVisits(64, rear)
    assert(long <= short + 2, `same-end slice point revisited prior cuts (rear=${rear}): ${short}, ${long}`)
}

async function measureSpliceHistory(n, count, retainPoints, { prependAndTrim, readLengths, delivery = schedule }) {
    const ctx = context(), model = ["A", "B", "C"], counts = [], reads = [], expected = []
    const chain = new r.Chain(model.slice(), ctx, r.CHAIN_MODE.Sequential)
    activeReaders = peakReaders = 0
    let duringLookup = 0
    const issued = startHistoryPhase()
    for (let i = 0; i < n; i++) {
        const control = Promise.withResolvers()
        counts.push(control)
        const first = 3 * i, second = first + 1
        reads.push(r.run(chain, [], "push", [first, second], ctx, mutation))
        expected.push(model.push(first, second))
        r.run(chain, [], "splice", [1, control.promise], ctx, mutation)
        model.splice(1, count)
        if (prependAndTrim) {
            r.run(chain, [], "unshift", [first + 2], ctx, mutation)
            model.unshift(first + 2)
            r.run(chain, [], "splice", [-1, 1], ctx, mutation)
            model.splice(-1, 1)
        }
        if (readLengths) {
            reads.push(r.lookupPath(chain, ["length"], ctx))
            expected.push(model.length)
        }
        if (retainPoints) {
            const index = 1 + i % 15, before = issued.points
            reads.push(r.lookupPath(chain, [index], ctx))
            expected.push(model[index])
            duringLookup += issued.points - before
        }
    }
    const settled = startHistoryPhase()
    const order = delivery === "forward" ? counts : delivery === "interleaved" ?
        [...counts.filter((_, i) => i % 2), ...counts.filter((_, i) => !(i % 2)).reverse()] : counts.reverse()
    for (const control of order) {
        control.resolve(count)
        if (spaced) await tick()
    }
    assert.deepEqual(await Promise.all(reads), expected)
    const exported = startHistoryPhase()
    assert.deepEqual(await r.export(chain, [], ctx), model)
    const released = startHistoryPhase()
    await r.assignPath(chain, [], undefined, ctx)
    assert.equal(activeReaders, 0, "all unanswered point entries retired")
    historyWork = undefined
    const notifications = settled.notifications + settled.dispatches + exported.notifications + exported.dispatches
    assert(notifications < 12 * n, `width notifications for ${n} splices deleting ${count}, points=${retainPoints}`)
    return { n, count, retainPoints, prependAndTrim, readLengths, issued, settled, exported, released, duringLookup, peakReaders }
}

const lookupGrowth = []
const checkLookupBound = process.argv.includes("--check-lookup-bound")

// A removed Array captures its slot as soon as the count selects it. Waiting
// for the successor's cut can make each capture rebuild newer decided joins.
if (!checkLookupBound) {
    const options = { readLengths: true, delivery: "interleaved" }
    const small = await measureSpliceHistory(80, 1, false, options)
    const large = await measureSpliceHistory(160, 1, false, options)
    assert(large.settled.width < 2.6 * small.settled.width,
        `interleaved removed-slot capture revisited splice history: ${small.settled.width}, ${large.settled.width}`)
}

async function measureLookupPair(n, count, options) {
    const control = await measureSpliceHistory(n, count, false, options)
    const points = await measureSpliceHistory(n, count, true, options)
    // Require work from a lookup itself or extra work during its settlement.
    // Activity common to both programs cannot supply this receipt.
    assert(points.duringLookup > 0 || points.settled.points > control.settled.points,
        `retained lookup counter missed its public route for ${n} splices deleting ${count}, ${JSON.stringify(options)}`)
    if (count === 1) {
        const path = options.prependAndTrim ? "indexed" : "trailing"
        assert(points.issued[path] + points.settled[path] > control.issued[path] + control.settled[path],
            `missing ${path} public lookup receipt at H=${n}, lengths=${options.readLengths}`)
    }
    lookupGrowth.push(control, points)
    return control
}

for (const count of [1, 3]) {
    let previousWidth
    for (const n of [120, 240, 480]) {
        const control = await measureLookupPair(n, count, { prependAndTrim: false, readLengths: true })
        const visits = control.settled.width + control.exported.width
        const widthBudget = (spaced ? 320 : 300) + 8 * Math.ceil(Math.log2(n))
        assert(visits > 0 && visits < n * widthBudget, `width visits ${visits} for ${n} splices deleting ${count}`)
        if (previousWidth) assert(visits < 2.6 * previousWidth, `width visits doubled from ${previousWidth} to ${visits}`)
        previousWidth = visits
    }
}
// Vary the history and explicit length reads independently. Keep the
// additional samples small in the ordinary subprocess regression.
for (const options of [
    { prependAndTrim: false, readLengths: false },
    { prependAndTrim: true, readLengths: false },
    { prependAndTrim: true, readLengths: true },
]) {
    for (const n of checkLookupBound ? [120, 240, 480] : [32])
        await measureLookupPair(n, 1, options)
}
console.log("retained lookup work " + JSON.stringify(lookupGrowth))

// A later clipping count makes a distinct appended value certain. An older
// historical point still depends on the first count.
for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
    const ctx = context(), source = new r.Chain(["A", "B", "C"], ctx, mode)
    const first = Promise.withResolvers(), last = Promise.withResolvers()
    const call = (method, args) => r.run(source, [], method, args, ctx, mutation)
    call("push", ["U", "V"]); call("splice", [1, first.promise])
    const earlier = r.lookupPath(source, [1], ctx)
    call("push", ["W", "X"]); call("splice", [1, last.promise])
    call("push", ["Y", "Z"]); call("splice", [1, 1])
    const later = r.lookupPath(source, [1], ctx)
    assert(r.isPending(earlier, ctx) && r.isPending(later, ctx))
    last.resolve(6)
    await tick()
    const pending = Symbol("pending")
    assert.equal(await Promise.race([earlier, Promise.resolve(pending)]), pending)
    assert.equal(await Promise.race([later, Promise.resolve(pending)]), "Z")
    first.resolve(1)
    assert.equal(await earlier, "C")
    assert.deepEqual(await r.export(source, [], ctx), ["A", "Z"])
}

// Each known delete count of three cancels its push and one earlier slot.
// The last snapshot is exact after enough deletions, even with the first
// count still held. Its immediate predecessor can still be one or two.
{
    const ctx = context(), source = new r.Chain(["A", "B", "C"], ctx, r.CHAIN_MODE.Sequential)
    const first = Promise.withResolvers(), counts = [], answers = []
    for (let i = 0; i < 5; i++) {
        const control = i ? Promise.withResolvers() : first
        counts.push(control)
        r.run(source, [], "push", [i, i], ctx, mutation)
        r.run(source, [], "splice", [1, control.promise], ctx, mutation)
        const index = i
        Promise.resolve(r.lookupPath(source, ["length"], ctx)).then(n => { answers[index] = n })
    }
    for (let i = 4; i > 0; --i) counts[i].resolve(3)
    await tick()
    assert.deepEqual([...answers], [undefined, undefined, undefined, undefined, 1])
    first.resolve(0)
    await tick()
    assert.deepEqual(answers, [5, 4, 3, 2, 1])
    assert.deepEqual(await r.export(source, [], ctx), ["A"])
}

loaded("pending Array history")
stopCounting()
if (checkLookupBound) {
    const total = (row, key) => row.issued[key] + row.settled[key] + row.exported[key] + row.released[key]
    const violations = []
    const growing = lookupGrowth.filter(row => row.count === 1 && row.retainPoints)
    const series = Map.groupBy(growing, row => `prependAndTrim=${row.prependAndTrim} readLengths=${row.readLengths}`)
    for (const [label, rows] of series) {
        for (let i = 1; i < rows.length; i++) {
            const previous = rows[i - 1], current = rows[i]
            // All index allocation is also an upper bound on retained records.
            // Measure simultaneously unanswered coordinate entries separately.
            assert(current.peakReaders <= 16 * current.n)
            const structural = row => ["points", "branches", "ranges", "slots", "assembly", "choices", "uses",
                "cuts", "cutRecords", "questions"].reduce((n, key) => n + total(row, key), 0)
            if (structural(current) >= 2.6 * structural(previous))
                violations.push(`${label} H=${previous.n}/${current.n} structural ${structural(previous)}/${structural(current)}`)
            for (const key of ["points", "width"]) {
                const small = total(previous, key), large = total(current, key)
                if (large > 0 && large >= 2.6 * small)
                    violations.push(`${label} H=${previous.n}/${current.n} ${key} ${small}/${large}`)
            }
        }
    }
    assert.equal(violations.length, 0, "retained lookup growth exceeded the doubling check\n" + violations.join("\n"))
}
console.log("pending Array reader work and release verified")
