// Entry + live-cursor oracle. node ex.mjs <firstSeed> <count> [verbose]
// Program: base Array (mode Pm), 1-4 edits including mutable/readonly enter at an index with a delayed body,
// held controls, and an iterate() cursor on the LIVE chain issued at a random program position (not capturePath).
// Later edits after the cursor must stay invisible to it. Reference: every control ready and every entry body
// synchronous. Checks: ordered trace (Complete, Sequential) or multiset (Unordered), terminal, final export,
// hasError of the chain, and STALL after settlement.
import { r, MODES, MODE_NAME, context, control, turns, fmt } from "./lib.mjs"

const [first = "1", count = "200", verbose] = process.argv.slice(2)
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32 }
const FIELDS = ["index0", "length", "last"]

function makeProgram(seed) {
    const rand = rng(seed), pick = a => a[Math.floor(rand() * a.length)], int = n => Math.floor(rand() * n)
    const base = Array.from({ length: 1 + int(3) }, (_, i) => "ABCD"[i])
    if (rand() < 0.15) delete base[int(base.length)]
    const Pm = pick(MODES)
    const edits = [], nEdits = 1 + int(4)
    let nCtl = 0, nGate = 0
    const ctl = gen => ({ id: nCtl++, outcome: rand() < 0.12 ? { error: true } : { value: gen() } })
    for (let i = 0; i < nEdits; i++) {
        const kind = pick(["enter", "enter", "enter", "splice", "push", "shift", "fill", "copyWithin", "assign", "delete", "poison", "reverse", "unshift", "pop"])
        const e = { kind }
        if (kind === "enter") {
            e.at = rand() < 0.15 ? null : int(4)
            e.mutable = rand() < 0.8
            e.gate = nGate++
            e.body = e.at === null ? pick(["push", "noop", "assign0", "lookup"]) : pick(["assign", "delete", "poison", "noop", "lookup", "assignCtl"])
            if (!e.mutable) e.body = pick(["noop", "lookup"])
            if (e.body === "assignCtl") e.c = ctl(() => pick(["Cv", undefined]))
        }
        if (kind === "push" || kind === "unshift") e.c = ctl(() => pick(["P", "Q", undefined]))
        if (kind === "splice") { e.c = ctl(() => int(3)); e.at = rand() < 0.5 ? "ctl" : int(3); e.ins = rand() < 0.4 ? ["S"] : []; if (e.at === "ctl") { e.atc = e.c; e.c = undefined; e.count = int(2) } }
        if (kind === "fill") { e.c = ctl(() => int(4) - 1) }
        if (kind === "copyWithin") { e.t = int(3); e.c = ctl(() => int(4)) }
        if (kind === "assign" || kind === "delete" || kind === "poison") e.at = int(4)
        edits.push(e)
    }
    const cursorAt = int(nEdits + 1)
    const lateWrite = rand() < 0.4
    const settleOrder = [...Array.from({ length: nCtl }, (_, i) => ({ c: i })), ...Array.from({ length: nGate }, (_, i) => ({ g: i }))].sort(() => rand() - 0.5)
    return { seed, base, Pm, edits, nCtl, nGate, cursorAt, lateWrite, settleOrder, window: 1 + int(2), cursor: pick(["plain", "plain", "window", "return"]), retAfter: int(3) }
}

async function runProgram(p, kinds) {
    const ctx = context("ex" + p.seed)
    const controls = [], gates = [], ready = kinds === null
    const input = c => {
        const outcome = c.outcome.error ? { error: r.validationError("E" + c.id, ctx, r.ERROR_KIND.OperationInputFailed) } : c.outcome
        const h = control(ready ? "ready" : kinds[c.id], outcome)
        controls[c.id] = h
        return h.input
    }
    const a = new r.Chain(p.base.slice(), ctx, p.Pm)
    const bang = { mutationScopeDepth: 0 }
    const entries = []
    let cursor
    const trace = [], skips = { count: 0 }
    let end = p.window
    const issueCursor = () => {
        const opts = { metadata: FIELDS }
        if (p.cursor === "window") {
            opts.windowEnd = end
            opts.onSkip = (_f, _e, _cause, n) => { skips.count += n; end += n; cursor.setWindow(0, end) }
        }
        cursor = r.iterate(a, [], ctx, opts)
    }
    p.edits.forEach((e, i) => {
        if (i === p.cursorAt) issueCursor()
        switch (e.kind) {
        case "enter": {
            const ctlInput = e.c ? input(e.c) : undefined
            const bodyOp = inside => {
                switch (e.body) {
                case "assign": return r.assignPath(inside, [], "Ev" + e.gate, ctx)
                case "assignCtl": return r.assignPath(inside, [], ctlInput, ctx)
                case "delete": return r.deletePath(inside, [], ctx)
                case "poison": return r.poisonPath(inside, [], r.validationError("PE" + e.gate, ctx, r.ERROR_KIND.OperationInputFailed), ctx)
                case "lookup": return void r.lookupPath(inside, [], ctx)
                case "push": return r.run(inside, [], "push", ["Ep" + e.gate], ctx, bang)
                case "assign0": return r.assignPath(inside, [0], "E0v" + e.gate, ctx)
                case "noop": return undefined
                }
            }
            let body
            if (ready) body = inside => { bodyOp(inside) }
            else {
                const g = Promise.withResolvers()
                gates[e.gate] = g
                body = async inside => { await g.promise; bodyOp(inside) }
            }
            entries.push(r.enter(a, e.at === null ? [] : [e.at], ctx, e.mutable, body))
            break
        }
        case "push": r.run(a, [], "push", [input(e.c)], ctx, bang); break
        case "unshift": r.run(a, [], "unshift", [input(e.c)], ctx, bang); break
        case "splice": r.run(a, [], "splice", e.atc ? [input(e.atc), e.count, ...e.ins] : [e.at, input(e.c), ...e.ins], ctx, bang); break
        case "fill": r.run(a, [], "fill", ["X", input(e.c)], ctx, bang); break
        case "copyWithin": r.run(a, [], "copyWithin", [e.t, input(e.c)], ctx, bang); break
        case "reverse": r.run(a, [], "reverse", [], ctx, bang); break
        case "shift": r.run(a, [], "shift", [], ctx, bang); break
        case "pop": r.run(a, [], "pop", [], ctx, bang); break
        case "assign": r.assignPath(a, [e.at], "Av", ctx); break
        case "delete": r.deletePath(a, [e.at], ctx); break
        case "poison": r.poisonPath(a, [e.at], r.validationError("PZ" + e.at, ctx, r.ERROR_KIND.OperationInputFailed), ctx); break
        }
    })
    if (p.cursorAt === p.edits.length) issueCursor()
    let terminal, pending = false, delivered = 0
    const pump = async () => {
        for (;;) {
            if (p.cursor === "return" && delivered === p.retAfter) {
                pending = true
                const s = await cursor.return()
                pending = false
                terminal = s.done ? "done(return)" : "RETURN-NOT-DONE"
                return
            }
            pending = true
            let s
            try { s = await cursor.next() } catch (e) { pending = false; terminal = "REJECT:" + fmt(e); return }
            pending = false
            if (s.done) { terminal = "done"; return }
            delivered++
            if (p.cursor === "window") { end += 1; cursor.setWindow(0, end) }
            trace.push({ value: r.lookupPath(s.value, [], ctx), meta: s.metadata })
        }
    }
    pump()
    if (p.lateWrite) { r.assignPath(a, [0], "LATE", ctx); r.run(a, [], "push", ["LATEPUSH"], ctx, bang) }
    await turns(2)
    for (const s of p.settleOrder) {
        if (s.c !== undefined) controls[s.c]?.settle()
        else gates[s.g]?.resolve()
        await turns(2)
    }
    await turns(8)
    const stalled = pending || terminal === undefined
    const done = async v => { try { return fmt(await v) } catch (e) { return "REJECT:" + fmt(e) } }
    const race = v => Promise.race([done(v), turns(5).then(() => "<pending>")])
    const settledTrace = []
    for (const it of trace) {
        const meta = {}
        for (const f of FIELDS) meta[f] = it.meta ? await race(it.meta[f]) : "-"
        settledTrace.push({ v: await race(it.value), ...meta })
    }
    const final = await race(r.export(a, [], ctx))
    const has = await race(r.hasError(a, [], ctx))
    const ent = []
    for (const x of entries) ent.push(await race(x))
    return { trace: settledTrace, terminal: stalled ? "STALL" : terminal, final, has, ent: ent.join(","), skips: skips.count }
}

const key = t => t.map(x => JSON.stringify(x))
let problems = 0, errors = 0, n = 0
const KINDS_DELAY = ["sync", "native", "ordered"]
const stats = { items: 0, enters: 0, terms: {} }
for (let seed = Number(first); seed < Number(first) + Number(count); seed++) {
    const p = makeProgram(seed)
    n++
    try {
        const ref = await runProgram(p, null)
        stats.items += ref.trace.length; stats.enters += p.nGate; stats.terms[ref.terminal.slice(0, 30)] = (stats.terms[ref.terminal.slice(0, 30)] ?? 0) + 1
        const rand = rng(seed * 7919)
        const variants = []
        for (let v = 0; v < 3; v++) variants.push(Array.from({ length: p.nCtl }, () => KINDS_DELAY[Math.floor(rand() * 3)]))
        variants.push(Array(p.nCtl).fill("native"))
        for (const kinds of variants) {
            const got = await runProgram(p, kinds)
            const unordered = p.Pm === r.CHAIN_MODE.Unordered
            const A = key(ref.trace), B = key(got.trace)
            const partial = p.cursor === "return" && unordered
            const same = partial ? A.length === B.length : unordered ? JSON.stringify(A.slice().sort()) === JSON.stringify(B.slice().sort()) : JSON.stringify(A) === JSON.stringify(B)
            const issues = []
            if (got.terminal === "STALL") issues.push("STALL")
            else if (got.terminal !== ref.terminal) issues.push(`TERMINAL ${got.terminal} vs ${ref.terminal}`)
            if (!same && got.terminal !== "STALL") issues.push("TRACE")
            if (got.final !== ref.final) issues.push(`FINAL ${got.final} vs ${ref.final}`)
            if (got.has !== ref.has) issues.push(`HAS ${got.has} vs ${ref.has}`)
            if (got.ent !== ref.ent) issues.push(`ENTRY ${got.ent} vs ${ref.ent}`)
            if (p.cursor === "window" && got.skips !== ref.skips && got.terminal !== "STALL") issues.push(`SKIPS ${got.skips} vs ${ref.skips}`)
            if (ref.terminal === "STALL") issues.push("REF-STALL")
            if (issues.length) {
                problems++
                console.log(`seed ${seed} ${issues.join(",")} Pm=${MODE_NAME[p.Pm]} cursor=${p.cursor}@${p.cursorAt} base=${fmt(p.base)} edits=${JSON.stringify(p.edits.map(e => ({ ...e, c: e.c && (e.c.outcome.error ? "ERR" : e.c.outcome.value), atc: e.atc && (e.atc.outcome.error ? "ERR" : e.atc.outcome.value) })))} late=${p.lateWrite} order=${JSON.stringify(p.settleOrder)} kinds=${kinds}`)
                if (verbose) console.log("  ref", ref.terminal, A.join(" "), ref.final, "\n  got", got.terminal, B.join(" "), got.final)
                break
            }
        }
    } catch (e) { errors++; console.log(`seed ${seed} HARNESS ${e?.stack ?? e}`) }
}
console.log(JSON.stringify(stats))
console.log(`done ${n} programs from ${first}: ${problems} with problems, ${errors} errors`)
