// Codex: branching cycles can stay below MAX_COUNT well past depth 53.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const graphs = {
  "A=[B],B=[A,A] (doubles every 2nd level)": () => { const A = [], B = []; A[0] = B; B[0] = A; B[1] = A; return A },
  "A=[A,B],B=[B,1] (quadratic)": () => { const A = [], B = []; A[0] = A; A[1] = B; B[0] = B; B[1] = 1; return A },
  "A=[A,B],B=[B,C],C=[C,1] (cubic)": () => { const A = [], B = [], C = []; A.push(A, B); B.push(B, C); C.push(C, 1); return A },
}
for (const [label, make] of Object.entries(graphs)) {
  const out = []
  for (const depth of [53, 54, 1e6, 1e300]) {
    const ctx = { execution: new r.Execution(), errorContext: "p14" }
    const a = new r.Chain(make(), ctx, r.CHAIN_MODE.Complete)
    const f = new r.Chain(r.run(a, [], "flat", [depth], ctx, {}), ctx, r.CHAIN_MODE.Complete)
    const len = await Promise.resolve(r.lookupPath(f, ["length"], ctx)).catch(e => e)
    out.push(`depth ${depth}: ${len instanceof Error ? "Err:" + (len.kind ?? len.message) : len}`)
  }
  console.log(label, "|", out.join(" | "))
}
console.log("MAX_COUNT", Number.MAX_SAFE_INTEGER)
