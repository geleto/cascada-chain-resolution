// Examples for the decision write-up: Sequential flags after a failed splice start; flat over a cycle at small depth.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
for (const name of ["Sequential", "Unordered", "Complete"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p21" }
  const a = new r.Chain([7, 8], ctx, r.CHAIN_MODE[name])
  const start = Promise.withResolvers()
  const result = r.run(a, [], "splice", [start.promise, 0, 9], ctx, { mutationScopeDepth: 0 })
  start.reject(new Error("bad start")); await tick()
  const read = async i => show(await Promise.resolve(r.lookupPath(a, [i], ctx)).catch(e => e))
  const res = await Promise.resolve(result).catch(e => e)
  const len = await Promise.resolve(r.lookupPath(a, ["length"], ctx)).catch(e => e)
  console.log(`${name}: [7,8].splice!(rejected start, 0, 9) -> length ${show(len)}, a[0] ${await read(0)}, a[1] ${await read(1)}, a[2] ${await read(2)}, hasError ${await r.hasError(a, [], ctx)}, direct result ${show(res)}`)
  if (name === "Sequential") {
    for (const i of [0, 1, 2]) r.repairPath(a, [i], ctx)
    console.log(`  after repairing each slot: a[0] ${await read(0)}, a[1] ${await read(1)}, a[2] ${await read(2)}, hasError ${await r.hasError(a, [], ctx)}`)
  }
}
const ctx = { execution: new r.Execution(), errorContext: "p21" }
const A = []; A.push(A, A)
const one = await r.export(new r.Chain(r.run(new r.Chain(A, ctx), [], "flat", [1], ctx, {}), ctx), [], ctx)
console.log(`A = [A, A]; A.flat(1) -> length ${one.length}, length-4 copy whose elements are one cyclic value: ${one.every(x => x === one[0]) && one[0][0] === one[0]}; native: ${A.flat(1).length} elements, all A: ${A.flat(1).every(x => x === A)}`)
const c = []; c.push(c)
const huge = await r.export(new r.Chain(r.run(new r.Chain(c, ctx), [], "flat", [1e300], ctx, {}), ctx), [], ctx)
console.log(`c = [c]; c.flat(1e300) -> length ${huge.length}, element is a one-element cycle: ${Array.isArray(huge[0]) && huge[0][0] === huge[0]}`)
try { c.flat(1e300); console.log("native c.flat(1e300) returned") } catch (e) { console.log(`native c.flat(1e300) throws ${e.constructor.name}: ${e.message}`) }
