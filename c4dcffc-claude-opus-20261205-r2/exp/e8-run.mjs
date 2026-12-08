import util from "node:util"
const { r, context, track, show } = await import("../probes/lib.mjs")
const mode = r.CHAIN_MODE[process.argv[2] ?? "Sequential"]
const withObserver = process.argv[3] !== "noobs"
const ctx = context("fG"), d = Promise.withResolvers()
const b = new r.Chain(r.run(new r.Chain(["a", "b", "c", "d"], ctx, mode), [], "toSpliced", [-1, d.promise, "b"], ctx, {}), ctx, mode)
r.run(b, [], "copyWithin", [-1, 2], ctx, { mutationScopeDepth: 0 })
const c = new r.Chain(r.run(b, [], "toReversed", [], ctx, {}), ctx, mode)
const obs = withObserver && track(r.run(c, [], "indexOf", ["x"], ctx, {}))
const mark = (globalThis.__waits ?? []).length
const out = track(r.export(c, [], ctx))
const markExport = (globalThis.__waits ?? []).length
d.resolve(1)
const state = v => { const s = util.inspect(v, { depth: 0 }); return s.includes("<pending>") ? "PENDING" : s.includes("<rejected>") ? "rejected" : s.startsWith("Promise") ? "fulfilled" : "thenable:" + (v?.constructor?.name) }
process.on("beforeExit", () => {
    console.log(`indexOf=${obs ? show(obs) : "-"} export=${show(out)}; waits before export: ${mark}, by export issuance: ${markExport - mark}`)
    for (const [i, w] of (globalThis.__waits ?? []).entries()) {
        if (w.called) continue
        console.log(`${i}${i >= mark && i < markExport ? " [export]" : ""} value=${state(w.value)} out=${w.out === undefined ? "-" : state(w.out)} owner=${w.owner ? (w.owner.open ? "open" : "closed") : "-"}\n    ${w.at}`)
    }
    process.removeAllListeners("beforeExit")
})
