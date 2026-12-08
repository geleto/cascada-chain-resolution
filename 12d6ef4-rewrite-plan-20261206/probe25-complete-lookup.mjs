// D8 evidence: does a prefix lookup wait for an earlier pending fallible control, per mode?
// a = [A,B,C]; <pending op>; then a[0] (and a write to a[0] followed by a[0]).
// (A comparator result must be synchronous, so sort! has no pending control.)
// "ready" = answered before the control settled; then the control rejects and we read again and repair.
import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
const tick = () => new Promise(res => setTimeout(res, 0))
const show = v => v instanceof Error ? `Err(${v.kind ?? v.message})` : Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v)
const mut = { mutationScopeDepth: 0 }
async function settleState(p) {
  let done = false, val
  Promise.resolve(p).then(v => { done = true; val = v }, e => { done = true; val = e })
  await tick()
  return done ? show(val) : "WAITS"
}
const ops = {
  "splice!(1, P)": (a, ctx, P) => r.run(a, [], "splice", [1, P], ctx, mut),
  "length = P": (a, ctx, P) => r.assignPath(a, ["length"], P, ctx),
  "a[P] = 'v'": (a, ctx, P) => r.assignPath(a, [P], "v", ctx, 0, 0),
  "push!(P)": (a, ctx, P) => r.run(a, [], "push", [P], ctx, mut),
}
for (const mode of ["Complete", "Sequential", "Unordered"]) {
  for (const [name, op] of Object.entries(ops)) {
    const ctx = { execution: new r.Execution(), errorContext: "p25" }
    const a = new r.Chain(["A", "B", "C"], ctx, r.CHAIN_MODE[mode])
    const d = Promise.withResolvers()
    op(a, ctx, d.promise)
    const read0 = await settleState(r.lookupPath(a, [0], ctx))
    r.assignPath(a, [0], "z", ctx)
    const read0w = await settleState(r.lookupPath(a, [0], ctx))
    d.reject(new Error("bad")); await tick()
    const after = await settleState(r.export(a, [], ctx))
    await settleState(r.repairPath(a, [], ctx))
    const repaired = await settleState(r.export(a, [], ctx))
    console.log(`${mode.padEnd(10)} ${name.padEnd(14)} pending: a[0] ${read0.padEnd(5)} after a[0]='z': a[0] ${read0w.padEnd(5)} | rejected: a ${after}; repaired: ${repaired}`)
  }
}

// D7 example: a pending sort! waits on a pending element (a comparator result must be synchronous).
// a = ["B", P, "C"]; a.sort!(); a.unshift!("x"); a[0] — does a[0] wait for P?
for (const mode of ["Complete", "Sequential", "Unordered"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p25" }
  const d = Promise.withResolvers()
  const a = new r.Chain(["B", d.promise, "C"], ctx, r.CHAIN_MODE[mode])
  r.run(a, [], "sort", [], ctx, mut)
  r.run(a, [], "unshift", ["x"], ctx, mut)
  const read0 = await settleState(r.lookupPath(a, [0], ctx))
  d.reject(new Error("bad")); await tick()
  const read0r = await settleState(r.lookupPath(a, [0], ctx))
  console.log(`${mode.padEnd(10)} [B,P,C].sort!(); unshift!(x): pending a[0] ${read0.padEnd(5)} | P rejected: a[0] ${read0r}`)
}

// Copies: x = a.concat(P, [5]); x[0] while P is pending; then P rejects: x[0], at(-1).
for (const mode of ["Complete", "Sequential", "Unordered"]) {
  const ctx = { execution: new r.Execution(), errorContext: "p25" }
  const d = Promise.withResolvers()
  const a = new r.Chain(["A", "B", "C"], ctx, r.CHAIN_MODE[mode])
  const x = new r.Chain(r.run(a, [], "concat", [d.promise, [5]], ctx, {}), ctx, r.CHAIN_MODE[mode])
  const read0 = await settleState(r.lookupPath(x, [0], ctx))
  d.reject(new Error("bad")); await tick()
  const read0r = await settleState(r.lookupPath(x, [0], ctx))
  const last = await settleState(r.run(x, [], "at", [-1], ctx, {}))
  console.log(`${mode.padEnd(10)} x = a.concat(P, [5]): pending x[0] ${read0.padEnd(5)} | P rejected: x[0] ${read0r}, x.at(-1) ${last}`)
}
