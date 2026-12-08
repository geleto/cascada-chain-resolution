// History-depth and work scaling probe (review-only).
// node scale.mjs PATTERN MODE ORDER READERS N [N...]
//   ORDER: fwd | rev | shuf | batchrev (all controls delivered newest-first in one turn)
//   READERS: comma list of none,pt0,ptlast,atm1,inc,has,errs,cur,exp,len
// Prints time (issue / settle), heap after GC, fatal, and whether the final export matches the all-ready replay.
import { r, canon, ctxOf, poison, M, rng, drain } from "./h.mjs"
process.on("unhandledRejection", () => {})
const [pattern, modeName, order, readersArg, ...ns] = process.argv.slice(2)
const readers = readersArg.split(",")
const gc = globalThis.gc ?? (() => {})

function build(N, ctx, ready, held) {
    const m = r.CHAIN_MODE[modeName]
    const ctl = v => { if (ready) return v; const d = Promise.withResolvers(); held.push(() => d.resolve(v)); return d.promise }
    let a = new r.Chain(["A", "B", "C"], ctx, m)
    const R = rng(17)
    for (let i = 0; i < N; i++) {
        switch (pattern) {
        case "insert": r.run(a, [], "splice", [ctl(Math.floor(R() * 3)), 0, "x" + i], ctx, M); break
        case "delete": r.run(a, [], "splice", [1, ctl(i % 2)], ctx, M); r.run(a, [], "push", ["p" + i], ctx, M); break
        case "revsplice": r.run(a, [], "reverse", [], ctx, M); r.run(a, [], "splice", [ctl(1), 1, "s" + i], ctx, M); break
        case "spliceEntry": r.run(a, [], "splice", [1, ctl(i % 2), "x" + i], ctx, M); if (i === 0) r.enter(a, [6], ctx, true, () => new Promise(() => {})); break
        case "pushEntry": r.run(a, [], "push", [ctl("p" + i)], ctx, M); if (i % 50 === 0) r.enter(a, [i], ctx, true, () => ready ? undefined : new Promise(res => held.push(res))); break
        case "spl1": r.run(a, [], "splice", [ctl(1), 1, "s" + i], ctx, M); break
        case "spl0rev": r.run(a, [], "reverse", [], ctx, M); r.run(a, [], "splice", [ctl(1), 0, "s" + i], ctx, M); break
        case "revcnt": r.run(a, [], "reverse", [], ctx, M); r.run(a, [], "splice", [1, ctl(1), "s" + i], ctx, M); break
        case "revspl1noins": r.run(a, [], "reverse", [], ctx, M); r.run(a, [], "splice", [ctl(1), 1], ctx, M); r.run(a, [], "push", ["s" + i], ctx, M); break
        case "rev2": r.run(a, [], "reverse", [], ctx, M); r.run(a, [], "splice", [ctl(1), 1, "s" + i], ctx, M); r.run(a, [], "reverse", [], ctx, M); break
        case "fill": r.run(a, [], "push", ["q" + i], ctx, M); r.run(a, [], "fill", ["f" + i, ctl(-1 - (i % 3)), -1], ctx, M); break
        case "copy": r.run(a, [], "push", ["q" + i], ctx, M); r.run(a, [], "copyWithin", [ctl(i % 3), 0, 1], ctx, M); break
        case "concat": a = new r.Chain(r.run(a, [], "concat", [ctl(i % 2 ? ["c" + i] : [])], ctx, {}), ctx, m); break
        case "slice": r.run(a, [], "push", ["q" + i, "r" + i], ctx, M); a = new r.Chain(r.run(a, [], "slice", [ctl(1)], ctx, {}), ctx, m); break
        case "payload": r.run(a, [], "unshift", [ctl("u" + i)], ctx, M); r.run(a, [], "pop", [], ctx, M); break
        case "pushpay": r.run(a, [], "push", [ctl("u" + i)], ctx, M); break
        case "shiftpay": r.run(a, [], "push", [ctl("u" + i)], ctx, M); r.run(a, [], "shift", [], ctx, M); break
        case "cutpush": if (i === 0) r.run(a, [], "splice", [1, ctl(1)], ctx, M); r.run(a, [], "push", [i, i], ctx, M); r.run(a, [], "shift", [], ctx, M); break
        case "cutfill": if (i === 0) r.run(a, [], "splice", [1, ctl(1)], ctx, M); r.run(a, [], "push", [i], ctx, M); r.run(a, [], "fill", [i, ctl(-1), -0.5], ctx, M); break
        case "withchain": a = new r.Chain(r.run(a, [], "with", [ctl(-1), "w" + i], ctx, {}), ctx, m); break
        case "spliceCopy": a = new r.Chain(r.run(a, [], "toSpliced", [ctl(1), ctl(1), "t" + i], ctx, {}), ctx, m); break
        case "flatchain": a = new r.Chain(r.run(new r.Chain([r.lookupPath(a, [], ctx)], ctx, m), [], "flat", [ctl(1)], ctx, {}), ctx, m); break
        case "len": r.run(a, [], "push", ["q" + i], ctx, M); r.assignPath(a, ["length"], ctl(2 + (i % 2)), ctx); break
        default: throw new Error("pattern " + pattern)
        }
    }
    return a
}

function issueReaders(a, ctx, list) {
    const out = []
    for (const id of list) {
        if (id === "none") continue
        if (id === "pt0") out.push(r.lookupPath(a, [0], ctx))
        else if (id === "ptlast") out.push(r.run(a, [], "at", [-1], ctx, {}))
        else if (id === "atm1") out.push(r.run(a, [], "at", [-2], ctx, {}))
        else if (id === "inc") out.push(r.run(a, [], "includes", ["C"], ctx, {}))
        else if (id === "has") out.push(r.hasError(a, [], ctx))
        else if (id === "errs") out.push(r.getErrors(a, [], ctx))
        else if (id === "exp") out.push(r.export(a, [], ctx))
        else if (id === "len") out.push(r.lookupPath(a, ["length"], ctx))
        else if (id === "cur") {
            const c = r.iterate(a, [], ctx, {}); let n = 0
            const pull = () => c.next().then(s => s.done ? n : (n++, pull()), e => "REJ")
            out.push(pull())
        }
    }
    return out
}

for (const nStr of ns) {
    const N = +nStr
    // ready reference
    const rctx = ctxOf("ref")
    const noRef = pattern === "spliceEntry"
    const ra = noRef ? undefined : build(N, rctx, true, [])
    const refExp = noRef ? "skip" : canon(await r.export(ra, [], rctx))
    const refReaders = noRef ? [] : (await Promise.allSettled(issueReaders(ra, rctx, readers))).map(x => canon(x.value ?? { rejected: x.reason }))
    gc(); const h0 = process.memoryUsage().heapUsed
    const ctx = ctxOf("scale"), held = []
    const t0 = performance.now()
    let a
    try { a = build(N, ctx, false, held) } catch (e) { console.log(N, "THROW build", e.message); continue }
    const rd = issueReaders(a, ctx, readers)
    const t1 = performance.now()
    let idx = held.map((_, i) => i)
    if (order === "rev" || order === "batchrev") idx.reverse()
    else if (order === "shuf") { const R = rng(99); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]] } }
    if (order === "batchrev") { for (const i of idx) held[i]() }
    else for (const i of idx) { held[i](); if ((i & 63) === 0) await new Promise(setImmediate) }
    let got
    if (noRef) { await new Promise(res => setTimeout(res, 50)); const fatal = ctx.execution.fatalError; console.log(`${pattern} ${modeName} ${order} N=${N}`, `issue ${(t1 - t0).toFixed(0)}ms`, fatal ? "FATAL " + (fatal.cause?.message ?? fatal.message).slice(0, 80) : "no fatal"); continue }
    try { got = (await Promise.allSettled(rd)).map(x => canon(x.value ?? { rejected: x.reason })) } catch (e) { got = ["THROW " + e.message] }
    const t2 = performance.now()
    gc(); const h1 = process.memoryUsage().heapUsed
    const exp = canon(await Promise.resolve(r.export(a, [], ctx)).catch(e => ({ rejected: e })))
    const fatal = ctx.execution.fatalError
    console.log(`${pattern} ${modeName} ${order} ${readersArg} N=${N}`.padEnd(48), `issue ${(t1 - t0).toFixed(0)}ms settle ${(t2 - t1).toFixed(0)}ms heapΔ ${((h1 - h0) / 1e6).toFixed(1)}MB`,
        fatal ? "FATAL " + (fatal.cause?.message ?? fatal.message).slice(0, 80) : "", exp === refExp ? "" : "EXPORT-DIFF", JSON.stringify(got) === JSON.stringify(refReaders) ? "" : "READER-DIFF " + JSON.stringify(got).slice(0, 120) + " vs " + JSON.stringify(refReaders).slice(0, 120))
    held.length = 0
}
