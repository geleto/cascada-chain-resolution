// Which Errors does today's structural Error cell keep? a = [E1, "B"] where E1 is an Error value;
// a.fill!("V", P) with P rejected: cell 0 is either still E1 (start > 0) or "V" (start 0).
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const mut = { mutationScopeDepth: 0 }
const kinds = e => e === null ? "null" : e.errors ? e.errors.map(x => x.cause?.message ?? x.message).join(" + ") : (e.cause?.message ?? e.message)
for (const mode of ["Complete", "Sequential", "Unordered"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p27" }
  const E1 = Promise.reject(new Error("E1")); E1.catch(() => {})
  const a = new r.Chain([E1, "B"], ctx, r.CHAIN_MODE[mode])
  await tick()
  const d = Promise.withResolvers()
  r.run(a, [], "fill", ["V", d.promise], ctx, mut)
  d.reject(new Error("bad start")); await tick()
  const all = await Promise.resolve(r.getErrors(a, [], ctx)).catch(e => e)
  const c0 = await Promise.resolve(r.getErrors(a, [0], ctx)).catch(e => e)
  console.log(`${mode.padEnd(10)} getErrors(a): ${kinds(all)} | getErrors(a[0]): ${kinds(c0)}`)
}
