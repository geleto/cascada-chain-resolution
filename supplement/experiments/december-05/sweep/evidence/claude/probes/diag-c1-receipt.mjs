// DIAGNOSTIC ONLY: is the stuck leaf parked on a selection receipt that never fires?
import { pathToFileURL } from "node:url"
const base = (process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/src/"
const imp = m => import(pathToFileURL(base + m).href)
const r = await imp("index.js")
const occ = await imp("array-occurrences.js")
const { OrderedThenable } = await import(pathToFileURL((process.env.CASCADA_CHECKOUT ?? process.cwd()) + "/test/ordered-thenable.js").href)
const ctx = { execution: new r.Execution(), errorContext: "diag" }
const M = r.CHAIN_MODE.Unordered
const lit = new r.Chain(["a", "a", "b"], ctx, M)
const part = new OrderedThenable()
const S = new r.Chain(r.run(lit, [], "concat", [part, ["d"]], ctx, {}), ctx, M)
r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
r.assignPath(S, [5], "b", ctx, 0)
let J
const J0 = occ.JoinedOccurrences.prototype, origNext = J0.next
J0.next = function (...a) { J = this; return origNext.apply(this, a) }
const cursor = r.iterate(S, [], ctx, { metadata: ["index0"] })
// Inspect the captured leaf BEFORE settlement
const findLeaf = () => J?.root?.left?.left
part.resolve([])
await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r))
for (let i = 0; i < 3; i++) {
  const step = await Promise.race([cursor.next(), new Promise(res => setTimeout(() => res("STALL"), 600))])
  if (step === "STALL") break
}
const leaf = findLeaf()
let q = leaf.part; const chain = []
while (q) { chain.push(q); const c = q.current; if (!c || c === q) break; q = c }
console.log("leaf.resumeChoice set:", !!leaf.resumeChoice)
console.log("current chain length:", chain.length, "same-as-part:", chain[chain.length - 1] === leaf.part)
const cur = chain[chain.length - 1]
console.log("cur.head.length", cur.head?.length, "cur.tail.length", cur.tail?.length, "parts", !!cur.parts, "split", !!cur.split, "origins", !!cur.origins, "pointBeforeSelection", !!cur.pointBeforeSelection)
console.log("cur.mappedInput.awaitSelection === cur.awaitSelection:", cur.mappedInput?.awaitSelection === cur.awaitSelection)
console.log("mappedInput keys:", Object.keys(cur.mappedInput ?? {}).filter(k => cur.mappedInput[k] !== undefined).join(","))
let fired = false
const rel = cur.awaitSelection(() => { fired = true })
console.log("fresh awaitSelection returns release (input still undecided):", typeof rel === "function")
await new Promise(res => setTimeout(res, 500))
console.log("receipt fired within 500ms after settlement:", fired)
const mi = cur.mappedInput
console.log("mappedInput.current:", mi && (() => { try { const c = mi.current; return c ? Object.keys(c).filter(k => c[k] !== undefined).join(",") : String(c) } catch (e) { return "threw " + e.message } })())
console.log("mappedInput min/max", mi?.minimum, mi?.maximum)
