// F5: N reverse! calls on a three-slot Array behind an open concat cost O(N^2) at issuance.
// a = Chain(Chain(["A","B"]).concat(P)); repeat N: reverse!(); P <- ["K"]; export(a) == [A,B,K] or [K,B,A].
// Output size is fixed; only history length N varies. Positive control: a deliberately quadratic loop.
// Opposites: no open concat (ready receiver); Complete mode; fill!("F",0,1) steps on the same open concat.
import { r, ctxOf, turns, M, cpu, quadratic, box, show } from "./w.mjs"
const sizes = (process.argv[3] ?? "200,400,800").split(",").map(Number)
async function issue(mode, N, { open = true, step = "reverse" } = {}) {
    const ctx = ctxOf("f5"), P = Promise.withResolvers()
    const base = new r.Chain(["A", "B"], ctx, mode)
    const a = open ? new r.Chain(r.run(base, [], "concat", [P.promise], ctx, {}), ctx, mode) : base
    const t = cpu()
    for (let i = 0; i < N; i++) step === "reverse" ? r.run(a, [], "reverse", [], ctx, M) : r.run(a, [], "fill", ["F", 0, 1], ctx, M)
    const ms = cpu() - t
    P.resolve(["K"])
    const out = box(r.export(a, [], ctx))
    await turns(10)
    return { ms, out: show(out) }
}
const row = async (label, f) => {
    const m = []
    for (const N of sizes) m.push([N, await f(N)])
    const ratio = (m.at(-1)[1].ms / Math.max(m[0][1].ms, 1)).toFixed(1)
    console.log(`${label.padEnd(44)} ${m.map(([n, x]) => `N=${n}: ${x.ms.toFixed(0)} ms`).join("  ")}  x${ratio} over ${sizes.at(-1) / sizes[0]}x N  -> ${m.at(-1)[1].out}`)
}
console.log(`${"positive control (quadratic loop)".padEnd(44)} ${sizes.map(n => `N=${n}: ${quadratic(n).toFixed(0)} ms`).join("  ")}`)
const { Sequential, Unordered, Complete } = r.CHAIN_MODE
await row("Unordered reverse! behind open concat", N => issue(Unordered, N))
await row("Sequential reverse! behind open concat", N => issue(Sequential, N))
await row("opposite: Unordered reverse!, no open concat", N => issue(Unordered, N, { open: false }))
await row("opposite: Complete reverse! behind open concat", N => issue(Complete, N))
await row("opposite: Unordered fill! behind open concat", N => issue(Unordered, N, { step: "fill" }))
