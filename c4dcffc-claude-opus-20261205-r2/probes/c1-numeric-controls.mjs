// C1: Array-valued numeric controls (numericControl / PendingNumericError / requiredFailureEvidence).
// Each case: receiver, method, args with one control template containing held P (and maybe ready E1).
// Delivery: ready (reference), sync, native, ordered. Outcomes of P listed per template.
// Checks: (a) final observations equal ready reference for the same outcome;
//         (b) any observation settled at the checkpoint (P held) equals the ready final for EVERY outcome
//             (premature publication) ;
//         (c) nothing pending after settlement.
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, fmt, turns, poisonE } from "./lib.mjs"

const only = process.argv[2]
const M = { mutationScopeDepth: 0 }
// Control templates: build(P, E1) -> argument value. outcomes: values for P ("E" means reject).
const templates = {
    "[P]": { build: (P) => [P], outcomes: [1, -1, "x", "E", [2], undefined] },
    "[E1,P]": { build: (P, E1) => [E1, P], outcomes: [1, "E"] },
    "[P,E1]": { build: (P, E1) => [P, E1], outcomes: [1, "E"] },
    "[[P]]": { build: (P) => [[P]], outcomes: [2, "E", "y"] },
    "[[E1],P]": { build: (P, E1) => [[E1], P], outcomes: [3, "E"] },
    "P": { build: (P) => P, outcomes: [1, -2, "E", [1], [poisonMarker()]] },
}
function poisonMarker() { return "E-inner" }
const receivers = {
    abcd: () => ["a", "b", "c", "d"],
    empty: () => [],
    one: () => ["a"],
    nest: () => ["a", ["b", ["c", ["d"]]]],
}
const ops = [
    ["at", r => [r]], ["with", r => [r, "z"]],
    ["slice", r => [r]], ["slice", r => [1, r]],
    ["splice!", r => [r, 1]], ["splice!", r => [1, r]], ["splice!", r => [r, 0, "q"]], ["toSpliced", r => [r, 1, "q"]], ["toSpliced", r => [0, r]],
    ["fill!", r => ["f", r]], ["fill!", r => ["f", 1, r]], ["fill", r => ["f", r, 2]],
    ["copyWithin!", r => [r, 1]], ["copyWithin!", r => [0, r]], ["copyWithin!", r => [0, 1, r]],
    ["flat", r => [r]],
    ["indexOf", r => ["c", r]], ["lastIndexOf", r => ["c", r]], ["includes", r => ["c", r]], ["includes", r => ["zz", r]], ["indexOf", r => ["a", r]],
]

async function runOne({ recvName, opIndex, tplName, mode, kind, outcome }) {
    const ctx = context("C1")
    const [method0, mkArgs] = ops[opIndex]
    const bang = method0.endsWith("!"), method = method0.replace("!", "")
    const E1 = poisonE(ctx, "E1")
    let val = outcome === "E" ? undefined : outcome === "E-inner" ? undefined : outcome
    if (Array.isArray(outcome)) val = outcome.map(v => v === "E-inner" ? poisonE(ctx, "Einner") : v)
    const X = control(kind, outcome === "E" ? { error: poisonE(ctx, "EP") } : { value: val })
    const arg = templates[tplName].build(X.input, E1)
    const a = new r.Chain(receivers[recvName](), ctx, mode)
    const raw = r.run(a, [], method, mkArgs(arg), ctx, bang ? M : {})
    const res = new r.Chain(raw, ctx, mode)
    const observe = () => ({
        res: track(r.export(res, [], ctx)),
        resHas: track(r.hasError(res, [], ctx)),
        resErrs: track(r.getErrors(res, [], ctx)),
        recv: track(r.export(a, [], ctx)),
        recvHas: track(r.hasError(a, [], ctx)),
    })
    const cp = observe()
    await turns(2)
    const cpShown = Object.fromEntries(Object.entries(cp).map(([k, v]) => [k, show(v)]))
    X.settle()
    await turns(6)
    const fin = observe()
    await turns(4)
    return { cp: cpShown, cpLate: Object.fromEntries(Object.entries(cp).map(([k, v]) => [k, show(v)])), fin: Object.fromEntries(Object.entries(fin).map(([k, v]) => [k, show(v)])) }
}

let problems = 0, total = 0
const lines = []
for (const recvName of Object.keys(receivers)) for (let opIndex = 0; opIndex < ops.length; opIndex++) for (const tplName of Object.keys(templates)) {
    const label = `${recvName}.${ops[opIndex][0]}(${ops[opIndex][1]("#").map(v => v === "#" ? tplName : JSON.stringify(v)).join(",")})`
    if (only && !label.includes(only)) continue
    for (const mode of MODES) {
        const outs = {}
        for (const outcome of templates[tplName].outcomes) for (const kind of KINDS) {
            total++
            const key = JSON.stringify(outcome) + "/" + kind
            try { outs[key] = await runOne({ recvName, opIndex, tplName, mode, kind, outcome }) }
            catch (e) { outs[key] = { crash: String(e?.stack ?? e).split("\n").slice(0, 2).join(" / ") } }
        }
        const diffs = []
        for (const outcome of templates[tplName].outcomes) {
            const ref = outs[JSON.stringify(outcome) + "/ready"]
            if (ref.crash) { diffs.push(`crash ready ${JSON.stringify(outcome)}: ${ref.crash}`); continue }
            for (const kind of KINDS) {
                const got = outs[JSON.stringify(outcome) + "/" + kind]
                if (got.crash) { diffs.push(`crash ${kind} ${JSON.stringify(outcome)}: ${got.crash}`); continue }
                for (const [k, v] of Object.entries(got.fin)) {
                    if (v === "<pending>") diffs.push(`${kind} ${JSON.stringify(outcome)} ${k} pending after settle`)
                    else if (got.cpLate[k] === "<pending>") diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: checkpoint read still pending after settle (fresh=${v})`)
                    else if (v !== ref.fin[k]) diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: ${v} vs ready ${ref.fin[k]}`)
                }
                if (kind === "native" || kind === "ordered") for (const [k, v] of Object.entries(got.cp)) {
                    if (v === "<pending>") continue
                    for (const o2 of templates[tplName].outcomes) {
                        const ref2 = outs[JSON.stringify(o2) + "/ready"]
                        if (ref2?.fin && ref2.fin[k] !== v) diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: published ${v} while held, but outcome ${JSON.stringify(o2)} gives ${ref2.fin[k]}`)
                    }
                }
            }
        }
        const ex = templates[tplName].outcomes.map(o => `${JSON.stringify(o)}=>${JSON.stringify(outs[JSON.stringify(o) + "/ready"].fin)}`).join(" ; ")
        lines.push(`${label} ${MODE_NAME[mode]}: ${ex}`)
        if (diffs.length) { problems++; lines.push("   DIFF " + [...new Set(diffs)].join("\n   DIFF ")) }
    }
}
console.log(lines.join("\n"))
console.log(`done ${total} runs, ${problems} problem groups`)
