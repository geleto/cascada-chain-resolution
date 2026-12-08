// Finding A witness: a rear point read issued after each push! behind an open concat walks the whole
// append history on every issuance (streaming modes).
//
//   a = Chain(Chain(["a"]).concat(P))      P held
//   repeat N: a.push!("p"+i); a.at(-1)     every read must answer "p"+i once P settles
//   P <- ["k"]
//
// Prediction recorded before the run: read-issuance time grows ~4x per doubling (quadratic total) in
// Unordered and Sequential; the opposites (no reader, at(0), Complete mode, closed concat) grow ~2x.
// usage: SRC=<checkout> node fA-atlast.mjs [sizes=100,200,400]
import { r, context, turns, track } from "../probes/lib.mjs"

const M = { mutationScopeDepth: 0 }
const now = () => performance.now()
const variants = {
    "witness at(-1)": { read: -1 },
    "witness at(-2)": { read: -2 },
    "opposite: no reader": { read: null },
    "opposite: at(0)": { read: 0 },
    "opposite: closed concat": { read: -1, closed: true },
}
async function measure(v, N, mode) {
    const ctx = context("fA"), d = Promise.withResolvers()
    const a = new r.Chain(r.run(new r.Chain(["a"], ctx, mode), [], "concat", [v.closed ? ["k"] : d.promise], ctx, {}), ctx, mode)
    let tRead = 0, tPush = 0
    const reads = []
    for (let i = 0; i < N; i++) {
        let t = now(); r.run(a, [], "push", ["p" + i], ctx, M); tPush += now() - t
        if (v.read !== null) { t = now(); reads.push(track(r.run(a, [], "at", [v.read], ctx, {}))); tRead += now() - t }
    }
    d.resolve(["k"])
    await turns(20)
    const want = i => v.read === -1 ? "p" + i : v.read === 0 ? "a" : i ? "p" + (i - 1) : "k"
    const wrong = reads.filter((x, i) => !x.done || x.value !== want(i)).length
    return { tRead, tPush, wrong }
}
function quadratic(N) { const t0 = now(); let x = 0; for (let i = 0; i < N * 30; i++) for (let j = 0; j < N * 30; j++) x += i ^ j; return now() - t0 }
const sizes = (process.argv[2] ?? "100,200,400").split(",").map(Number)
console.log("positive control (deliberately quadratic loop): " + sizes.map(n => `${n}:${quadratic(n).toFixed(1)}ms`).join(" "))
let failed = false
for (const modeName of ["Unordered", "Sequential", "Complete"]) for (const [name, v] of Object.entries(variants)) {
    if (modeName === "Complete" && name !== "witness at(-1)") continue
    await measure(v, 16, r.CHAIN_MODE[modeName])
    const rows = []
    for (const N of sizes) rows.push([N, await measure(v, N, r.CHAIN_MODE[modeName])])
    const tot = m => m.tRead + m.tPush
    console.log(`${modeName.padEnd(10)} ${name.padEnd(26)} ` + rows.map(([n, m]) => `N=${n} push=${m.tPush.toFixed(0)}ms read=${m.tRead.toFixed(0)}ms wrong=${m.wrong}`).join(" ; ") +
        ` | x${sizes.at(-1) / sizes[0]} size -> x${(tot(rows.at(-1)[1]) / Math.max(tot(rows[0][1]), 0.5)).toFixed(1)} time`)
    // Fail when a witness read's issuance time grows at least 2x faster than linear over the size range.
    const readRatio = rows.at(-1)[1].tRead / Math.max(rows[0][1].tRead, 0.5)
    if (name.startsWith("witness") && rows.at(-1)[1].tRead > 200 && readRatio > 2 * (sizes.at(-1) / sizes[0])) failed = true
    if (rows.some(([, m]) => m.wrong)) failed = true
}
console.log(failed ? "FAIL: superlinear rear-point issuance (or wrong values)" : "PASS")
process.exitCode = failed ? 1 : 0
