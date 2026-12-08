// flat cycle witnesses from spec section 8, ready vs deferred depth, all modes.
import { r, canon, peek, drain, ctxOf, poison, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
async function prog(mode, depthTiming, which) {
  const ctx = ctxOf("fc"), m = r.CHAIN_MODE[mode], D = Promise.withResolvers()
  let src
  if (which === "c") {
    const c = ["X"]; c.push(c)
    src = new r.Chain(r.import(["A", c, "B"], ctx), ctx, m)
  } else {
    const A = ["a"], B = ["b"]; A.push(B); B.push(A)
    src = new r.Chain(r.import([A, B], ctx), ctx, m)
  }
  const out = new r.Chain(r.run(src, [], "flat", [depthTiming === "ready" ? Infinity : D.promise], ctx, {}), ctx, m)
  const e = r.export(out, [], ctx), h = r.hasError(out, [], ctx), g = r.getErrors(out, [], ctx), len = r.lookupPath(out, ["length"], ctx)
  const cur = (async () => { const it = r.iterate(out, [], ctx, {}); const items = []; try { for (;;) { const s = await it.next(); if (s.done) return items.join(",") + "|END"; items.push(canon(await r.export(s.value, [], ctx))) } } catch (err) { return items.sort().join(",") + "|REJ" } })()
  await drain(2); D.resolve(Infinity); await drain(8)
  return [e, h, g, len, cur].map(async p => canon(await peek(p)))
}
for (const which of ["c", "AB"]) for (const mode of ["Complete", "Sequential", "Unordered"]) {
  const a = await Promise.all(await prog(mode, "ready", which)), b = await Promise.all(await prog(mode, "deferred", which))
  console.log(`${which} ${mode}`.padEnd(16), JSON.stringify(a) === JSON.stringify(b) ? "same " : "DIFF ", "ready:", a.join(" | "), JSON.stringify(a) === JSON.stringify(b) ? "" : "\n" + " ".repeat(22) + "deferred: " + b.join(" | "))
}
