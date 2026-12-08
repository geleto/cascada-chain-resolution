// Finding H witness: a bounded includes over an Unordered toSpliced with a held start and a held inserted
// payload fails the whole execution with an internal TypeError when the payload settles and the start rejects.
//
//   c = Chain(Chain(["a","b","a","b"], Unordered).toSpliced(S, 3, P, "x"))   S, P held
//   c.includes("k", 4)
//   P <- "q";  S rejects E
//   expect: includes -> E (poison), execution live; actual: execution fatal "Cannot read properties of undefined"
//
// Prediction recorded before the run: fatal in Unordered for the witness; no fatal in the opposites.
// usage: SRC=<checkout> node fH-includes-fatal.mjs        (exit 1 while any witness row is fatal)
import { r, context, turns, track, show, OrderedThenable } from "../probes/lib.mjs"

function held(kind) {
    if (kind === "native") { const d = Promise.withResolvers(); d.promise.catch(() => {}); return { input: d.promise, ok: v => d.resolve(v), fail: e => d.reject(e) } }
    const t = new OrderedThenable(); return { input: t, ok: v => t.resolve(v), fail: e => t.reject(e) }
}
async function run(c, kinds) {
    const ctx = context("fH"), mode = r.CHAIN_MODE[c.mode ?? "Unordered"]
    const E = r.validationError("S", ctx, r.ERROR_KIND.OperationInputFailed)
    const S = held(kinds[0]), P = held(kinds[1])
    const a = new r.Chain(["a", "b", "a", "b"], ctx, mode)
    const res = new r.Chain(r.run(a, [], "toSpliced", [S.input, 3, c.readyPayload ? "q" : P.input, "x"], ctx, {}), ctx, mode)
    const q = track(r.run(res, [], c.method ?? "includes", c.args ?? ["k", 4], ctx, {}))
    await turns(2)
    for (const step of c.order ?? ["P", "S"]) {
        if (step === "P" && !c.readyPayload) P.ok("q")
        if (step === "S") c.startValue === undefined ? S.fail(E) : S.ok(c.startValue)
        await turns(3)
    }
    await turns(4)
    const fatal = ctx.execution.fatalError
    return { fatal: Boolean(fatal), text: `result=${show(q)} fatal=${fatal ? (fatal.cause?.message ?? fatal.message) : "none"}` }
}
const cases = {
    "witness": { witness: true },
    "witness, Sequential": { mode: "Sequential", witness: true },
    "witness, Complete": { mode: "Complete", witness: true },
    "opposite: start rejects before payload": { order: ["S", "P"] },
    "opposite: ready payload": { readyPayload: true, order: ["S"] },
    "opposite: start resolves 0": { startValue: 0 },
    "opposite: includes without fromIndex": { args: ["k"] },
    "variant: indexOf('k', 4)": { method: "indexOf" },
    "variant: lastIndexOf('k', 4)": { method: "lastIndexOf" },
    "variant: includes('k', 1)": { args: ["k", 1] },
}
let failed = false
for (const [name, c] of Object.entries(cases)) {
    const rows = []
    for (const kinds of [["native", "native"], ["ordered", "ordered"], ["native", "ordered"], ["ordered", "native"]]) {
        const res = await run(c, kinds)
        rows.push(`${kinds}: ${res.text}`)
        if (res.fatal && c.witness) failed = true
    }
    console.log(`${name}\n   ${[...new Set(rows.map(x => x.replace(/^[a-z,]+: /, "")))].length === 1 ? "all kinds: " + rows[0].replace(/^[a-z,]+: /, "") : rows.join("\n   ")}`)
}
console.log(failed ? "FAIL: execution became fatal" : "PASS")
process.exitCode = failed ? 1 : 0
