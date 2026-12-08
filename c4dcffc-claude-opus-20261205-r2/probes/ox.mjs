// Open-append oracle. node ox.mjs <firstSeed> <count> [verbose]
// A push-only entry (trusted facts honoured by its body) stays open across gates while readers are issued
// outside it; nested push-only entries and appendMissingOutput markers share its allowance.
// Reference: every control ready and every body synchronous. Checks: reader results, cursor trace,
// final export, hasError, entry results, and STALL after settlement.
import { r, MODES, MODE_NAME, context, control, turns, fmt } from "./lib.mjs"

const [first = "1", count = "200", verbose] = process.argv.slice(2)
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32 }
const bang = { mutationScopeDepth: 0 }

function makeProgram(seed) {
    const rand = rng(seed), pick = a => a[Math.floor(rand() * a.length)], int = n => Math.floor(rand() * n)
    const Pm = pick(MODES)
    const base = pick([[], ["A"], ["A", "B"], "sparse"])
    let nCtl = 0, nGate = 0
    const ctl = gen => ({ id: nCtl++, outcome: rand() < 0.15 ? { error: true } : { value: gen() } })
    const heldReceiver = rand() < 0.15 ? ctl(() => "base") : undefined
    const pre = []
    for (let i = int(3); i > 0; i--) {
        const kind = pick(["push", "splice", "assign", "shift"])
        pre.push(kind === "push" ? { kind, c: ctl(() => pick(["P", undefined])) } : kind === "splice" ? { kind, c: ctl(() => int(3)) } :
            kind === "assign" ? { kind, at: int(3) } : { kind })
    }
    const mayEmit = rand() < 0.35
    const body = (depth, budget) => {
        const actions = []
        let used = 0
        const n = int(4)
        for (let i = 0; i < n; i++) {
            const k = rand()
            if (k < 0.25) actions.push({ kind: "gate", g: nGate++ })
            else if (used >= budget) continue
            else if (k < 0.5) { actions.push({ kind: "push", v: "B" + depth + i }); used++ }
            else if (k < 0.7) { actions.push({ kind: "pushCtl", c: ctl(() => pick(["C" + depth + i, undefined])) }); used++ }
            else if (k < 0.8 && mayEmit) { actions.push({ kind: "missing", markers: rand() < 0.3 }); used++ }
            else if (k < 0.92 && depth < 2) {
                const sub = Math.min(budget - used, 1 + int(2))
                const inner = body(depth + 1, sub)
                actions.push({ kind: "nested", max: rand() < 0.5 ? sub : undefined, inner })
                used += inner.used
            }
        }
        if (rand() < 0.5) actions.push({ kind: "gate", g: nGate++ })
        return { actions, used }
    }
    const bounded = rand() < 0.6
    const budget = bounded ? 1 + int(4) : 4
    const entryBody = body(0, budget)
    const facts = { pushOnly: true, mayPoisonScope: false }
    if (bounded) facts.maximumCount = Math.max(entryBody.used, budget)
    if (mayEmit) facts.mayEmitMissingOutput = true
    const readers = Array.from({ length: 2 + int(4) }, () => pick(["cursor", "includes", "indexOf", "length", "export", "hasError", "atLast", "p0", "p1", "p3", "slice", "join", "getErrors"]))
    const late = pick([undefined, undefined, "push", "assign0", "fill"])
    const readersAfter = late ? Array.from({ length: int(3) }, () => pick(["export", "length", "hasError", "cursor", "p0"])) : []
    const order = [...Array.from({ length: nCtl }, (_, i) => ({ c: i })), ...Array.from({ length: nGate }, (_, i) => ({ g: i }))].sort(() => rand() - 0.5)
    return { seed, Pm, base, heldReceiver, pre, facts, entryBody, readers, late, readersAfter, nCtl, nGate, order }
}

async function runProgram(p, kinds) {
    const ctx = context("ox" + p.seed)
    const ready = kinds === null
    const controls = [], gates = []
    const input = c => {
        const outcome = c.outcome.error ? { error: r.validationError("E" + c.id, ctx, r.ERROR_KIND.OperationInputFailed) } : c.outcome
        const h = control(ready ? "ready" : kinds[c.id], outcome)
        controls[c.id] = h
        return h.input
    }
    const baseValue = p.base === "sparse" ? (() => { const x = ["A"]; x.length = 3; return x })() : p.base.slice()
    const a = new r.Chain(p.heldReceiver ? (() => {
        const h = input(p.heldReceiver)
        const c = control(ready ? "ready" : kinds[p.heldReceiver.id], p.heldReceiver.outcome.error ? { error: r.validationError("ER", ctx, r.ERROR_KIND.OperationInputFailed) } : { value: baseValue })
        controls[p.heldReceiver.id] = c
        void h
        return c.input
    })() : baseValue, ctx, p.Pm)
    for (const e of p.pre) {
        if (e.kind === "push") r.run(a, [], "push", [input(e.c)], ctx, bang)
        else if (e.kind === "splice") r.run(a, [], "splice", [input(e.c), 1], ctx, bang)
        else if (e.kind === "assign") r.assignPath(a, [e.at], "Av", ctx)
        else r.run(a, [], "shift", [], ctx, bang)
    }
    const results = new Map()
    let actionId = 0
    const ids = new Map()
    const assignIds = b => { for (const x of b.actions) { ids.set(x, actionId++); if (x.kind === "nested") assignIds(x.inner) } }
    assignIds(p.entryBody)
    const track = (label, v) => results.set(label, v)
    // pre-create inputs for every control used inside bodies (issuance order independent of gates)
    const prepared = new Map()
    const prepare = b => { for (const x of b.actions) { if (x.kind === "pushCtl") prepared.set(x, input(x.c)); if (x.kind === "nested") prepare(x.inner) } }
    prepare(p.entryBody)
    for (const g of Array.from({ length: p.nGate }, (_, i) => i)) gates[g] = ready ? undefined : Promise.withResolvers()
    const runBody = (b, inner) => {
        const steps = b.actions
        const perform = x => {
            const id = "body" + ids.get(x) + ":"
            if (x.kind === "push") track(id + "push", r.run(inner, [], "push", [x.v], ctx, bang))
            else if (x.kind === "pushCtl") track(id + "pushCtl", r.run(inner, [], "push", [prepared.get(x)], ctx, bang))
            else if (x.kind === "missing") track(id + "missing", r.appendMissingOutput(inner, r.validationError("MISS", ctx, r.ERROR_KIND.OperationInputFailed), ctx))
            else if (x.kind === "nested") {
                const facts = { pushOnly: true, mayPoisonScope: false }
                if (x.max !== undefined) facts.maximumCount = x.max
                if (p.facts.mayEmitMissingOutput) facts.mayEmitMissingOutput = true
                track(id + "nested", r.enter(inner, [], ctx, facts, inner2 => runBody(x.inner, inner2)))
            }
        }
        if (ready) { for (const x of steps) if (x.kind !== "gate") perform(x); return undefined }
        return (async () => { for (const x of steps) { if (x.kind === "gate") await gates[x.g].promise; else perform(x) } })()
    }
    for (const x of ids.keys()) if (x.kind !== "gate") results.set("body" + ids.get(x) + ":" + x.kind, "<not-run>")
    track("entry", r.enter(a, [], ctx, { ...p.facts }, inner => runBody(p.entryBody, inner)))
    const traces = []
    const issueReader = (kind, label) => {
        const track = (_k, v) => results.set(label, v)
        switch (kind) {
        case "cursor": {
            const cursor = r.iterate(a, [], ctx, { metadata: ["index0"] })
            const items = []
            const t = { items, terminal: undefined }
            traces.push(t)
            ;(async () => {
                try {
                    for (;;) { const s = await cursor.next(); if (s.done) { t.terminal = "done"; return } items.push({ v: r.lookupPath(s.value, [], ctx), i: s.metadata.index0 }) }
                } catch (e) { t.terminal = "REJECT:" + fmt(e) }
            })()
            return track("cursor", t)
        }
        case "includes": return track(kind, r.run(a, [], "includes", ["B01"], ctx, {}))
        case "indexOf": return track(kind, r.run(a, [], "indexOf", ["C02"], ctx, {}))
        case "length": return track(kind, r.lookupPath(a, ["length"], ctx))
        case "export": return track(kind, r.export(a, [], ctx))
        case "hasError": return track(kind, r.hasError(a, [], ctx))
        case "getErrors": return track(kind, r.getErrors(a, [], ctx))
        case "atLast": return track(kind, r.export(new r.Chain(r.run(a, [], "at", [-1], ctx, {}), ctx, p.Pm), [], ctx))
        case "p0": return track(kind, r.export(a, [0], ctx))
        case "p1": return track(kind, r.export(a, [1], ctx))
        case "p3": return track(kind, r.export(a, [3], ctx))
        case "slice": return track(kind, r.export(new r.Chain(r.run(a, [], "slice", [0, 2], ctx, {}), ctx, p.Pm), [], ctx))
        case "join": return track(kind, r.run(a, [], "join", ["|"], ctx, {}))
        }
    }
    let readerNo = 0
    const issue = k => { const label = "r" + readerNo++ + ":" + k; const before = results.size; issueReader(k, label) }
    for (const k of p.readers) issue(k)
    // Late writes are fire-and-register for assignment; only their graph effect is compared.
    if (p.late === "push") track("late", r.run(a, [], "push", ["L"], ctx, bang))
    else if (p.late === "assign0") r.assignPath(a, [0], "Z", ctx)
    else if (p.late === "fill") r.run(a, [], "fill", ["F", 1], ctx, bang)
    for (const k of p.readersAfter) issue(k)
    await turns(2)
    for (const s of p.order) {
        if (s.c !== undefined) controls[s.c]?.settle()
        else gates[s.g]?.resolve()
        await turns(2)
    }
    await turns(8)
    const done = async v => { try { return fmt(await v) } catch (e) { return "REJECT:" + fmt(e) } }
    const race = v => Promise.race([done(v), turns(6).then(() => "<pending>")])
    const out = []
    for (const [label, v] of [...results].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
        if (label.endsWith(":cursor")) {
            const items = []
            for (const it of v.items) items.push(JSON.stringify({ v: await race(it.v), i: await race(it.i) }))
            if (p.Pm === r.CHAIN_MODE.Unordered) items.sort()
            out.push(`${label}=${v.terminal ?? "STALL"}[${items.join(" ")}]`)
        } else out.push(`${label}=${await race(v)}`)
    }
    out.push(`final=${await race(r.export(a, [], ctx))}`)
    out.push(`has=${await race(r.hasError(a, [], ctx))}`)
    return out
}

let problems = 0, errors = 0, n = 0
const KINDS_DELAY = ["sync", "native", "ordered"]
for (let seed = Number(first); seed < Number(first) + Number(count); seed++) {
    const p = makeProgram(seed)
    n++
    try {
        const ref = await runProgram(p, null)
        const rand = rng(seed * 104729)
        const variants = []
        for (let v = 0; v < 3; v++) variants.push(Array.from({ length: p.nCtl }, () => KINDS_DELAY[Math.floor(rand() * 3)]))
        variants.push(Array(p.nCtl).fill("native"))
        for (const kinds of variants) {
            const got = await runProgram(p, kinds)
            const diff = got.map((g, i) => g !== ref[i] ? `${g} (ref ${ref[i]})` : undefined).filter(Boolean)
            if (ref.some(x => x.includes("<pending>") || x.includes("STALL"))) diff.unshift("REF-PENDING " + ref.filter(x => x.includes("<pending>") || x.includes("STALL")).join(" "))
            if (diff.length) {
                problems++
                console.log(`seed ${seed} Pm=${MODE_NAME[p.Pm]} base=${JSON.stringify(p.base)} held=${!!p.heldReceiver} facts=${JSON.stringify(p.facts)} readers=${p.readers} late=${p.late} after=${p.readersAfter} kinds=${kinds}\n   ${diff.join("\n   ")}`)
                if (verbose) console.log("   body=" + JSON.stringify(p.entryBody, (k, v) => k === "outcome" ? (v.error ? "ERR" : v.value) : v) + " pre=" + JSON.stringify(p.pre, (k, v) => k === "outcome" ? (v.error ? "ERR" : v.value) : v) + " order=" + JSON.stringify(p.order))
                break
            }
        }
    } catch (e) { errors++; console.log(`seed ${seed} HARNESS ${String(e?.stack ?? e).split("\n").slice(0, 4).join(" / ")}`) }
}
console.log(`done ${n} programs from ${first}: ${problems} with problems, ${errors} errors`)
