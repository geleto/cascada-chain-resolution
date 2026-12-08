// F4 causal stall check: after the only held input settles, let the event loop drain completely.
// 'beforeExit' fires only when no timers, I/O or queued jobs remain; a Promise still pending then can never settle
// (the kernel schedules no timers). Positive control: the same program with one reversal settles before exit.
import { r, ctxOf, M, held, box, show } from "./w.mjs"
const mode = r.CHAIN_MODE[process.argv[3] ?? "Unordered"], reversals = Number(process.argv[4] ?? 2)
const ctx = ctxOf("f4c")
const C = held("native")
const a = new r.Chain(r.run(new r.Chain(["A"], ctx, mode), [], "concat", [C.input], ctx, {}), ctx, mode)
for (let i = 0; i < reversals; i++) r.run(a, [], "reverse", [], ctx, M)
const early = box(r.run(a, [], "includes", ["A"], ctx, {}))
setImmediate(() => C.resolve(["K"]))
let reported = false
process.on("beforeExit", () => {
    if (reported) return
    reported = true
    console.log(`${process.argv[3] ?? "Unordered"} reversals=${reversals}: event loop drained; early includes = ${show(early)}; fatal=${ctx.execution.fatalError ?? null}`)
    process.exitCode = early.done ? 0 : 1
})
