// Codex: toSorted public length waits on comparator validity; comparator call count on [1,1].
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const st = v => (v && typeof v.then === "function") ? "pending" : (v instanceof Error ? "Err:" + (v.kind ?? "") : String(v))
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const row = []
  for (const cmp of [(x, y) => x - y, 42]) {
    const ctx = { execution: new r.Execution(), errorContext: "p9" }
    const a = new r.Chain([2, 1], ctx, mode)
    const p = Promise.withResolvers()
    const s = new r.Chain(r.run(a, [], "toSorted", [p.promise], ctx, {}), ctx, mode)
    const len = r.lookupPath(s, ["length"], ctx)
    const early = st(len)
    p.resolve(cmp)
    row.push(`cmp=${typeof cmp} length at issuance ${early} final ${st(await Promise.resolve(len).catch(e => e))}`)
  }
  const ctx = { execution: new r.Execution(), errorContext: "p9b" }
  let calls = 0
  const b = new r.Chain([1, 1], ctx, mode)
  const res = r.run(b, [], "toSorted", [(x, y) => { calls++; return 0 }], ctx, {})
  row.push(`[1,1].toSorted(cmp): calls at issuance ${calls}, result ${st(res)}`)
  console.log(name, "|", row.join(" | "))
}
