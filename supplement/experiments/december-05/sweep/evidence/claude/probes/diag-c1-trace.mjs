// DIAGNOSTIC ONLY (not a behavioral witness): trace occurrence enumeration for C1.
// Imports internal modules in-process to wrap methods; the checkout is not modified.
import { pathToFileURL } from "node:url"
const base = (process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/src/"
const imp = m => import(pathToFileURL(base + m).href)
const r = await imp("index.js")
const { ArrayView } = await imp("array-view.js")
const occ = await imp("array-occurrences.js")
const meta = await imp("meta.js")
const { OrderedThenable } = await import(pathToFileURL((process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/test/ordered-thenable.js").href)

const variant = process.argv[2] ?? "witness"
const ctx = { execution: new r.Execution(), errorContext: "diag" }
const M = r.CHAIN_MODE.Unordered
const lit = new r.Chain(["a", "a", "b"], ctx, M)
const part = new OrderedThenable()
const S = new r.Chain(r.run(lit, [], "concat", [part, ["d"]], ctx, {}), ctx, M)
r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
if (variant !== "no-assign") r.assignPath(S, [5], "b", ctx, 0)
const raw = S._state.value
const show = v => ({ prefixLength: ArrayView.prefixLength(v, ctx), min: ArrayView.minimumLength(v, ctx), max: ArrayView.maximumLength(v, ctx),
    region: !!ArrayView.region(v, ctx), seq: !!ArrayView.region(v, ctx)?.sequence, range: (() => { const r0 = meta.metaOf(v, ctx)?.arrayRange; return r0 && { start: r0.start, lengthState: typeof r0.lengthState === "number" ? r0.lengthState : "obj", borrowed: r0.borrowed && { length: r0.borrowed.length, start: r0.borrowed.start }, retainedEnd: r0.retainedEnd } })() })
console.log("S before cursor:", JSON.stringify(show(raw)))
const J = occ.JoinedOccurrences.prototype
const origNext = J.next
J.next = function (first, end, search, split) {
    const item = origNext.call(this, first, end, search, split)
    console.log(`  Joined.next(${first},${end}) -> ${item ? "item low=" + item.low + " high=" + item.high : "none"}; frontier=${this.root?.frontier} remainingEnd=${this.root?.remainingEnd} prefixLength=${this.prefixLength}`)
    return item
}
const cursor = r.iterate(S, [], ctx, { metadata: ["index0"] })
part.resolve([])
await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r))
console.log("S after settle:", JSON.stringify(show(S._state.value)))
for (let i = 0; i < 8; i++) {
    const step = await Promise.race([cursor.next(), new Promise(res => setTimeout(() => res("STALL"), 800))])
    if (step === "STALL") { console.log("STALL"); break }
    if (step.done) { console.log("done"); break }
    console.log("step index0=", await step.metadata.index0, "value=", await r.export(step.value, [], ctx))
}
