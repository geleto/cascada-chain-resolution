// Seeded differential fuzzer for the standalone Array kernel (public API only).
// For each generated program: run it with every input ready (oracle), then
// replay the same issuance order with deferred inputs (native Promise or
// OrderedThenable), settling them in a seeded order. Checks:
//  1. final observations equal the all-ready run (sequential equivalence);
//  2. any observation already ready before settlement equals the all-ready
//     answer (no premature/incorrect publication);
//  3. nothing stays pending after every input settled (watchdog, reported as
//     STALL candidates for causal follow-up, not as proof);
//  4. for healthy programs, the all-ready run equals a native JavaScript model.
//
// node probes/fuzz-differential.mjs <firstSeed> <count> [mode|all] [timing|all] [--early] [--verbose]
import * as h from "./lib.mjs"
const { r } = h

const args = process.argv.slice(2)
const firstSeed = Number(args[0] ?? 1), count = Number(args[1] ?? 50)
const modeArg = args[2] ?? "all", timingArg = args[3] ?? "all"
const EARLY = args.includes("--early"), VERBOSE = args.includes("--verbose")
const HEALTHY_ONLY = args.includes("--healthy")
const modes = modeArg === "all" ? ["Complete", "Sequential", "Unordered"] : modeArg.split(",")
const timings = timingArg === "all" ? ["native", "ordered"] : timingArg.split(",")

function rng(seed) {
    let a = seed >>> 0
    const next = () => {
        a = (a + 0x6D2B79F5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1))
    const pick = list => list[int(0, list.length - 1)]
    const chance = p => next() < p
    return { next, int, pick, chance }
}

const MUTATORS = ["push", "pop", "shift", "unshift", "reverse", "splice", "sort", "fill", "copyWithin"]
const OBSERVERS = ["at", "concat", "slice", "includes", "indexOf", "lastIndexOf", "join", "toString", "toReversed",
    "toSorted", "toSpliced", "with", "flat", ...MUTATORS]
const LETTERS = ["a", "b", "c", "d", "x", "y"]

// ---------------------------------------------------------------- generation
function generate(seed, healthy) {
    const g = rng(seed)
    let nextArg = 0
    const errorNames = ["E1", "E2", "E3"]
    const deferP = healthy ? 0.45 : 0.4, poisonP = healthy ? 0 : 0.12
    function arg(value, opts = {}) {
        const spec = { id: nextArg++, value, deferred: !opts.ready && g.chance(deferP) }
        if (!opts.noPoison && g.chance(poisonP)) spec.poison = g.pick(errorNames)
        return spec
    }
    const payload = () => g.chance(0.15) ? [g.pick(LETTERS), [g.pick(LETTERS)]] : g.pick(LETTERS)
    const initLen = g.int(0, 5)
    const initial = []
    initial.length = initLen
    for (let i = 0; i < initLen; i++) if (!g.chance(0.2)) initial[i] = g.chance(0.1) ? [g.pick(LETTERS)] : g.pick(LETTERS)
    const commands = []
    const n = g.int(3, 8)
    for (let c = 0; c < n; c++) {
        const roll = g.next()
        if (roll < 0.30) commands.push(genMethod(true))
        else if (roll < 0.62) commands.push(genMethod(false))
        else if (roll < 0.70) commands.push({ op: "assign", key: arg(g.chance(0.15) ? "length" : g.int(0, 6), { noPoison: true }), value: arg(g.pick(LETTERS)) })
        else if (roll < 0.74) commands.push({ op: "delete", key: arg(g.int(0, 5), { noPoison: true }) })
        else if (roll < 0.78 && !healthy) commands.push({ op: "repair", path: g.chance(0.5) ? [] : [g.int(0, 5)] })
        else if (roll < 0.81 && !healthy) commands.push({ op: "poisonPath", path: [g.int(0, 5)], cause: g.pick(errorNames) })
        else if (roll < 0.83 && !healthy) commands.push({ op: "missing", cause: g.pick(errorNames) })
        else if (roll < 0.87) commands.push({ op: "snapshot", mode: g.pick(["same", "Complete", "Sequential", "Unordered"]) })
        else if (roll < 0.91) commands.push({ op: "point", index: g.int(0, 6) })
        else if (roll < 0.95) commands.push({ op: "query", kind: g.pick(["hasError", "isPoisoned", "getErrors"]), path: g.chance(0.7) ? [] : [g.int(0, 5)] })
        else commands.push({ op: "iterate", mode: g.pick(["same", "Complete", "Sequential", "Unordered"]), window: g.chance(0.2) ? g.int(1, 2) : undefined })
    }
    return { seed, initial, commands }

    function genMethod(mutation) {
        const method = mutation ? g.pick(MUTATORS) : g.pick(OBSERVERS)
        const a = []
        const num = (lo, hi) => arg(g.int(lo, hi))
        const maybe = (p, make) => g.chance(p) ? make() : undefined
        switch (method) {
        case "push": case "unshift": for (let i = g.int(0, 2); i > 0; i--) a.push(arg(payload())); break
        case "pop": case "shift": case "reverse": case "toReversed": case "toString": break
        case "splice": case "toSpliced": {
            if (g.chance(0.9)) a.push(num(-4, 5))
            if (a.length && g.chance(0.75)) a.push(num(-1, 4))
            if (a.length === 2) for (let i = g.int(0, 2); i > 0; i--) a.push(arg(payload()))
            break
        }
        case "sort": case "toSorted": {
            const roll = g.next()
            if (roll < 0.35) a.push(arg("cmp-asc"))
            else if (roll < 0.45) a.push(arg("cmp-desc"))
            else if (roll < 0.52 && !healthy) a.push(arg(42))
            else if (roll < 0.56 && !healthy) a.push(arg("cmp-bad"))
            break
        }
        case "fill": a.push(arg(payload())); if (g.chance(0.6)) a.push(num(-3, 5)); if (a.length === 2 && g.chance(0.6)) a.push(num(-3, 6)); break
        case "copyWithin": a.push(num(-3, 4)); if (g.chance(0.8)) a.push(num(-3, 4)); if (a.length === 2 && g.chance(0.6)) a.push(num(-3, 6)); break
        case "at": a.push(num(-6, 6)); break
        case "concat": for (let i = g.int(0, 2); i > 0; i--) a.push(arg(g.chance(0.6) ? [g.pick(LETTERS), ...(g.chance(0.4) ? [g.pick(LETTERS)] : [])] : g.pick(LETTERS))); break
        case "slice": if (g.chance(0.8)) a.push(num(-4, 5)); if (a.length && g.chance(0.6)) a.push(num(-4, 6)); break
        case "includes": case "indexOf": case "lastIndexOf":
            a.push(arg(g.chance(0.85) ? g.pick(LETTERS) : undefined)); if (g.chance(0.35)) a.push(num(-4, 5)); break
        case "join": if (g.chance(0.7)) a.push(arg(g.pick(["-", "", "+"]))); break
        case "with": a.push(num(-6, 6)); a.push(arg(payload())); break
        case "flat": if (g.chance(0.7)) a.push(arg(g.pick([0, 1, 2, Infinity]))); break
        }
        return { op: "method", method, mutation, args: a }
    }
}

// ---------------------------------------------------------------- execution
const COMPARATORS = {
    "cmp-asc": (x, y) => String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0,
    "cmp-desc": (x, y) => String(x) < String(y) ? 1 : String(x) > String(y) ? -1 : 0,
    "cmp-bad": () => "not a number",
}
const materialize = value => typeof value === "string" && value.startsWith("cmp-") ? COMPARATORS[value] :
    Array.isArray(value) ? value.map(materialize) : value

async function execute(program, modeName, delivery, settleSeed) {
    const M = h.MODES[modeName]
    const ctx = h.context(`fuzz ${program.seed}`)
    const errors = { E1: h.poison("E1", ctx), E2: h.poison("E2", ctx), E3: h.poison("E3", ctx) }
    const names = errors
    const controls = []
    const input = spec => {
        const final = spec.poison ? errors[spec.poison] : materialize(spec.value)
        if (delivery === "ready" || !spec.deferred) return final
        const c = h.control(delivery, ctx)
        controls.push({ c, spec, final })
        return c.value
    }
    const S = new r.Chain(materialize(program.initial), ctx, M)
    const observations = []   // { label, early?, final (thunk or value) }
    const pendingFinals = []
    const record = (label, compute) => observations.push({ label, compute })
    const issueEarly = EARLY && delivery !== "ready"
    program.commands.forEach((cmd, i) => {
        const label = `#${i}:${describeCommand(cmd)}`
        switch (cmd.op) {
        case "method": {
            const result = r.run(S, [], cmd.method, cmd.args.map(input), ctx, cmd.mutation ? { mutationScopeDepth: 0 } : {})
            const holder = new r.Chain(result, ctx, M)
            const early = issueEarly ? h.now(r.export(holder, [], ctx), ctx, names) : undefined
            record(label, { early, final: () => r.export(holder, [], ctx) })
            break
        }
        case "assign": r.assignPath(S, [input(cmd.key)], input(cmd.value), ctx, 0); break
        case "delete": r.deletePath(S, [input(cmd.key)], ctx, 0); break
        case "repair": { const v = r.repairPath(S, cmd.path, ctx); record(label, { early: issueEarly ? h.now(v, ctx, names) : undefined, final: () => v }); break }
        case "poisonPath": r.poisonPath(S, cmd.path, errors[cmd.cause], ctx); break
        case "missing": { const v = r.appendMissingOutput(S, errors[cmd.cause], ctx); record(label, { early: issueEarly ? h.now(v, ctx, names) : undefined, final: () => v }); break }
        case "snapshot": {
            // capturePath returns the state-preserving holder Chain itself.
            const holder = r.capturePath(S, [], ctx, cmd.mode === "same" ? M : h.MODES[cmd.mode])
            const early = issueEarly ? h.now(r.export(holder, [], ctx), ctx, names) : undefined
            record(label, { early, final: () => r.export(holder, [], ctx) })
            break
        }
        case "point": {
            const holder = new r.Chain(r.lookupPath(S, [cmd.index], ctx), ctx, M)
            const early = issueEarly ? h.now(r.export(holder, [], ctx), ctx, names) : undefined
            record(label, { early, final: () => r.export(holder, [], ctx) })
            break
        }
        case "query": {
            const v = r[cmd.kind](S, cmd.path, ctx)
            record(label, { early: issueEarly ? h.now(v, ctx, names) : undefined, final: () => v })
            break
        }
        case "iterate": {
            const source = cmd.mode === "same" ? S : r.capturePath(S, [], ctx, h.MODES[cmd.mode])
            const facts = { metadata: ["index0"] }
            if (cmd.window) facts.windowEnd = cmd.window
            const cursor = r.iterate(source, [], ctx, facts)
            record(label, { final: () => drain(cursor, ctx, names, cmd.window) })
            break
        }
        }
    })
    // Final state, issued after all commands.
    record("final:export", { final: (() => { const v = r.export(S, [], ctx); return () => v })() })
    const lengthV = r.lookupPath(S, ["length"], ctx)
    record("final:length", { final: () => lengthV })
    const slots = []
    for (let i = 0; i < 8; i++) slots.push(new r.Chain(r.lookupPath(S, [i], ctx), ctx, M))
    record("final:slots", { final: async () => { const out = []; for (const s of slots) out.push(await h.settle(r.export(s, [], ctx), ctx, names)); return out.join("|") } })
    const hasErr = r.hasError(S, [], ctx), getErr = r.getErrors(S, [], ctx)
    record("final:hasError", { final: () => hasErr })
    record("final:getErrors", { final: () => getErr })
    // Settle deferred inputs in a seeded order.
    if (controls.length) {
        const g = rng(settleSeed)
        const order = controls.slice()
        for (let i = order.length - 1; i > 0; i--) { const j = g.int(0, i); [order[i], order[j]] = [order[j], order[i]] }
        await h.turn()
        for (const { c, spec, final } of order) {
            if (spec.poison) c.reject(final); else c.resolve(final)
            if (g.chance(0.5)) await h.turn()
        }
    }
    const out = []
    for (const o of observations) {
        let value
        try {
            const v = typeof o.compute.final === "function" ? o.compute.final() : o.compute.final
            value = typeof v === "string" && o.label === "final:slots" ? v : await h.settle(await v, ctx, names, 3000)
        } catch (e) { value = "THREW:" + (e?.message ?? e) }
        out.push({ label: o.label, early: o.compute.early, final: value })
    }
    out.push({ label: "fatal", final: String(ctx.execution.fatalError?.cause?.message ?? ctx.execution.fatalError) })
    return out
}

async function drain(cursor, ctx, names, window) {
    const items = []
    let terminal = "done"
    for (let guard = 0; guard < 40; guard++) {
        let step
        try {
            step = await raceStep(cursor.next())
        } catch (e) { terminal = "rejected:" + h.describe(e, names); break }
        if (step === "<stuck>") { terminal = "STALL-step"; break }
        if (step.done) break
        const index = step.metadata ? await h.settle(step.metadata.index0, ctx, names) : await h.settle(step.index, ctx, names)
        const value = await h.settle(r.export(step.value, [], ctx), ctx, names)
        items.push(`${index}=${value}`)
        if (window) cursor.setWindow(items.length, items.length + window)
    }
    items.sort()
    return `[${items.join(",")}] ${terminal}`
}
function raceStep(p) {
    let timer
    return Promise.race([p, new Promise(resolve => { timer = setTimeout(() => resolve("<stuck>"), 3000) })]).finally(() => clearTimeout(timer))
}

function describeCommand(cmd) {
    const a = spec => spec === undefined ? "" : (spec.poison ? spec.poison : JSON.stringify(spec.value)) + (spec.deferred ? "~" : "")
    switch (cmd.op) {
    case "method": return `${cmd.mutation ? "!" : ""}${cmd.method}(${cmd.args.map(a).join(",")})`
    case "assign": return `[${a(cmd.key)}]=${a(cmd.value)}`
    case "delete": return `delete[${a(cmd.key)}]`
    case "repair": return `repair${JSON.stringify(cmd.path)}`
    case "poisonPath": return `poison${JSON.stringify(cmd.path)}=${cmd.cause}`
    case "missing": return `missing(${cmd.cause})`
    case "snapshot": return `snapshot(${cmd.mode})`
    case "point": return `point[${cmd.index}]`
    case "query": return `${cmd.kind}${JSON.stringify(cmd.path)}`
    case "iterate": return `iterate(${cmd.mode}${cmd.window ? ",w" + cmd.window : ""})`
    }
}

// ---------------------------------------------------------------- native model
function nativeModel(program) {
    // Only for programs without poison, repair, poisonPath or missing output.
    const a = structuredClone(program.initial)
    const out = []
    const val = spec => materialize(spec.value)
    const show = v => h.describe(v)
    for (const [i, cmd] of program.commands.entries()) {
        const label = `#${i}:${describeCommand(cmd)}`
        switch (cmd.op) {
        case "method": {
            const argv = cmd.args.map(val)
            let result
            try {
                if (cmd.mutation) {
                    result = a[cmd.method](...structuredCloneArgs(argv))
                    if (result === a) result = a.slice()
                } else if (MUTATORS.includes(cmd.method)) {
                    const copy = a.slice()
                    copy[cmd.method](...structuredCloneArgs(argv))
                    result = copy
                } else result = a[cmd.method](...structuredCloneArgs(argv))
                out.push({ label, final: show(result) })
            } catch (e) {
                out.push({ label, final: e instanceof RangeError && cmd.method === "with" ? "poison(InvalidArrayOperation:Array index is out of range)" : "NATIVE-THREW:" + e.message })
            }
            break
        }
        case "assign": {
            const k = val(cmd.key), v = val(cmd.value)
            if (k === "length") a.length = typeof v === "number" ? v : NaN
            else a[k] = v
            break
        }
        case "delete": delete a[val(cmd.key)]; break
        case "snapshot": out.push({ label, final: show(a.slice()) }); break
        case "point": out.push({ label, final: show(a[cmd.index]) }); break
        case "query": out.push({ label, final: cmd.kind === "getErrors" ? "null" : "false" }); break
        case "iterate": {
            const items = []
            for (let k = 0; k < a.length; k++) items.push(`${k}=${show(a[k])}`)
            items.sort()
            out.push({ label, final: `[${items.join(",")}] done` })
            break
        }
        }
    }
    out.push({ label: "final:export", final: show(a) })
    out.push({ label: "final:length", final: String(a.length) })
    const slots = []
    for (let k = 0; k < 8; k++) slots.push(show(a[k]))
    out.push({ label: "final:slots", final: slots.join("|") })
    out.push({ label: "final:hasError", final: "false" })
    out.push({ label: "final:getErrors", final: "null" })
    return out
}
const structuredCloneArgs = argv => argv.map(v => Array.isArray(v) ? structuredClone(v) : v)
const isHealthy = p => p.commands.every(c => !["repair", "poisonPath", "missing"].includes(c.op) &&
    !(c.op === "method" && (c.args.some(s => s.poison) || (["sort", "toSorted"].includes(c.method) && c.args.some(s => s.value === 42 || s.value === "cmp-bad")))) &&
    !(c.op === "assign" && (c.value.poison || (c.key.value === "length" && typeof c.value.value !== "number"))))

// ---------------------------------------------------------------- main
let failures = 0, programs = 0, stalls = 0, nativeChecked = 0
for (let seed = firstSeed; seed < firstSeed + count; seed++) {
    const program = generate(seed, HEALTHY_ONLY)
    for (const modeName of modes) {
        programs++
        const oracle = await execute(program, modeName, "ready", 0)
        const oracleMap = new Map(oracle.map(o => [o.label, o.final]))
        if (isHealthy(program)) {
            nativeChecked++
            for (const n of nativeModel(program)) {
                const got = oracleMap.get(n.label)
                if (got !== n.final) {
                    failures++
                    console.log(JSON.stringify({ kind: "NATIVE", seed, mode: modeName, label: n.label, native: n.final, ready: got, program: summarize(program) }))
                }
            }
        }
        for (const timing of timings) for (const settleSeed of [seed * 7 + 1, seed * 13 + 5]) {
            const run = await execute(program, modeName, timing, settleSeed)
            for (const o of run) {
                const want = oracleMap.get(o.label)
                if (o.final !== want) {
                    if (String(o.final).includes("still-pending") || String(o.final).includes("STALL")) stalls++
                    failures++
                    console.log(JSON.stringify({ kind: "DELIVERY", seed, mode: modeName, timing, settleSeed, label: o.label, ready: want, deferred: o.final, program: summarize(program) }))
                }
                if (o.early !== undefined && o.early !== "pending" && o.early !== want) {
                    failures++
                    console.log(JSON.stringify({ kind: "EARLY", seed, mode: modeName, timing, settleSeed, label: o.label, ready: want, early: o.early, program: summarize(program) }))
                }
            }
        }
        if (VERBOSE) console.log(JSON.stringify({ seed, mode: modeName, oracle }))
    }
}
console.log(JSON.stringify({ summary: true, firstSeed, count, modes, timings, early: EARLY, programs, nativeChecked, failures, stalls }))

function summarize(program) {
    return { initial: h.describe(program.initial), commands: program.commands.map(describeCommand) }
}
