// Extension of the checked handoff: other producers whose failed control is relevant only when the
// open tail is nonempty; readers deliver index 0 (the shared child) and survive an alias write.
// Expectation from all-ready replay: tail [] -> child "old" (or op-specific value); tail nonempty -> E (Complete)
// Streaming producers: index 0 is outside every affected region => must progress while the tail is held.
import { r, OrderedThenable, canon, peek, drain, ctxOf, poison, tick } from "./h.mjs"
process.on("unhandledRejection", () => {})
const PRODUCERS = {
  fill: E => ["fill", ["X", 4, E]], copyWithin: E => ["copyWithin", [4, E]], slice: E => ["slice", [4, E]],
  sliceStart: E => ["slice", [0, E]], // relevant always (end selects) -> control
  spliceCopy: E => ["splice", [4, E]], toSpliced: E => ["toSpliced", [4, E]], flat: E => ["flat", [E]],
  copyEnd: E => ["copyWithin", [4, 0, E]],
}
const tails = { flat: [[[4]], []], default: [[4], []] }
const out = []
for (const [pname, mk] of Object.entries(PRODUCERS)) for (const pm of ["Complete", "Sequential", "Unordered"])
for (const rm of ["Complete", "Sequential", "Unordered"]) for (const ti of [0, 1]) for (const delivery of ["native", "ordered"])
for (const reader of ["pull", "lookup", "export0"]) {
  const ctx = ctxOf("handoff"), cause = poison("bound", ctx)
  const wrap = (v, m = "Sequential") => new r.Chain(v, ctx, r.CHAIN_MODE[m])
  const owner = wrap({ tag: "initial" }); r.assignPath(owner, ["tag"], "old", ctx)
  const prefix = wrap([r.lookupPath(owner, [], ctx), 1, 2, 3])
  const hist = r.capturePath(prefix, [], ctx)
  const suffix = (tails[pname] ?? tails.default)[ti]
  const pending = delivery === "ordered" ? new OrderedThenable() : Promise.withResolvers()
  const open = wrap(r.run(prefix, [], "concat", [pending.promise ?? pending], ctx, {}))
  const producer = r.capturePath(open, [], ctx, r.CHAIN_MODE[pm])
  const [m, args] = mk(cause)
  const received = new r.Chain(r.run(producer, [], m, args, ctx, {}), ctx, r.CHAIN_MODE[rm])
  let obs
  if (reader === "pull") {
    const cursor = r.iterate(received, [], ctx, rm === "Unordered" ? { windowEnd: 1 } : {})
    obs = cursor.next().then(s => s.done ? "done" : Promise.all([s.index, r.lookupPath(s.value, ["tag"], ctx)]).then(([i, t]) => i + ":" + t), e => "REJ:" + canon(e))
    cursor.return()
  } else if (reader === "lookup") obs = Promise.resolve(r.lookupPath(received, [0, "tag"], ctx)).then(canon, e => "REJ:" + canon(e))
  else obs = Promise.resolve(r.export(received, [0], ctx)).then(canon, e => "REJ:" + canon(e))
  for (const h of [prefix, open, producer, received]) r.deletePath(h, [], ctx)
  r.assignPath(owner, ["tag"], "later", ctx)
  await drain(4)
  const before = await peek(obs)
  pending.resolve(suffix)
  await drain(6)
  const after = canon(await peek(obs))
  const histTag = canon(await peek(r.lookupPath(hist, [0, "tag"], ctx)))
  // all-ready reference
  const rctx = ctxOf("ref"), rcause = poison("bound", rctx)
  const rw = (v, m = "Sequential") => new r.Chain(v, rctx, r.CHAIN_MODE[m])
  const rowner = rw({ tag: "old" })
  const rprefix = rw([r.lookupPath(rowner, [], rctx), 1, 2, 3])
  const ropen = rw(r.run(rprefix, [], "concat", [suffix], rctx, {}))
  const rprod = r.capturePath(ropen, [], rctx, r.CHAIN_MODE[pm])
  const [rm2, rargs] = mk(rcause)
  const rrec = new r.Chain(r.run(rprod, [], rm2, rargs, rctx, {}), rctx, r.CHAIN_MODE[rm])
  let robs
  if (reader === "pull") { const c = r.iterate(rrec, [], rctx, rm === "Unordered" ? { windowEnd: 1 } : {}); robs = c.next().then(s => s.done ? "done" : Promise.all([s.index, r.lookupPath(s.value, ["tag"], rctx)]).then(([i, t]) => i + ":" + t), e => "REJ:" + canon(e)); c.return() }
  else if (reader === "lookup") robs = Promise.resolve(r.lookupPath(rrec, [0, "tag"], rctx)).then(canon, e => "REJ:" + canon(e))
  else robs = Promise.resolve(r.export(rrec, [0], rctx)).then(canon, e => "REJ:" + canon(e))
  r.assignPath(rowner, ["tag"], "later", rctx)
  await drain(4)
  const ref = canon(await peek(robs))
  const sc = `${pname} ${pm}->${rm} tail=${JSON.stringify(suffix)} ${delivery} ${reader}`
  const ok = after === ref
  // the opposite tail outcome's reference for unanimity at "before"
  out.push({ sc, pname, pm, rm, ti, reader, delivery, before: canon(before), after, ref, histTag, ok, fatal: ctx.execution.fatalError?.message })
}
// unanimity: before must be HELD or equal to both tails' refs
const byKey = new Map()
for (const o of out) { const k = `${o.pname} ${o.pm}->${o.rm} ${o.delivery} ${o.reader}`; (byKey.get(k) ?? byKey.set(k, []).get(k)).push(o) }
let bad = 0, waits = 0
for (const [k, list] of byKey) {
  const refs = new Set(list.map(o => o.ref))
  for (const o of list) {
    const issues = []
    if (!o.ok) issues.push(`FINAL got ${o.after} want ${o.ref}`)
    if (o.before !== "HELD" && (refs.size > 1 || o.before !== o.ref)) issues.push(`PREMATURE before=${o.before} refs=${[...refs]}`)
    if (o.before === "HELD" && refs.size === 1) { waits++; issues.push(`UNANIMOUS-WAIT ${[...refs][0]}`) }
    if (o.histTag !== '"old"') issues.push(`HIST ${o.histTag}`)
    if (o.fatal) issues.push(`FATAL ${o.fatal}`)
    if (issues.length) { bad++; console.log(o.sc.padEnd(70), issues.join(" ; ")) }
  }
}
console.log("cases", out.length, "flagged", bad, "unanimous waits", waits)
