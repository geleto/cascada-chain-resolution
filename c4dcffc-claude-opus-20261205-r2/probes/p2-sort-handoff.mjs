// First experiment P2: toSorted result handed to another Chain, alias write, mutating sort, ordered host effect, repair.
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, fmt, turns, poisonE } from "./lib.mjs"

const only = process.argv[2]
const lines = []
for (const mode of MODES) for (const kind of KINDS) for (const outcomeName of ["c", "E"]) {
    if (only && !`${MODE_NAME[mode]}/${kind}/${outcomeName}`.includes(only)) continue
    const ctx = context("P2")
    const effects = [], calls = []
    const host = new r.ContextChain({ log: r.externalState({ note(v) { effects.push(fmt(v)) } }) }, ctx, { log: {} })
    const E = poisonE(ctx, "E")
    const X = control(kind, outcomeName === "E" ? { error: E } : { value: "c" })
    const key = v => v && typeof v === "object" ? v.k : v
    const cmp = (x, y) => { calls.push(key(x) + key(y)); return key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0 }
    const src = new r.Chain([{ k: "b" }, X.input, "a"], ctx, mode)
    const sorted = new r.Chain(r.run(src, [], "toSorted", [cmp], ctx, {}), ctx, mode)
    const rec = new r.Chain({}, ctx, mode)
    r.assignPath(rec, ["a"], r.lookupPath(src, [], ctx), ctx)
    const write = track(r.assignPath(rec, ["a", 0, "k"], "z", ctx))
    const s = track(r.run(src, [], "sort", [cmp], ctx, { mutationScopeDepth: 0 }))
    const note = track(r.run(host, ["log"], "note", [r.lookupPath(sorted, [], ctx)], ctx, { mutationScopeDepth: 1 }))
    const cp = {
        "sorted[0]": track(r.export(sorted, [0], ctx)), "sorted.len": track(r.lookupPath(sorted, ["length"], ctx)),
        "sorted.hasError": track(r.hasError(sorted, [], ctx)),
        "rec.a[0]": track(r.export(rec, ["a", 0], ctx)), "rec.a[2]": track(r.export(rec, ["a", 2], ctx)),
        "rec.a[1]": track(r.export(rec, ["a", 1], ctx)),
        "src[0]": track(r.export(src, [0], ctx)), "src.len": track(r.lookupPath(src, ["length"], ctx)),
        "src.hasError": track(r.hasError(src, [], ctx)),
    }
    await turns(2)
    const fmtSet = o => Object.entries(o).map(([k, b]) => `${k}=${show(b)}`).join(" ")
    const before = fmtSet(cp) + ` write=${show(write)} s=${show(s)} note=${show(note)} effects=${effects.length} calls=${calls.length}`
    X.settle()
    await turns(6)
    const after = { src: track(r.export(src, [], ctx)), sorted: track(r.export(sorted, [], ctx)), "rec.a": track(r.export(rec, ["a"], ctx)) }
    await turns(3)
    const afterS = fmtSet(after) + ` s=${show(s)} note=${show(note)} effects=${JSON.stringify(effects)} calls=${calls.join(",")}`
    const rep = track(r.repairPath(src, [], ctx))
    await turns(2)
    const fin = {
        "src[0]": track(r.export(src, [0], ctx)), "src[1]": track(r.export(src, [1], ctx)), "src[2]": track(r.export(src, [2], ctx)),
        "src.len": track(r.lookupPath(src, ["length"], ctx)), "src.hasError": track(r.hasError(src, [], ctx)),
        sorted: track(r.export(sorted, [], ctx)), "rec.a": track(r.export(rec, ["a"], ctx)),
    }
    await turns(3)
    lines.push(`== ${MODE_NAME[mode]}/${kind}/X=${outcomeName}\n  held:     ${before}\n  cp-final: ${fmtSet(cp)}\n  after:    ${afterS}\n  repair:   repair=${show(rep)} ${fmtSet(fin)}`)
}
console.log(lines.join("\n"))
