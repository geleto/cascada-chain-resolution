// First experiment P1: Array result handed to other Chains, alias write, ordered host effect, repair.
import { r, MODES, MODE_NAME, KINDS, context, control, track, show, fmt, turns, poisonE } from "./lib.mjs"

const only = process.argv[2]
const lines = []
for (const mode of MODES) for (const kind of KINDS) for (const outcomeName of ["1", "0", "E"]) {
    if (only && !`${MODE_NAME[mode]}/${kind}/${outcomeName}`.includes(only)) continue
    const ctx = context("P1")
    const effects = []
    const host = new r.ContextChain({ log: r.externalState({ note(v) { effects.push(fmt(v)) } }) }, ctx, { log: {} })
    const E = poisonE(ctx, "E")
    const ctl = control(kind, outcomeName === "E" ? { error: E } : { value: Number(outcomeName) })
    const A = { n: "A" }
    const src = new r.Chain([A, "B", "C"], ctx, mode)
    const removed = new r.Chain(r.run(src, [], "splice", [ctl.input, 1, "X"], ctx, { mutationScopeDepth: 0 }), ctx, mode)
    const h = r.capturePath(src, [], ctx)
    const rec = new r.Chain({}, ctx, mode)
    r.assignPath(rec, ["a"], r.lookupPath(src, [], ctx), ctx)
    r.assignPath(rec, ["b"], r.lookupPath(src, [], ctx), ctx)
    const write = track(r.assignPath(rec, ["a", 0], "W", ctx))
    const note = track(r.run(host, ["log"], "note", [r.lookupPath(rec, ["b"], ctx)], ctx, { mutationScopeDepth: 1 }))
    const repair = track(r.repairPath(src, [], ctx))
    // Checkpoint reads issued while S is held.
    const cp = {
        "src[0]": track(r.export(src, [0], ctx)),
        "h[0]": track(r.export(h, [0], ctx)),
        "rec.a[0]": track(r.export(rec, ["a", 0], ctx)),
        "rec.b[0]": track(r.export(rec, ["b", 0], ctx)),
        "src.inclX": track(r.run(src, [], "includes", ["X"], ctx, {})),
        "rec.a.inclX": track(r.run(rec, ["a"], "includes", ["X"], ctx, {})),
        "src.hasError": track(r.hasError(src, [], ctx)),
        "src.len": track(r.lookupPath(src, ["length"], ctx)),
        "removed": track(r.export(removed, [], ctx)),
    }
    await turns(2)
    const before = Object.entries(cp).map(([k, b]) => `${k}=${show(b)}`).join(" ") + ` write=${show(write)} note=${show(note)} repair=${show(repair)} effects=${effects.length}`
    ctl.settle()
    await turns(4)
    const after = {
        src: track(r.export(src, [], ctx)), h: track(r.export(h, [], ctx)),
        "rec.a": track(r.export(rec, ["a"], ctx)), "rec.b": track(r.export(rec, ["b"], ctx)),
        removed: track(r.export(removed, [], ctx)),
    }
    await turns(3)
    const afterS = Object.entries(after).map(([k, b]) => `${k}=${show(b)}`).join(" ") + ` write=${show(write)} note=${show(note)} repair=${show(repair)} effects=${JSON.stringify(effects)}`
    const cpAfter = Object.entries(cp).map(([k, b]) => `${k}=${show(b)}`).join(" ")
    // Second-stage repairs.
    const rh = track(r.repairPath(h, [], ctx)), r3 = track(r.repairPath(src, [3], ctx))
    await turns(2)
    const fin = { src: track(r.export(src, [], ctx)), h: track(r.export(h, [], ctx)), "rec.a": track(r.export(rec, ["a"], ctx)) }
    await turns(2)
    const finS = `repair(h)=${show(rh)} repair(src[3])=${show(r3)} ` + Object.entries(fin).map(([k, b]) => `${k}=${show(b)}`).join(" ")
    lines.push(`== ${MODE_NAME[mode]}/${kind}/S=${outcomeName}\n  held:   ${kind === "ready" || kind === "sync" ? "(n/a, not held)" : ""} ${before}\n  cp-final: ${cpAfter}\n  after:  ${afterS}\n  repair2: ${finS}`)
}
console.log(lines.join("\n"))
