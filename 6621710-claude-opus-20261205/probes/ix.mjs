// Iteration oracle. node ix.mjs <firstSeed> <count> [verbose]
// Program: base Array in producer mode Pm, 1-3 edits with held controls, capturePath into iteration mode Im,
// iterate with metadata (optionally a bounded window with skip credits, or early return()).
// Reference: the same program with every control ready (same outcomes). Checks: ordered trace (Complete,
// Sequential) or multiset by index0 (Unordered), terminal outcome, skip credit total, and STALL after settlement.
import { r, MODES, MODE_NAME, context, control, turns, fmt } from "./lib.mjs"

const [first = "1", count = "200", verbose] = process.argv.slice(2)
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32 }
const FIELDS = ["index0", "index", "first", "last", "length", "revindex0", "revindex"]

function makeProgram(seed) {
    const rand = rng(seed), pick = a => a[Math.floor(rand() * a.length)], int = n => Math.floor(rand() * n)
    const base = Array.from({ length: 2 + int(3) }, (_, i) => "ABCDE"[i])
    if (rand() < 0.2) delete base[int(base.length)]
    const Pm = pick(MODES), Im = rand() < 0.5 ? Pm : pick(MODES)
    const edits = [], nEdits = 1 + int(3)
    let nCtl = 0
    const ctl = (gen) => ({ id: nCtl++, outcome: rand() < 0.12 ? { error: true } : { value: gen() } })
    for (let i = 0; i < nEdits; i++) {
        const kind = pick(["push", "splice", "fill", "copyWithin", "concat", "slice", "reverse", "assign", "delete", "shift", "pop", "poison", "unshift", "with"])
        const e = { kind }
        if (kind === "push" || kind === "unshift") e.c = ctl(() => pick(["P", "Q", undefined]))
        if (kind === "splice") { e.at = int(3); e.c = ctl(() => int(3)); e.ins = rand() < 0.5 ? ["S"] : [] }
        if (kind === "fill") { e.c = ctl(() => int(4) - 1); e.end = rand() < 0.5 ? undefined : 1 + int(4) }
        if (kind === "copyWithin") { e.t = int(3); e.c = ctl(() => int(4)); e.end = rand() < 0.5 ? undefined : 1 + int(4) }
        if (kind === "concat") { e.c = ctl(() => pick([[], ["K"], ["K", "L"]])); if (rand() < 0.4) e.el = ctl(() => pick(["Pe", undefined])) }
        if (kind === "slice") { e.c = ctl(() => int(5)) }
        if (kind === "assign" || kind === "delete" || kind === "poison") e.at = int(4)
        if (kind === "with") { e.at = int(3); e.c = ctl(() => "Wv") }
        if (kind === "assign") e.c = rand() < 0.5 ? ctl(() => "Av") : undefined
        edits.push(e)
    }
    const cursor = pick(["plain", "plain", "window", "return", "closeWithPull"])
    const lateWrite = rand() < 0.4
    return { seed, base, Pm, Im, edits, nCtl, cursor, lateWrite, retAfter: int(3), window: 1 + int(2),
        order: Array.from({ length: nCtl }, (_, i) => i).sort(() => rand() - 0.5), rand }
}

async function runProgram(p, kinds, cursorKind = p.cursor) {
    p = { ...p, cursor: cursorKind }
    const ctx = context("ix" + p.seed)
    const controls = []
    const input = c => {
        const outcome = c.outcome.error ? { error: r.validationError("E" + c.id, ctx, r.ERROR_KIND.OperationInputFailed) } : c.outcome
        const k = kinds[c.id]
        const h = control(k, outcome)
        controls[c.id] = h
        return h.input
    }
    let a = new r.Chain(p.base.slice(), ctx, p.Pm)
    const bang = { mutationScopeDepth: 0 }
    for (const e of p.edits) {
        switch (e.kind) {
        case "push": r.run(a, [], "push", [input(e.c)], ctx, bang); break
        case "unshift": r.run(a, [], "unshift", [input(e.c)], ctx, bang); break
        case "splice": r.run(a, [], "splice", [e.at, input(e.c), ...e.ins], ctx, bang); break
        case "fill": r.run(a, [], "fill", e.end === undefined ? ["X", input(e.c)] : ["X", input(e.c), e.end], ctx, bang); break
        case "copyWithin": r.run(a, [], "copyWithin", e.end === undefined ? [e.t, input(e.c)] : [e.t, input(e.c), e.end], ctx, bang); break
        case "concat": a = new r.Chain(r.run(a, [], "concat", e.el ? [input(e.c), [input(e.el), "M"]] : [input(e.c)], ctx, {}), ctx, p.Pm); break
        case "slice": a = new r.Chain(r.run(a, [], "slice", [0, input(e.c)], ctx, {}), ctx, p.Pm); break
        case "with": a = new r.Chain(r.run(a, [], "with", [e.at, input(e.c)], ctx, {}), ctx, p.Pm); break
        case "reverse": r.run(a, [], "reverse", [], ctx, bang); break
        case "shift": r.run(a, [], "shift", [], ctx, bang); break
        case "pop": r.run(a, [], "pop", [], ctx, bang); break
        case "assign": r.assignPath(a, [e.at], e.c ? input(e.c) : "Av", ctx); break
        case "delete": r.deletePath(a, [e.at], ctx); break
        case "poison": r.poisonPath(a, [e.at], r.validationError("PZ" + e.at, ctx, r.ERROR_KIND.OperationInputFailed), ctx); break
        }
    }
    const trace = [], skips = { count: 0, causes: [] }
    let terminal, pending = false, end = p.window
    const opts = { metadata: FIELDS }
    if (p.cursor === "window") {
        opts.windowEnd = end
        opts.onSkip = (_f, _e, cause, n) => { skips.count += n; skips.causes.push(cause); end += n; cursor.setWindow(0, end) }
    }
    const cursor = r.iterate(r.capturePath(a, [], ctx, p.Im), [], ctx, opts)
    let delivered = 0
    const pump = async () => {
        for (;;) {
            if (p.cursor === "closeWithPull" && delivered === p.retAfter) {
                pending = true
                const pull = Promise.resolve(cursor.next()).then(s => s.done ? "done" : "item:" + JSON.stringify({ i: s.metadata?.index0 }), e => "REJECT:" + fmt(e))
                const closed = await cursor.return()
                const issued = await pull
                pending = false
                if (issued.startsWith("item:")) delivered++
                terminal = "closed(" + (closed.done ? "done" : "NOT-DONE") + ") issued=" + (issued.startsWith("item") ? "item" : issued)
                return
            }
            if (p.cursor === "return" && delivered === p.retAfter) {
                pending = true
                const s = await cursor.return()
                pending = false
                terminal = s.done ? "done(return)" : "RETURN-NOT-DONE"
                const after = await cursor.next()
                if (!after.done) terminal += " NEXT-AFTER-RETURN"
                return
            }
            pending = true
            let s
            try { s = await cursor.next() } catch (e) { pending = false; terminal = "REJECT:" + fmt(e); return }
            pending = false
            if (s.done) { terminal = "done"; return }
            delivered++
            if (p.cursor === "window") { end += 1; cursor.setWindow(0, end) }
            const item = { value: r.lookupPath(s.value, [], ctx), meta: s.metadata }
            trace.push(item)
        }
    }
    const pumping = pump()
    if (p.lateWrite) { r.assignPath(a, [0], "LATE", ctx); r.run(a, [], "push", ["LATEPUSH"], ctx, bang) }
    await turns(2)
    for (const i of p.order) { controls[i]?.settle(); await turns(2) }
    await turns(6)
    const stalled = pending || terminal === undefined
    // resolve payloads and metadata
    const done = async v => { try { return fmt(await v) } catch (e) { return "REJECT:" + fmt(e) } }
    const settledTrace = []
    for (const it of trace) {
        const meta = {}
        for (const f of FIELDS) meta[f] = it.meta ? await Promise.race([done(it.meta[f]), turns(4).then(() => "<pending>")]) : "-"
        settledTrace.push({ v: await Promise.race([done(it.value), turns(4).then(() => "<pending>")]), ...meta })
    }
    return { trace: settledTrace, terminal: stalled ? "STALL" : terminal, skips: skips.count, pumping }
}

const key = t => t.map(x => JSON.stringify(x))
let problems = 0, errors = 0, n = 0
const stats = { items: 0, terms: {}, cursors: {}, modes: {} }
const KINDS_DELAY = ["sync", "native", "ordered"]
for (let seed = Number(first); seed < Number(first) + Number(count); seed++) {
    const p = makeProgram(seed)
    n++
    try {
        const ref = await runProgram(p, Array(p.nCtl).fill("ready"))
        stats.items += ref.trace.length; const tk = ref.terminal.split(":").slice(0, 2).join(":"); stats.terms[tk] = (stats.terms[tk] ?? 0) + 1; stats.cursors[p.cursor] = (stats.cursors[p.cursor] ?? 0) + 1; const mk = MODE_NAME[p.Pm] + ">" + MODE_NAME[p.Im]; stats.modes[mk] = (stats.modes[mk] ?? 0) + 1
        const partialUnordered = (p.cursor === "return" || p.cursor === "closeWithPull") && p.Im === r.CHAIN_MODE.Unordered
        const full = partialUnordered ? await runProgram(p, Array(p.nCtl).fill("ready"), "plain") : undefined
        const rand = rng(seed * 7919)
        const variants = []
        for (let v = 0; v < 3; v++) variants.push(Array.from({ length: p.nCtl }, () => KINDS_DELAY[Math.floor(rand() * 3)]))
        variants.push(Array(p.nCtl).fill("native"))
        for (const kinds of variants) {
            const got = await runProgram(p, kinds)
            const unordered = p.Im === r.CHAIN_MODE.Unordered
            const A = key(ref.trace), B = key(got.trace)
            const subset = partialUnordered && B.length === A.length && B.every(x => key(full.trace).includes(x)) && new Set(B).size === B.length
            const same = subset || (unordered ? JSON.stringify(A.slice().sort()) === JSON.stringify(B.slice().sort()) : JSON.stringify(A) === JSON.stringify(B))
            const issues = []
            if (got.terminal === "STALL") issues.push("STALL")
            else if (got.terminal !== ref.terminal) issues.push(`TERMINAL ${got.terminal} vs ${ref.terminal}`)
            if (!same && got.terminal !== "STALL") issues.push("TRACE")
            if (p.cursor === "window" && got.skips !== ref.skips && got.terminal !== "STALL") issues.push(`SKIPS ${got.skips} vs ${ref.skips}`)
            if (ref.terminal === "STALL") issues.push("REF-STALL")
            if (issues.length) {
                problems++
                console.log(`seed ${seed} ${issues.join(",")} Pm=${MODE_NAME[p.Pm]} Im=${MODE_NAME[p.Im]} cursor=${p.cursor} base=${fmt(p.base)} edits=${JSON.stringify(p.edits.map(e => ({ ...e, c: e.c && (e.c.outcome.error ? "ERR" : e.c.outcome.value) })))} order=${p.order} kinds=${kinds}`)
                if (verbose) console.log("  ref", ref.terminal, A.join(" "), "\n  got", got.terminal, B.join(" "))
                break
            }
        }
    } catch (e) { errors++; console.log(`seed ${seed} HARNESS ${e?.stack ?? e}`) }
}
console.log(JSON.stringify(stats))
console.log(`done ${n} programs from ${first}: ${problems} with problems, ${errors} errors`)
