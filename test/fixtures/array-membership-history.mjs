import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"

let counts
globalThis.membershipWork = key => {
    if (!counts) return
    counts[key]++
    assert(counts[key] < 100000, "unbounded membership " + key)
}
const count = (anchor, key) => [anchor, anchor + '\n        globalThis.membershipWork("' + key + '")']
const loaded = instrumentRuntime([
    ["array-region.js", [
        count("const [part, first, end] = todo.pop()", "scan"),
        count("const resume = () => {", "resume"),
        count("const key = !first && end >= part.maximum ? WHOLE_MEMBERSHIP : first + \"/\" + end", "requests"),
        count("this.facts.add(fact)", "facts"),
    ]],
    ["array-sequence.js", [count("function projectEdge(source, count, back, take, ctx, fold = false) {", "crops")]],
], !process.argv.includes("--without-counters"))
const r = await import("../../src/index.js")
loaded("Array membership history counters")
const mutation = { mutationScopeDepth: 0 }
const fresh = () => ({ scan: 0, resume: 0, requests: 0, facts: 0, crops: 0 })

async function history(n, mode, query, every, reverse, mirror, count) {
    const ctx = { execution: new r.Execution(), errorContext: "membership history" }
    const a = new r.Chain(["A", "B"], ctx, mode), native = ["A", "B"], controls = [], readers = []
    counts = fresh()
    for (let i = 0; i < n; i++) {
        const start = Promise.withResolvers(), at = i % 2
        controls.push(() => start.resolve(at))
        r.run(a, [], "splice", [start.promise, count, "X" + i], ctx, mutation)
        native.splice(at, count, "X" + i)
        if (mirror) { r.run(a, [], "reverse", [], ctx, mutation); native.reverse() }
        if (every || i === n - 1) readers.push(r[query](a, [], ctx))
    }
    const issued = counts
    counts = fresh()
    for (const settle of reverse ? controls.reverse() : controls) settle()
    const answers = await Promise.all(readers)
    assert(answers.every(answer => answer === (query === "hasError" ? false : null)))
    const settled = counts
    counts = undefined
    assert.deepEqual(await r.export(a, [], ctx), native)
    assert.equal(ctx.execution.fatalError, null)
    return { issued, settled }
}

let cases = 0
for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
for (const query of ["hasError", "getErrors"]) for (const every of [false, true])
for (const reverse of [false, true]) for (const mirror of [false, true]) {
    const small = await history(48, mode, query, every, reverse, mirror, 1)
    const large = await history(96, mode, query, every, reverse, mirror, 1)
    for (const phase of Object.keys(small)) for (const key of Object.keys(small[phase]))
        assert(large[phase][key] <= 2.8 * small[phase][key] + 24,
            `${mode}/${query}/${every}/${reverse}/${mirror}: ${phase}/${key} ${small[phase][key]} -> ${large[phase][key]}`)
    cases++
}
for (const query of ["hasError", "getErrors"]) {
    const small = await history(48, r.CHAIN_MODE.Unordered, query, true, false, false, 0)
    const large = await history(96, r.CHAIN_MODE.Unordered, query, true, false, false, 0)
    for (const phase of Object.keys(small)) for (const key of Object.keys(small[phase]))
        assert(large[phase][key] <= 2.8 * small[phase][key] + 24, `insertion ${query}: ${phase}/${key}`)
    cases++
}
console.log(`Bounded membership histories verified: ${cases} paired cases`)
