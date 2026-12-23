// These probes need real JavaScript host behavior. They have no synthetic L0 counterparts.
import assert from "node:assert/strict"
import { setImmediate as drain } from "node:timers/promises"
import * as r from "../../src/index.js"
import { identityProbes } from "./probes.mjs"
import { modes } from "./program.mjs"

function setup(name, mode = "Scatter") {
    const execution = new r.Execution()
    const ctx = { execution, errorContext: name }
    const chain = value => new r.Chain(value, ctx, r.CHAIN_MODE[mode])
    const error = key => r.validationError(key, { execution, errorContext: key }, r.ERROR_KIND.OperationInputFailed)
    return { ctx, chain, error }
}

const result = v => r.isPoisonError(v) ? { kind: v.kind, at: v.errorContext,
    causes: (v.errors ?? [v]).map(e => [e.message, e.errorContext]).sort() } : v
const watch = value => {
    const observed = { immediate: !(value instanceof Promise), current: "pending" }
    if (observed.immediate) observed.current = result(value)
    else value.then(v => observed.current = result(v), error => { throw error })
    return observed
}

async function handoff(route) {
    const { ctx, chain } = setup("handoff")
    const start = Promise.withResolvers(), a = chain([1, 3])
    const R = r.run(a, [], "fill", [1, start.promise], ctx, { mutationScopeDepth: 0, repair: false })
    assert(R instanceof Promise)
    let received
    switch (route) {
    case "await": received = (async () => chain(await R))(); break
    case "direct": received = R.then(chain); break
    case "resolve": assert.equal(Promise.resolve(R), R); received = Promise.resolve(R).then(chain); break
    case "forward": {
        // Deliberate sensitivity control. The forwarding thenable loses immediate reception.
        const wrapper = { then: (...args) => R.then(...args) }
        received = (async () => chain(await wrapper))()
        break
    }
    }
    R.then(() => queueMicrotask(() => r.assignPath(a, [0], 2, ctx)))
    start.resolve(0)
    const held = await received
    await drain()
    const snapshot = await r.export(held, [], ctx), current = await r.export(a, [], ctx)
    assert.deepEqual(current, [2, 1])
    if (route !== "forward") assert.deepEqual(snapshot, [1, 1])
    return { snapshot, current, native: true, fault: route === "forward" }
}

async function reflection(kind, mode) {
    const { ctx, chain } = setup("reflection." + kind, mode)
    let armed = false, inspections = 0
    const fault = new Error("descriptor")
    const value = new Proxy(["a", "b"], {
        getOwnPropertyDescriptor(base, k) {
            if (armed && k === "1") { inspections++; throw fault }
            return Reflect.getOwnPropertyDescriptor(base, k)
        }
    })
    const a = chain(r.import(value, ctx))
    armed = true
    const answer = await r.run(a, [], "includes", [kind === "early" ? "a" : "absent"], ctx, {})
    if (kind === "early") {
        assert.equal(answer, true)
        assert.equal(inspections, 0)
    } else {
        assert.equal(answer.cause, fault)
        assert(inspections >= 1)
    }
    assert.equal(ctx.execution.fatalError, null)
    return { inspections, answer: result(answer) }
}

async function cursorSlot(bounded) {
    const { ctx, chain } = setup("cursor.slot")
    const fault = new Error("slot"), tail = Promise.withResolvers()
    let armed = false, probes = 0
    const data = new Proxy(["a", "b"], { getOwnPropertyDescriptor(base, key) {
        if (armed && key === "1") { probes++; throw fault }
        return Reflect.getOwnPropertyDescriptor(base, key)
    } })
    const a = chain(r.run(chain(data), [], "concat", [tail.promise], ctx, {}))
    armed = true
    const cursor = r.iterate(a, [], ctx, bounded ? { windowEnd: 1 } : {})
    const first = r.lookupPath((await cursor.next()).value, [], ctx)
    const second = cursor.next()
    const before = probes
    if (bounded) cursor.setWindow(0, 2)
    const failure = await second.catch(e => e)
    assert.equal(failure.cause, fault)
    assert.equal(failure.kind, r.ERROR_KIND.LookupReflectionFailed)
    assert((await cursor.next()).done)
    tail.resolve([])
    return { first, before, probes, rejection: result(failure) }
}

async function queryFailure(query, delayed) {
    const { ctx, chain } = setup("query." + query)
    const fault = new Error("query"), p = Promise.withResolvers()
    let scans = 0, armed = false
    const input = new Proxy({}, { ownKeys(target) {
        if (armed) { scans++; throw fault }
        return Reflect.ownKeys(target)
    } })
    const prepared = r.import(input, ctx)
    const a = chain(delayed ? p.promise : prepared)
    armed = true
    const answer = r[query](a, [], ctx)
    if (delayed) p.resolve(prepared)
    const resolved = await answer
    if (query === "hasError") assert.equal(resolved, true)
    else {
        assert.equal(resolved.cause, fault)
        assert.equal(resolved.kind, r.ERROR_KIND.QueryReflectionFailed)
    }
    armed = false
    assert.equal(await r.hasError(a, [], ctx), false)
    return { immediate: !(answer instanceof Promise), scans, answer: result(resolved) }
}

async function snapshot(held) {
    const { ctx, chain } = setup("snapshot")
    let subscriptions = 0
    const value = held ? { then() { subscriptions++; return new Promise(() => {}) } } : 7
    const a = chain([value])
    const api = r.externalState({ a: r.lookupPath(a, [], ctx) })
    const owner = new r.ContextChain({ api }, ctx, { api: {} })
    const before = subscriptions
    const observed = r.lookupPath(owner, ["api", "a"], ctx)
    const output = held ? result(observed) : r.export(chain(observed), [], ctx)
    assert.equal(before, subscriptions)
    if (held) assert.equal(observed.kind, r.ERROR_KIND.InvalidExternalSnapshot)
    else assert.deepEqual(output, [7])
    return { before, subscriptions, output }
}

async function host(name, kind) {
    const { ctx, chain, error } = setup("host." + name)
    const calls = []
    const service = { save(value) { calls.push(value); this.value = value } }
    const a = kind === "external" ?
        new r.ContextChain({ api: r.externalState(service) }, ctx, { api: {} }) : chain({ api: service })
    const path = ["api"]
    const save = arg => r.run(a, path, "save", [arg], ctx, { mutationScopeDepth: 1 })
    const E = error("E")
    const direct = save(name === "nested" ? [E] : E)
    const early = r.getErrors(a, path, ctx)
    const first = await save(7)
    assert.equal(calls.length, 0)
    const blocked = await r.isPoisoned(a, path, ctx)
    await r.repairPath(a, path, ctx)
    await save(7)
    assert.deepEqual(calls, [7])
    return { direct: result(await direct), captured: result(await early), first: result(first), blocked, calls }
}

async function authority(broad) {
    const { ctx } = setup("scope")
    let calls = 0
    const group = { api: r.externalState({}), ok: { save() { calls++; return 7 } } }
    const root = new r.ContextChain({ group }, ctx, { group: { api: {} } })
    const key = Promise.withResolvers()
    const action = r.run(root, ["group", key.promise], "save", [], ctx,
        { mutationScopeDepth: broad ? 1 : 2, firstDynamicSegment: 1 })
    const state = watch(action)
    await drain()
    const before = { calls, value: state.current }
    key.resolve("ok")
    const answer = await action
    assert.equal(calls, broad ? 0 : 1)
    return { before, calls, answer: result(answer) }
}

async function preparation(reverse) {
    const { ctx, chain } = setup("preparer")
    const signal = Promise.withResolvers()
    const source = { message: signal.promise }
    const names = reverse ? ["B", "A"] : ["A", "B"]
    const holders = names.map(name => chain(r.import(source, { ...ctx, errorContext: name })))
    const resultA = r.getErrors(holders[0], [], ctx), resultB = r.getErrors(holders[1], [], ctx)
    signal.reject(new Error("member"))
    const first = await resultA, second = await resultB
    assert.equal(first, second)
    assert.equal(first.errorContext, names[0])
    return { names, shared: first === second, first: result(first), second: result(second) }
}

async function aliases(when) {
    const { ctx, chain, error } = setup("aliases")
    const prefix = Promise.withResolvers(), member = Promise.withResolvers()
    const data = { nested: member.promise }
    let a = chain(r.import({ value: data }, ctx))
    const b = chain(r.run(chain([]), [], "concat", [prefix.promise, [r.lookupPath(a, ["value"], ctx)]], ctx, {}))
    const child = chain(r.run(b, [], "at", [-1], ctx, {}))
    const before = r.hasError(a, [], ctx)
    const pendingChild = r.lookupPath(child, [], ctx) instanceof Promise
    prefix.resolve([0])
    await drain()
    const original = r.lookupPath(a, ["value"], ctx) === r.lookupPath(child, [], ctx)
    r.assignPath(a, ["value", "sibling"], 7, ctx)
    const isolated = r.lookupPath(child, ["sibling"], ctx) === undefined
    assert.equal(r.lookupPath(b, [1], ctx), r.lookupPath(child, [], ctx))
    r.assignPath(a, [], 0, ctx)
    r.assignPath(b, [], 0, ctx)
    r.assignPath(child, [], 0, ctx)
    await drain()
    if (when === "during") { member.resolve(error("E")); await drain() }
    a = chain(r.import(data, ctx))
    const after = watch(r.hasError(a, [], ctx))
    const onReturn = after.current
    if (when === "after") member.resolve(error("E"))
    await drain()
    assert(original && isolated)
    assert.equal(await before, true)
    assert.equal(after.current, true)
    return { pendingChild, original, isolated, onReturn, settled: after.current, exact: result(r.getErrors(a, [], ctx)) }
}

// Plan rows 647–648. Sample the old indexed length separately from admission.
// A single pull witnesses admission. No substitute for future loopLength().
async function issuer(mode, action, order) {
    const { ctx, chain, error } = setup("issuer", mode)
    const source = chain(["A"]), cause = error("E")
    const close = Promise.withResolvers(), child = Promise.withResolvers(), payload = Promise.withResolvers()
    const pair = action.includes("first"), last = action === "missing-first"
    const nested = action.startsWith("nested-") || pair
    const options = { maximumCount: pair ? 2 : 1, mayPoisonScope: action === "scope",
        mayEmitMissingOutput: !["seal", "append", "nested-append", "scope"].includes(action) }
    const push = (ref, value) => r.run(ref, [], "push", [value], ctx, { mutationScopeDepth: 0 })
    let inside, inner, nestedEntry
    const entry = r.enter(source, [], ctx, options, ref => {
        inside = ref
        return close.promise
    })
    const read = key => watch(r.lookupPath(source, [key], ctx))
    const first = read(0), absent = read(options.maximumCount + 1), length = read("length")
    const cursor = r.iterate(source, [], ctx, { windowEnd: 1 })
    const binding = watch(cursor.next().then(step =>
        step.done ? "done" : r.lookupPath(step.value, [], ctx), e => {
        if (r.isFatalError(e)) throw e
        return e
    }))
    const observed = { first, absent, length, binding }
    const snapshot = () => Object.fromEntries(Object.entries(observed).map(([k, v]) =>
        [k, v.current === undefined ? { $: "undefined" } : v.current]))
    const issue = snapshot()
    await drain()
    const open = snapshot()
    if (pair) observed.outer = watch(last ? r.appendMissingOutput(inside, cause, ctx) : push(inside, payload.promise))
    if (nested) nestedEntry = r.enter(inside, [], ctx, { ...options, maximumCount: 1 },
        ref => { inner = ref; return child.promise })
    const issuer = nested ? inner : inside
    if (action.endsWith("append") || last) observed.append = watch(push(issuer, payload.promise))
    if (action.endsWith("missing") || action === "append-first")
        observed.missing = watch(r.appendMissingOutput(issuer, cause, ctx))
    if (action === "scope") observed.poison = watch(r.poisonPath(inside, [], cause, ctx))
    if (pair) {
        observed.one = read(1)
        observed.two = read(2)
        // The extra append has a separate owner, outside the two-position grant.
        observed.later = watch(push(source, "D"))
    }
    await drain()
    const spent = snapshot()
    const seal = () => { child.resolve(); close.resolve() }
    const send = () => payload.resolve("B")
    const sequence = order === "payload" ? [send, seal] : [seal, send]
    sequence[0]()
    await drain()
    const between = snapshot()
    sequence[1]()
    await Promise.all([entry, nestedEntry])
    await drain()
    const final = snapshot()
    await cursor.return()
    assert.equal(ctx.execution.fatalError, null)
    return { options, nested, order, issue, open, spent, between, final }
}

export async function boundaryRuns() {
    const rows = await identityProbes()
    for (const mode of modes) for (const action of ["seal", "possible", "append", "nested-append", "nested-missing",
        "scope", "append-first", "missing-first"]) {
        for (const order of action.includes("first") ? ["payload", "seal"] : ["seal"])
            rows[["issuer", mode, action, order].join("-")] = await issuer(mode, action, order)
    }
    for (const route of ["direct", "await", "resolve", "forward"])
        rows["handoff-" + route] = await handoff(route)
    for (const mode of modes) for (const kind of ["early", "required"])
        rows["descriptor-" + mode + "-" + kind] = await reflection(kind, mode)
    for (const flag of [true, false]) {
        rows["cursor-" + flag] = await cursorSlot(flag)
        for (const query of ["hasError", "getErrors"])
            rows[query + "-" + flag] = await queryFailure(query, flag)
        rows["snapshot-" + flag] = await snapshot(flag)
        rows["authority-" + flag] = await authority(flag)
        rows["preparer-" + flag] = await preparation(flag)
    }
    for (const kind of ["external", "managed"]) for (const name of ["leaf", "nested"])
        rows["host-" + kind + "-" + name] = await host(name, kind)
    for (const when of ["during", "after"]) rows["alias-" + when] = await aliases(when)
    return rows
}
