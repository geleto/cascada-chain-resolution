// J1: join / toString differential with a held control P in an element, nested element, or separator.
// Checks: ready reference vs sync/native/ordered; checkpoint publication agrees with every outcome; no pending
// after settle; healthy ready results compared with native.
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, fmt, turns, poisonE } from "./lib.mjs"

const only = process.argv[2]
const nativeErr = new Error("native-data")
const cases = {
    "[a,P,c].join()": { build: P => ({ recv: ["a", P, "c"], m: "join", args: [] }), outcomes: ["b", 1, null, undefined, [], ["x", ["y"]], "BIG", true, "E", "SYM", "REC", "NERR"] },
    "[a,[P,c]].join(-)": { build: P => ({ recv: ["a", [P, "c"]], m: "join", args: ["-"] }), outcomes: ["b", "E", ["q"], "SYM"] },
    "[a,b].join(P)": { build: P => ({ recv: ["a", "b"], m: "join", args: [P] }), outcomes: ["+", undefined, null, 3, ["s", "t"], "E", "SYM", "REC"] },
    "[].join(P)": { build: P => ({ recv: [], m: "join", args: [P] }), outcomes: ["+", "E", "SYM"] },
    "[a].join(P)": { build: P => ({ recv: ["a"], m: "join", args: [P] }), outcomes: ["+", "E", "SYM"] },
    "[,a,,].join(P)": { build: P => { const x = []; x[1] = "a"; x.length = 3; return { recv: x, m: "join", args: [P] } }, outcomes: ["+", "E"] },
    "cyc [a,c,P] c=self": { build: P => { const c = ["a"]; c.push(c); c.push(P); return { recv: c, m: "join", args: [] } }, outcomes: ["z", "E", ["w"]] },
    "[E1,P].join()": { build: (P, ctx) => ({ recv: [poisonE(ctx, "E1"), P], m: "join", args: [] }), outcomes: ["z", "E"] },
    "[a,P].toString()": { build: P => ({ recv: ["a", P], m: "toString", args: [] }), outcomes: ["b", "E", ["x", "y"], "SYM"] },
    "[E1].join(P)": { build: (P, ctx) => ({ recv: [poisonE(ctx, "E1")], m: "join", args: [P] }), outcomes: ["+", "E"] },
    "[a,b].join(P) P=[E]": { build: (P, ctx) => ({ recv: ["a", "b"], m: "join", args: [[P]] }), outcomes: ["s", "E"] },
}
const materialize = (o, ctx) => o === "BIG" ? 2n : o === "SYM" ? Symbol.for("s") : o === "REC" ? { k: 1 } : o === "NERR" ? nativeErr : Array.isArray(o) ? structuredClone(o) : o

async function runOne(name, mode, kind, outcome) {
    const ctx = context("J1")
    const X = control(kind, outcome === "E" ? { error: poisonE(ctx, "EP") } : { value: materialize(outcome, ctx) })
    const { recv, m, args } = cases[name].build(X.input, ctx)
    const a = new r.Chain(recv, ctx, mode)
    const res = new r.Chain(r.run(a, [], m, args, ctx, {}), ctx, mode)
    const observe = () => ({ res: track(r.export(res, [], ctx)), has: track(r.hasError(res, [], ctx)), errs: track(r.getErrors(res, [], ctx)) })
    const cp = observe()
    await turns(2)
    const cpShown = Object.fromEntries(Object.entries(cp).map(([k, v]) => [k, show(v)]))
    X.settle()
    await turns(8)
    const fin = observe()
    await turns(4)
    return { cp: cpShown, cpLate: Object.fromEntries(Object.entries(cp).map(([k, v]) => [k, show(v)])), fin: Object.fromEntries(Object.entries(fin).map(([k, v]) => [k, show(v)])) }
}
function native(name, outcome) {
    if (outcome === "E") return undefined
    const { recv, m, args } = cases[name].build(materialize(outcome), { execution: new r.Execution() })
    const seen = new Set(), poisoned = v => { if (v instanceof Error) return v !== nativeErr; if (!Array.isArray(v) || seen.has(v)) return false; seen.add(v); return v.some(poisoned) }
    if (poisoned(recv) || poisoned(args)) return undefined
    try { return fmt(recv[m](...args)) } catch (e) { return "THROW " + e.message }
}

let problems = 0, total = 0
const lines = []
for (const name of Object.keys(cases)) {
    if (only && !name.includes(only)) continue
    for (const mode of MODES) {
        const outs = {}
        for (const outcome of cases[name].outcomes) for (const kind of KINDS) {
            total++
            const key = JSON.stringify(outcome) + "/" + kind
            try { outs[key] = await runOne(name, mode, kind, outcome) }
            catch (e) { outs[key] = { crash: String(e?.stack ?? e).split("\n").slice(0, 2).join(" / ") } }
        }
        const diffs = []
        for (const outcome of cases[name].outcomes) {
            const ref = outs[JSON.stringify(outcome) + "/ready"]
            if (ref.crash) { diffs.push(`crash ready ${JSON.stringify(outcome)}: ${ref.crash}`); continue }
            for (const kind of KINDS) {
                const got = outs[JSON.stringify(outcome) + "/" + kind]
                if (got.crash) { diffs.push(`crash ${kind} ${JSON.stringify(outcome)}: ${got.crash}`); continue }
                for (const [k, v] of Object.entries(got.fin)) {
                    if (v === "<pending>") diffs.push(`${kind} ${JSON.stringify(outcome)} ${k} pending after settle`)
                    else if (got.cpLate[k] === "<pending>") diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: checkpoint read still pending`)
                    else if (v !== ref.fin[k]) diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: ${v} vs ready ${ref.fin[k]}`)
                }
                if (kind === "native" || kind === "ordered") for (const [k, v] of Object.entries(got.cp)) {
                    if (v === "<pending>") continue
                    for (const o2 of cases[name].outcomes) {
                        const ref2 = outs[JSON.stringify(o2) + "/ready"]
                        if (ref2?.fin && ref2.fin[k] !== v) diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: published ${v} while held, but outcome ${JSON.stringify(o2)} gives ${ref2.fin[k]}`)
                    }
                }
            }
            const nat = native(name, outcome)
            if (nat !== undefined && !nat.startsWith("THROW") && nat !== ref.fin.res) diffs.push(`native mismatch ${JSON.stringify(outcome)}: ours ${ref.fin.res} native ${nat}`)
            if (nat?.startsWith("THROW") && !ref.fin.res.startsWith("REJECT")) diffs.push(`native throws ${JSON.stringify(outcome)}: ours ${ref.fin.res} native ${nat}`)
        }
        const ex = cases[name].outcomes.map(o => `${JSON.stringify(o)}=>${outs[JSON.stringify(o) + "/ready"].fin?.res}`).join(" ; ")
        lines.push(`${name} ${MODE_NAME[mode]}: ${ex}`)
        if (diffs.length) { problems++; lines.push("   DIFF " + [...new Set(diffs)].join("\n   DIFF ")) }
    }
}
console.log(lines.join("\n"))
console.log(`done ${total} runs, ${problems} problem groups`)
