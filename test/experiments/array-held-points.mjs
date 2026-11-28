import assert from "node:assert/strict"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import * as candidate from "../../src/index.js"

const tick = () => new Promise(setImmediate)
const pending = Symbol("held")
const indexes = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4]
const initial = { values: ["A", "B", "C"], at: 2, delivered: 1, indexes }
const previous = process.argv.find(arg => arg.startsWith("--baseline="))?.slice("--baseline=".length)
const baseline = previous && await import(pathToFileURL(resolve(previous, "src/index.js")))
const mutation = { mutationScopeDepth: 0 }

// Complete each possible predecessor with native Arrays. splice on a sparse
// predecessor preserves its holes, while the copying methods can densify them.
function predecessorFor({ values, at, tail }, delivered) {
    if (tail) return values.concat(delivered)
    const source = values.slice()
    source.splice(at, delivered)
    return source
}

function nativeOutput(source, method, args, outer) {
    let result = source[method](...args)
    if (outer === "reverse" || outer === "grow") result = result.toReversed()
    if (outer === "grow") result[6] = "pad"
    return result
}

async function observations(r, program) {
    const { mode, method, args, readers, first, predecessor, route = "at", outer } = program
    const ctx = { execution: new r.Execution(), errorContext: "held structural point" }
    const tail = Promise.withResolvers(), start = Promise.withResolvers(), end = Promise.withResolvers()
    const { values, at, delivered } = predecessor
    const indexes = predecessor.indexes.filter(i => route === "at" || i >= 0)
    const wrap = value => new r.Chain(value, ctx, mode)
    let source = wrap(values.slice())
    if (predecessor.tail) source = wrap(r.run(source, [], "concat", [tail.promise], ctx, {}))
    else r.run(source, [], "splice", [at, tail.promise], ctx, mutation)
    const controls = [start.promise, end.promise, ...args.slice(2)]
    let output = wrap(r.run(source, [], method, controls, ctx, {}))
    if (outer === "reverse" || outer === "grow") output = wrap(r.run(output, [], "toReversed", [], ctx, {}))
    if (outer === "grow") r.assignPath(output, [6], "pad", ctx)
    const read = () => indexes.map(i => route === "at" ? r.run(output, [], "at", [i], ctx, {}) : r.lookupPath(output, [i], ctx))
    const points = readers === "fresh" ? [] : read(), seen = []
    const possibilities = predecessor.tail ?? Array.from({ length: values.length + 1 }, (_, count) => count)
    async function checkpoint(bounds) {
        const layouts = possibilities.flatMap(input => bounds.map(pair =>
            nativeOutput(predecessorFor(predecessor, input), method, pair, outer)))
        for (const [j, point] of points.entries()) {
            const value = await Promise.race([point, Promise.resolve(pending)]), i = indexes[j % indexes.length]
            if (predecessor.tail && method === "slice" && args[0] === -1 && args[1] === 1 && i >= 0 && i <= 1) {
                // Either bound alone excludes slot one. Slot zero can still
                // contain the tail's item. A failed concat blocks Complete.
                const expected = mode === r.CHAIN_MODE.Complete || i === 0 ? pending : undefined
                assert.equal(value, expected, JSON.stringify({ ...program, i, phase: "first sufficient bound" }))
            }
            if (value !== pending) for (const layout of layouts) assert.equal(value, layout.at(i),
                JSON.stringify({ ...program, i, phase: "held" }))
            seen.push(value)
        }
    }
    const deliveries = [start, end]
    deliveries[first].resolve(args[first])
    await tick()
    if (outer && points.length) await checkpoint([args, ...[-Infinity, -1, 0, 1, Infinity].map(v =>
        args.with(1 - first, v))])
    deliveries[1 - first].resolve(args[1 - first])
    await tick()
    // Observe outstanding readers before a fresh reader can wake them.
    if (points.length) await checkpoint([args])
    if (readers !== "early") {
        points.push(...read())
        await tick()
        await checkpoint([args])
    }
    tail.resolve(delivered)
    const final = nativeOutput(predecessorFor(predecessor, delivered), method, args, outer)
    for (const [j, point] of points.entries()) assert.equal(await point, final.at(indexes[j % indexes.length]),
        JSON.stringify({ ...program, phase: "settled", index: indexes[j % indexes.length] }))
    if (outer) {
        const actual = await r.export(output, [], ctx)
        assert.deepEqual(actual, final) // Includes sparse own presence.
        const shared = final.findIndex(v => v && typeof v === "object")
        if (shared >= 0) for (let i = shared + 1; i < final.length; ++i)
            if (final[i] === final[shared]) assert.equal(actual[i], actual[shared])
    }
    return seen
}

async function compare(program, totals) {
    const result = await observations(candidate, program)
    totals.points += result.length
    totals.ready += result.filter(value => value !== pending).length
    if (!baseline) return
    const prior = await observations(baseline, program)
    for (const [i, value] of prior.entries()) {
        if (value !== pending) assert.equal(result[i], value,
            JSON.stringify({ ...program, observation: i }))
        else if (result[i] !== pending) totals.gained++
    }
}
for (const method of ["toSpliced", "slice"]) {
    const totals = { points: 0, ready: 0, gained: baseline ? 0 : undefined }
    const ends = method === "slice" ? [-5, -2, -1, 0, 1, 2, 3, Infinity] : [0, 1, 2, 3, 5]
    for (const mode of [candidate.CHAIN_MODE.Sequential, candidate.CHAIN_MODE.Unordered])
        for (const start of [-4, -2, -1, 0, 1, 2, 3, 5]) for (const end of ends)
            for (const added of method === "slice" ? [[]] : [[], ["I", "J"]])
                for (const readers of ["early", "fresh"]) for (const first of [0, 1]) {
                    const args = [start, end, ...added]
                    await compare({ mode, method, args, readers, first, predecessor: initial }, totals)
                }
    console.log(JSON.stringify({ method, ...totals }))
}

// A predecessor with several possible deletions can exclude a previously
// issued rear coordinate before either its length or the old data settles.
{
    const seed = 20261128, cases = 1600
    let state = seed
    const random = n => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) % n
    const totals = { points: 0, ready: 0, gained: baseline ? 0 : undefined }
    for (let i = 0; i < cases; i++) {
        const n = 2 + random(8), values = Array.from({ length: n }, (_, i) => "v" + i)
        const at = random(2 * n + 5) - n - 2, start = random(2 * n + 7) - n - 3
        const method = random(29) % 2 ? "slice" : "toSpliced"
        const end = method === "slice" ? random(2 * n + 7) - n - 3 : random(n + 7) - 2
        const insert = method === "toSpliced" ? Array.from({ length: random(4) }, (_, j) => "i" + j) : []
        const mode = random(17) % 2 ? candidate.CHAIN_MODE.Unordered : candidate.CHAIN_MODE.Sequential
        const first = random(13) % 2, early = Boolean(random(11) % 2)
        const predecessor = { values, at, delivered: random(n + 1),
            indexes: Array.from({ length: 2 * (n + 3) }, (_, j) => j - n - 3) }
        await compare({ mode, method, args: [start, end, ...insert], readers: early ? "early" : "fresh", first, predecessor }, totals)
    }
    console.log(JSON.stringify({ seed, cases, ...totals }))
}

// Complete owes a possible whole failure. The streams can use a bound
// before the remaining selector, including through reversal and growth.
{
    const alias = { child: true }, sparse = [alias, , undefined, alias]
    const tails = [[], [, alias], [alias, alias], sparse]
    const indexes = [-5, -3, -2, -1, 0, 1, 2, 3, 4, 6, 7]
    const totals = { points: 0, ready: 0, gained: baseline ? 0 : undefined }
    let programs = 0
    for (const predecessor of [{ values: sparse, at: -2, indexes }, { values: [], tail: tails, indexes }])
    for (const [method, args] of [["slice", [-1, 1]], ["slice", [-3, 3]], ["slice", [0, 4]],
        ["toSpliced", [1, 3]], ["toSpliced", [-2, 0, alias]]])
    for (const mode of Object.values(candidate.CHAIN_MODE)) for (const outer of ["plain", "reverse", "grow"])
    for (const route of ["at", "lookup"]) for (const readers of ["early", "fresh", "both"]) for (const first of [0, 1]) {
        const delivered = predecessor.tail ? tails[programs % tails.length] : programs % 3
        await compare({ mode, method, args, readers, first, route, outer, predecessor: { ...predecessor, delivered } }, totals)
        ++programs
    }
    console.log(JSON.stringify({ wrappedPrograms: programs, ...totals }))
}

// A failed count obstructs the old suffix. A failed start with positive
// deletion obstructs all old slots. A zero count leaves those slots healthy
// in Unordered and the end insertion remains discoverable there.
let failurePoints = 0
for (const mode of [candidate.CHAIN_MODE.Sequential, candidate.CHAIN_MODE.Unordered])
    for (const failure of ["start", "count", "tail"]) for (const at of [-2, 1, 4])
        for (const count of [0, 2]) for (const tailResult of [0, 1, "reject"])
            for (const first of [0, 1]) {
                const ctx = { execution: new candidate.Execution(), errorContext: "held failure" }
                const tail = Promise.withResolvers(), controls = [Promise.withResolvers(), Promise.withResolvers()]
                const cause = candidate.validationError(failure, ctx, candidate.ERROR_KIND.OperationInputFailed)
                const earlier = candidate.validationError("predecessor", ctx, candidate.ERROR_KIND.OperationInputFailed)
                const source = new candidate.Chain(["A", "B", "C"], ctx, mode)
                candidate.run(source, [], "splice", [2, tail.promise], ctx, mutation)
                const output = new candidate.Chain(candidate.run(source, [], "toSpliced",
                    [controls[0].promise, controls[1].promise, "I"], ctx, {}), ctx, mode)
                const points = indexes.map(i => candidate.run(output, [], "at", [i], ctx, {}))
                for (const i of [first, 1 - first]) {
                    if (failure === (i ? "count" : "start")) controls[i].reject(cause)
                    else controls[i].resolve(i ? count : at)
                    await tick()
                }
                const expected = ["C", undefined, earlier].map(last => {
                    const old = last === undefined ? ["A", "B"] : ["A", "B", last]
                    if (failure === "start") {
                        const sequential = mode === candidate.CHAIN_MODE.Sequential
                        return [...old.map(v => count || sequential ? cause : v), sequential ? cause : "I"]
                    }
                    if (failure === "count") {
                        const pos = Math.min(old.length, at < 0 ? Math.max(0, old.length + at) : at)
                        return [...old.slice(0, pos), "I", ...old.slice(pos).fill(cause)]
                    }
                    return old.toSpliced(at, count, "I")
                })
                const seen = await Promise.all(points.map(p => Promise.race([p, Promise.resolve(pending)])))
                for (const [i, value] of seen.entries()) if (value !== pending)
                    for (const possible of expected) assert.equal(value, possible.at(indexes[i]), JSON.stringify({ phase: "held", mode, failure, at, count, tailResult, first, index: indexes[i] }))
                if (tailResult === "reject") tail.reject(earlier)
                else tail.resolve(tailResult)
                const native = expected[tailResult === "reject" ? 2 : tailResult]
                for (const [i, value] of (await Promise.all(points)).entries())
                    assert.equal(value, native.at(indexes[i]), JSON.stringify({ phase: "final", mode, failure, at, count, tailResult, first, index: indexes[i] }))
                failurePoints += points.length
            }
console.log(JSON.stringify({ failurePoints }))
