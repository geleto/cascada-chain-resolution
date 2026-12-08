// K1: capacity near MAX (2**32-1) with held controls. Receivers are sparse host Arrays of length MAX-k.
// Ready vs delayed differential + premature publication + pending-after-settle, observations limited to
// length, a few points near the end, hasError and getErrors (no full export).
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, fmt, turns, poisonE } from "./lib.mjs"

const only = process.argv[2]
const MAX = 2 ** 32 - 1
const M = { mutationScopeDepth: 0 }
const big = (k, tail = "T") => { const a = []; a.length = MAX - k; if (MAX - k > 0) a[MAX - k - 1] = tail; return a }
const cases = {
    "full.push!(P)": { build: P => ({ recv: big(0), m: "push", args: [P], bang: true }), outcomes: ["p", "E"] },
    "full-1.push!(P,Q)": { build: P => ({ recv: big(1), m: "push", args: [P, "q"], bang: true }), outcomes: ["p", "E"] },
    "full-1.push!(P)": { build: P => ({ recv: big(1), m: "push", args: [P], bang: true }), outcomes: ["p", "E"] },
    "full.concat(P)": { build: P => ({ recv: big(0), m: "concat", args: [P] }), outcomes: [[], ["x"], "s", "E"] },
    "full-2.concat(P)": { build: P => ({ recv: big(2), m: "concat", args: [P] }), outcomes: [[], ["x"], ["x", "y", "z"], "E"] },
    "full.splice!(P,1,'i')": { build: P => ({ recv: big(0), m: "splice", args: [P, 1, "i"], bang: true }), outcomes: [0, MAX - 1, MAX, "E"] },
    "full.splice!(0,P,'i')": { build: P => ({ recv: big(0), m: "splice", args: [0, P, "i"], bang: true }), outcomes: [0, 1, "E"] },
    "full.toSpliced(P,0,'i')": { build: P => ({ recv: big(0), m: "toSpliced", args: [P, 0, "i"] }), outcomes: [0, "E"] },
    "full.unshift!(P)": { build: P => ({ recv: big(0), m: "unshift", args: [P], bang: true }), outcomes: ["u", "E"] },
    "full-1.flat(P)": { build: P => { const a = big(1); a[0] = ["n1", "n2"]; return { recv: a, m: "flat", args: [P] } }, outcomes: [0, 1, "E"] },
    "full.with(P,'w')": { build: P => ({ recv: big(0), m: "with", args: [P, "w"] }), outcomes: [MAX - 1, -1, MAX, "E"] },
    "full.copyWithin!(0,P)": { build: P => ({ recv: big(0), m: "copyWithin", args: [0, P], bang: true }), outcomes: [MAX - 1, 0, "E"] },
    "full.fill!(P,-2)": { build: P => ({ recv: big(0), m: "fill", args: [P, -2], bang: true }), outcomes: ["f", "E"] },
    "full.slice(P)": { build: P => ({ recv: big(0), m: "slice", args: [P] }), outcomes: [-2, 0, "E"] },
    "full.indexOf('T',P)": { build: P => ({ recv: big(0), m: "indexOf", args: ["T", P] }), outcomes: [-1, -5, 0, "E"] },
    "full.lastIndexOf(undefined,P)": { build: P => ({ recv: big(0), m: "lastIndexOf", args: [undefined, P] }), outcomes: [-1, 5, "E"] },
    "full.at(P)": { build: P => ({ recv: big(0), m: "at", args: [P] }), outcomes: [-1, -2, "E"] },
    "full.pop!()+P push": { build: P => ({ recv: big(0), m: "pop", args: [], bang: true, then: ["push", [P]] }), outcomes: ["p", "E"] },
    "full-1.concat([P])": { build: P => ({ recv: big(1), m: "concat", args: [[P]] }), outcomes: ["x", "E"] },
    "full.toReversed()+P": { build: P => ({ recv: big(0), m: "toReversed", args: [], then: ["with", [P, "w"]] }), outcomes: [0, "E"] },
}

async function runOne(name, mode, kind, outcome) {
    const ctx = context("K1")
    const X = control(kind, outcome === "E" ? { error: poisonE(ctx, "EP") } : { value: Array.isArray(outcome) ? outcome.slice() : outcome })
    const { recv, m, args, bang, then } = cases[name].build(X.input, ctx)
    const a = new r.Chain(recv, ctx, mode)
    let res = new r.Chain(r.run(a, [], m, args, ctx, bang ? M : {}), ctx, mode)
    if (then) res = new r.Chain(r.run(bang ? a : res, [], then[0], then[1], ctx, then[0] === "push" ? M : {}), ctx, mode)
    const target = then?.[0] === "push" ? a : res
    const observe = () => {
        const o = {
            res: track(r.lookupPath(res, [], ctx), v => v !== null && typeof v === "object" && !(v instanceof Error) ? "[obj]" : fmt(v)),
            len: track(r.lookupPath(target, ["length"], ctx)),
            has: track(r.hasError(target, [], ctx)),
            errs: track(r.getErrors(target, [], ctx)),
            recvLen: track(r.lookupPath(a, ["length"], ctx)),
            recvHas: track(r.hasError(a, [], ctx)),
        }
        for (const i of [0, 1, MAX - 2, MAX - 1, MAX]) o["t" + (i > 10 ? "M" + (i - MAX) : i)] = track(r.export(target, [i], ctx))
        if (bang) for (const i of [0, MAX - 2, MAX - 1, MAX, MAX + 1]) o["a" + (i > 10 ? "M" + (i - MAX) : i)] = track(r.export(a, [i], ctx))
        if (bang) o.aErrs = track(r.getErrors(a, [], ctx))
        return o
    }
    const cp = observe()
    await turns(2)
    const cpShown = Object.fromEntries(Object.entries(cp).map(([k, v]) => [k, show(v)]))
    X.settle()
    await turns(8)
    const fin = observe()
    await turns(4)
    return { cp: cpShown, cpLate: Object.fromEntries(Object.entries(cp).map(([k, v]) => [k, show(v)])), fin: Object.fromEntries(Object.entries(fin).map(([k, v]) => [k, show(v)])) }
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
            catch (e) { outs[key] = { crash: String(e?.stack ?? e).split("\n").slice(0, 3).join(" / ") } }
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
                    else if (got.cpLate[k] === "<pending>") diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: checkpoint read still pending after settle (fresh ${v})`)
                    else if (v !== ref.fin[k]) diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: ${v} vs ready ${ref.fin[k]}`)
                    if (got.cpLate[k] !== "<pending>" && got.cpLate[k] !== v) diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: checkpoint ${got.cpLate[k]} vs fresh ${v}`)
                }
                if (kind === "native" || kind === "ordered") for (const [k, v] of Object.entries(got.cp)) {
                    if (v === "<pending>") continue
                    for (const o2 of cases[name].outcomes) {
                        const ref2 = outs[JSON.stringify(o2) + "/ready"]
                        if (ref2?.fin && ref2.fin[k] !== v) diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: published ${v} while held, but outcome ${JSON.stringify(o2)} gives ${ref2.fin[k]}`)
                    }
                }
            }
        }
        const ex = cases[name].outcomes.map(o => `${JSON.stringify(o)}=>${JSON.stringify(outs[JSON.stringify(o) + "/ready"].fin)}`).join("\n      ")
        lines.push(`${name} ${MODE_NAME[mode]}:\n      ${ex}`)
        if (diffs.length) { problems++; lines.push("   DIFF " + [...new Set(diffs)].join("\n   DIFF ")) }
    }
}
console.log(lines.join("\n"))
console.log(`done ${total} runs, ${problems} problem groups`)
