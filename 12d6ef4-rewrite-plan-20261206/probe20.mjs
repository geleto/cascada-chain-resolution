// With a poisoned element in a polynomial-growth cycle, do tail reads keep its cause? argv: depth mode
// A = [A, B], B = [B, P]; flat(d) = [A, B] ++ B_0 ++ ... ++ B_(d-1), B_k = [B, P x (k+1)].
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const depth = Number(process.argv[2]), modeName = process.argv[3] ?? "Unordered", mode = r.CHAIN_MODE[modeName]
const ctx = { execution: new r.Execution(), errorContext: "p20" }
const P = r.createPoisonError(new Error("P"), ctx, r.ERROR_KIND.InvocationFailed)
const A = [], B = []; A[0] = A; A[1] = B; B[0] = B; B[1] = P
const a = new r.Chain(r.import(A, ctx), ctx, mode)
const f = new r.Chain(r.run(a, [], "flat", [depth], ctx, {}), ctx, mode)
const show = v => v === P || v?.cause === P.cause ? "P" : r.isPoisonError?.(v) || v instanceof Error ? "Err:" + v.kind : v === A ? "A" : v === B ? "B" : Array.isArray(v) ? "arr" : String(v)
const len = await Promise.resolve(r.lookupPath(f, ["length"], ctx)).catch(e => e)
console.log(`${modeName} depth ${depth}: length ${show(len)}`)
for (const i of [3, -1, -2, -(depth + 1), -(depth + 2), 4294967294, 4294967295]) {
  const v = await Promise.resolve(r.run(f, [], "at", [i], ctx, {})).catch(e => e)
  console.log(`  at(${i}) = ${show(v)}`)
}
