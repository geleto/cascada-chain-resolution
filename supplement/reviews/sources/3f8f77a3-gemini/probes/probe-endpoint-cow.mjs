import { pathToFileURL } from "node:url"
import path from "node:path"

const repo = process.argv[2] || process.cwd()
const kernel = await import(pathToFileURL(path.join(repo, "src/index.js")).href)
const {
    Chain, CHAIN_MODE, Execution, assignPath, capturePath, createPoisonError,
    ERROR_KIND, export: exportValue, getErrors, hasError,
    isPoisonError, isPoisoned, iterate, lookupPath, poisonPath,
    repairPath, run: runRaw, enter,
} = kernel

const run = (chain, p, m, args, c, facts = {}) => runRaw(chain, p, m, args, c, facts)
const on = (execution, label = "op") => ({ execution, errorContext: { label } })
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve() }

async function testEndpointCOW(name, method, setup) {
    for (const modeName of ["Unordered", "Sequential", "Complete"]) {
        const mode = CHAIN_MODE[modeName]
        const exec = new Execution()
        const { root, target, settle, expected } = setup(exec, mode)
        const r = new Chain(run(target, [], method, [], on(exec, method), { mutationScopeDepth: 0 }), on(exec, "r"), mode)
        assignPath(target, [], null, on(exec, "clear-target"))
        assignPath(root, ["a"], null, on(exec, "clear-a"))
        assignPath(root, ["other", "tag"], "later", on(exec, "mut"))
        await flush()
        settle()
        await flush()
        const expR = await exportValue(r, [], on(exec, "exp-r"))
        const ok = JSON.stringify(expR) === JSON.stringify(expected)
        if (!ok) console.log(`FAIL [${name} ${method}! ${modeName}] expected=${JSON.stringify(expected)} actual=${JSON.stringify(expR)}`)
        else console.log(`PASS [${name} ${method}! ${modeName}] r=${JSON.stringify(expR)}`)
    }
}

await testEndpointCOW("fill(X, 0, pEnd)", "pop", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 1], on(exec, "lk")), on(exec, "share"))
    const pEnd = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "fill", ["X", 0, pEnd.promise], on(exec, "fill")), on(exec, "b"), mode)
    return { root, target, settle: () => pEnd.resolve(1), expected: { tag: "one" } }
})

await testEndpointCOW("fill(X, pStart, 2)", "shift", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 0], on(exec, "lk")), on(exec, "share"))
    const pStart = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "fill", ["X", pStart.promise, 2], on(exec, "fill")), on(exec, "b"), mode)
    return { root, target, settle: () => pStart.resolve(1), expected: { tag: "zero" } }
})

await testEndpointCOW("slice(0, pEnd)", "pop", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 0], on(exec, "lk")), on(exec, "share"))
    const pEnd = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "slice", [0, pEnd.promise], on(exec, "sl")), on(exec, "b"), mode)
    return { root, target, settle: () => pEnd.resolve(1), expected: { tag: "zero" } }
})

await testEndpointCOW("slice(pStart, 2)", "shift", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 1], on(exec, "lk")), on(exec, "share"))
    const pStart = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "slice", [pStart.promise, 2], on(exec, "sl")), on(exec, "b"), mode)
    return { root, target, settle: () => pStart.resolve(1), expected: { tag: "one" } }
})

await testEndpointCOW("splice(1, pCount)", "pop", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 0], on(exec, "lk")), on(exec, "share"))
    const pCount = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "splice", [1, pCount.promise], on(exec, "sp")), on(exec, "b"), mode)
    return { root, target, settle: () => pCount.resolve(1), expected: { tag: "zero" } }
})

await testEndpointCOW("splice(0, pCount)", "shift", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 1], on(exec, "lk")), on(exec, "share"))
    const pCount = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "splice", [0, pCount.promise], on(exec, "sp")), on(exec, "b"), mode)
    return { root, target, settle: () => pCount.resolve(1), expected: { tag: "one" } }
})

// Also check WITHOUT even clearing target! Because pop!/shift! itself overwrites target with the shortened Array!
console.log("\n--- Without clearing target (target still live, just mutated in place by pop!/shift!) ---")
for (const modeName of ["Unordered", "Sequential"]) {
    const mode = CHAIN_MODE[modeName]
    const exec = new Execution()
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 1], on(exec, "lk")), on(exec, "share"))
    const pEnd = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "fill", ["X", 0, pEnd.promise], on(exec, "fill")), on(exec, "b"), mode)
    assignPath(root, ["a"], null, on(exec, "clear-a"))
    const r = new Chain(run(target, [], "pop", [], on(exec, "pop"), { mutationScopeDepth: 0 }), on(exec, "r"), mode)
    // Notice target is NOT cleared! target now holds dropSequence(fill, 1, true), which dropped index 1!
    assignPath(root, ["other", "tag"], "later", on(exec, "mut"))
    await flush()
    pEnd.resolve(1)
    await flush()
    const expR = await exportValue(r, [], on(exec, "exp-r"))
    const expT = await exportValue(target, [], on(exec, "exp-t"))
    console.log(`[live target fill+pop! ${modeName}] r=${JSON.stringify(expR)} target=${JSON.stringify(expT)}`)
}
