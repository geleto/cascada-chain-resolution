// DIAGNOSTIC ONLY: dump the JoinedOccurrences tree when the C1 cursor stalls.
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
const dump = (node, depth = 0, label = "root") => {
  if (!node) return
  const p = node.part
  const cur = p && (() => { let q = p.capacityInput ?? p; while (q && !q.parts && !q.origins && q.current) q = q.current; return q })()
  console.log(" ".repeat(depth * 2) + `${label}: avail=${node.available} min=${node.minimum} max=${node.maximum} used=${node.used} frontier=${node.frontier} remEnd=${node.remainingEnd} part=${!!p}` +
    (p ? ` part.min=${p.minimum} part.max=${p.maximum} cur.keys=[${cur ? Object.keys(cur).filter(k => cur[k] !== undefined).join(",") : ""}]` : "") +
    (node.cut ? ` cut=[${node.cut.minimum},${node.cut.maximum}]` : "") + (node.padding ? " padding" : "") + (node.unwatch ? " watching" : "") + (node.inner ? " inner" : "") + (node.unread ? " unread" : ""))
  dump(node.left, depth + 1, "L"); dump(node.right, depth + 1, "R")
}
const cursor = r.iterate(S, [], ctx, { metadata: ["index0"] })
console.log("-- before settle (tree created at capture)"); 
// force creation: the cursor builds occurrences at capture
part.resolve([])
await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r))
for (let i = 0; i < 4; i++) {
  const step = await Promise.race([cursor.next(), new Promise(res => setTimeout(() => res("STALL"), 600))])
  if (step === "STALL") { console.log("STALL; tree:"); dump(J.root); break }
  if (step.done) { console.log("done"); break }
  console.log("step", await step.metadata.index0); dump(J.root)
}
