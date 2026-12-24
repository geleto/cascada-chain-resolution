// DIAGNOSTIC ONLY: inspect the captured sequence of a reversed pending concat (C3).
import { pathToFileURL } from "node:url"
const base = (process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/src/"
const imp = m => import(pathToFileURL(base + m).href)
const r = await imp("index.js")
const seqm = await imp("array-sequence.js")
const { OrderedThenable } = await import(pathToFileURL((process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/test/ordered-thenable.js").href)
const ctx = { execution: new r.Execution(), errorContext: "diag" }
const M = r.CHAIN_MODE.Unordered
const lit = new r.Chain(["d", "d"], ctx, M)
const part = new OrderedThenable()
const S = new r.Chain(r.run(lit, [], "concat", [part], ctx, {}), ctx, M)
r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
const raw = S._state.value
const seq = seqm.captureSequence(raw, ctx)
const keys = o => Object.keys(o).filter(k => o[k] !== undefined).join(",")
console.log("captured seq keys:", keys(seq), "min/max", seq.minimum, seq.maximum)
let p = seq; const chain = [p]
for (let i = 0; i < 6 && p; i++) { const c = p.current; if (!c || c === p) break; chain.push(c); p = c }
console.log("current chain:", chain.map(keys).join("  ->  "))
let fired = 0
const rel = seq.awaitSelection?.(() => { fired++ })
console.log("awaitSelection present:", !!seq.awaitSelection, "returned release:", typeof rel)
const ready = seq.ready
let readySettled = false
Promise.resolve(ready).then(() => { readySettled = true })
part.resolve(["b"])
await new Promise(res => setTimeout(res, 300))
console.log("after settle: receipt fired:", fired, "ready settled:", readySettled, "current:", seq.current ? keys(seq.current) : String(seq.current))
const fresh = seq.awaitSelection?.(() => {})
console.log("fresh receipt after settle returns release:", typeof fresh)
// inner parts
const dumpPart = (q, label, depth = 0) => {
  if (!q || depth > 4) return
  const cur = (() => { try { return q.current } catch (e) { return "threw" } })()
  console.log(" ".repeat(depth * 2) + label + ": keys=" + keys(q) + " min/max=" + q.minimum + "/" + q.maximum + " awaitSel=" + !!q.awaitSelection + " current=" + (cur ? (cur === "threw" ? cur : "obj") : String(cur)))
  if (q.awaitSelection) { const rr = q.awaitSelection(() => {}); console.log(" ".repeat(depth * 2) + "   receipt still undecided:", typeof rr === "function") }
  const inner = q.capacityInput ?? q
  if (inner !== q) dumpPart(inner, label + ".capacityInput", depth + 1)
  else if (q.parts) { dumpPart(q.parts[0], label + ".L", depth + 1); dumpPart(q.parts[1], label + ".R", depth + 1) }
  else if (q.mappedInput) dumpPart(q.mappedInput, label + ".mappedInput", depth + 1)
}
dumpPart(seq, "seq")
