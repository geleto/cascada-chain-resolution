// node --expose-gc --max-old-space-size=128 test/array-worlds/work/repeat.mjs <incumbent>
import assert from "node:assert/strict"
import { resolve, sep } from "node:path"
import { pathToFileURL } from "node:url"
import { getHeapStatistics } from "node:v8"
import { instrumentRuntime } from "../../runtime-transform.js"
import { repeatedCase } from "../../reference/array-worlds/work-inputs.mjs"

let count
const counters = () => ({ links: 0, backing: 0, transfers: 0, branches: 0 })
globalThis.repeatedWork = key => {
    assert(++count[key] < 2048, "expanded the repetition at " + key)
}
const root = pathToFileURL(resolve(process.argv[2], "src") + sep)
const hook = (anchor, key) => [anchor, '$& globalThis.repeatedWork("' + key + '");']
const receipt = instrumentRuntime([
    ["parent-placements.js", [hook("function linkParent(value, source, key, operationContext) {", "links")]],
    ["array-view.js", [hook("static recordBackingPlacement(owner, key, previous, value, operationContext, countChange = 0) {", "backing")]],
    ["property-versions.js", [hook(/function transferPlacement\([^)]*\) \{/g, "transfers")]],
    ["array-layout.js", [hook("function branch(left, right) {", "branches")]],
], true, root)
count = counters()
const r = await import(new URL("index.js", root))
receipt("materialized backing, graph links and layout")
const mutate = { mutationScopeDepth: 0 }
const context = () => ({ execution: new r.Execution(), errorContext: "repeated managed child" })

async function exercise(n, pending, mode) {
    const { i, child, outer } = repeatedCase(n)
    const delivery = Promise.withResolvers()
    count = counters()
    const ctx = context(), a = new r.Chain(new Array(n), ctx, mode)
    const create = count
    count = counters()
    const issued = r.run(a, [], "fill", [pending ? delivery.promise : child], ctx, mutate)
    const old = r.capturePath(a, [], ctx)
    const read = (owner, key) => r.lookupPath(owner, [key], ctx)
    assert.equal(read(old, "length"), n)
    const middle = read(old, i)
    assert.equal(r.isPending(middle, ctx), pending)
    const fill = count
    count = counters()
    if (pending) {
        // Settlement after replacement must populate only surviving slots.
        r.assignPath(a, [i], { n: 2 }, ctx)
        delivery.resolve(child)
    } else r.assignPath(a, [i, "n"], 2, ctx)
    assert(!r.isPoisonError(await issued))
    const initial = await middle
    assert.equal(initial.n, 1)
    assert.equal(initial.self, initial)
    assert.equal((await read(a, i)).n, 2)
    assert.equal(await read(old, i), initial)
    for (const k of outer) {
        assert.equal(await read(old, k), initial)
        assert.equal(await read(a, k), initial)
    }
    assert.equal(child.n, 1)
    assert.equal(read(a, "length"), n)
    const point = count
    // Release both. The backing registration and any late version are
    // charged separately from the point update and the held snapshot.
    count = counters()
    await r.assignPath(a, [], undefined, ctx)
    await r.assignPath(old, [], undefined, ctx)
    return { n, pending, mode, create, fill, point, release: count }
}

for (const mode of Object.values(r.CHAIN_MODE)) for (const pending of [false, true]) {
    const sample = []
    for (const n of [1_000_000, 1_000_000_000]) {
        global.gc()
        sample.push(await exercise(n, pending, mode))
    }
    for (const phase of ["create", "fill", "point", "release"])
        assert.deepEqual(sample[0][phase], sample[1][phase], phase)
    assert(sample[0].point.links > 0)
    console.log(JSON.stringify({ sizes: sample.map(s => s.n), pending, mode, create: sample[0].create, fill: sample[0].fill,
        point: sample[0].point, release: sample[0].release, heapLimitMiB: getHeapStatistics().heap_size_limit / 2 ** 20 }))
}

// A truly materialized array pays for every placement. Check the probes
// record this and do not enumerate a billion projected logical parents.
const ctx = context(), { child } = repeatedCase(80)
count = counters()
const material = new r.Chain(Array(80).fill(child), ctx)
assert.equal(r.lookupPath(material, [79, "n"], ctx), 1)
assert(count.backing >= 80)
console.log(JSON.stringify({ materialized: 80, ...count }))
