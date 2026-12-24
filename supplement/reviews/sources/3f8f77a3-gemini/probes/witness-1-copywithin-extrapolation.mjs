// Replay against any checkout:
//   node witness-1-copywithin-extrapolation.mjs <checkout-path>
//
// Finding 1 (CRITICAL): copyWithin extrapolates incomplete `source.head` past
// `node.length` via `restrict()` (src/array-layout.js:88):
//   1A: `facts.observe` (src/array-interval.js:832) uses inverted `firstIndex`
//       predicate `< node.length`, causing false-positive `hasError === true`
//       on a healthy Array.
//   1B: Same inverted predicate causes missed `hasError` progress when
//       `copiedIndexes(from, b)[1] < node.length`.
//   1C: `copySkipEnd` (src/array-interval.js:383,388) passes unclamped `limit`
//       and `last + 1` to `skippedLength()`, causing false `onSkip` on healthy
//       elements and `FatalError: Error collection requires poison` in `iterate`.
import path from "node:path"
import { pathToFileURL } from "node:url"

const repo = process.argv[2] || process.cwd()
const k = await import(pathToFileURL(path.join(repo, "src/index.js")).href)
const on = (e, l) => ({ execution: e, errorContext: { label: l } })
const flush = async (n = 10) => { for (let i = 0; i < n; i++) await Promise.resolve() }
const probe = async p => {
    let done = false, val, failed = false
    if (!(p && typeof p.then === "function")) return { done: true, failed: false, value: p }
    p.then(v => { done = true; val = v }, e => { done = true; failed = true; val = e })
    await flush()
    return done ? { done: true, failed, value: val } : { done: false }
}

let bugs = 0

// --- 1A: False positive hasError === true on healthy Array ---
{
    const exec = new k.Execution()
    const E = k.createPoisonError("E", on(exec, "e"), k.ERROR_KIND.InvocationFailed)
    const open = Promise.withResolvers(), pStart = Promise.withResolvers()
    const a = new k.Chain([E], on(exec, "a"), k.CHAIN_MODE.Unordered)
    const b = new k.Chain(k.run(a, [], "concat", [open.promise], on(exec, "cat"), {}), on(exec, "b"), k.CHAIN_MODE.Unordered)
    const c = new k.Chain(k.run(b, [], "copyWithin", [0, pStart.promise, 2], on(exec, "cw"), {}), on(exec, "c"), k.CHAIN_MODE.Unordered)
    const early = await probe(k.hasError(c, [], on(exec, "he-early")))
    open.resolve(["B"]); pStart.resolve(1)
    await flush(16)
    const fresh = await k.hasError(c, [], on(exec, "he-fresh"))
    const exported = await k.export(c, [], on(exec, "exp"))
    const ok = !early.done && fresh === false && JSON.stringify(exported) === '["B","B"]'
    console.log(`[1A FalsePositive] ${ok ? "PASS" : "FAIL"} | expected early={done:false}, fresh=false, export=["B","B"] | actual early=${JSON.stringify(early)}, fresh=${fresh}, export=${JSON.stringify(exported)}`)
    if (!ok) bugs++
}

// --- 1B: Missed hasError progress + passing opposite (fixed length) ---
{
    // Buggy open-length case: [A, E, F, Z].concat(open).copyWithin(1, 0, pEnd)
    const exec = new k.Execution()
    const E = k.createPoisonError("E", on(exec, "e"), k.ERROR_KIND.InvocationFailed)
    const F = k.createPoisonError("F", on(exec, "f"), k.ERROR_KIND.InvocationFailed)
    const open = Promise.withResolvers(), pEnd = Promise.withResolvers()
    const a = new k.Chain(["A", E, F, "Z"], on(exec, "a"), k.CHAIN_MODE.Unordered)
    const b = new k.Chain(k.run(a, [], "concat", [open.promise], on(exec, "cat"), {}), on(exec, "b"), k.CHAIN_MODE.Unordered)
    const c = new k.Chain(k.run(b, [], "copyWithin", [1, 0, pEnd.promise], on(exec, "cw"), {}), on(exec, "c"), k.CHAIN_MODE.Unordered)
    const earlyOpen = await probe(k.hasError(c, [], on(exec, "he-open")))

    // Passing opposite (fixed length): [A, E, F, Z].copyWithin(1, 0, pEnd)
    const exec2 = new k.Execution()
    const E2 = k.createPoisonError("E", on(exec2, "e"), k.ERROR_KIND.InvocationFailed)
    const F2 = k.createPoisonError("F", on(exec2, "f"), k.ERROR_KIND.InvocationFailed)
    const pEnd2 = Promise.withResolvers()
    const a2 = new k.Chain(["A", E2, F2, "Z"], on(exec2, "a"), k.CHAIN_MODE.Unordered)
    const c2 = new k.Chain(k.run(a2, [], "copyWithin", [1, 0, pEnd2.promise], on(exec2, "cw"), {}), on(exec2, "c"), k.CHAIN_MODE.Unordered)
    const earlyFixed = await probe(k.hasError(c2, [], on(exec2, "he-fixed")))

    const ok = earlyOpen.done && earlyOpen.value === true && earlyFixed.done && earlyFixed.value === true
    console.log(`[1B MissedProgress] ${ok ? "PASS" : "FAIL"} | expected open={done:true,value:true} | actual open=${JSON.stringify(earlyOpen)}, opposite(fixed)=${JSON.stringify(earlyFixed)}`)
    if (!ok) bugs++
}

// --- 1C: copySkipEnd false onSkip + FatalError crash in iterate ---
{
    const fatalSeen = []
    const exec = new k.Execution(err => fatalSeen.push(err))
    const E = k.createPoisonError("M", on(exec, "e"), k.ERROR_KIND.InvocationFailed)
    const open = Promise.withResolvers(), pStart = Promise.withResolvers()
    const base = new k.Chain([], on(exec, "init"), k.CHAIN_MODE.Unordered)
    k.appendMissingOutput(base, E, on(exec, "m1"))
    k.appendMissingOutput(base, E, on(exec, "m2"))
    const openArr = new k.Chain(k.run(base, [], "concat", [open.promise], on(exec, "cat"), {}), on(exec, "o"), k.CHAIN_MODE.Unordered)
    const copied = new k.Chain(k.run(openArr, [], "copyWithin", [0, pStart.promise, 3], on(exec, "cw"), {}), on(exec, "c"), k.CHAIN_MODE.Unordered)
    const skips = []
    const cur = k.iterate(copied, [], on(exec, "iter"), { onSkip: err => { skips.push(err?.message ?? "pending"); err?.catch?.(() => {}) } })
    const stepP = cur.next()
    stepP.catch(() => {})
    await flush(10)
    const earlySkips = skips.length
    open.resolve(["G1", "G2"])
    pStart.resolve(2)
    await flush(16)
    const ok = earlySkips === 0 && !exec.fatalError
    console.log(`[1C copySkipEnd Crash] ${ok ? "PASS" : "FAIL"} | expected earlySkips=0, fatal=null | actual earlySkips=${earlySkips}, fatal=${exec.fatalError?.message ?? null}`)
    if (!ok) bugs++
}

// --- Opposite for 1C: fixed-length [M, M].copyWithin(0, pStart, 2) validly skips [0, 1] ---
{
    const exec = new k.Execution()
    const E = k.createPoisonError("M", on(exec, "e"), k.ERROR_KIND.InvocationFailed)
    const pStart = Promise.withResolvers()
    const base = new k.Chain([], on(exec, "init"), k.CHAIN_MODE.Unordered)
    k.appendMissingOutput(base, E, on(exec, "m1"))
    k.appendMissingOutput(base, E, on(exec, "m2"))
    const copied = new k.Chain(k.run(base, [], "copyWithin", [0, pStart.promise, 2], on(exec, "cw"), {}), on(exec, "c"), k.CHAIN_MODE.Unordered)
    const skips = []
    const cur = k.iterate(copied, [], on(exec, "iter"), { onSkip: err => skips.push(err?.message ?? "pending") })
    const step = await cur.next()
    console.log(`[1C Opposite Fixed] ${step.done && skips.length === 1 ? "PASS" : "FAIL"} | fixed [M,M] legitimately skipped (${skips.length} skip, done=${step.done})`)
}

process.exitCode = bugs ? 1 : 0
