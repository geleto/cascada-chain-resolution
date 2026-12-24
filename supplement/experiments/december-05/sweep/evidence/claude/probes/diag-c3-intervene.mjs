// DIAGNOSTIC ONLY: C3 - does the inner pending part's receipt ever fire, and does
// reading the part's selection through its data-consumer route release flat()?
import { pathToFileURL } from "node:url"
const base = (process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/src/"
const imp = m => import(pathToFileURL(base + m).href)
const r = await imp("index.js")
const seqm = await imp("array-sequence.js")
const { OrderedThenable } = await import(pathToFileURL((process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/test/ordered-thenable.js").href)
for (const intervene of [false, true]) {
  const ctx = { execution: new r.Execution(), errorContext: "diag" }
  const M = r.CHAIN_MODE.Unordered
  const lit = new r.Chain(["d", "d"], ctx, M)
  const part = new OrderedThenable()
  const S = new r.Chain(r.run(lit, [], "concat", [part], ctx, {}), ctx, M)
  r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
  const seq = seqm.captureSequence(S._state.value, ctx)
  const R = seq.capacityInput.mappedInput.capacityInput.parts[1]
  let readyR = false
  Promise.resolve(R.ready).then(() => { readyR = true })
  const F = new r.Chain(r.run(S, [], "flat", [], ctx, {}), ctx, M)
  part.resolve(["b"])
  await new Promise(res => setTimeout(res, 200))
  const before = typeof R.awaitSelection(() => {}) === "function"
  if (intervene) { const c = R.current; void c }   // the openForRead data-consumer route
  const exp = await Promise.race([Promise.resolve(r.export(F, [], ctx)), new Promise(res => setTimeout(() => res("STALL"), 800))])
  console.log(JSON.stringify({ intervene, innerReadySettled: readyR, innerReceiptUndecided: before, flatExport: Array.isArray(exp) ? exp.join(",") : String(exp) }))
}
