// Capacity witnesses from the spec, all modes, ready vs deferred controls.
import { r, canon, peek, drain, ctxOf, poison, M, MODES } from "./h.mjs"
process.on("unhandledRejection", () => {})
const MAX = 0xffffffff
const show = async (label, p) => { await drain(); console.log(label.padEnd(58), canon(await peek(p))) }
for (const mode of MODES) {
  for (const delay of [false, true]) {
    const ctx = ctxOf("cap"), m = r.CHAIN_MODE[mode]
    const D = v => delay ? new Promise(res => setTimeout(() => res(v), 5)) : v
    console.log(`== ${mode} delay=${delay}`)
    // (a) fill full Array with Symbol, push two, join("")
    const a = new r.Chain(new Array(MAX), ctx, m)
    r.run(a, [], "fill", [Symbol("s")], ctx, M)
    const pushed = r.run(a, [], "push", [D("x"), D("y")], ctx, M)
    const joined = r.run(a, [], "join", [""], ctx, {})
    const last = r.run(a, [], "at", [-1], ctx, {})
    const len = r.lookupPath(a, ["length"], ctx)
    await new Promise(res => setTimeout(res, 20))
    await show("a push result", pushed); await show("a join", joined); await show("a at(-1)", last); await show("a length", len)
    await show("a hasError", r.hasError(a, [], ctx))
    // (b) Complete-ish: full receiver concat([X], p)
    for (const pv of [[], "F", ["Y"]]) {
      const b = new r.Chain(new Array(MAX), ctx, m)
      const res = new r.Chain(r.run(b, [], "concat", [["X"], D(pv === "F" ? poison("P", ctx) : pv)], ctx, {}), ctx, m)
      await new Promise(res => setTimeout(res, 20))
      await show(`b concat([X], ${JSON.stringify(pv)}) len`, r.lookupPath(res, ["length"], ctx))
      await show(`b concat([X], ${JSON.stringify(pv)}) at(-1)`, r.run(res, [], "at", [-1], ctx, {}))
      await show(`b concat getErrors`, r.getErrors(res, [], ctx))
    }
    // (c) unshift onto full Array whose last slot is a marker
    {
      const c = new r.Chain(new Array(MAX - 1), ctx, m)
      r.run(c, [], "push", [D("p"), D("q")], ctx, M) // one lost -> marker at MAX-1? (streams)
      const u = r.run(c, [], "unshift", [D("z")], ctx, M)
      await new Promise(res => setTimeout(res, 20))
      await show("c unshift result", u)
      await show("c at(-1)", r.run(c, [], "at", [-1], ctx, {}))
      await show("c at(0)", r.run(c, [], "at", [0], ctx, {}))
      await show("c len", r.lookupPath(c, ["length"], ctx))
    }
  }
}
