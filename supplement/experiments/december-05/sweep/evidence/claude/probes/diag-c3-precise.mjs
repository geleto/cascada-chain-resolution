// DIAGNOSTIC ONLY: C3 inner pending part - receipt vs ready vs current, before/after settle.
import { pathToFileURL } from "node:url"
const base = (process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/src/"
const imp = m => import(pathToFileURL(base + m).href)
const r = await imp("index.js")
const seqm = await imp("array-sequence.js")
const lv = await imp("language-values.js")
const { OrderedThenable } = await import(pathToFileURL((process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/test/ordered-thenable.js").href)
const ctx = { execution: new r.Execution(), errorContext: "diag" }
const M = r.CHAIN_MODE.Unordered
const lit = new r.Chain(["d", "d"], ctx, M)
const part = new OrderedThenable()
const Cc = r.run(lit, [], "concat", [part], ctx, {})
const S = new r.Chain(Cc, ctx, M)
const seq0 = seqm.captureSequence(S._state.value, ctx)
const R0 = seq0.parts?.[1] ?? seq0.capacityInput?.parts?.[1]
console.log("before reverse: R0 exists", !!R0, "R0.ready pending?", R0 && lv.isPending(R0.ready, ctx))
let fired0 = 0
const rel0 = R0?.awaitSelection?.(() => { fired0++ })
r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
const seq = seqm.captureSequence(S._state.value, ctx)
const R = seq.capacityInput.mappedInput.capacityInput.parts[1]
console.log("R === R0:", R === R0, "R.ready pending?", lv.isPending(R.ready, ctx), "R.current before:", String(R.current))
let fired = 0
const rel = R.awaitSelection(() => { fired++ })
console.log("R receipt returned release before settle:", typeof rel, " R0 receipt release:", typeof rel0)
const F = new r.Chain(r.run(S, [], "flat", [], ctx, {}), ctx, M)
part.resolve(["b"])
await new Promise(res => setTimeout(res, 200))
console.log("after settle: R receipt fired:", fired, "R0 receipt fired:", fired0, "R.ready pending?", lv.isPending(R.ready, ctx), "R.current:", R.current ? "obj" : String(R.current))
const exp = await Promise.race([Promise.resolve(r.export(F, [], ctx)), new Promise(res => setTimeout(() => res("STALL"), 600))])
console.log("flat:", Array.isArray(exp) ? exp.join(",") : exp)
