// Generated Array program oracle.
//  - reference: every control ready (value or ready poison), for EVERY outcome vector of the held controls
//  - delayed: controls delivered sync/native/ordered, settled one at a time in random order
//  - checks: (1) final observations equal the reference for that vector
//            (2) a probe settled while control set U was unsettled must have the same reference answer for
//                every vector agreeing on the settled controls (premature publication)
//            (3) nothing pending after all controls settle (stall)
// usage: node gx.mjs <firstSeed> <count> [--verbose] [--seed=N]
import { r, MODES, MODE_NAME, context, turns, fmt, OrderedThenable, ready, rejected } from "./lib.mjs"

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

const FAIL = { fail: true }
// ---------- program generation ----------
function genProgram(seed) {
    const R = rng(seed)
    const pick = a => a[Math.floor(R() * a.length)]
    const int = (lo, hi) => lo + Math.floor(R() * (hi - lo + 1))
    const controls = []
    const ctl = (domain) => { controls.push(domain); return { ctl: controls.length - 1 } }
    const numArg = (lo, hi) => R() < 0.45 && controls.length < 3 ? ctl(uniq([int(lo, hi), int(lo, hi), R() < 0.5 ? FAIL : int(lo, hi)])) : int(lo, hi)
    const payload = () => R() < 0.2 && controls.length < 3 ? ctl(uniq([pick(["p", "q"]), R() < 0.5 ? FAIL : "r"])) : pick(["a", "b", "x", "y", undefined])
    const initial = () => {
        const n = int(0, 5), arr = []
        for (let i = 0; i < n; i++) {
            const k = R()
            if (k < 0.12) continue // hole
            arr[i] = k < 0.2 ? { poisonPayload: "P" + i } : k < 0.28 ? ["n" + i, "m" + i] : pick(["a", "b", "c", "d", undefined])
        }
        arr.length = n
        return arr
    }
    const prog = { seed, modes: [pick(MODES)], init: initial(), steps: [], controls }
    let chains = 1
    const nSteps = int(2, 5)
    for (let s = 0; s < nSteps; s++) {
        const c = int(0, chains - 1)
        const k = R()
        if (k < 0.62) {
            const m = pick(["push", "unshift", "pop", "shift", "reverse", "splice", "fill", "copyWithin", "sort",
                "toSpliced", "slice", "concat", "with", "flat", "toReversed", "toSorted", "splice", "fill", "copyWithin", "slice"])
            const mutable = ["push", "unshift", "pop", "shift", "reverse", "splice", "fill", "copyWithin", "sort"].includes(m)
            const bang = mutable && R() < 0.6
            let args
            switch (m) {
                case "push": case "unshift": args = Array.from({ length: int(0, 2) }, payload); break
                case "pop": case "shift": case "reverse": case "toReversed": args = []; break
                case "splice": case "toSpliced": args = [numArg(-3, 5), numArg(0, 3), ...Array.from({ length: int(0, 2) }, payload)]; if (R() < 0.15) args = args.slice(0, 1); break
                case "fill": args = [payload(), numArg(-3, 4), numArg(-2, 5)]; if (R() < 0.2) args.length = 2; break
                case "copyWithin": args = [numArg(-3, 4), numArg(-3, 4), numArg(-2, 5)]; if (R() < 0.25) args.length = 2; break
                case "slice": args = [numArg(-3, 4), numArg(-2, 5)]; if (R() < 0.2) args.length = 1; break
                case "with": args = [numArg(-3, 4), payload()]; break
                case "concat": args = Array.from({ length: int(1, 2) }, () => R() < 0.3 && controls.length < 3 ? ctl(uniq([["k"], [], R() < 0.5 ? FAIL : ["k", "l"]])) : R() < 0.6 ? ["z", "w"].slice(0, int(0, 2)) : payload()); break
                case "flat": args = R() < 0.3 ? [] : [numArg(0, 2)]; break
                case "sort": case "toSorted": args = R() < 0.5 ? [] : [R() < 0.25 ? 42 : R() < 0.3 && controls.length < 3 ? ctl(["cmpAsc", "cmpDesc", FAIL]) : pick(["cmpAsc", "cmpDesc"])]; break
            }
            const out = !bang && !["pop", "shift"].includes(m) || (bang && ["splice", "pop", "shift"].includes(m) && R() < 0.5)
            prog.steps.push({ kind: "run", chain: c, method: m, args, bang, outMode: R() < 0.3 ? pick(MODES) : undefined, out })
            if (out) chains++
        } else if (k < 0.72) {
            prog.steps.push({ kind: "assign", chain: c, index: R() < 0.15 ? "length" : int(0, 5), value: R() < 0.2 ? FAILVALUE : payload() })
        } else if (k < 0.78) {
            prog.steps.push({ kind: "delete", chain: c, index: int(0, 5) })
        } else if (k < 0.84) {
            prog.steps.push({ kind: "repair", chain: c, index: R() < 0.5 ? null : int(0, 4) })
        } else if (k < 0.88) {
            prog.steps.push({ kind: "poison", chain: c, index: int(0, 4) })
        } else {
            prog.steps.push({ kind: "capture", chain: c, mode: R() < 0.5 ? pick(MODES) : undefined })
            chains++
        }
        // interleaved observations
        for (let k = 0, n = R() < 0.3 ? 2 : R() < 0.8 ? 1 : 0; k < n; k++) prog.steps.push(genObservation(R, pick, int, chains, () => R() < 0.5 ? undefined : numArg(-3, 4)))
    }
    // final observations of every chain
    for (let c = 0; c < chains; c++) prog.steps.push({ kind: "obsFinal", chain: c })
    return prog
}
const FAILVALUE = { failValue: true }
function genObservation(R, pick, int, chains, fromArg) {
    const c = R() < 0.6 ? chains - 1 : int(0, chains - 1)
    const o = pick(["read", "read", "hasError", "getErrors", "includes", "indexOf", "lastIndexOf", "join", "at", "length", "export", "isPoisoned"])
    return { kind: "obs", chain: c, what: o, index: int(-2, 4), needle: pick(["a", "b", "x", "p", "z", "y", "k", undefined]), from: ["includes", "indexOf", "lastIndexOf"].includes(o) ? fromArg() : undefined }
}
function uniq(a) { const out = []; for (const v of a) if (!out.some(w => JSON.stringify(w) === JSON.stringify(v))) out.push(v); return out }

// ---------- execution ----------
const cmpAsc = (x, y) => (String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0)
const cmpDesc = (x, y) => -cmpAsc(x, y)
function materialize(v, ctx, poisons) {
    if (v === FAILVALUE) return poisons.value
    if (v === "cmpAsc") return cmpAsc
    if (v === "cmpDesc") return cmpDesc
    if (v && v.poisonPayload) return poisons.payload(v.poisonPayload)
    if (Array.isArray(v)) { const a = []; a.length = v.length; for (let i = 0; i < v.length; i++) if (i in v) a[i] = materialize(v[i], ctx, poisons); return a }
    return v
}

// delivery: array of kinds per control ("ready" in reference); returns per-control {input, settle}
function makeControls(prog, vector, kinds, ctx, poisons) {
    return prog.controls.map((domain, i) => {
        const outcome = domain[vector[i]]
        const value = outcome === FAIL ? undefined : materialize(outcome, ctx, poisons)
        const error = outcome === FAIL ? poisons.control(i) : undefined
        const kind = kinds[i]
        if (kind === "ready") return { input: error ?? value, settle() {}, settled: true }
        if (kind === "sync") return { input: error ? rejected(error) : ready(value), settle() {}, settled: true }
        if (kind === "native") {
            const d = Promise.withResolvers(); d.promise.catch(() => {})
            return { input: d.promise, settled: false, settle() { this.settled = true; error ? d.reject(error) : d.resolve(value) } }
        }
        const t = new OrderedThenable()
        return { input: t, settled: false, settle() { this.settled = true; error ? t.reject(error) : t.resolve(value) } }
    })
}

function track(result, format = fmt) {
    const box = { done: false, value: undefined, at: -1 }
    if (result !== null && (typeof result === "object" || typeof result === "function") && typeof result.then === "function")
        result.then(v => { box.done = true; box.value = format(v) }, e => { box.done = true; box.value = "REJECT:" + format(e) })
    else { box.done = true; box.value = format(result) }
    return box
}

function execute(prog, vector, kinds) {
    const ctx = context("gx")
    const poisons = {
        value: r.validationError("assigned", ctx, r.ERROR_KIND.OperationInputFailed),
        payloads: new Map(),
        payload(name) { if (!this.payloads.has(name)) this.payloads.set(name, r.validationError(name, ctx, r.ERROR_KIND.OperationInputFailed)); return this.payloads.get(name) },
        controls: new Map(),
        control(i) { if (!this.controls.has(i)) this.controls.set(i, r.validationError("C" + i, ctx, r.ERROR_KIND.OperationInputFailed)); return this.controls.get(i) },
        poisonPath: new Map(),
    }
    const cs = makeControls(prog, vector, kinds, ctx, poisons)
    const arg = a => a && a.ctl !== undefined ? cs[a.ctl].input : materialize(a, ctx, poisons)
    const chains = [new r.Chain(materialize(prog.init, ctx, poisons), ctx, prog.modes[0])]
    const probes = []
    const add = (label, result) => { probes.push({ label, box: track(result) }) }
    let stepNo = 0
    for (const st of prog.steps) {
        stepNo++
        const ch = chains[st.chain]
        if (st.kind === "run") {
            const res = r.run(ch, [], st.method, st.args.map(arg), ctx, st.bang ? { mutationScopeDepth: 0 } : {})
            if (st.out) chains.push(new r.Chain(res, ctx, st.outMode ?? ch._mode))
            else if (st.bang) { const h = new r.Chain(res, ctx, ch._mode); add(`#${stepNo} ${st.method}! result`, r.export(h, [], ctx)) }
        } else if (st.kind === "assign") void (r.assignPath(ch, [st.index], st.value === FAILVALUE ? poisons.value : materialize(st.value, ctx, poisons), ctx))
        else if (st.kind === "delete") r.deletePath(ch, [st.index], ctx)
        else if (st.kind === "repair") add(`#${stepNo} repair`, r.repairPath(ch, st.index === null ? [] : [st.index], ctx))
        else if (st.kind === "poison") {
            const cause = r.validationError("PP" + stepNo, ctx, r.ERROR_KIND.OperationInputFailed)
            add(`#${stepNo} poisonPath`, r.poisonPath(ch, [st.index], cause, ctx))
        } else if (st.kind === "capture") chains.push(r.capturePath(ch, [], ctx, st.mode))
        else if (st.kind === "obs") {
            const L = `#${stepNo} c${st.chain}.${st.what}`
            switch (st.what) {
                case "read": add(L + `[${st.index}]`, r.export(ch, [st.index < 0 ? 0 : st.index], ctx)); break
                case "hasError": add(L, r.hasError(ch, [], ctx)); break
                case "getErrors": add(L, r.getErrors(ch, [], ctx)); break
                case "isPoisoned": add(L + `[${Math.max(0, st.index)}]`, r.isPoisoned(ch, [Math.max(0, st.index)], ctx)); break
                case "includes": case "indexOf": case "lastIndexOf": add(L + `(${st.needle},${JSON.stringify(st.from)})`, r.run(ch, [], st.what, st.from === undefined ? [st.needle] : [st.needle, arg(st.from)], ctx, {})); break
                case "join": add(L, r.run(ch, [], "join", ["-"], ctx, {})); break
                case "at": { const h = new r.Chain(r.run(ch, [], "at", [st.index], ctx, {}), ctx); add(L + `(${st.index})`, r.export(h, [], ctx)); break }
                case "length": add(L, r.lookupPath(ch, ["length"], ctx)); break
                case "export": add(L, r.export(ch, [], ctx)); break
            }
        } else if (st.kind === "obsFinal") {
            add(`final c${st.chain}.export`, r.export(ch, [], ctx))
            add(`final c${st.chain}.hasError`, r.hasError(ch, [], ctx))
            add(`final c${st.chain}.getErrors`, r.getErrors(ch, [], ctx))
        }
    }
    return { probes, cs, ctx }
}

function vectors(prog) {
    let out = [[]]
    for (const d of prog.controls) out = out.flatMap(v => d.map((_, i) => [...v, i]))
    return out
}

async function check(prog, R, verbose) {
    const all = vectors(prog)
    const refs = new Map()
    for (const v of all) {
        const { probes } = execute(prog, v, prog.controls.map(() => "ready"))
        await turns(1)
        if (probes.some(p => !p.box.done)) return { error: `reference pending for vector ${v}: ` + probes.filter(p => !p.box.done).map(p => p.label).join(", ") }
        refs.set(v.join(","), probes.map(p => p.box.value))
    }
    const problems = []
    const trials = Math.min(all.length, prog.controls.length ? 3 : 1)
    for (let t = 0; t < trials; t++) {
        const v = all[Math.floor(R() * all.length)]
        const kinds = prog.controls.map(() => ["sync", "native", "ordered", "ordered", "native"][Math.floor(R() * 5)])
        const order = prog.controls.map((_, i) => i).filter(i => kinds[i] !== "sync").sort(() => R() - 0.5)
        const { probes, cs } = execute(prog, v, kinds)
        const settledSet = () => cs.map((c, i) => c.settled ? i : -1).filter(i => i >= 0)
        const record = () => { const s = settledSet(); for (const p of probes) if (p.box.done && !p.seenAt) p.seenAt = s }
        await turns(2); record()
        for (const i of order) { cs[i].settle(); await turns(3); record() }
        await turns(4); record()
        const ref = refs.get(v.join(","))
        probes.forEach((p, j) => {
            if (!p.box.done) { problems.push(`STALL ${p.label} vector=${v} kinds=${kinds}`); return }
            if (p.box.value !== ref[j]) problems.push(`WRONG ${p.label} vector=${v} kinds=${kinds} order=${order}: got ${p.box.value} expected ${ref[j]}`)
            else {
                // premature: compare with vectors that agree on settled controls
                for (const w of all) {
                    if (!p.seenAt.every(i => w[i] === v[i])) continue
                    const other = refs.get(w.join(","))[j]
                    if (other !== ref[j]) { problems.push(`EARLY ${p.label} vector=${v} kinds=${kinds} settled=[${p.seenAt}] answered ${ref[j]} but vector ${w} gives ${other}`); break }
                }
            }
        })
    }
    return { problems }
}

function describe(prog) {
    const s = JSON.stringify
    return `seed=${prog.seed} mode=${MODE_NAME[prog.modes[0]]} init=${fmt(materializeShow(prog.init))} controls=${s(prog.controls)}\n` +
        prog.steps.filter(st => st.kind !== "obsFinal").map(st => "   " + s(st)).join("\n")
}
function materializeShow(v) { if (Array.isArray(v)) { const a = []; a.length = v.length; for (let i = 0; i < v.length; i++) if (i in v) a[i] = materializeShow(v[i]); return a } if (v && v.poisonPayload) return "<" + v.poisonPayload + ">"; return v }

// ---- fatal reducer: replays every vector, kind assignment and settlement order; a combination is a problem
// when the execution records a fatal. Greedily deletes steps (and drops chain-creating steps when unused).
async function fatals(prog) {
    const found = []
    const kindSets = prog.controls.reduce((acc) => acc.flatMap(k => ["native", "ordered"].map(x => [...k, x])), [[]])
    const perms = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]))
    for (const v of vectors(prog)) for (const kinds of kindSets) for (const order of perms(prog.controls.map((_, i) => i))) {
        let res
        try { res = execute(prog, v, kinds) } catch (e) { found.push(`vector=${v} kinds=${kinds}: THROW ${e?.message}`); continue }
        const { cs, ctx } = res
        await turns(2)
        for (const i of order) { cs[i].settle(); await turns(3) }
        await turns(4)
        const f = ctx.execution.fatalError
        if (f) found.push(`vector=${v} kinds=${kinds} order=${order}: ${f.cause?.message ?? f.message}\n      ${String(f.cause?.stack ?? "").split("\n").slice(1, 12).map(x => x.trim().replace(/\(.*src\//, "(")).join("\n      ")}`)
    }
    return found
}
const seed = Number(process.argv[2])
let prog = genProgram(seed)
console.log(describe(prog))
let base = await fatals(prog)
console.log("initial fatal combinations:", base.length)
let changed = true
while (changed && base.length) {
    changed = false
    for (let i = prog.steps.length - 1; i >= 0; i--) {
        const st = prog.steps[i]
        if (st.kind === "obsFinal") continue
        const createsChain = (st.kind === "run" && st.out) || st.kind === "capture"
        if (createsChain) continue
        const trial = { ...prog, steps: prog.steps.filter((_, j) => j !== i) }
        const s = await fatals(trial)
        if (s.length) { prog = trial; base = s; changed = true; console.log("dropped", JSON.stringify(st)); break }
    }
    if (!changed) {
        // try dropping final observations
        const finals = prog.steps.filter(s => s.kind === "obsFinal")
        for (const f of finals) {
            const trial = { ...prog, steps: prog.steps.filter(s => s !== f) }
            const s = await fatals(trial)
            if (s.length) { prog = trial; base = s; changed = true; console.log("dropped final", JSON.stringify(f)); break }
        }
    }
}
console.log("REDUCED:\n" + describe(prog))
console.log("finals:", JSON.stringify(prog.steps.filter(s => s.kind === "obsFinal")))
console.log(`fatal combinations: ${base.length}\n  ` + base.slice(0, 3).join("\n  "))
