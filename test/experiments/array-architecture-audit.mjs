import assert from "node:assert/strict"
import { setImmediate as nextTurn } from "node:timers/promises"
import { resolve, join } from "node:path"
import { pathToFileURL } from "node:url"

const root = resolve(process.argv[2] ?? ".")
const r = await import(pathToFileURL(join(root, "src/index.js")))
const scatterMode = r.CHAIN_MODE.Scatter ?? r.CHAIN_MODE.Unordered
const pending = Symbol("pending")
const modelError = Symbol("member Error")

function edgeRoutes(back) {
    const index = rank => back ? -1 - rank : rank
    const range = (first, count) => back ? [-first - count, first ? -first : undefined] : [first, first + count]
    const nearGrow = back ? "push" : "unshift"
    const farGrow = back ? "unshift" : "push"
    const nearDrop = back ? "pop" : "shift"
    const farDrop = back ? "shift" : "pop"
    const at = rank => ["at", [index(rank)]]
    const otherEnd = ["at", [back ? 0 : -1]]
    const routes = []
    const add = (name, ...ops) => routes.push({ name, ops })
    add("direct point", at(0))
    add("one-slot slice", ["slice", range(0, 1)])
    add("slice then point", ["slice", range(0, 2)], at(0))
    add("slice then indexed path", ["slice", range(0, 2)], ["path", [back ? 1 : 0]])
    for (const method of ["reverse", "toReversed"]) add(method + " then reflected point", [method, []], otherEnd)
    add("two reversals", ["toReversed", []], ["toReversed", []], at(0))
    for (const side of ["result", "scope"]) {
        add("reverse! " + side, ["reverse", [], side], otherEnd)
        add("fill! " + side, ["fill", [17, ...range(1, 1)], side], at(0))
        add("copyWithin! " + side, ["copyWithin", [index(0), ...range(1, 1)], side], at(0))
    }
    add("with on neighbor", ["with", [index(1), 17]], at(0))
    add("with replaces point", ["with", [index(0), 17]], at(0))
    add("fill on neighbor", ["fill", [17, ...range(1, 1)]], at(0))
    add("copyWithin to point", ["copyWithin", [index(0), ...range(1, 1)]], at(0))
    add("concat no operands", ["concat", []], at(0))
    add("concat fixed operand", ["concat", [[17]]], at(back ? 1 : 0))
    for (const [where, method, args, rank] of [
        ["near growth", nearGrow, [17], 1], ["far growth", farGrow, [17], 0],
        ["near removal", nearDrop, [], 0], ["far removal", farDrop, [], 0],
    ]) {
        add(where, [method, args], at(rank))
        add(where + " ! scope", [method, args, "scope"], at(rank))
    }
    add("near removal ! result", [nearDrop, [], "result"])
    for (const method of ["splice", "toSpliced"])
        add(method + " retains neighbor", [method, [index(0), 1, 17]], at(1))
    add("splice! scope retains neighbor", ["splice", [index(0), 1, 17], "scope"], at(1))
    add("splice! removed result", ["splice", [index(0), 1, 17], "result"])
    return routes
}

function evaluateModel(input, ops) {
    let value = input
    for (const [method, args, target] of ops) {
        if (method === "path") {
            value = value[args[0]]
            continue
        }
        const copy = value.slice()
        const direct = Array.prototype[method].apply(copy, args)
        const mutator = ["reverse", "fill", "copyWithin", "push", "unshift", "shift", "pop", "splice"].includes(method)
        value = target === "scope" || mutator && !target ? copy : direct
    }
    return value === modelError || Array.isArray(value) && value.includes(modelError)
}

function runtime(mode) {
    const ctx = { execution: new r.Execution(), errorContext: "Array architecture audit" }
    const wrap = (value, policy = mode) => new r.Chain(value, ctx, policy)
    const call = (source, method, args, mutation = false) => r.run(source, [], method, args, ctx, mutation ? { mutationScopeDepth: 0 } : {})
    return {
        ctx, wrap, call,
        has: (source, path = []) => r.hasError(source, path, ctx),
        errors: (source, path = []) => r.getErrors(source, path, ctx),
    }
}

function track(value) {
    const state = { value: pending }
    if (!(value instanceof Promise)) state.value = value
    state.done = Promise.resolve(value).then(actual => {
        state.value = actual
        return actual
    })
    return state
}

async function settled(value, label) {
    const actual = await Promise.race([value, nextTurn(pending)])
    assert.notEqual(actual, pending, label + " did not settle after delivery")
    return actual
}

function counter() {
    return { cases: 0, required: 0, early: 0, missed: 0, unexpectedEarly: 0, finalDisagreements: 0 }
}

// A successful completion and a failed root are both possible at these checkpoints.
// The negative control therefore remains pending. Complete exact collection waits for the cause.
function checkpoint(row, mustFail, observed) {
    if (mustFail) {
        row.required++
        if (observed === true) row.early++
        else if (observed === pending) row.missed++
        else row.unexpectedEarly++
    } else if (observed !== pending) row.unexpectedEarly++
}

async function inspectEdges() {
    const rows = new Map()
    for (const mode of Object.values(r.CHAIN_MODE)) {
        for (const back of [false, true]) {
            for (const rank of [-1, 0, 1, 2, 3]) {
                for (const nested of rank < 0 ? [false] : [false, true]) {
                    for (const delivery of ["empty", "nonempty", "rootError"]) {
                        await edgeProgram(mode, back, rank, nested, delivery, rows)
                    }
                }
            }
        }
    }
    return rows
}

async function edgeProgram(mode, back, rank, nested, delivery, rows) {
    const x = runtime(mode)
    const member = r.createPoisonError("member", x.ctx)
    const failure = r.createPoisonError("operand", x.ctx)
    const gate = Promise.withResolvers()
    const block = [0, 1, 2, 3]
    const model = block.slice()
    if (rank >= 0) {
        const offset = back ? 3 - rank : rank
        block[offset] = nested ? { child: member } : member
        model[offset] = modelError
    }
    const operands = back ? [gate.promise, block] : [block, gate.promise]
    const base = x.call(x.wrap([], r.CHAIN_MODE.Complete), "concat", operands)
    const control = track(x.has(x.wrap(base)))
    const extended = back ? [91, 92, ...model] : [...model, 91, 92]
    const trials = edgeRoutes(back).map(({ name, ops }) => {
        let source = x.wrap(base)
        let path = []
        for (const [method, args, target] of ops) {
            if (method === "path") path = args
            else {
                const direct = x.call(source, method, args, !!target)
                if (target !== "scope") source = x.wrap(direct)
            }
        }
        // The queries select only the fixed four-slot edge for any fitting opposite operand.
        const must = evaluateModel(model, ops)
        assert.equal(must, evaluateModel(extended, ops), name)
        return { name, must, status: track(x.has(source, path)), exact: track(x.errors(source, path)) }
    })
    await nextTurn()
    if (rank >= 0) assert.equal(control.value, true)
    for (const trial of trials) {
        if (!rows.has(trial.name)) rows.set(trial.name, counter())
        const row = rows.get(trial.name)
        row.cases++
        checkpoint(row, trial.must, trial.status.value)
        assert.equal(trial.exact.value, pending, trial.name + " selected a cause before the root decision")
    }
    gate.resolve(delivery === "rootError" ? failure : delivery === "empty" ? [] : [91, 92])
    for (const trial of trials) {
        const cause = delivery === "rootError" ? failure : trial.must ? member : null
        const status = await settled(trial.status.done, trial.name)
        const exact = await settled(trial.exact.done, trial.name)
        if (status !== Boolean(cause) || exact !== cause) rows.get(trial.name).finalDisagreements++
    }
    assert.equal(x.ctx.execution.fatalError, null)
}

const queryRules = [
    // Each row names the slot roles that make this consumer's successful input branch fail.
    ["whole", null, [], ["flaggedHole", "flaggedValue", "payload", "record", "marker"]],
    ["at", "at", [0], ["flaggedHole", "flaggedValue", "payload", "record", "marker"]],
    ...[0, 1, Infinity].map(depth => [
        "flat(" + depth + ")", "flat", [depth], ["flaggedValue", "payload", "record", "marker"],
    ]),
    ...["sort", "toSorted"].map(name => [
        name, name, [42], ["flaggedHole", "flaggedValue", "payload", "record", "marker"],
    ]),
    ...["join", "toString"].map(name => [
        name, name, [], ["flaggedHole", "flaggedValue", "payload", "symbol", "marker"],
    ]),
    ["includes", "includes", [undefined], ["flaggedHole", "flaggedValue", "marker"]],
    ...["indexOf", "lastIndexOf"].map(name => [
        name, name, [undefined], ["flaggedValue", "marker"],
    ]),
]
const roles = ["hole", "undefined", "flaggedHole", "flaggedValue", "payload", "record", "symbol", "marker"]

function roleOperand(x, role, member) {
    const inputs = {
        hole: Array(1), undefined: [undefined], flaggedHole: Array(1), flaggedValue: [7],
        payload: [member], record: [{ bad: member }], symbol: [Symbol("text conversion")], marker: [],
    }
    // Construct a marker in Scatter before using this same captured input in the three consumer modes.
    const block = x.wrap(inputs[role], scatterMode)
    if (role === "flaggedHole" || role === "flaggedValue") r.poisonPath(block, [0], member, x.ctx)
    if (role === "marker") r.appendMissingOutput(block, member, x.ctx)
    return r.lookupPath(block, [], x.ctx)
}

async function inspectConsumers() {
    const rows = new Map(queryRules.map(([name]) => [name, counter()]))
    for (const mode of Object.values(r.CHAIN_MODE)) {
        for (const role of roles) {
            for (const failRoot of [false, true]) await consumerProgram(mode, role, failRoot, rows)
        }
    }
    return rows
}

async function consumerProgram(mode, role, failRoot, rows) {
    const x = runtime(mode)
    const member = r.createPoisonError("slot", x.ctx)
    const failure = r.createPoisonError("prefix", x.ctx)
    const operand = roleOperand(x, role, member)
    const gate = Promise.withResolvers()
    const base = x.wrap(x.call(x.wrap([], r.CHAIN_MODE.Complete), "concat", [gate.promise, operand]))
    const tail = x.wrap(x.call(base, "slice", [-1]))
    const trials = []
    for (const [name, method, args, badRoles] of queryRules) {
        const apply = source => method ? x.wrap(x.call(source, method, args)) : source
        const ref = apply(x.wrap(operand))
        const target = apply(tail)
        const must = badRoles.includes(role)
        assert.equal(await settled(x.has(ref), name), must, name + " ready " + role)
        const referenceError = await settled(x.errors(ref), name)
        trials.push({ name, must, referenceError, status: track(x.has(target)), exact: track(x.errors(target)) })
    }
    await nextTurn()
    for (const trial of trials) {
        const row = rows.get(trial.name)
        row.cases++
        checkpoint(row, trial.must, trial.status.value)
        assert.equal(trial.exact.value, pending, trial.name + " selected a cause before the root decision")
    }
    gate.resolve(failRoot ? failure : [91])
    for (const trial of trials) {
        const status = await settled(trial.status.done, trial.name)
        const exact = await settled(trial.exact.done, trial.name)
        const expected = failRoot ? failure : trial.referenceError
        // A fresh text conversion can introduce a new contextual wrapper with the same diagnostic kind.
        const matches = !failRoot && expected && expected !== member
            ? exact?.kind === expected.kind && exact?.errorContext === expected.errorContext
            : exact === expected
        if (status !== (failRoot || trial.must) || !matches) rows.get(trial.name).finalDisagreements++
    }
    assert.equal(x.ctx.execution.fatalError, null)
}

async function inspectOverwrite() {
    const rows = new Map()
    for (const mode of Object.values(r.CHAIN_MODE)) {
        for (const gated of [false, true]) {
            for (const shape of ["two slots", "aliased child", "one slot, two causes", "healthy"]) {
                const name = (gated ? "unpublished " : "ready ") + shape
                if (!rows.has(name)) rows.set(name, counter())
                for (const indexFirst of [false, true]) {
                    for (const at of [0, 1]) await overwriteProgram(mode, gated, shape, indexFirst, at, rows.get(name))
                }
            }
        }
    }
    return rows
}

async function overwriteProgram(mode, gated, shape, indexFirst, at, row) {
    const x = runtime(mode)
    const member = r.createPoisonError("member", x.ctx)
    const other = r.createPoisonError("other", x.ctx)
    const child = { bad: member }
    const data = {
        "two slots": [member, member], "aliased child": [child, child],
        "one slot, two causes": [{ a: member, b: other }, 1], healthy: [0, 1],
    }[shape]
    const head = Promise.withResolvers()
    const index = Promise.withResolvers()
    const base = gated ? x.call(x.wrap([], r.CHAIN_MODE.Complete), "concat", [data, head.promise]) : data
    const target = x.wrap(x.call(x.wrap(base), "with", [index.promise, 11]))
    const status = track(x.has(target))
    const exact = track(x.errors(target))
    const both = shape === "two slots" || shape === "aliased child"
    const survives = both || shape === "one slot, two causes" && at === 1
    row.cases++
    await nextTurn()
    checkpoint(row, both, status.value)
    if (indexFirst) index.resolve(at)
    else head.resolve([])
    await nextTurn()
    if (gated && indexFirst) checkpoint(row, survives, status.value)
    else if (!indexFirst) checkpoint(row, both, status.value)
    if (indexFirst) head.resolve([])
    else index.resolve(at)
    const actual = await settled(status.done, "with")
    const cause = await settled(exact.done, "with exact")
    if (actual !== survives || Boolean(cause) !== survives || both && cause !== member) row.finalDisagreements++
    assert.equal(x.ctx.execution.fatalError, null)
}

function report(name, rows) {
    console.log(name)
    console.table(Object.fromEntries(rows))
    const total = counter()
    for (const row of rows.values()) for (const field of Object.keys(total)) total[field] += row[field]
    console.log(JSON.stringify(total))
    if (total.missed || total.unexpectedEarly || total.finalDisagreements) process.exitCode = 1
}

async function checkSpliceFallback() {
    let schedules = 0
    for (const producer of Object.values(r.CHAIN_MODE)) {
        for (const receiver of Object.values(r.CHAIN_MODE)) {
            for (const delivery of ["front", "rear", "reject"]) {
                const x = runtime(receiver)
                const source = x.wrap([7, 8], producer)
                const earlier = x.wrap(r.lookupPath(source, [], x.ctx))
                const start = Promise.withResolvers()
                const direct = x.wrap(x.call(source, "splice", [start.promise, 0, 9], true))
                const successor = x.wrap(r.lookupPath(source, [], x.ctx))
                const status = [earlier, source, direct, successor].map(value => track(x.has(value)))
                const lengths = [source, successor].map(value => track(r.lookupPath(value, ["length"], x.ctx)))
                await nextTurn()
                const isScatter = producer === scatterMode
                const expectedStatus = isScatter ? false : pending
                assert.deepEqual(status.map(s => s.value), [false, expectedStatus, pending, expectedStatus])
                const length = producer === r.CHAIN_MODE.Complete ? pending : 3
                assert.deepEqual(lengths.map(s => s.value), [length, length])
                if (delivery === "reject") start.reject(new Error("start"))
                else start.resolve(delivery === "front" ? 0 : 2)
                const failed = delivery === "reject"
                const after = await settled(Promise.all(status.map(s => s.done)), "splice status")
                assert.deepEqual(after, [false, failed && !isScatter, failed, failed && !isScatter])
                assert.deepEqual(await settled(r.export(earlier, [], x.ctx), "old snapshot"), [7, 8])
                if (!failed || isScatter) {
                    const expected = delivery === "front" ? [9, 7, 8] : [7, 8, 9]
                    assert.deepEqual(await settled(r.export(successor, [], x.ctx), "splice successor"), expected)
                }
                if (!failed) assert.deepEqual(await settled(r.export(direct, [], x.ctx), "splice removed"), [])
                assert.equal(x.ctx.execution.fatalError, null)
                schedules++
            }
        }
    }
    console.log("Splice fallback, width, direct result and old snapshot:", schedules, "schedules passed")
}

report("Known edge through edits", await inspectEdges())
report("Consumer demand on a selected slot", await inspectConsumers())
report("Distinct overwritten positions", await inspectOverwrite())
await checkSpliceFallback()
