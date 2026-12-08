// F1 candidate minimal witness: overwritten predecessor slot retained after a pending splice count settles.
// node --expose-gc f1-min.mjs <Mode> <ready|held> [path]
import { r, MODE_NAME, context, turns } from "./lib.mjs"
import { forwardPath } from "./retainers2.mjs"
const mode = r.CHAIN_MODE[process.argv[2] ?? "Unordered"]
const timing = process.argv[3] ?? "held"
async function gcSettle() { for (let i = 0; i < 4; i++) { globalThis.gc(); await turns(2) } }
// deref() pins the target until the job ends, so sample in a job of its own.
async function alive(ref) { const a = ref.deref() !== undefined; await turns(1); return a }
function setup() {
    const ctx = context("f1"), hold = Promise.withResolvers()
    let A = { trackedMarkerA: "markerA-value" }
    const ref = new WeakRef(A)
    const src = new r.Chain(r.import([A, "B", "C"], ctx), ctx, mode)
    A = undefined
    r.run(src, [], "splice", [1, timing === "ready" ? 1 : hold.promise], ctx, { mutationScopeDepth: 0 })
    r.assignPath(src, [0], "W", ctx)
    return { ctx, hold, ref, src }
}
const s = setup()
await gcSettle()
const before = await alive(s.ref)
s.hold.resolve(1)
await gcSettle()
const after = await alive(s.ref)
const value = JSON.stringify(await r.export(s.src, [], s.ctx))
await gcSettle()
const afterExport = await alive(s.ref)
console.log(`${MODE_NAME[mode]}/${timing}: alive-before=${before} alive-after=${after} after-export=${afterExport} value=${value}`)
if (afterExport && process.argv[4] === "path") {
    await gcSettle()
    const res = forwardPath("trackedMarkerA")
    console.log(res.count, "\n  " + res.paths.join("\n\n"))
}
