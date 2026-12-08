// F7: flat differential — cycles, pending nested Arrays, held/failing depth, ready poison members.
// Same three checks as C1: final == ready reference, checkpoint publications agree with every outcome, no pending.
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, fmt, turns, poisonE } from "./lib.mjs"

const only = process.argv[2]
// Each case: build(P, ctx) -> { recv, depthArgs }, outcomes for P.
const cases = {
    "[A,c,B] c=[P,c] d=Inf": { build: P => { const c = [P]; c.push(c); return { recv: ["A", c, "B"], args: [Infinity] } }, outcomes: ["x", ["y"], "E"] },
    "[A,c,B] c=[X,c] d=P": { build: P => { const c = ["X"]; c.push(c); return { recv: ["A", c, "B"], args: [P] } }, outcomes: [0, 1, 2, Infinity, "E", -1] },
    "[A,B] mutual d=Inf, P in A": { build: P => { const A = ["a"], B = ["b", A]; A.push(B); A.push(P); return { recv: [A, B], args: [Infinity] } }, outcomes: ["p", ["q"], "E"] },
    "[a] a[0]=a d=P": { build: P => { const a = []; a[0] = a; return { recv: [a, "z"], args: [P] } }, outcomes: [0, 3, Infinity, "E"] },
    "[[P],[Q,[R]]] d=Inf": { build: P => ({ recv: [[P], ["Q", ["R"]]], args: [Infinity] }), outcomes: ["p", [], ["p1", ["p2"]], "E"] },
    "[P,[b]] d=1": { build: P => ({ recv: [P, ["b"]], args: [1] }), outcomes: ["p", [], ["p1", "p2"], [[1]], "E"] },
    "[E1,[b],c] d=P": { build: (P, ctx) => ({ recv: [poisonE(ctx, "E1"), ["b"], "c"], args: [P] }), outcomes: [0, 1, "E"] },
    "[[A,B],C] d=P": { build: P => ({ recv: [["A", "B"], "C"], args: [P] }), outcomes: [0, 1, "E", "x"] },
    "[,A,[,B]] d=P": { build: P => { const inner = []; inner[1] = "B"; const a = []; a[1] = "A"; a[2] = inner; a.length = 3; return { recv: a, args: [P] } }, outcomes: [0, 1, Infinity, "E"] },
    "[[[E1]],x] d=P": { build: (P, ctx) => ({ recv: [[[poisonE(ctx, "E1")]], "x"], args: [P] }), outcomes: [0, 1, 2, "E"] },
    "[P] d=0": { build: P => ({ recv: [P, "b"], args: [0] }), outcomes: ["p", ["q"], "E"] },
    "[c,c] c=[c] d=Inf (spec 78)": { build: P => { const c = []; c[0] = c; return { recv: [c, P, c], args: [Infinity] } }, outcomes: ["m", "E"] },
    "[[P]] d=[1]": { build: P => ({ recv: [["a", [P]], "b"], args: [[1]] }), outcomes: ["p", ["q"], "E"] },
}

async function runOne(name, mode, kind, outcome) {
    const ctx = context("F7")
    const X = control(kind, outcome === "E" ? { error: poisonE(ctx, "EP") } : { value: Array.isArray(outcome) ? structuredClone(outcome) : outcome })
    const { recv, args } = cases[name].build(X.input, ctx)
    const a = new r.Chain(recv, ctx, mode)
    const res = new r.Chain(r.run(a, [], "flat", args, ctx, {}), ctx, mode)
    const observe = () => {
        const o = {
            res: track(r.export(res, [], ctx)),
            len: track(r.lookupPath(res, ["length"], ctx)),
            has: track(r.hasError(res, [], ctx)),
            errs: track(r.getErrors(res, [], ctx)),
        }
        for (const i of [0, 1, 2, 5]) o["r" + i] = track(r.export(res, [i], ctx))
        o.hasRecv = track(r.hasError(a, [], ctx))
        return o
    }
    const cp = observe()
    await turns(2)
    const cpShown = Object.fromEntries(Object.entries(cp).map(([k, v]) => [k, show(v)]))
    X.settle()
    await turns(8)
    const fin = observe()
    await turns(5)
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
                    else if (got.cpLate[k] === "<pending>") diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: checkpoint read still pending after settle (fresh=${v})`)
                    else if (v !== ref.fin[k]) diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: ${v} vs ready ${ref.fin[k]}`)
                    if (got.cpLate[k] !== "<pending>" && got.cpLate[k] !== v) diffs.push(`${kind} ${JSON.stringify(outcome)} ${k}: checkpoint read ${got.cpLate[k]} vs fresh ${v}`)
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
        const held = cases[name].outcomes.map(o => `${JSON.stringify(o)}=>${JSON.stringify(outs[JSON.stringify(o) + "/native"]?.cp)}`).join("\n      ")
        lines.push(`${name} ${MODE_NAME[mode]}:\n      ${ex}\n   held(native):\n      ${held}`)
        if (diffs.length) { problems++; lines.push("   DIFF " + [...new Set(diffs)].join("\n   DIFF ")) }
    }
}
console.log(lines.join("\n"))
console.log(`done ${total} runs, ${problems} problem groups`)
