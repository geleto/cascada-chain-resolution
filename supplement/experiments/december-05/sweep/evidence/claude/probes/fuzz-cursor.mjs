// Cursor-focused differential fuzzer: staggered cursors over one source with
// interleaved pulls, return(), later writes and settlements. Oracle: the same
// issuance order with every input ready and every cursor drained fully.
// A cursor captures at issuance (iterate-plan 7), so:
//  - ordered (Complete/Sequential source mode): delivered list is a prefix of the oracle list;
//    full when never closed; an outstanding pull at return() still delivers its own item.
//  - unordered: delivered set is a subset of the oracle set; equal when never closed.
// node probes/fuzz-cursor.mjs <firstSeed> <count> [mode|all]
import * as h from "./lib.mjs"
const { r } = h

const [firstSeed = 1, count = 50] = process.argv.slice(2, 4).map(Number)
const modeArg = process.argv[4] ?? "all"
const modes = modeArg === "all" ? ["Complete", "Sequential", "Unordered"] : modeArg.split(",")
const LET = ["a", "b", "c", "d", "e", "x", "y"]

function rng(seed) {
    let a = seed >>> 0
    const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1))
    return { next, int, pick: l => l[int(0, l.length - 1)], chance: p => next() < p }
}

function generate(seed) {
    const g = rng(seed)
    let id = 0
    const arg = (value, p = 0.5) => ({ id: id++, value, deferred: g.chance(p) })
    const base = Array.from({ length: g.int(1, 5) }, () => g.pick(LET))
    const construct = g.pick(["literal", "concat", "splice", "slice", "concat2"])
    const ctor = { kind: construct }
    if (construct === "concat") ctor.part = arg(Array.from({ length: g.int(0, 3) }, () => g.pick(LET)), 0.8)
    if (construct === "concat2") { ctor.part = arg(Array.from({ length: g.int(0, 2) }, () => g.pick(LET)), 0.8); ctor.tail = Array.from({ length: g.int(1, 3) }, () => g.pick(LET)) }
    if (construct === "splice") { ctor.start = arg(g.int(0, base.length), 0.8); ctor.count = arg(g.int(0, 2), 0.5); ctor.item = g.pick(LET) }
    if (construct === "slice") ctor.end = arg(g.int(0, base.length + 1), 0.8)
    const commands = []
    let cursors = 0
    const n = g.int(6, 16)
    for (let i = 0; i < n; i++) {
        const roll = g.next()
        if (roll < 0.22 || cursors === 0) commands.push({ op: "cursor", id: cursors++, via: g.pick(["direct", "direct", "Complete", "Sequential", "Unordered"]), meta: g.chance(0.5) })
        else if (roll < 0.55) commands.push({ op: "pull", id: g.int(0, cursors - 1) })
        else if (roll < 0.62) commands.push({ op: "return", id: g.int(0, cursors - 1) })
        else if (roll < 0.85) commands.push({ op: "write", ...genWrite() })
        else commands.push({ op: "settle" })
    }
    return { seed, base, ctor, commands }
    function genWrite() {
        const m = g.pick(["push", "unshift", "assign", "splice", "delete", "pop", "shift", "reverse", "fill"])
        switch (m) {
        case "push": case "unshift": return { m, args: [arg(g.pick(LET), 0.3)] }
        case "assign": return { m, key: g.int(0, 6), value: arg(g.pick(LET), 0.3) }
        case "delete": return { m, key: g.int(0, 5) }
        case "splice": return { m, args: [arg(g.int(-2, 4), 0.5), arg(g.int(0, 2), 0.3), arg(g.pick(LET), 0.2)] }
        case "fill": return { m, args: [arg(g.pick(LET), 0.2), arg(g.int(0, 3), 0.4), arg(g.int(1, 5), 0.4)] }
        default: return { m, args: [] }
        }
    }
}

async function execute(program, modeName, delivery, scheduleSeed, oracleMode) {
    const g = rng(scheduleSeed)
    const M = h.MODES[modeName], ctx = h.context(`cursor ${program.seed}`)
    const controls = []
    const input = spec => {
        if (delivery === "ready" || !spec.deferred) return spec.value
        const c = h.control(delivery, ctx)
        controls.push({ c, value: spec.value })
        return c.value
    }
    const settleOne = () => { const i = controls.findIndex(c => !c.done); if (i < 0) return; controls[i].done = true; controls[i].c.resolve(controls[i].value) }
    const lit = new r.Chain(program.base.slice(), ctx, M)
    let source
    const { ctor } = program
    if (ctor.kind === "literal") source = lit
    else if (ctor.kind === "concat") source = new r.Chain(r.run(lit, [], "concat", [input(ctor.part)], ctx, {}), ctx, M)
    else if (ctor.kind === "concat2") source = new r.Chain(r.run(lit, [], "concat", [input(ctor.part), ctor.tail], ctx, {}), ctx, M)
    else if (ctor.kind === "slice") source = new r.Chain(r.run(lit, [], "slice", [0, input(ctor.end)], ctx, {}), ctx, M)
    else { r.run(lit, [], "splice", [input(ctor.start), input(ctor.count), ctor.item], ctx, { mutationScopeDepth: 0 }); source = lit }
    const cursors = []
    for (const cmd of program.commands) {
        switch (cmd.op) {
        case "cursor": {
            const src = cmd.via === "direct" ? source : r.capturePath(source, [], ctx, h.MODES[cmd.via])
            const facts = cmd.meta ? { metadata: ["index0", "last", "length"] } : {}
            const ordered = (cmd.via === "direct" ? M : h.MODES[cmd.via]) !== r.CHAIN_MODE.Unordered
            cursors[cmd.id] = { cursor: r.iterate(src, [], ctx, facts), items: [], outstanding: undefined, closed: false, terminal: undefined, ordered, meta: cmd.meta }
            break
        }
        case "pull": {
            const c = cursors[cmd.id]
            if (oracleMode || c.closed || c.outstanding || c.terminal) break
            issue(c)
            break
        }
        case "return": {
            if (oracleMode) break
            const c = cursors[cmd.id]
            c.closed = true
            c.closeResult = c.cursor.return()
            break
        }
        case "write": {
            const depth = { mutationScopeDepth: 0 }
            if (cmd.m === "assign") r.assignPath(source, [cmd.key], input(cmd.value), ctx, 0)
            else if (cmd.m === "delete") r.deletePath(source, [cmd.key], ctx, 0)
            else r.run(source, [], cmd.m, cmd.args.map(input), ctx, depth)
            break
        }
        case "settle": if (delivery !== "ready") settleOne(); break
        }
        if (g.chance(0.4)) await h.turn()
    }
    // settle everything, then drain open cursors
    for (const c of controls) if (!c.done) { c.done = true; c.c.resolve(c.value) }
    await h.turns(2)
    for (const c of cursors) {
        if (c.outstanding) await waitStep(c)
        if (oracleMode || !c.closed) while (!c.terminal) { issue(c); await waitStep(c) }
    }
    const finalExport = await h.settle(r.export(source, [], ctx), ctx)
    return { cursors: cursors.map(c => ({ items: c.items, terminal: c.terminal ?? (c.closed ? "closed" : "?"), ordered: c.ordered, closed: c.closed })), finalExport, fatal: String(ctx.execution.fatalError) }

    function issue(c) {
        const p = c.cursor.next()
        c.outstanding = p.then(async step => {
            if (step.done) { c.terminal = c.closed && !c.items.length && false ? "closed" : "done"; return }
            const index = c.meta ? await h.settle(step.metadata.index0, ctx) : step.index !== undefined ? await h.settle(step.index, ctx) : "?"
            const value = await h.settle(r.export(step.value, [], ctx), ctx)
            const extra = c.meta ? `/last=${await h.settle(step.metadata.last, ctx)}/len=${await h.settle(step.metadata.length, ctx)}` : ""
            c.items.push(`${index}=${value}${extra}`)
        }, e => { c.terminal = "rejected:" + h.describe(e) })
    }
    async function waitStep(c) {
        let timer
        const res = await Promise.race([c.outstanding.then(() => "ok"), new Promise(res => { timer = setTimeout(() => res("STALL"), 3000) })])
        clearTimeout(timer)
        c.outstanding = undefined
        if (res === "STALL") c.terminal = "STALL"
    }
}

let fails = 0, runs = 0
for (let seed = firstSeed; seed < firstSeed + count; seed++) {
    const program = generate(seed)
    for (const modeName of modes) {
        const oracle = await execute(program, modeName, "ready", seed, true)
        for (const delivery of ["ready", "native", "ordered"]) for (const sched of [seed * 3 + 1, seed * 5 + 2]) {
            runs++
            const run = await execute(program, modeName, delivery, sched, false)
            const problems = []
            if (run.finalExport !== oracle.finalExport) problems.push(`final export ${run.finalExport} vs ${oracle.finalExport}`)
            if (run.fatal !== "null") problems.push("fatal " + run.fatal)
            run.cursors.forEach((c, i) => {
                const o = oracle.cursors[i]
                if (c.terminal === "STALL") problems.push(`cursor ${i} STALL after ${JSON.stringify(c.items)}`)
                if (c.ordered) {
                    const prefixOk = c.items.every((it, k) => it === o.items[k])
                    if (!prefixOk) problems.push(`cursor ${i} ordered items ${JSON.stringify(c.items)} not a prefix of ${JSON.stringify(o.items)}`)
                    if (!c.closed && (c.items.length !== o.items.length || c.terminal !== o.terminal)) problems.push(`cursor ${i} open: ${JSON.stringify(c.items)} ${c.terminal} vs ${JSON.stringify(o.items)} ${o.terminal}`)
                } else {
                    const set = new Set(o.items)
                    const extra = c.items.filter(it => !set.has(it))
                    if (extra.length) problems.push(`cursor ${i} unordered items ${JSON.stringify(extra)} not in ${JSON.stringify(o.items)}`)
                    if (new Set(c.items).size !== c.items.length) problems.push(`cursor ${i} duplicate delivery ${JSON.stringify(c.items)}`)
                    if (!c.closed && (c.items.length !== o.items.length || c.terminal !== o.terminal)) problems.push(`cursor ${i} open: ${JSON.stringify([...c.items].sort())} ${c.terminal} vs ${JSON.stringify([...o.items].sort())} ${o.terminal}`)
                }
            })
            if (problems.length) {
                fails++
                console.log(JSON.stringify({ seed, mode: modeName, delivery, sched, problems, program }))
            }
        }
    }
}
console.log(JSON.stringify({ summary: true, firstSeed, count, modes, runs, fails }))
