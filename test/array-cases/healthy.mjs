// Run with --expose-gc. Timed, allocation-sampled and instrumented runs are disjoint.
import assert from "node:assert/strict"
import { Session } from "node:inspector/promises"
import { cpus } from "node:os"
import { setImmediate as drain } from "node:timers/promises"
import * as r from "../../src/index.js"
import { modes } from "./program.mjs"

export const fixtures = {
    point: "Read the first slot. No write.",
    slice: "Copy [0,2). Read the first slot and length. No receiver write.",
    overwrite: "Assign 9 at zero. Read the replacement and unchanged length.",
    append: "Add 9, read the returned count and the new last slot.",
    dense: "Reverse-copy the whole dense source. Read the first slot and length."
}

async function run(name, n, form, mode, counters, publication) {
    const ctx = { execution: new r.Execution(), errorContext: name }
    const wrap = v => new r.Chain(v, ctx, r.CHAIN_MODE[mode])
    const control = form !== "ready" && Promise.withResolvers()
    const input = counters && control ? { then(ok, fail) {
        counters.subscriptions++
        return control.promise.then(ok, fail)
    } } : control?.promise
    const data = Array.from({ length: n }, (_, i) => i)
    if (form === "payload") data[0] = input
    const source = counters ? new Proxy(data, { getOwnPropertyDescriptor(o, k) {
        if (typeof k === "string" && /^\d+$/.test(k)) counters.inspections++
        return Reflect.getOwnPropertyDescriptor(o, k)
    } }) : data
    let a = wrap(source)
    if (form === "producer") a = wrap(r.run(a, [], "slice", [0, input], ctx, {}))
    const before = publication && r.capturePath(a, [], ctx, r.CHAIN_MODE[mode])
    let ack, out = a, i = 0, value = 0, length = n
    switch (name) {
    case "point": break
    case "slice": out = wrap(r.run(a, [], "slice", [0, 2], ctx, {})); length = 2; break
    case "overwrite": ack = r.assignPath(a, [0], 9, ctx); value = 9; break
    case "append":
        ack = r.run(a, [], "push", [9], ctx, { mutationScopeDepth: 0 })
        length++; i = n; value = 9
        break
    case "dense": out = wrap(r.run(a, [], "toReversed", [], ctx, {})); value = n - 1; break
    default: throw new Error(name)
    }
    const seen = r.lookupPath(out, [i], ctx)
    const size = name === "point" ? undefined : r.lookupPath(out, ["length"], ctx)
    if (counters) {
        counters.pending = ["ack", "value", "length"].filter((_, k) => [ack, seen, size][k] instanceof Promise)
    }
    if (publication) {
        const previous = wrap([r.lookupPath(before, [], ctx)])
        const same = r.run(previous, [], "includes", [r.lookupPath(a, [], ctx)], ctx, {})
        const rear = r.run(a, [], "at", [-1], ctx, {})
        publication.pending = { point: seen instanceof Promise, rear: rear instanceof Promise,
            identity: same instanceof Promise }
        if (control) control.resolve(form === "producer" ? n : 0)
        publication.same = await same
        publication.rear = await rear
        const base = Array.from({ length: n }, (_, i) => i)
        const old = await r.export(before, [], ctx), current = await r.export(a, [], ctx)
        assert.deepEqual(old, base)
        if (name === "overwrite") base[0] = 9
        if (name === "append") base.push(9)
        assert.deepEqual(current, base)
        assert.equal(publication.same, !["overwrite", "append"].includes(name))
        assert.equal(publication.rear, current.at(-1))
        publication.before = [old[0], old.length]
        publication.after = [current[0], current.length]
    } else if (control) control.resolve(form === "producer" ? n : 0)
    if (ack instanceof Promise) ack = await ack
    if (name === "append") assert.equal(ack, length)
    assert.equal(seen instanceof Promise ? await seen : seen, value)
    if (name !== "point") assert.equal(size instanceof Promise ? await size : size, length)
    assert.equal(ctx.execution.fatalError, null)
}

const median = xs => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)]
async function measure(session, name, n, form, mode, count, repeats) {
    const counters = { subscriptions: 0, inspections: 0 }
    await run(name, n, form, mode, counters)
    // An additional retained version can change the copy path. Keep this
    // comparison out of both the measured run and the descriptor counters.
    const publication = {}
    await run(name, n, form, mode, undefined, publication)
    const batch = async () => {
        for (let i = 0; i < count; i++) await run(name, n, form, mode)
    }
    const micros = [], bytes = []
    for (let j = 0; j < 3; j++) await batch()
    for (let j = 0; j < repeats; j++) {
        await drain()
        const start = performance.now()
        await batch()
        micros.push(Math.round((performance.now() - start) * 10000 / count) / 10)
    }
    // V8 includes collected objects. These are statistical estimates for the whole
    // batch (including the API boundary and harness), never counts of retained bytes.
    for (let j = 0; j < 3; j++) {
        await drain()
        await session.post("HeapProfiler.startSampling", { samplingInterval: 8192,
            includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
        await batch()
        const { profile } = await session.post("HeapProfiler.stopSampling")
        bytes.push(Math.round(profile.samples.reduce((sum, s) => sum + s.size, 0) / count))
    }
    return { name, form, mode, n, counters, publication, micros, us: median(micros), bytes, allocated: median(bytes) }
}

export async function healthy(count = 64, repeats = 5) {
    const session = new Session()
    session.connect()
    const rows = [], sizes = [4, 8, 16]
    try {
        for (const mode of modes) for (const name of Object.keys(fixtures)) {
            for (const form of ["ready", "payload", "producer"]) {
                global.gc?.()
                const group = []
                for (const n of sizes) group.push(await measure(session, name, n, form, mode, count, repeats))
                const [first, , last] = group
                const factor = key => first[key] ? Math.round(100 * last[key] / first[key]) / 100 : null
                rows.push({ name, form, mode, prescribedWrites: name === "append" ? ["index", "length"] :
                    name === "overwrite" ? ["index"] : [],
                    samples: group.map(({ name, form, mode, ...sample }) => sample), timeRatio: factor("us"), byteRatio: factor("allocated") })
            }
        }
    } finally { session.disconnect() }
    return { node: process.version, cpu: cpus()[0].model.trim(), platform: process.platform, arch: process.arch,
        forcedGC: !!global.gc, warmupBatches: 3, count, repeats, sizes, samplingInterval: 8192, fixtures, rows }
}
