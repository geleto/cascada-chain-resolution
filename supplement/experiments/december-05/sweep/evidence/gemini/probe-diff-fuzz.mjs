import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, CHAIN_MODE, Execution,
    import: importValue, export: exportValue, run, iterate,
    assignPath, deletePath, lookupPath, capturePath, poisonPath, repairPath,
    hasError, getErrors, isPoisoned, isPoisonError, createPoisonError, ERROR_KIND,
} = api

function mulberry32(seed) {
    let a = seed >>> 0
    return () => {
        a |= 0; a = (a + 0x6D2B79F5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

function summarizeValue(v) {
    if (isPoisonError(v)) {
        const leaves = v.errors ? v.errors : [v]
        const kinds = [...new Set(leaves.map(l => `${l.kind}:${l.cause?.message ?? ""}`))].sort()
        return { poison: true, kinds }
    }
    if (Array.isArray(v)) {
        const out = { array: true, length: v.length, slots: [] }
        for (let i = 0; i < Math.min(v.length, 30); i++) {
            if (!(i in v)) out.slots.push("HOLE")
            else out.slots.push(summarizeValue(v[i]))
        }
        return out
    }
    if (v && typeof v === "object") return { obj: v.tag ?? JSON.stringify(v) }
    if (typeof v === "number" && Number.isNaN(v)) return "NaN"
    if (v === undefined) return "UNDEF"
    return v
}

function genProgram(seed) {
    const rnd = mulberry32(seed)
    const pick = arr => arr[Math.floor(rnd() * arr.length)]
    const initLen = Math.floor(rnd() * 5) // 0..4
    const initSlots = []
    for (let i = 0; i < initLen; i++) {
        const kind = pick(["val", "val", "hole", "undef", "pending", "nested"])
        if (kind === "hole") initSlots.push({ kind: "hole" })
        else if (kind === "undef") initSlots.push({ kind: "val", value: undefined })
        else if (kind === "pending") initSlots.push({ kind: "pending", outcome: rnd() < 0.2 ? "reject" : "resolve", value: pick(["p1", "p2", undefined, 0]), errMsg: `initE${i}` })
        else if (kind === "nested") initSlots.push({ kind: "nested", items: [pick(["n1", "n2"])] })
        else initSlots.push({ kind: "val", value: pick(["A", "B", "C", 1, 2]) })
    }

    const genCtrl = (tag, allowFail = true) => {
        const r = rnd()
        if (allowFail && r < 0.22) return { type: "fail", msg: `err-${tag}` }
        if (r < 0.5) return { type: "val", value: pick([-3, -1, 0, 1, 2, 3, 5, undefined]) }
        return { type: "val", value: pick([0, 1, 2, -1]) }
    }

    const ops = []
    const opCount = 2 + Math.floor(rnd() * 3) // 2..4 ops
    const opPool = [
        "splice!", "splice", "toSpliced", "slice", "fill!", "fill", "copyWithin!", "copyWithin",
        "push!", "push", "pop!", "shift!", "unshift!", "reverse!", "toReversed", "with",
        "concat", "flat", "sort!", "toSorted", "assignIdx", "deleteIdx", "assignLen", "poisonSlot", "repairSlot", "repairRoot",
    ]
    for (let i = 0; i < opCount; i++) {
        const op = pick(opPool)
        const item = { op, id: i }
        if (op === "splice!" || op === "splice" || op === "toSpliced") {
            item.start = genCtrl(`s${i}`)
            item.omitCount = rnd() < 0.15
            if (!item.omitCount) item.count = genCtrl(`c${i}`)
            item.ins = rnd() < 0.6 ? [pick(["X", "Y", 9])] : []
        } else if (op === "slice") {
            item.start = genCtrl(`slS${i}`)
            item.end = genCtrl(`slE${i}`)
        } else if (op === "fill!" || op === "fill") {
            item.val = pick(["F", undefined, 7])
            item.start = genCtrl(`fS${i}`)
            item.end = genCtrl(`fE${i}`)
        } else if (op === "copyWithin!" || op === "copyWithin") {
            item.target = genCtrl(`cwT${i}`)
            item.start = genCtrl(`cwS${i}`)
            item.end = genCtrl(`cwE${i}`)
        } else if (op === "push!" || op === "push" || op === "unshift!") {
            item.ins = rnd() < 0.2 ? [] : [pick(["U1", "U2"])]
        } else if (op === "with") {
            item.idx = genCtrl(`w${i}`)
            item.val = pick(["W", 8])
        } else if (op === "concat") {
            item.part = rnd() < 0.25 ? { type: "fail", msg: `catE${i}` } : { type: "arr", items: [pick(["K1", "K2"])] }
        } else if (op === "flat") {
            item.depth = rnd() < 0.25 ? { type: "fail", msg: `flE${i}` } : { type: "val", value: pick([0, 1, 2, Infinity]) }
        } else if (op === "sort!" || op === "toSorted") {
            item.cmp = pick(["default", "valid", "invalid"])
        } else if (op === "assignIdx" || op === "deleteIdx" || op === "poisonSlot" || op === "repairSlot") {
            item.idx = pick([0, 1, 2])
            item.val = pick(["Z", 5])
        } else if (op === "assignLen") {
            item.len = rnd() < 0.25 ? { type: "val", value: -1 } : { type: "val", value: pick([0, 1, 2, 4]) }
        }
        ops.push(item)
    }
    const queryNeedle = pick(["A", "B", "X", "F", "Z", "NOPE", undefined])
    const queryFrom = genCtrl("qf")
    return { seed, initLen, initSlots, ops, queryNeedle, queryFrom }
}

async function runSchedule(prog, mode, schedule) {
    const fatals = []
    const execution = new Execution(e => fatals.push(e))
    const op = name => ({ execution, errorContext: { source: name } })
    const pendingList = []

    const materialize = (spec) => {
        if (!spec) return undefined
        if (spec.type === "fail") {
            const err = new Error(spec.msg)
            if (schedule === "ready") return createPoisonError(err, op(spec.msg), ERROR_KIND.OperationInputFailed)
            if (schedule === "sync") return rejected(err)
            const t = new OrderedThenable()
            pendingList.push(() => t.reject(err))
            return t
        }
        if (spec.type === "arr") {
            const v = spec.items.slice()
            if (schedule === "ready") return v
            if (schedule === "sync") return ready(v)
            const t = new OrderedThenable()
            pendingList.push(() => t.resolve(v))
            return t
        }
        if (spec.type === "val") {
            if (schedule === "ready") return spec.value
            if (schedule === "sync") return ready(spec.value)
            const t = new OrderedThenable()
            pendingList.push(() => t.resolve(spec.value))
            return t
        }
    }

    const raw = new Array(prog.initLen)
    for (let i = 0; i < prog.initLen; i++) {
        const s = prog.initSlots[i]
        if (s.kind === "hole") continue
        if (s.kind === "val") raw[i] = s.value
        else if (s.kind === "nested") raw[i] = s.items.slice()
        else if (s.kind === "pending") {
            if (s.outcome === "reject") raw[i] = materialize({ type: "fail", msg: s.errMsg })
            else raw[i] = materialize({ type: "val", value: s.value })
        }
    }

    let c = new Chain(importValue(raw, op("init")), op("root"), mode)
    const directResults = []
    let midSnap = null

    for (let k = 0; k < prog.ops.length; k++) {
        const step = prog.ops[k]
        if (k === 1) midSnap = capturePath(c, [], op("midSnap"))
        const mut = { mutationScopeDepth: 0 }
        const obs = {}
        switch (step.op) {
        case "splice!": {
            const args = step.omitCount ? [materialize(step.start)] : [materialize(step.start), materialize(step.count), ...step.ins]
            directResults.push(new Chain(run(c, [], "splice", args, op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        }
        case "splice": case "toSpliced": {
            const args = step.omitCount ? [materialize(step.start)] : [materialize(step.start), materialize(step.count), ...step.ins]
            c = new Chain(run(c, [], step.op, args, op(`op${k}`), obs), op(`c${k}`), mode)
            break
        }
        case "slice":
            c = new Chain(run(c, [], "slice", [materialize(step.start), materialize(step.end)], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "fill!":
            directResults.push(new Chain(run(c, [], "fill", [step.val, materialize(step.start), materialize(step.end)], op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        case "fill":
            c = new Chain(run(c, [], "fill", [step.val, materialize(step.start), materialize(step.end)], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "copyWithin!":
            directResults.push(new Chain(run(c, [], "copyWithin", [materialize(step.target), materialize(step.start), materialize(step.end)], op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        case "copyWithin":
            c = new Chain(run(c, [], "copyWithin", [materialize(step.target), materialize(step.start), materialize(step.end)], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "push!": case "unshift!":
            directResults.push(new Chain(run(c, [], step.op.slice(0, -1), step.ins.slice(), op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        case "push":
            c = new Chain(run(c, [], "push", step.ins.slice(), op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "pop!": case "shift!": case "reverse!":
            directResults.push(new Chain(run(c, [], step.op.slice(0, -1), [], op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        case "toReversed":
            c = new Chain(run(c, [], "toReversed", [], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "with":
            c = new Chain(run(c, [], "with", [materialize(step.idx), step.val], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "concat":
            c = new Chain(run(c, [], "concat", [materialize(step.part)], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "flat":
            c = new Chain(run(c, [], "flat", [materialize(step.depth)], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "sort!": {
            const args = step.cmp === "default" ? [] : step.cmp === "valid" ? [(a, b) => String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0] : [42]
            directResults.push(new Chain(run(c, [], "sort", args, op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        }
        case "toSorted": {
            const args = step.cmp === "default" ? [] : step.cmp === "valid" ? [(a, b) => String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0] : [42]
            c = new Chain(run(c, [], "toSorted", args, op(`op${k}`), obs), op(`c${k}`), mode)
            break
        }
        case "assignIdx":
            assignPath(c, [step.idx], step.val, op(`op${k}`), 0)
            break
        case "deleteIdx":
            deletePath(c, [step.idx], op(`op${k}`), 0)
            break
        case "assignLen":
            assignPath(c, ["length"], materialize(step.len), op(`op${k}`), 0)
            break
        case "poisonSlot":
            poisonPath(c, [step.idx], createPoisonError(new Error(`ps${k}`), op(`ps${k}`), ERROR_KIND.OperationInputFailed), op(`op${k}`))
            break
        case "repairSlot":
            repairPath(c, [step.idx], op(`op${k}`))
            break
        case "repairRoot":
            repairPath(c, [], op(`op${k}`))
            break
        }
    }

    // Issue observations BEFORE settling pending inputs!
    const qFrom = materialize(prog.queryFrom)
    const obsAt0 = run(c, [], "at", [0], op("q-at0"), {})
    const obsAtEnd = run(c, [], "at", [-1], op("q-at-1"), {})
    const obsInc = run(c, [], "includes", [prog.queryNeedle, qFrom], op("q-inc"), {})
    const obsIo = run(c, [], "indexOf", [prog.queryNeedle, qFrom], op("q-io"), {})
    const obsLio = run(c, [], "lastIndexOf", [prog.queryNeedle, qFrom], op("q-lio"), {})
    const obsIp = isPoisoned(c, [], op("q-ip"))
    const obsHe = hasError(c, [], op("q-he"))
    const obsGe = getErrors(c, [], op("q-ge"))
    const obsExp = exportValue(c, [], op("q-exp"))
    const cur = iterate(c, [], op("q-cur"), { metadata: ["index0"] })
    const midExp = midSnap ? exportValue(midSnap, [], op("mid-exp")) : null

    // Settle pending inputs in schedule order
    if (schedule === "reverse") pendingList.reverse()
    for (const fn of pendingList) fn()

    // Drain cursor
    const iterItems = []
    let iterErr = null
    for (let guard = 0; guard < 40; guard++) {
        try {
            const st = await cur.next()
            if (st.done) break
            const idx = st.index !== undefined ? await st.index : await st.metadata.index0
            const val = summarizeValue(await exportValue(st.value, [], op(`it-${guard}`)))
            iterItems.push([idx, val])
        } catch (e) {
            iterErr = summarizeValue(e)
            break
        }
    }
    iterItems.sort((a, b) => a[0] - b[0])

    // Repair root and check post-repair export
    const repSnap = capturePath(c, [], op("repSnap"))
    await repairPath(repSnap, [], op("rep-root"))
    const postRepExp = summarizeValue(await exportValue(repSnap, [], op("rep-exp")))

    const drSummaries = []
    for (let i = 0; i < directResults.length; i++) {
        drSummaries.push(summarizeValue(await exportValue(directResults[i], [], op(`dre-${i}`))))
    }

    return {
        fatals: fatals.length,
        at0: summarizeValue(await obsAt0),
        atEnd: summarizeValue(await obsAtEnd),
        inc: summarizeValue(await obsInc),
        io: summarizeValue(await obsIo),
        lio: summarizeValue(await obsLio),
        ip: await obsIp,
        he: await obsHe,
        ge: summarizeValue(await obsGe),
        exp: summarizeValue(await obsExp),
        midExp: midSnap ? summarizeValue(await midExp) : null,
        iterItems,
        iterErr,
        postRepExp,
        drSummaries,
    }
}

const modes = [
    ["Complete", CHAIN_MODE.Complete],
    ["Sequential", CHAIN_MODE.Sequential],
    ["Unordered", CHAIN_MODE.Unordered],
]
const schedules = ["ready", "sync", "forward", "reverse"]
const SEEDS = 120
let totalRuns = 0, divergences = []

for (let seed = 1; seed <= SEEDS; seed++) {
    const prog = genProgram(seed)
    for (const [mName, mode] of modes) {
        const outcomes = {}
        for (const sched of schedules) {
            totalRuns++
            outcomes[sched] = await runSchedule(prog, mode, sched)
            if (outcomes[sched].fatals > 0) {
                divergences.push({ seed, mName, sched, reason: "FATAL", prog })
            }
        }
        const ref = JSON.stringify(outcomes.ready)
        for (const sched of ["sync", "forward", "reverse"]) {
            const cur = JSON.stringify(outcomes[sched])
            if (cur !== ref) {
                divergences.push({ seed, mName, sched, prog, ready: outcomes.ready, actual: outcomes[sched] })
                break
            }
        }
    }
}

console.log(`Differential fuzz complete: ${SEEDS} seeds x 3 modes x 4 schedules = ${totalRuns} runs, divergences=${divergences.length}`)
for (const d of divergences.slice(0, 5)) {
    console.log(`\nDIVERGENCE seed=${d.seed} mode=${d.mName} sched=${d.sched}:`)
    console.log("  prog:", JSON.stringify(d.prog))
    for (const key of Object.keys(d.ready || {})) {
        if (JSON.stringify(d.ready[key]) !== JSON.stringify(d.actual[key])) {
            console.log(`  diff[${key}]: ready=${JSON.stringify(d.ready[key])} vs ${d.sched}=${JSON.stringify(d.actual[key])}`)
        }
    }
}
if (divergences.length) process.exit(1)
