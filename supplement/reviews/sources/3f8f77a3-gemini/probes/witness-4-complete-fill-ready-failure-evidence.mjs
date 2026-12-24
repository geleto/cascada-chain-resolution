// Replay against any checkout:
//   node witness-4-complete-fill-ready-failure-evidence.mjs <checkout-path>
//
// Finding 4 (MEDIUM): Complete-mode fill/copyWithin on an open-length Array
// with an already-ready failed bound (`selection.done === true`,
// `selection.failure !== undefined`, `selection.requiredFailure === false`)
// skips `observeUnchanged` (src/array-interval.js:972 checks `!selection.done`),
// causing `hasError` to hang while `open` is held even though index 0 (`E`)
// guarantees `true` on length 1 and `E_end` guarantees `true` on length >= 2.
import path from "node:path"
import { pathToFileURL } from "node:url"

const repo = process.argv[2] || process.cwd()
const k = await import(pathToFileURL(path.join(repo, "src/index.js")).href)
const on = (e, l) => ({ execution: e, errorContext: { label: l } })
const flush = async (n = 10) => { for (let i = 0; i < n; i++) await Promise.resolve() }
const probe = async p => {
    let done = false, val
    if (!(p && typeof p.then === "function")) return { done: true, value: p }
    p.then(v => { done = true; val = v })
    await flush()
    return done ? { done: true, value: val } : { done: false }
}

async function runCase(initPoison, endKind) {
    const exec = new k.Execution()
    const E0 = k.createPoisonError("e0", on(exec, "e0"), k.ERROR_KIND.InvocationFailed)
    const E_end = k.createPoisonError("eEnd", on(exec, "eEnd"), k.ERROR_KIND.InvalidValue)
    const open = Promise.withResolvers(), pEnd = Promise.withResolvers()
    const s = new k.Chain([initPoison ? E0 : "A"], on(exec, "s"), k.CHAIN_MODE.Unordered)
    const oc = new k.Chain(k.run(s, [], "concat", [open.promise], on(exec, "cat"), {}), on(exec, "oc"), k.CHAIN_MODE.Unordered)
    const comp = k.capturePath(oc, [], on(exec, "cap"), k.CHAIN_MODE.Complete)
    const f = new k.Chain(k.run(comp, [], "fill", ["X", 1, endKind === "ready" ? E_end : pEnd.promise], on(exec, "fill"), {}), on(exec, "fc"), k.CHAIN_MODE.Complete)
    return await probe(k.hasError(f, [], on(exec, "he")))
}

const bug = await runCase(true, "ready")     // [E]+open fill("X", 1, E_end) -> should settle true!
const opp1 = await runCase(true, "pending")  // [E]+open fill("X", 1, pEnd) -> settles true immediately!
const opp2 = await runCase(false, "ready")   // [A]+open fill("X", 1, E_end) -> must wait!

const ok = bug.done && bug.value === true
console.log(`[4 Bug  [E]+open fill(1,E_end)] ${ok ? "PASS" : "FAIL"} | expected {done:true,value:true} | actual=${JSON.stringify(bug)}`)
console.log(`[4 Opp1 [E]+open fill(1,pEnd) ] ${opp1.done && opp1.value === true ? "PASS" : "FAIL"} | actual=${JSON.stringify(opp1)}`)
console.log(`[4 Opp2 [A]+open fill(1,E_end)] ${!opp2.done ? "PASS" : "FAIL"} | actual=${JSON.stringify(opp2)}`)
process.exitCode = ok ? 0 : 1
