// H2: reduction of gx seed 41063 (fatal TypeError in Unordered toSpliced with held start and held payload).
// usage: node h2-fatal.mjs [verbose]
import { r, context, turns, track, show, OrderedThenable } from "./lib.mjs"

const verbose = process.argv[2] === "verbose"
function held(kind) {
    if (kind === "native") { const d = Promise.withResolvers(); d.promise.catch(() => {}); return { input: d.promise, ok: v => d.resolve(v), fail: e => d.reject(e) } }
    const t = new OrderedThenable(); return { input: t, ok: v => t.resolve(v), fail: e => t.reject(e) }
}
async function run(c) {
    const ctx = context("h2"), mode = r.CHAIN_MODE[c.mode ?? "Unordered"]
    const E = r.validationError("C0", ctx, r.ERROR_KIND.OperationInputFailed)
    const S = held(c.kinds?.[0] ?? "native"), P = held(c.kinds?.[1] ?? "native")
    const a = new r.Chain(c.init ? c.init() : ["a", "b", "a", "b"], ctx, mode)
    const args = [c.readyStart ?? S.input, c.count ?? 3, ...(c.noPayload ? [] : [c.readyPayload ?? P.input]), ...(c.extra ?? ["x"])]
    const out = new r.Chain(r.run(a, [], c.method ?? "toSpliced", args, ctx, {}), ctx, mode)
    const obs = c.read === null ? null : track(r.export(out, [c.read ?? 4], ctx))
    const fin = track(r.export(out, [], ctx))
    await turns(2)
    const steps = c.order ?? ["P", "S"]
    for (const s of steps) {
        if (s === "P" && c.readyPayload === undefined && !c.noPayload) P.ok(c.payload ?? "r")
        if (s === "S" && c.readyStart === undefined) (c.startValue === undefined ? S.fail(E) : S.ok(c.startValue))
        await turns(3)
    }
    await turns(4)
    const fatal = ctx.execution.fatalError
    if (fatal && verbose) console.log("   fatal cause stack:\n     " + String(fatal.cause?.stack ?? fatal.stack).split("\n").slice(0, 14).join("\n     "))
    return `obs=${obs ? show(obs) : "-"} final=${show(fin)} fatal=${fatal ? (fatal.cause?.message ?? fatal.message) : "none"}`
}
const cases = {
    "witness: toSpliced(S,3,P,'x'), P<-'r' then S rejects": {},
    "S rejects first, then P": { order: ["S", "P"] },
    "ordered thenables": { kinds: ["ordered", "ordered"] },
    "no read issued": { read: null },
    "read index 0": { read: 0 },
    "ready payload 'r' (opposite)": { readyPayload: "r", order: ["S"] },
    "no inserted payload P (opposite?)": { noPayload: true, order: ["S"] },
    "no 'x' extra": { extra: [] },
    "count 0": { count: 0 },
    "count 1": { count: 1 },
    "start resolves -3 (healthy)": { startValue: -3 },
    "start resolves 0 (healthy)": { startValue: 0 },
    "Sequential mode": { mode: "Sequential" },
    "Complete mode": { mode: "Complete" },
    "splice (observational)": { method: "splice" },
    "init [a] (shorter)": { init: () => ["a"] },
}
for (const [name, c] of Object.entries(cases)) console.log(`${name.padEnd(44)} ${await run(c)}`)
if (verbose) { console.log("--- witness, verbose"); await run({}) }
