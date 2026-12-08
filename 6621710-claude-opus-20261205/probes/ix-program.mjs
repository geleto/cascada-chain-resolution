// Program generator shared by px.mjs (same edit vocabulary as ix.mjs, plus build()).
import { r, MODES, control } from "./lib.mjs"

export function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32 }

export function makeProgram(seed) {
    const rand = rng(seed), pick = a => a[Math.floor(rand() * a.length)], int = n => Math.floor(rand() * n)
    const base = Array.from({ length: 2 + int(3) }, (_, i) => "ABCDE"[i])
    if (rand() < 0.2) delete base[int(base.length)]
    const Pm = pick(MODES)
    const edits = [], nEdits = 1 + int(3)
    let nCtl = 0
    const ctl = gen => ({ id: nCtl++, outcome: rand() < 0.12 ? { error: true } : { value: gen() } })
    for (let i = 0; i < nEdits; i++) {
        const kind = pick(["push", "splice", "fill", "copyWithin", "concat", "slice", "reverse", "assign", "delete", "shift", "pop", "poison", "unshift", "with", "length"])
        const e = { kind }
        if (kind === "push" || kind === "unshift") e.c = ctl(() => pick(["P", "Q", undefined]))
        if (kind === "splice") { e.at = int(3); e.c = ctl(() => int(3)); e.ins = rand() < 0.5 ? ["S"] : [] }
        if (kind === "fill") { e.c = ctl(() => int(4) - 1); e.end = rand() < 0.5 ? undefined : 1 + int(4) }
        if (kind === "copyWithin") { e.t = int(3); e.c = ctl(() => int(4)); e.end = rand() < 0.5 ? undefined : 1 + int(4) }
        if (kind === "concat") { e.c = ctl(() => pick([[], ["K"], ["K", "L"]])); if (rand() < 0.4) e.el = ctl(() => pick(["Pe", undefined])) }
        if (kind === "slice") e.c = ctl(() => int(5))
        if (kind === "assign" || kind === "delete" || kind === "poison") e.at = int(4)
        if (kind === "with") { e.at = int(3); e.c = ctl(() => "Wv") }
        if (kind === "assign") e.c = rand() < 0.5 ? ctl(() => "Av") : undefined
        if (kind === "length") e.n = int(4)
        edits.push(e)
    }
    const order = Array.from({ length: nCtl }, (_, i) => i).sort(() => rand() - 0.5)
    const p = { seed, base, Pm, edits, nCtl, order }
    p.build = (ctx, kinds) => {
        const controls = []
        const input = c => {
            const outcome = c.outcome.error ? { error: r.validationError("E" + c.id, ctx, r.ERROR_KIND.OperationInputFailed) } : c.outcome
            const h = control(kinds[c.id], outcome)
            controls[c.id] = h
            return h.input
        }
        let a = new r.Chain(base.slice(), ctx, Pm)
        const bang = { mutationScopeDepth: 0 }
        for (const e of edits) {
            switch (e.kind) {
            case "push": r.run(a, [], "push", [input(e.c)], ctx, bang); break
            case "unshift": r.run(a, [], "unshift", [input(e.c)], ctx, bang); break
            case "splice": r.run(a, [], "splice", [e.at, input(e.c), ...e.ins], ctx, bang); break
            case "fill": r.run(a, [], "fill", e.end === undefined ? ["X", input(e.c)] : ["X", input(e.c), e.end], ctx, bang); break
            case "copyWithin": r.run(a, [], "copyWithin", e.end === undefined ? [e.t, input(e.c)] : [e.t, input(e.c), e.end], ctx, bang); break
            case "concat": a = new r.Chain(r.run(a, [], "concat", e.el ? [input(e.c), [input(e.el), "M"]] : [input(e.c)], ctx, {}), ctx, Pm); break
            case "slice": a = new r.Chain(r.run(a, [], "slice", [0, input(e.c)], ctx, {}), ctx, Pm); break
            case "with": a = new r.Chain(r.run(a, [], "with", [e.at, input(e.c)], ctx, {}), ctx, Pm); break
            case "reverse": r.run(a, [], "reverse", [], ctx, bang); break
            case "shift": r.run(a, [], "shift", [], ctx, bang); break
            case "pop": r.run(a, [], "pop", [], ctx, bang); break
            case "assign": r.assignPath(a, [e.at], e.c ? input(e.c) : "Av", ctx); break
            case "delete": r.deletePath(a, [e.at], ctx); break
            case "poison": r.poisonPath(a, [e.at], r.validationError("PZ" + e.at, ctx, r.ERROR_KIND.OperationInputFailed), ctx); break
            case "length": r.assignPath(a, ["length"], e.n, ctx); break
            }
        }
        return { a, controls }
    }
    return p
}
