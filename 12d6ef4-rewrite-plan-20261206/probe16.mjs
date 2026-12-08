// Isolate: which depth of flat over A=[A,B],B=[B,1] exhausts memory? argv: depth mode
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const depth = Number(process.argv[2]), mode = r.CHAIN_MODE[process.argv[3] ?? "Complete"]
const ctx = { execution: new r.Execution(), errorContext: "p16" }
const A = [], B = []; A[0] = A; A[1] = B; B[0] = B; B[1] = 1
const a = new r.Chain(A, ctx, mode)
const t = Date.now()
const f = new r.Chain(r.run(a, [], "flat", [depth], ctx, {}), ctx, mode)
const len = await Promise.resolve(r.lookupPath(f, ["length"], ctx)).catch(e => e)
console.log(`depth ${depth} ${process.argv[3] ?? "Complete"}: length ${len instanceof Error ? "Err:" + (len.kind ?? len.message) : len} in ${Date.now() - t} ms, heap ${Math.round(process.memoryUsage().heapUsed / 1e6)} MB`)
