// Erasure bound: with(i, 0) vs toSpliced(i, 1, 0) on [E1, E2] with a pending i. Does hasError answer before i settles?
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
for (const name of ["Complete", "Sequential", "Unordered"]) {
  const out = []
  for (const [method, args] of [["with", i => [i, 0]], ["toSpliced", i => [i, 1, 0]]]) {
    const ctx = { execution: new r.Execution(), errorContext: "p22" }
    const E1 = r.createPoisonError(new Error("E1"), ctx, r.ERROR_KIND.InvocationFailed), E2 = r.createPoisonError(new Error("E2"), ctx, r.ERROR_KIND.InvocationFailed)
    const a = new r.Chain([E1, E2], ctx, r.CHAIN_MODE[name])
    const i = Promise.withResolvers()
    const b = new r.Chain(r.run(a, [], method, args(i.promise), ctx, {}), ctx, r.CHAIN_MODE[name])
    const h = r.hasError(b, [], ctx)
    let early = h && typeof h.then === "function" ? "pending" : String(h)
    await tick()
    i.resolve(0); await tick()
    out.push(`${method}: hasError before i settles = ${early}, after = ${await h}`)
  }
  console.log(`${name}: ${out.join("; ")}`)
}
