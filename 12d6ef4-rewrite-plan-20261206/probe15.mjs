// Codex: unrestricted includes needs no rank; bounded search and indexOf wait.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const st = v => (v && typeof v.then === "function") ? "pending" : String(v)
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const ctx = { execution: new r.Execution(), errorContext: "p15" }
  const a = new r.Chain(["A", "B"], ctx, mode)
  const never = new Promise(() => {})
  r.run(a, [], "splice", [never, 0, "X"], ctx, { mutationScopeDepth: 0 })
  const inc = r.run(a, [], "includes", ["X"], ctx, {}), incFrom = r.run(a, [], "includes", ["X", 1], ctx, {}), idx = r.run(a, [], "indexOf", ["X"], ctx, {})
  const incA = r.run(a, [], "includes", ["A"], ctx, {})
  console.log(name, `| never-settling start: includes("X") ${st(inc)}, includes("X", 1) ${st(incFrom)}, indexOf("X") ${st(idx)}, includes("A") ${st(incA)}`)
}
