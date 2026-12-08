// Early-vs-fresh progress differential. node px.mjs <firstSeed> <count> [kind=native|ordered] [verbose]
// Run A: issue every observer early (after all edits), then settle controls one by one in p.order.
// Run B(k, obs): replay, settle k controls, then issue ONE fresh observer alone.
// If B answers within the checkpoint turns but A's early observer had not answered at checkpoint k -> MISSED.
// Values must agree whenever both answer (WRONG), and every observer must answer after all settle (STALL).
import { r, MODE_NAME, context, control, turns, fmt } from "./lib.mjs"
import { makeProgram } from "./ix-program.mjs"

const [first = "1", count = "100", heldKind = "native", verbose] = process.argv.slice(2)
const OBS = {
    export: (a, ctx) => r.export(a, [], ctx),
    p0: (a, ctx) => r.export(a, [0], ctx), p1: (a, ctx) => r.export(a, [1], ctx),
    p2: (a, ctx) => r.export(a, [2], ctx), p3: (a, ctx) => r.export(a, [3], ctx),
    length: (a, ctx) => r.lookupPath(a, ["length"], ctx),
    includesX: (a, ctx) => r.run(a, [], "includes", ["X"], ctx, {}),
    includesUndef: (a, ctx) => r.run(a, [], "includes", [undefined], ctx, {}),
    indexOfK: (a, ctx) => r.run(a, [], "indexOf", ["K"], ctx, {}),
    lastIndexOfA: (a, ctx) => r.run(a, [], "lastIndexOf", ["A"], ctx, {}),
    hasError: (a, ctx) => r.hasError(a, [], ctx),
    join: (a, ctx) => r.run(a, [], "join", [","], ctx, {}),
    atLast: (a, ctx) => r.export(new r.Chain(r.run(a, [], "at", [-1], ctx, {}), ctx, a._mode), [], ctx),
    slice13: (a, ctx) => r.export(new r.Chain(r.run(a, [], "slice", [1, 3], ctx, {}), ctx, a._mode), [], ctx),
    firstItem: (a, ctx) => {
        const c = r.iterate(a, [], ctx, { metadata: ["index0"] })
        return Promise.resolve(c.next()).then(s => s.done ? "done" : a._mode === r.CHAIN_MODE.Unordered ? "item" : Promise.resolve(s.metadata.index0).then(i => "item@" + i))
    },
}
function observe(result) {
    const box = { done: false }
    if (result && typeof result.then === "function")
        result.then(v => { box.done = true; box.v = fmt(v) }, e => { box.done = true; box.v = "REJECT:" + fmt(e) })
    else { box.done = true; box.v = fmt(result) }
    return box
}

async function replay(p, kinds, issueAt, names) {
    const ctx = context("px" + p.seed)
    const { a, controls } = p.build(ctx, kinds)
    const boxes = {}, history = {}
    const issue = () => { for (const n of names) boxes[n] = observe(OBS[n](a, ctx)) }
    const snap = k => { for (const n of names) (history[n] ??= [])[k] = boxes[n]?.done ? boxes[n].v : undefined }
    if (issueAt === 0) issue()
    await turns(Number(process.env.TURNS ?? 3))
    snap(0)
    for (let k = 1; k <= p.order.length; k++) {
        controls[p.order[k - 1]]?.settle()
        await turns(Number(process.env.TURNS ?? 3))
        if (issueAt === k) { issue(); await turns(Number(process.env.TURNS ?? 3)) }
        snap(k)
    }
    await turns(6)
    const final = {}
    for (const n of names) final[n] = boxes[n]?.done ? boxes[n].v : "STALL"
    return { history, final }
}

let problems = 0, errors = 0, n = 0, checks = 0
for (let seed = Number(first); seed < Number(first) + Number(count); seed++) {
    const p = makeProgram(seed)
    if (!p.nCtl) continue
    n++
    const kinds = Array(p.nCtl).fill(heldKind)
    const names = process.env.ONLY ? process.env.ONLY.split(",") : Object.keys(OBS)
    try {
        const A = await replay(p, kinds, 0, names)
        const R = await replay(p, Array(p.nCtl).fill("ready"), 0, names)
        const report = []
        for (const name of names) {
            if (A.final[name] === "STALL") { report.push(`STALL ${name}`); continue }
            if (A.final[name] !== R.final[name]) report.push(`WRONG ${name} ${A.final[name]} vs ready ${R.final[name]}`)
            for (let k = 1; k <= p.order.length; k++) {
                if (A.history[name][k] !== undefined) break
                checks++
                const B = await replay(p, kinds, k, [name])
                const fresh = B.history[name][k]
                if (fresh !== undefined) {
                    report.push(`MISSED ${name} at k=${k}: fresh=${fresh} early pending (final ${A.final[name]})`)
                    break
                }
            }
        }
        if (report.length) {
            problems++
            console.log(`seed ${seed} Pm=${MODE_NAME[p.Pm]} base=${fmt(p.base)} edits=${JSON.stringify(p.edits.map(e => ({ ...e, c: e.c && (e.c.outcome.error ? "ERR" : e.c.outcome.value), el: e.el && (e.el.outcome.error ? "ERR" : e.el.outcome.value) })))} order=${p.order}\n   ${report.join("\n   ")}`)
        }
    } catch (e) { errors++; console.log(`seed ${seed} HARNESS ${e?.stack ?? e}`) }
}
console.log(`done ${n} programs from ${first}: ${problems} with problems, ${errors} errors, ${checks} fresh checks`)
