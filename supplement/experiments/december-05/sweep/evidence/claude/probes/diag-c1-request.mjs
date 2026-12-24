// DIAGNOSTIC ONLY: does requesting the stuck choice through its data-consumer
// route (sequence.ready) release the parked receipt and the cursor?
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
part.resolve([])
await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r))
const out = []
let pending
for (let i = 0; i < 3; i++) {
  pending = cursor.next()
  const step = await Promise.race([pending, new Promise(res => setTimeout(() => res("STALL"), 500))])
  if (step === "STALL") { out.push("STALL"); break }
  out.push(await step.metadata.index0)
}
console.log("before request:", out.join(" "))
const leaf = J.root.left.left, mapped = leaf.part, input = mapped.mappedInput
console.log("input has ready:", "ready" in input, "input.current:", String(input.current))
const ready = input.ready
console.log("requested input.ready; pending?", ready && typeof ready.then === "function")
await new Promise(res => setTimeout(res, 300))
console.log("after request input.current defined:", input.current !== undefined)
const rest = []
for (let i = 0; i < 6; i++) {
  const step = await Promise.race([pending ?? cursor.next(), new Promise(res => setTimeout(() => res("STALL"), 500))])
  pending = undefined
  if (step === "STALL") { rest.push("STALL"); break }
  if (step.done) { rest.push("done"); break }
  rest.push(`${await step.metadata.index0}=${await r.export(step.value, [], ctx)}`)
}
console.log("after request:", rest.join(" "))
