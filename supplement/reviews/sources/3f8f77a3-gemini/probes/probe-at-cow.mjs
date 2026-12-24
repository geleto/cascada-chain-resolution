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

async function testAtCOW(name, setup) {
    for (const modeName of ["Unordered", "Sequential", "Complete"]) {
        const mode = CHAIN_MODE[modeName]
        const exec = new Execution()
        const { root, target, index, settle, expected } = setup(exec, mode)
        const r = new Chain(run(target, [], "at", [index], on(exec, "at")), on(exec, "r"), mode)
        assignPath(target, [], null, on(exec, "clear-target"))
        assignPath(root, ["a"], null, on(exec, "clear-a"))
        assignPath(root, ["other", "tag"], "later", on(exec, "mut"))
        await flush()
        settle()
        await flush()
        const expR = await exportValue(r, [], on(exec, "exp-r"))
        const ok = JSON.stringify(expR) === JSON.stringify(expected)
        if (!ok) console.log(`FAIL [${name} ${modeName}] expected=${JSON.stringify(expected)} actual=${JSON.stringify(expR)}`)
        else console.log(`PASS [${name} ${modeName}] r=${JSON.stringify(expR)}`)
    }
}

await testAtCOW("concat([child], p) at(-1)", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "old" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 0], on(exec, "lk")), on(exec, "share"))
    const p1 = Promise.withResolvers(), p2 = Promise.withResolvers()
    // Avoid borrowed prefix by starting from empty or two parts: [].concat(p1, [child], p2)
    const empty = new Chain([], on(exec, "e"), mode)
    const target = new Chain(run(empty, [], "concat", [p1.promise, lookupPath(root, ["a"], on(exec, "lka")), p2.promise], on(exec, "concat")), on(exec, "b"), mode)
    assignPath(empty, [], null, on(exec, "ce"))
    return { root, target, index: -1, settle: () => { p1.resolve([]); p2.resolve([]) }, expected: { tag: "old" } }
})

await testAtCOW("fill(X, 0, pEnd) at(-1)", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "old" }, { tag: "two" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 1], on(exec, "lk")), on(exec, "share"))
    const pEnd = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "fill", ["X", 0, pEnd.promise], on(exec, "fill")), on(exec, "b"), mode)
    return { root, target, index: -1, settle: () => pEnd.resolve(1), expected: { tag: "two" } }
})

await testAtCOW("copyWithin(0, pStart, 2) at(-1)", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 1], on(exec, "lk")), on(exec, "share"))
    const pStart = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "copyWithin", [0, pStart.promise, 2], on(exec, "cw")), on(exec, "b"), mode)
    return { root, target, index: -1, settle: () => pStart.resolve(1), expected: { tag: "one" } }
})

await testAtCOW("slice(0, pEnd) at(-1)", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 0], on(exec, "lk")), on(exec, "share"))
    const pEnd = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "slice", [0, pEnd.promise], on(exec, "sl")), on(exec, "b"), mode)
    return { root, target, index: -1, settle: () => pEnd.resolve(1), expected: { tag: "zero" } }
})

await testAtCOW("flat(pDepth) at(-1)", (exec, mode) => {
    const root = new Chain({ a: [[{ tag: "zero" }]], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 0, 0], on(exec, "lk")), on(exec, "share"))
    const pDepth = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "flat", [pDepth.promise], on(exec, "fl")), on(exec, "b"), mode)
    return { root, target, index: -1, settle: () => pDepth.resolve(1), expected: { tag: "zero" } }
})

await testAtCOW("splice(1, pCount) at(-1)", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 0], on(exec, "lk")), on(exec, "share"))
    const pCount = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "splice", [1, pCount.promise], on(exec, "sp")), on(exec, "b"), mode)
    return { root, target, index: -1, settle: () => pCount.resolve(1), expected: { tag: "zero" } }
})

await testAtCOW("splice(pStart, 0, child) at(-1)", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "zero" }, { tag: "one" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 1], on(exec, "lk")), on(exec, "share"))
    const pStart = Promise.withResolvers()
    const target = new Chain(run(root, ["a"], "splice", [pStart.promise, 0, "X"], on(exec, "sp")), on(exec, "b"), mode)
    return { root, target, index: -1, settle: () => pStart.resolve(0), expected: { tag: "one" } }
})

await testAtCOW("openAppend(0..1) on [child] + concat([]) at(-1)", (exec, mode) => {
    const root = new Chain({ a: [{ tag: "old" }], other: null }, on(exec, "init"), mode)
    assignPath(root, ["other"], lookupPath(root, ["a", 0], on(exec, "lk")), on(exec, "share"))
    const hold = Promise.withResolvers()
    enter(root, ["a"], on(exec, "ent"), { mayPoisonScope: false, maximumCount: 1 }, () => hold.promise)
    const target = capturePath(root, ["a"], on(exec, "cap"), mode)
    return { root, target, index: -1, settle: () => hold.resolve(undefined), expected: { tag: "old" } }
})

await testAtCOW("openAppend(0..1) starting empty pushing child then staying open at(-1)", (exec, mode) => {
    const root = new Chain({ a: [], other: { tag: "old" } }, on(exec, "init"), mode)
    const hold = Promise.withResolvers()
    enter(root, ["a"], on(exec, "ent"), { mayPoisonScope: false, maximumCount: 2 }, entered => {
        run(entered, [], "push", [lookupPath(root, ["other"], on(exec, "lk"))], on(exec, "push"), { mutationScopeDepth: 0 })
        return hold.promise
    })
    const target = capturePath(root, ["a"], on(exec, "cap"), mode)
    return { root, target, index: -1, settle: () => hold.resolve(undefined), expected: { tag: "old" } }
})
