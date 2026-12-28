// node test/array-worlds/work/dense.mjs <incumbent> [--compare|--smoke|--probe]
// The optional contrast disables one shortcut in a fresh process. Never
// instrument a timed call or include setup, adoption and checks in CPU time.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath, pathToFileURL } from "node:url"
import { resolve, sep } from "node:path"
import { instrumentRuntime } from "../../runtime-transform.js"
import { denseCase, denseJobs } from "../../reference/array-worlds/work-inputs.mjs"

const [directory, action, pass, number] = process.argv.slice(2)
assert([undefined,"--compare","--smoke","--probe","--child"].includes(action), "Unknown dense pass")
const root = pathToFileURL(resolve(directory, "src") + sep)
if (action === "--compare") {
    execFileSync(process.execPath, ["--unhandled-rejections=strict", fileURLToPath(import.meta.url),
        directory, "--probe"], { stdio: "inherit", windowsHide: true })
    for (const [i, runs] of [["baseline", "fallback"], ["fallback", "baseline"]].entries()) {
        for (const run of runs) execFileSync(process.execPath, ["--unhandled-rejections=strict", "--expose-gc",
            fileURLToPath(import.meta.url), directory, "--child", run, String(i + 1)], { stdio: "inherit", windowsHide: true })
    }
} else {
    const probe = action === "--smoke" || action === "--probe"
    const fallback = pass === "fallback"
    const receipt = (probe || fallback) && instrumentRuntime([["array-view.js", [
        probe ? ["return { backing, start, prefix, producers: storage.arrayBacking?.producers, tail }",
            "globalThis.denseHits++; $&"] :
            ["static denseStorage(owner, length, ctx, skip, cut, requireMovedSlot) {", "$& return"],
    ]]], true, root)
    const r = await import(new URL("index.js", root))
    if (receipt) receipt(probe ? "dense descriptor used" : "dense descriptor fallback")
    const median = list => {
        const a = list.toSorted((x, y) => x - y)
        return (a[a.length >> 1] + a[(a.length - 1) >> 1]) / 2
    }
    const length = action === "--smoke" ? 2048 : 100_000
    for (const job of denseJobs) for (const [policy, mode] of Object.entries(r.CHAIN_MODE)) {
        const cpuMs = [], elapsedMs = []
        const label = { job: job.method + (job.suffix ? " after concat" : ""), mode: policy, size: length }
        // One warmup then two batches of four. The untimed check is a
        // separate process so reading a hit counter cannot affect timing.
        for (let i = 0; i <= (probe ? 0 : 8); i++) {
            // In the paired comparison discard garbage from the preceding
            // 100k-cell trial before setup. Collection caused by this trial
            // during the measured call is still part of its cost.
            if (action === "--child") {
                await new Promise(setImmediate)
                global.gc()
            }
            const { data, args, size, values, removed } = denseCase(job, length)
            const ctx = { execution: new r.Execution(), errorContext: job.method }
            const wrap = (v, view = mode) => new r.Chain(v, ctx, view)
            let source
            if (job.suffix) {
                const signal = Promise.withResolvers()
                source = wrap(r.run(wrap([0], r.CHAIN_MODE.Scatter), [], "concat", [signal.promise], ctx, {}))
                signal.resolve(data.slice(1))
                await new Promise(setImmediate)
            } else source = wrap(data)
            const before = r.capturePath(source, [], ctx)
            const options = job.mutation ? { mutationScopeDepth: 0 } : {}
            if (probe) globalThis.denseHits = 0
            const start = i && process.cpuUsage(), clock = i && performance.now()
            const direct = r.run(source, [], job.method, args, ctx, options)
            if (i) {
                const end = performance.now()
                const { user, system } = process.cpuUsage(start)
                elapsedMs.push(end - clock)
                cpuMs.push((user + system) / 1000)
            }
            if (probe) assert(globalThis.denseHits > 0, JSON.stringify(label))
            assert(!r.isPending(direct, ctx) && !r.isPoisonError(direct))
            const out = job.mutation ? source : wrap(direct)
            if (removed) assert.deepEqual(r.export(wrap(direct), [], ctx), removed)
            assert.equal(r.lookupPath(out, ["length"], ctx), size)
            for (const [k, value] of values) {
                assert.equal(r.lookupPath(out, [k], ctx), value)
                assert.equal(r.lookupPath(before, [k], ctx), k)
            }
            assert.equal(ctx.execution.fatalError, null)
        }
        const batches = list => [0, 4].map(i => list.slice(i, i + 4).reduce((a, b) => a + b) / 4)
        console.log(JSON.stringify(probe ? { ...label, hits: globalThis.denseHits } :
            { ...label, run: pass ?? "baseline", order: Number(number ?? 1), samples: cpuMs.length,
                cpuMs, elapsedMs, cpuMedianMs: median(cpuMs), elapsedMedianMs: median(elapsedMs),
                cpuBatchMeans: batches(cpuMs), elapsedBatchMeans: batches(elapsedMs) }))
    }
}
