// Does issuing flat alone (no consumer) exhaust memory? argv: depth
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const depth = Number(process.argv[2])
const ctx = { execution: new r.Execution(), errorContext: "p17" }
const A = [], B = []; A[0] = A; A[1] = B; B[0] = B; B[1] = 1
const a = new r.Chain(A, ctx, r.CHAIN_MODE.Complete)
const t = Date.now()
const res = r.run(a, [], "flat", [depth], ctx, {})
console.log(`issue-only depth ${depth}: returned ${res && typeof res.then === "function" ? "pending" : typeof res} in ${Date.now() - t} ms, heap ${Math.round(process.memoryUsage().heapUsed / 1e6)} MB`)
