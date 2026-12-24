// Witness C1: an Unordered cursor stops after delivering part of a captured
// Array whose every input has settled. Public API only.
//
//   S = Unordered Chain(["a","a","b"].concat(part, ["d"]))   // part held
//   S!.reverse(); S[5] = "b"; cursor = iterate(S)            // captures [d,b,a,a,<hole>,b] once part = []
//   part.resolve([]); drain cursor
//
// Expected (iterate-plan 7, integration.md iterate): six items (indexes 0..5) then done,
// exactly as with every input ready. Observed: 4 and 5 are delivered, then the pull
// never settles.
//
// node probes/witness-c1-unordered-cursor-stall.mjs [variant] [timing]
import * as h from "./lib.mjs"
const { r } = h

const VARIANTS = {
    witness: {},
    "control:part-ready": { partReady: true },
    "control:no-reverse": { noReverse: true },
    "control:no-assign": { noAssign: true },
    "control:Sequential": { mode: "Sequential" },
    "control:Complete": { mode: "Complete" },
    "control:no-metadata": { noMeta: true },
    "variant:pull-before-settle": { pullBeforeSettle: true },
    "variant:settle-before-cursor": { settleBeforeCursor: true },
    "variant:part-nonempty": { partValue: ["p"] },
    "variant:assign-4": { assignKey: 4 },
    "variant:no-tail": { noTail: true },
    "causal:manual-wake": { manualWake: true },
}

async function run(name, v, timing) {
    const ctx = h.context("C1"), M = h.MODES[v.mode ?? "Unordered"]
    const lit = new r.Chain(["a", "a", "b"], ctx, M)
    const part = v.partReady ? undefined : h.control(timing, ctx)
    const partValue = v.partValue ?? []
    const S = new r.Chain(r.run(lit, [], "concat", v.noTail ? [part ? part.value : partValue] : [part ? part.value : partValue, ["d"]], ctx, {}), ctx, M)
    if (!v.noReverse) r.run(S, [], "reverse", [], ctx, { mutationScopeDepth: 0 })
    if (!v.noAssign) r.assignPath(S, [v.assignKey ?? 5], "b", ctx, 0)
    if (v.settleBeforeCursor) { part?.resolve(partValue); await h.turns(2) }
    const cursor = r.iterate(S, [], ctx, v.noMeta ? {} : { metadata: ["index0"] })
    let outstanding = v.pullBeforeSettle ? cursor.next() : undefined
    if (!v.settleBeforeCursor) { part?.resolve(partValue); await h.turns(2) }
    // Independent controls issued after settlement on the same Chain.
    const exportNow = h.now(r.export(S, [], ctx), ctx)
    const fresh = r.iterate(S, [], ctx, { metadata: ["index0"] })
    const freshItems = []
    for (;;) {
        const s = await Promise.race([fresh.next(), new Promise(res => setTimeout(() => res("STALL"), 1000))])
        if (s === "STALL") { freshItems.push("STALL"); break }
        if (s.done) break
        freshItems.push(`${await (s.metadata?.index0 ?? s.index)}=${h.describe(await r.export(s.value, [], ctx))}`)
    }
    const got = []
    let terminal, woke = false
    for (let i = 0; i < 12; i++) {
        const p = outstanding ?? cursor.next()
        outstanding = undefined
        let timer
        let step = await Promise.race([p, new Promise(res => { timer = setTimeout(() => res("STALL"), 1500) })]).catch(e => ({ rejected: e }))
        clearTimeout(timer)
        if (step === "STALL" && v.manualWake && !woke) {
            // Same window bounds: certifies nothing new; only re-runs discovery.
            woke = true
            got.push("<manual setWindow(0, MAX_SAFE_INTEGER)>")
            cursor.setWindow(0, Number.MAX_SAFE_INTEGER)
            step = await Promise.race([p, new Promise(res => { timer = setTimeout(() => res("STALL"), 1500) })]).catch(e => ({ rejected: e }))
            clearTimeout(timer)
        }
        if (step === "STALL") { terminal = "STALL (watchdog 1.5s; all inputs settled)"; break }
        if (step.rejected) { terminal = "rejected:" + h.describe(step.rejected); break }
        if (step.done) { terminal = "done"; break }
        const index = step.metadata ? await step.metadata.index0 : await step.index
        got.push(`${index}=${h.describe(await r.export(step.value, [], ctx))}`)
    }
    console.log(JSON.stringify({ variant: name, timing, delivered: got.join(" "), terminal, exportAfterSettle: exportNow, freshCursorAfterSettle: freshItems.join(" "), fatal: String(ctx.execution.fatalError) }))
}

const [only, timingArg] = process.argv.slice(2)
for (const timing of timingArg ? [timingArg] : ["native", "ordered"])
    for (const [name, v] of Object.entries(VARIANTS)) if (!only || only === name) await run(name, v, timing)
