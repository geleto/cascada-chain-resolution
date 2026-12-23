import { setImmediate as drain } from "node:timers/promises"
import assert from "node:assert/strict"
import { isDeepStrictEqual } from "node:util"
import * as r from "../../src/index.js"
import { at } from "./trace.mjs"
export { at }

// Capture only public observations. In particular, never walk a managed return to serialize it.
export const pending = { $: "pending" }

function encode(value, native = false, seen = new Map()) {
    if (value === undefined) return { $: "undefined" }
    if (typeof value === "symbol") return { symbol: value.description }
    if (typeof value === "number" && !Number.isFinite(value)) return { number: String(value) }
    if (Object.is(value, -0)) return { number: "-0" }
    if (value === null || typeof value !== "object") return value
    if (r.isPoisonError(value)) {
        if (value.errors) return { causes: value.errors.map(e => encode(e)).sort((a, b) =>
            JSON.stringify(a).localeCompare(JSON.stringify(b), "en")) }
        return { error: value.message, kind: value.kind, source: value.errorContext }
    }
    if (value instanceof Error) return { thrown: value.name, message: value.message }
    if (!native) return { $: "managed" }
    if (seen.has(value)) return { reference: seen.get(value) }
    seen.set(value, seen.size)
    if (Array.isArray(value)) {
        if (value.length > 1024) return { length: value.length,
            entries: Object.keys(value).map(k => [k, encode(value[k], true, seen)]) }
        return Array.from({ length: value.length }, (_, i) =>
            Object.hasOwn(value, i) ? encode(value[i], true, seen) : { $: "hole" })
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v, true, seen)]))
}

// A lookup feeding a later command needs a holder, even across a delivery.
// Discard other method results without giving the graph an extra parent.
function lifetimes(p) {
    const last = new Map()
    const inputs = (value, step) => {
        if (!value || typeof value !== "object") return
        if (value.from) last.set(value.from, step)
        else for (const arg of Object.values(value)) inputs(arg, step)
    }
    function visit(batch = []) {
        for (const cmd of batch) {
            const [, op, source, ...args] = cmd
            if (!["pull", "close", "grant"].includes(op)) last.set(source, cmd)
            inputs(args, cmd)
        }
    }
    visit(p.commands)
    visit(p.parked)
    for (const key of p.schedule) {
        visit(p.before?.[key])
        inputs(p.controls[key].value, key)
        visit(p.after?.[key])
    }
    const ends = new Map()
    for (const [name, step] of last) {
        if (!ends.has(step)) ends.set(step, [])
        ends.get(step).push(name)
    }
    return { last, ends }
}

export async function execute(program, mode = "Scatter", route = "direct") {
    const execution = new r.Execution()
    const context = errorContext => ({ execution, errorContext })
    const policy = r.CHAIN_MODE[mode]
    const chain = (v, ctx) => new r.Chain(v, ctx, policy)
    const owners = new Map(), leaves = new Map(), labels = new Map(), inputs = new Map()
    const signals = new Map(), readers = new Map()
    const { last, ends } = lifetimes(program)
    const clear = owner => r.assignPath(owner, [], null, context("release"))
    function drop(name) {
        if (owners.has(name)) clear(owners.get(name))
        owners.delete(name)
    }
    function finish(step) {
        for (const name of ends.get(step) ?? []) {
            last.delete(name)
            drop(name)
        }
    }
    function keep(name, owner) {
        drop(name)
        if (last.has(name)) owners.set(name, owner)
        else clear(owner)
    }
    const trace = [], host = [], subscriptions = {}, probes = {}
    let changes = {}, event = 0
    function record(name, value) { changes[name] = value }
    function checkpoint(name) {
        if (program.clause === "E8" || program.actions) changes["host.count"] = host.length
        trace.push([name, changes])
        changes = {}
    }
    function watch(name, value, project = v => encode(v)) {
        if (!(value instanceof Promise)) return record(name, project(value))
        record(name, pending)
        value.then(v => record(name, project(v)), e => {
            if (r.isFatalError(e)) throw e
            record(name, { rejected: encode(e) })
        })
    }
    function holder(name) {
        assert(owners.has(name), "Unknown holder " + name)
        return owners.get(name)
    }
    function decode(v, ctx) {
        if (v === null || typeof v !== "object") return v
        if (v.$ === "undefined") return undefined
        if (v.$ === "infinity") return Infinity
        if (v.$ === "symbol") return Symbol(v.name)
        if (v.$ === "sparse") return new Array(v.length)
        if (v.control) {
            assert(inputs.has(v.control), "Unknown input " + v.control)
            return inputs.get(v.control)
        }
        if (v.from) return r.lookupPath(holder(v.from), v.path ?? [], ctx)
        if (v.error) {
            const label = v.identity ?? v.error
            if (!leaves.has(label)) leaves.set(label, r.validationError(v.error,
                context("leaf:" + v.error), r.ERROR_KIND.OperationInputFailed))
            return leaves.get(label)
        }
        if (v.alias) {
            assert(labels.has(v.alias), "Unknown input label " + v.alias)
            return labels.get(v.alias)
        }
        if (v.$ === "service") return {
            save(data) {
                const args = encode(data, true)
                host.push(args)
                record("host." + host.length, args)
                return host.length === 1 ? inputs.get(v.hold) : 2
            }
        }
        if (v.compare) return (left, right) => {
            const args = [encode(left), encode(right)]
            host.push(args)
            record("host." + host.length, args)
            if (v.compare === "throw") throw new Error("comparator")
            return v.compare === "ties" ? 0 : left - right
        }
        const data = v.label ? v.value : v
        const result = Array.isArray(data) ? new Array(data.length) : {}
        if (v.label) labels.set(v.label, result)
        for (const [key, member] of Object.entries(data))
            if (member?.$ !== "hole") result[key] = decode(member, ctx)
        return result
    }

    for (const [name, control] of Object.entries(program.controls)) {
        const { delivery, value } = control
        if (delivery === "ready") inputs.set(name, decode(value, context(name)))
        else if (delivery === "sync" || delivery === "sync-reject") {
            // A repeated subscription to one input must receive the same identity.
            let supplied
            inputs.set(name, { then(ok, fail) {
                const count = subscriptions[name] = (subscriptions[name] ?? 0) + 1
                record("sync." + name, count)
                if (count === 1) supplied = decode(value, context(name))
                const result = (delivery === "sync" ? ok : fail)(supplied)
                checkpoint("callback." + name + "." + count)
                return result
            } })
        } else {
            const signal = Promise.withResolvers()
            // A legitimately unused rejecting input belongs to the fixture.
            signal.promise.catch(() => {})
            signals.set(name, signal)
            inputs.set(name, signal.promise)
        }
    }
    for (const [name, data] of Object.entries(program.initial)) {
        const ctx = context("initial." + name)
        let value = decode(data, ctx)
        if (program.inspect === name) {
            value = new Proxy(value, { getOwnPropertyDescriptor(target, key) {
                const count = probes[key] = (probes[key] ?? 0) + 1
                record("probe." + key, count)
                return Reflect.getOwnPropertyDescriptor(target, key)
            } })
        }
        if (program.imported) value = r.import(value, ctx)
        const original = chain(value, ctx)
        let a = original
        if (route === "move") {
            const moved = chain(undefined, ctx)
            watch("move." + name, r.assignPath(moved, [], r.lookupPath(a, [], ctx), ctx))
            a = moved
        } else if (route === "select") a = r.capturePath(a, [], ctx, policy)
        if (original !== a) clear(original)
        keep(name, a)
    }

    function open(name, a, options = {}) {
        const { end = Number.MAX_SAFE_INTEGER, replenish = false, fields, path = [] } = options
        const reader = { end, pulls: 0, busy: false, bindings: [], ended: false }
        reader.cursor = r.iterate(a, path, context(name), {
            windowEnd: end, metadata: fields ?? ["index0", "length", "last"],
            bindingMode: policy,
            onSkip(first, last, cause, count) {
                const key = name + ".skip." + ++event
                record(key, count)
                watch(key + ".first", first)
                watch(key + ".end", last)
                watch(key + ".cause", cause)
                if (replenish) {
                    reader.cursor.setWindow(0, reader.end += count)
                    record(name + ".grant", [0, reader.end])
                }
            }
        })
        record(name + ".grant", [0, end])
        readers.set(name, reader)
    }
    // One pending next per reader. Payload and metadata must never hold the next pull.
    function request(reader, name, count) {
        assert(!reader.busy && !reader.ended, "Invalid concurrent or exhausted pull " + name)
        const key = name + "." + reader.pulls++
        reader.busy = true
        record(key, pending)
        reader.cursor.next().then(step => {
            reader.busy = false
            if (step.done) {
                reader.ended = true
                record(key, "done")
                return
            }
            record(key, "bound")
            reader.bindings.push(key)
            watch(key + ".index", step.index)
            for (const [field, value] of Object.entries(step.metadata ?? {}))
                watch(key + "." + (field === "index" ? "metadata.index" : field), value)
            watch(key + ".value", r.lookupPath(step.value, [], context(key)))
            clear(step.value)
            if (count > 1 && !reader.closed) request(reader, name, count - 1)
        }, e => {
            if (r.isFatalError(e)) throw e
            reader.busy = false
            reader.ended = true
            record(key, { rejected: encode(e) })
        })
    }

    function issue(commands) {
        for (const command of commands) {
            issueOne(command)
            finish(command)
        }
    }

    function issueOne([id, op, source, ...args]) {
        const ctx = context(id)
        if (op === "pull") {
            request(readers.get(source), source, args[0] ?? 1)
            return
        }
        if (op === "grant") {
            readers.get(source).cursor.setWindow(...args)
            record(source + ".grant", args)
            return
        }
        if (op === "close") {
            const reader = readers.get(source)
            reader.closed = true
            watch(id, reader.cursor.return(), v => v.done)
            return
        }
        if (op === "drop") {
            drop(source)
            return
        }
        const a = holder(source)
        if (op === "open") { open(id, a, args[0]); return }
        if (op === "capture") {
            keep(id, r.capturePath(a, args[0] ?? [], ctx, r.CHAIN_MODE[args[1] ?? mode]))
            return
        }
        if (op === "receive") {
            const moved = route === "move" ? chain(undefined, ctx) : null
            if (route === "move") watch("move." + id, r.assignPath(moved, [], r.lookupPath(a, [], ctx), ctx))
            keep(id, route === "move" ? moved :
                route === "select" ? r.capturePath(a, [], ctx, policy) : r.capturePath(a, [], ctx))
            return
        }
        const values = args.map(arg => decode(arg, ctx))
        const path = () => Array.isArray(values[0]) ? values[0] : [values[0]]
        // The incumbent has only a first-dynamic-segment fact. It cannot
        // distinguish a computed final key after an earlier dynamic prefix.
        const pathFacts = () => {
            const keys = Array.isArray(args[0]) ? args[0] : [args[0]]
            const i = program.dynamic?.[id] ?? keys.findIndex(k => k?.control || k?.from || k?.error)
            return [keys.length, i === -1 ? keys.length : i]
        }
        let result
        switch (op) {
        case "read": result = r.lookupPath(a, values, ctx); break
        case "move": result = r.lookupPath(a, values, ctx); break
        case "lengthKey": {
            const length = r.lookupPath(a, ["length"], ctx)
            const i = length instanceof Promise ? length.then(n => n - 1) : length - 1
            result = r.lookupPath(a, [i], ctx)
            break
        }
        case "set": result = r.assignPath(a, path(), values[1], ctx, ...pathFacts()); break
        case "delete": result = r.deletePath(a, path(), ctx, ...pathFacts()); break
        case "flag": result = r.poisonPath(a, path(), values[1], ctx); break
        case "missing": result = r.appendMissingOutput(a, values[0], ctx); break
        case "repair": result = r.repairPath(a, values, ctx); break
        case "scoped": {
            const [depth, target, method, ...operands] = values
            result = r.run(a, target, method, operands, ctx, { mutationScopeDepth: depth })
            break
        }
        case "repairCall": {
            const [target, method, ...operands] = values
            result = r.run(a, target, method, operands, ctx, { mutationScopeDepth: target.length, repair: true })
            break
        }

        case "poisoned": result = r.isPoisoned(a, values, ctx); break
        case "has": result = r.hasError(a, values, ctx); break
        case "errors": result = r.getErrors(a, values, ctx); break
        case "export": result = r.export(a, values, ctx); break
        case "same": {
            const bag = chain([r.lookupPath(a, [], ctx)], ctx)
            result = r.run(bag, [], "includes", values, ctx, {})
            clear(bag)
            break
        }
        case "entry": {
            const [limit, first, signal] = values
            result = r.enter(a, [], ctx, { maximumCount: limit, mayPoisonScope: false }, async inside => {
                watch(id + ".push", r.run(inside, [], "push", [first], ctx, { mutationScopeDepth: 0 }))
                if (await signal) watch(id + ".reserved", r.run(inside, [], "push", ["second"], ctx, { mutationScopeDepth: 0 }))
            })
            break
        }
        default: {
            const write = op.endsWith("!")
            const method = write ? op.slice(0, -1) : op
            result = r.run(a, [], method, values, ctx, write ? { mutationScopeDepth: 0 } : {})
            if (program.discard?.includes(id)) return
            if (last.has(id)) keep(id, chain(result, ctx))
            break
        }
        }
        if (last.has(id) && (op === "move" || op === "read" || op === "lengthKey")) keep(id, chain(result, ctx))
        watch(id, result, v => encode(v, op === "export"))
    }

    issue(program.commands)
    checkpoint("issue")
    await drain()
    checkpoint("drained")
    if (program.parked) {
        issue(program.parked)
        checkpoint("parked.issue")
        await drain()
        checkpoint("parked.drained")
    }
    for (const name of program.schedule) {
        if (program.before?.[name]) {
            issue(program.before[name])
            await drain()
            checkpoint(name + ".before")
        }
        const { delivery, value } = program.controls[name]
        assert(["held", "reject"].includes(delivery), "Unexpected settlement " + name)
        const feedback = program.feedback?.[name]
        if (feedback) {
            const [answer, expected] = feedback
            // A blocked incumbent still needs its rescue run to expose the
            // final result. Never report that rescue as source progress.
            const observed = at(trace, trace.at(-1)[0])[answer]
            record(name + ".release", isDeepStrictEqual(observed, expected) ? "answer" : "manual rescue")
        }
        const signal = signals.get(name)
        signals.delete(name)
        signal[delivery === "reject" ? "reject" : "resolve"](decode(value, context(name)))
        await drain()
        finish(name)
        checkpoint(name)
        if (program.after?.[name]) {
            issue(program.after[name])
            checkpoint(name + ".issue")
            await drain()
            checkpoint(name + ".drained")
        }
    }
    if (execution.fatalError) throw execution.fatalError
    const final = at(trace, trace.at(-1)[0])
    for (const [name, reader] of readers) {
        // Old Complete and Stream return no step.index. Retain that observation
        // above and use their separately requested metadata for the logical copy.
        const position = key => Number.isInteger(final[key + ".index"]) ?
            final[key + ".index"] : final[key + ".index0"]
        const ranks = reader.bindings.map(position)
        if (ranks.every(Number.isInteger)) {
            assert.equal(new Set(ranks).size, ranks.length, name + " repeated an index")
            const ordered = reader.bindings.slice().sort((a, b) => position(a) - position(b))
            record(name + ".byRank", ordered.map(key => [position(key), key]))
            record(name + ".logical", ordered.map(key => final[key + ".value"]))
        }
    }
    if (Object.keys(changes).length) checkpoint("order")
    return trace
}
