// Minimize fuzz-cursor seed 27 (Unordered stall). Try removing steps one at a time.
import * as h from "./lib.mjs"
const { r } = h

const STEPS = ["cursor0", "pull0", "cursor1", "reverse", "return0", "assign5", "cursor2", "pop", "pull2", "cursor3", "pull1"]

async function run(enabled, timing = "ordered", modeName = "Unordered") {
    const ctx = h.context("c1"), M = h.MODES[modeName]
    const lit = new r.Chain(["a", "a", "b"], ctx, M)
    const part = h.control(timing, ctx)
    const S = new r.Chain(r.run(lit, [], "concat", [part.value, ["d"]], ctx, {}), ctx, M)
    const cur = {}
    const items = []
    let outstanding
    const meta = { metadata: ["index0", "last", "length"] }
    for (const s of STEPS) {
        if (!enabled.has(s)) continue
        switch (s) {
        case "cursor0": cur[0] = r.iterate(r.capturePath(S, [], ctx, r.CHAIN_MODE.Complete), [], ctx, meta); break
        case "pull0": cur[0]?.next().catch(() => {}); break
        case "cursor1": cur[1] = r.iterate(r.capturePath(S, [], ctx, r.CHAIN_MODE.Complete), [], ctx, meta); break
        case "reverse": r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 }); break
        case "return0": cur[0]?.return(); break
        case "assign5": r.assignPath(S, [5], "b", ctx, 0); break
        case "cursor2": cur[2] = r.iterate(S, [], ctx, meta); break
        case "pop": r.run(S, [], "pop", [], ctx, { mutationScopeDepth: 0 }); break
        case "pull2": outstanding = cur[2]?.next(); break
        case "cursor3": cur[3] = r.iterate(r.capturePath(S, [], ctx, r.CHAIN_MODE.Unordered), [], ctx); break
        case "pull1": cur[1]?.next().catch(() => {}); break
        }
    }
    part.resolve([])
    await h.turns(2)
    // drain cursor 2
    const got = []
    let terminal
    for (let i = 0; i < 10; i++) {
        const p = outstanding ?? cur[2].next()
        outstanding = undefined
        let timer
        const step = await Promise.race([p, new Promise(res => { timer = setTimeout(() => res("STALL"), 1500) })]).catch(e => ({ rejected: e }))
        clearTimeout(timer)
        if (step === "STALL") { terminal = "STALL"; break }
        if (step.rejected) { terminal = "rejected"; break }
        if (step.done) { terminal = "done"; break }
        got.push(`${await step.metadata.index0}=${h.describe(await r.export(step.value, [], ctx))}`)
    }
    return { got: got.join(","), terminal, exportS: h.describe(await r.export(S, [], ctx)) }
}

const all = new Set(STEPS)
const base = await run(all)
console.log("full:", JSON.stringify(base))
let current = new Set(all)
for (const s of STEPS) {
    if (["cursor2"].includes(s)) continue
    const trial = new Set(current); trial.delete(s)
    const res = await run(trial)
    const stalls = res.terminal === "STALL"
    console.log(`without ${s}: ${JSON.stringify(res)}${stalls ? "  -> still stalls, drop" : "  -> needed"}`)
    if (stalls) current = trial
}
console.log("minimal steps:", [...current].join(" "))
for (const timing of ["native", "ordered"]) for (const modeName of ["Complete", "Sequential", "Unordered"])
    console.log(`minimal ${timing}/${modeName}:`, JSON.stringify(await run(current, timing, modeName)))
