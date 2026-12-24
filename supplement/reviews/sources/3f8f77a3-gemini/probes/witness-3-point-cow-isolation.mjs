// Replay against any checkout:
//   node witness-3-point-cow-isolation.mjs <checkout-path>
//
// Finding 3 (HIGH): Missing operand retention on partial sequences in:
//   - `at(-k)` fallback (src/array-methods.js:157-159)
//   - `pop!` / `shift!` (src/array-layout-methods.js:138-144)
// Mutating an alias after dropping the Array holder silently corrupts the
// captured output across Unordered, Sequential, and Complete (via handoff).
import path from "node:path"
import { pathToFileURL } from "node:url"

const repo = process.argv[2] || process.cwd()
const k = await import(pathToFileURL(path.join(repo, "src/index.js")).href)
const on = (e, l) => ({ execution: e, errorContext: { label: l } })

let bugs = 0

async function runCase(label, mode, op, producer) {
    const exec = new k.Execution()
    const p = Promise.withResolvers()
    const holder = new k.Chain({ a: { tag: "a" }, b: { tag: "b" } }, on(exec, "h"), mode)
    const arr = new k.Chain([k.lookupPath(holder, ["a"], on(exec, "la")), k.lookupPath(holder, ["b"], on(exec, "lb"))], on(exec, "arr"), mode)
    let target, stream
    if (producer === "fill") target = new k.Chain(k.run(arr, [], "fill", ["X", 0, p.promise], on(exec, "p"), {}), on(exec, "t"), mode)
    else if (producer === "copyWithin") target = new k.Chain(k.run(arr, [], "copyWithin", [p.promise, 0, 1], on(exec, "p"), {}), on(exec, "t"), mode)
    else if (producer === "slice") target = new k.Chain(k.run(arr, [], "slice", [0, p.promise], on(exec, "p"), {}), on(exec, "t"), mode)
    else if (producer === "handoff-complete") {
        stream = new k.Chain(k.run(arr, [], "fill", ["X", 0, p.promise], on(exec, "p"), {}), on(exec, "s"), k.CHAIN_MODE.Unordered)
        target = k.capturePath(stream, [], on(exec, "cap"), k.CHAIN_MODE.Complete)
    }

    let outRaw
    if (op === "at(-1)") outRaw = k.run(target, [], "at", [-1], on(exec, "op"), {})
    else if (op === "at(0)") outRaw = k.run(target, [], "at", [0], on(exec, "op"), {})
    else if (op === "pop!") outRaw = k.run(target, [], "pop", [], on(exec, "op"), { mutationScopeDepth: 0 })
    else if (op === "shift!") outRaw = k.run(target, [], "shift", [], on(exec, "op"), { mutationScopeDepth: 0 })
    const out = new k.Chain(outRaw, on(exec, "out"), mode)

    k.assignPath(arr, [], null, on(exec, "d1"))
    if (stream) k.assignPath(stream, [], null, on(exec, "dS"))
    k.assignPath(target, [], null, on(exec, "d2"))
    k.assignPath(holder, ["a", "tag"], "MUTATED", on(exec, "wa"))
    k.assignPath(holder, ["b", "tag"], "MUTATED", on(exec, "wb"))

    p.resolve(producer === "slice" ? 2 : 0)
    const val = await k.export(out, [], on(exec, "exp"))
    const expected = (op === "at(0)" || op === "shift!") ? "a" : "b"
    const ok = val?.tag === expected
    console.log(`[${label}] ${ok ? "PASS" : "FAIL"} | expected tag="${expected}" | actual=${JSON.stringify(val)}`)
    if (!ok) bugs++
}

await runCase("3A Unordered fill + at(-1)", k.CHAIN_MODE.Unordered, "at(-1)", "fill")
await runCase("3B Sequential fill + pop!", k.CHAIN_MODE.Sequential, "pop!", "fill")
await runCase("3C Unordered copyWithin + pop!", k.CHAIN_MODE.Unordered, "pop!", "copyWithin")
await runCase("3D Unordered slice + shift!", k.CHAIN_MODE.Unordered, "shift!", "slice")
await runCase("3E Complete handoff fill + at(-1)", k.CHAIN_MODE.Unordered, "at(-1)", "handoff-complete")
await runCase("3F Opposite: Unordered fill + at(0)", k.CHAIN_MODE.Unordered, "at(0)", "fill")

process.exitCode = bugs ? 1 : 0
