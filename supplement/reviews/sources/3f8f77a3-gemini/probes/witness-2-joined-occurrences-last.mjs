// Replay against any checkout:
//   node witness-2-joined-occurrences-last.mjs <checkout-path>
//
// Finding 2 (CRITICAL): JoinedOccurrences expands `current.origins` via `branch()`
// (src/array-occurrences.js:288-299,604), clearing `node.part` without saving
// `node.widths`. Passing `origin` as `part` into `occurrence()` (line 421)
// crashes `metadata: ["last"]` at `inRange(part, i + 1)` (line 455) with
// `FatalError: root.watch is not a function`.
import path from "node:path"
import { pathToFileURL } from "node:url"

const repo = process.argv[2] || process.cwd()
const k = await import(pathToFileURL(path.join(repo, "src/index.js")).href)
const MAX = 0xffffffff
const on = (e, l) => ({ execution: e, errorContext: { label: l } })
const flush = async (n = 12) => { for (let i = 0; i < n; i++) await Promise.resolve() }

async function runCase(maxCount) {
    const exec = new k.Execution(() => {})
    const hold = Promise.withResolvers(), pStart = Promise.withResolvers()
    const open = new k.Chain([], on(exec, "open"), k.CHAIN_MODE.Unordered)
    k.enter(open, [], on(exec, "ent"), { mayPoisonScope: false, maximumCount: maxCount }, () => hold.promise)
    const sp = new k.Chain(k.run(open, [], "splice", [pStart.promise, 0, "X"], on(exec, "sp"), {}), on(exec, "spC"), k.CHAIN_MODE.Unordered)
    const prefix = new k.Chain(new Array(MAX - 2), on(exec, "pre"), k.CHAIN_MODE.Unordered)
    const full = new k.Chain(k.run(prefix, [], "concat", [k.lookupPath(sp, [], on(exec, "lsp"))], on(exec, "cc"), {}), on(exec, "full"), k.CHAIN_MODE.Unordered)
    const cur = k.iterate(full, [], on(exec, "cur"), { metadata: ["last"] })
    cur.setWindow(MAX - 2, MAX)
    pStart.resolve(0)
    await flush()
    let lastVal = null, caught = null
    try {
        const step = await cur.next()
        const lastP = step.metadata?.last
        hold.resolve(undefined)
        await flush()
        lastVal = await lastP
    } catch (e) {
        caught = e
        hold.resolve(undefined)
        await flush()
    }
    return { fatal: exec.fatalError?.message ?? caught?.message ?? null, lastVal }
}

// Failing case: maximumCount=2 -> sp.maximum=3 -> high (MAX-2) > MAX - 3 -> branch() path -> FatalError!
const bad = await runCase(2)
// Passing opposite: maximumCount=1 -> sp.maximum=2 -> high (MAX-2) <= MAX - 2 -> insertionRun() path -> OK!
const opp = await runCase(1)

const ok = bad.fatal === null && bad.lastVal === true
console.log(`[2 Bug  maxCount=2] ${ok ? "PASS" : "FAIL"} | expected fatal=null, last=true | actual fatal=${bad.fatal}, last=${bad.lastVal}`)
console.log(`[2 Opp  maxCount=1] ${opp.fatal === null && opp.lastVal === true ? "PASS" : "FAIL"} | actual fatal=${opp.fatal}, last=${opp.lastVal}`)
process.exitCode = ok ? 0 : 1
