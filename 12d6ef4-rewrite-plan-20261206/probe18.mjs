// What do end-relative and prefix reads return past the native limit? argv: depth mode
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const depth = Number(process.argv[2]), modeName = process.argv[3] ?? "Unordered", mode = r.CHAIN_MODE[modeName]
const ctx = { execution: new r.Execution(), errorContext: "p18" }
const A = [], B = []; A[0] = A; A[1] = B; B[0] = B; B[1] = 1
const a = new r.Chain(A, ctx, mode)
const f = new r.Chain(r.run(a, [], "flat", [depth], ctx, {}), ctx, mode)
const show = v => v instanceof Error ? "Err:" + (v.kind ?? v.message) : v === A ? "A" : v === B ? "B" : Array.isArray(v) ? "arr" : String(v)
const get = async (m, args) => show(await Promise.resolve(r.run(f, [], m, args, ctx, {})).catch(e => e))
const len = await Promise.resolve(r.lookupPath(f, ["length"], ctx)).catch(e => e)
console.log(`${modeName} depth ${depth}: length ${show(len)}`)
for (const i of [0, 1, 2, 3, -1, -2, -3, -(depth + 2), -(depth + 3), 4294967294, 4294967295])
  console.log(`  at(${i}) = ${await get("at", [i])}`)
console.log(`  hasError = ${r.isPoisoned(f, [], ctx)}`)
