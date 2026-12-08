// Moving queue with pending removal counts: does retention stay bounded by the live range after settlement?
// node --expose-gc q1-queue.mjs <Mode> <N> <pattern>
// patterns: splice0 = push!(o_i); splice!(0, P_i)   shift = push!(o_i); shift!()   splice0ready = P_i ready
//           settleEach = settle P_i right after issuing (one at a time) ; settleEnd = settle all at the end
import { r, MODE_NAME, context, turns } from "./lib.mjs"
const mode = r.CHAIN_MODE[process.argv[2] ?? "Unordered"]
const N = Number(process.argv[3] ?? 200)
const pattern = process.argv[4] ?? "splice0-end"
async function gcSettle() { for (let i = 0; i < 4; i++) { globalThis.gc(); await turns(2) } }
const refs = []
async function run() {
    const ctx = context("q1")
    const q = new r.Chain(r.import([{ seed: 0 }], ctx), ctx, mode)
    const holds = []
    for (let i = 0; i < N; i++) {
        let o = { item: i }
        refs.push(new WeakRef(o))
        r.run(q, [], "push", [o], ctx, { mutationScopeDepth: 0 })
        o = undefined
        if (pattern.startsWith("shift")) r.run(q, [], "shift", [], ctx, { mutationScopeDepth: 0 })
        else {
            const h = Promise.withResolvers()
            const ready = pattern.includes("ready")
            r.run(q, [], "splice", [0, ready ? 1 : h.promise], ctx, { mutationScopeDepth: 0 })
            if (!ready) {
                if (pattern.endsWith("each")) { h.resolve(1); await turns(1) } else holds.push(h)
            }
        }
    }
    for (const h of holds) h.resolve(1)
    await gcSettle()
    const value = await r.export(q, [], ctx)
    return { ctx, q, value }
}
const t0 = performance.now()
const s = await run()
await gcSettle()
let alive = 0
for (const ref of refs) if (ref.deref() !== undefined) alive++
await turns(1)
const heap = process.memoryUsage().heapUsed
console.log(`${MODE_NAME[mode]} N=${N} ${pattern}: live length=${s.value.length} alive items=${alive} heapMB=${(heap / 1e6).toFixed(1)} ms=${(performance.now() - t0).toFixed(0)}`)
