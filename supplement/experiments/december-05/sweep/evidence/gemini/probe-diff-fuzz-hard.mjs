import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, CHAIN_MODE, Execution,
    import: importValue, export: exportValue, run, iterate, enter,
    assignPath, deletePath, lookupPath, capturePath, poisonPath, repairPath,
    appendMissingOutput, hasError, getErrors, isPoisoned, isPoisonError,
    createPoisonError, ERROR_KIND,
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

function summarize(v) {
    if (isPoisonError(v)) {
        const leaves = v.errors ? v.errors : [v]
        const kinds = [...new Set(leaves.map(l => `${l.kind}:${l.cause?.message ?? ""}`))].sort()
        return { poison: true, kinds }
    }
    if (Array.isArray(v)) {
        const out = { array: true, length: v.length, slots: [] }
        for (let i = 0; i < Math.min(v.length, 40); i++) {
            if (!(i in v)) out.slots.push("HOLE")
            else out.slots.push(summarize(v[i]))
        }
        return out
    }
    if (v && typeof v === "object") return { obj: JSON.stringify(v) }
    if (typeof v === "number" && Number.isNaN(v)) return "NaN"
    if (v === undefined) return "UNDEF"
    return v
}

function genHardProgram(seed) {
    const rnd = mulberry32(seed)
    const pick = arr => arr[Math.floor(rnd() * arr.length)]
    const initLen = Math.floor(rnd() * 5)
    const initSlots = []
    for (let i = 0; i < initLen; i++) {
        const kind = pick(["val", "hole", "undef", "pending", "nested", "flaggedHole"])
        if (kind === "hole") initSlots.push({ kind: "hole" })
        else if (kind === "flaggedHole") initSlots.push({ kind: "flaggedHole", msg: `fh${i}` })
        else if (kind === "undef") initSlots.push({ kind: "val", value: undefined })
        else if (kind === "pending") initSlots.push({ kind: "pending", outcome: rnd() < 0.25 ? "reject" : "resolve", value: pick(["p1", "p2", undefined, null, 0, ["sub"]]), errMsg: `initE${i}` })
        else if (kind === "nested") initSlots.push({ kind: "nested", items: [pick(["n1", "n2"]), ...(rnd() < 0.3 ? [["deep"]] : [])] })
        else initSlots.push({ kind: "val", value: pick(["A", "B", "C", 1, 2, null]) })
    }

    const genCtrl = (tag) => {
        const r = rnd()
        if (r < 0.25) return { type: "fail", msg: `err-${tag}` }
        return { type: "val", value: pick([-4, -2, -1, 0, 1, 2, 3, 5, undefined, NaN]) }
    }

    const ops = []
    const opPool = [
        "splice!", "toSpliced", "slice", "fill!", "copyWithin!",
        "push!", "pop!", "shift!", "unshift!", "reverse!", "toReversed", "with",
        "concat", "flat", "sort!", "toSorted", "assignIdx", "deleteIdx",
        "assignLen", "poisonSlot", "repairSlot", "repairRoot", "switchMode", "openPush",
    ]
    const opCount = 3 + Math.floor(rnd() * 3)
    for (let i = 0; i < opCount; i++) {
        const op = pick(opPool)
        const item = { op, id: i }
        if (op === "splice!" || op === "toSpliced") {
            item.start = genCtrl(`s${i}`)
            item.omitCount = rnd() < 0.15
            if (!item.omitCount) item.count = genCtrl(`c${i}`)
            item.ins = rnd() < 0.6 ? [pick(["X", "Y", 9, undefined])] : []
        } else if (op === "slice") {
            item.start = genCtrl(`slS${i}`); item.end = genCtrl(`slE${i}`)
        } else if (op === "fill!") {
            item.val = pick(["F", undefined, 7, null]); item.start = genCtrl(`fS${i}`); item.end = genCtrl(`fE${i}`)
        } else if (op === "copyWithin!") {
            item.target = genCtrl(`cwT${i}`); item.start = genCtrl(`cwS${i}`); item.end = genCtrl(`cwE${i}`)
        } else if (op === "push!" || op === "unshift!") {
            item.ins = rnd() < 0.2 ? [] : [pick(["U1", "U2", undefined])]
        } else if (op === "with") {
            item.idx = genCtrl(`w${i}`); item.val = pick(["W", 8, undefined])
        } else if (op === "concat") {
            item.part = rnd() < 0.25 ? { type: "fail", msg: `catE${i}` } : rnd() < 0.5 ? { type: "arr", items: [pick(["K1", "K2"])] } : { type: "val", value: pick(["SC", 42]) }
        } else if (op === "flat") {
            item.depth = rnd() < 0.25 ? { type: "fail", msg: `flE${i}` } : { type: "val", value: pick([-1, 0, 1, 2, Infinity, undefined]) }
        } else if (op === "sort!" || op === "toSorted") {
            item.cmp = pick(["default", "valid", "invalid", "fail"])
        } else if (op === "assignIdx" || op === "deleteIdx" || op === "poisonSlot" || op === "repairSlot") {
            item.idx = pick([0, 1, 2, 3]); item.val = pick(["Z", 5, undefined])
        } else if (op === "assignLen") {
            item.len = rnd() < 0.25 ? { type: "val", value: -1 } : { type: "val", value: pick([0, 1, 2, 4]) }
        } else if (op === "switchMode") {
            item.nextMode = pick([CHAIN_MODE.Complete, CHAIN_MODE.Sequential, CHAIN_MODE.Unordered])
        } else if (op === "openPush") {
            item.maxCount = pick([1, 2, undefined])
            item.doPush = rnd() < 0.7
            item.val = pick(["OP1", "OP2"])
        }
        ops.push(item)
    }
    const queryNeedle = pick(["A", "B", "X", "F", "OP1", "NOPE", undefined, null])
    const queryFrom = genCtrl("qf")
    const joinSep = rnd() < 0.2 ? { type: "fail", msg: "sepE" } : { type: "val", value: pick([",", "|", "", undefined]) }
    return { seed, initLen, initSlots, ops, queryNeedle, queryFrom, joinSep }
}

async function runHardSchedule(prog, initMode, schedule) {
    const fatals = []
    const execution = new Execution(e => fatals.push(e))
    const op = name => ({ execution, errorContext: { source: name } })
    const pendingList = []

    const mat = (spec) => {
        if (!spec) return undefined
        if (spec.type === "fail") {
            const err = new Error(spec.msg)
            if (schedule === "ready") return createPoisonError(err, op(spec.msg), ERROR_KIND.OperationInputFailed)
            const t = new OrderedThenable()
            pendingList.push(() => t.reject(err))
            return t
        }
        if (spec.type === "arr") {
            const v = spec.items.slice()
            if (schedule === "ready") return v
            const t = new OrderedThenable()
            pendingList.push(() => t.resolve(v))
            return t
        }
        if (spec.type === "val") {
            if (schedule === "ready") return spec.value
            const t = new OrderedThenable()
            pendingList.push(() => t.resolve(spec.value))
            return t
        }
    }

    const raw = new Array(prog.initLen)
    const flaggedHoles = []
    for (let i = 0; i < prog.initLen; i++) {
        const s = prog.initSlots[i]
        if (s.kind === "hole") continue
        if (s.kind === "flaggedHole") { flaggedHoles.push([i, s.msg]); continue }
        if (s.kind === "val") raw[i] = s.value
        else if (s.kind === "nested") raw[i] = structuredClone(s.items)
        else if (s.kind === "pending") {
            raw[i] = s.outcome === "reject" ? mat({ type: "fail", msg: s.errMsg }) : mat({ type: "val", value: s.value })
        }
    }

    let mode = initMode
    let c = new Chain(importValue(raw, op("init")), op("root"), mode)
    for (const [idx, msg] of flaggedHoles) {
        poisonPath(c, [idx], createPoisonError(new Error(msg), op(msg), ERROR_KIND.OperationInputFailed), op(`pfh${idx}`))
    }

    const directResults = []
    for (let k = 0; k < prog.ops.length; k++) {
        const step = prog.ops[k]
        const mut = { mutationScopeDepth: 0 }
        const obs = {}
        switch (step.op) {
        case "splice!": {
            const args = step.omitCount ? [mat(step.start)] : [mat(step.start), mat(step.count), ...step.ins]
            directResults.push(new Chain(run(c, [], "splice", args, op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        }
        case "toSpliced": {
            const args = step.omitCount ? [mat(step.start)] : [mat(step.start), mat(step.count), ...step.ins]
            c = new Chain(run(c, [], "toSpliced", args, op(`op${k}`), obs), op(`c${k}`), mode)
            break
        }
        case "slice":
            c = new Chain(run(c, [], "slice", [mat(step.start), mat(step.end)], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "fill!":
            directResults.push(new Chain(run(c, [], "fill", [step.val, mat(step.start), mat(step.end)], op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        case "copyWithin!":
            directResults.push(new Chain(run(c, [], "copyWithin", [mat(step.target), mat(step.start), mat(step.end)], op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        case "push!": case "unshift!":
            directResults.push(new Chain(run(c, [], step.op.slice(0, -1), step.ins.slice(), op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        case "pop!": case "shift!": case "reverse!":
            directResults.push(new Chain(run(c, [], step.op.slice(0, -1), [], op(`op${k}`), mut), op(`dr${k}`), mode))
            break
        case "toReversed":
            c = new Chain(run(c, [], "toReversed", [], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "with":
            c = new Chain(run(c, [], "with", [mat(step.idx), step.val], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "concat":
            c = new Chain(run(c, [], "concat", [mat(step.part)], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "flat":
            c = new Chain(run(c, [], "flat", [mat(step.depth)], op(`op${k}`), obs), op(`c${k}`), mode)
            break
        case "sort!": case "toSorted": {
            let cmpArg
            if (step.cmp === "default") cmpArg = []
            else if (step.cmp === "valid") cmpArg = [mat({ type: "val", value: (a, b) => String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0 })]
            else if (step.cmp === "invalid") cmpArg = [mat({ type: "val", value: 42 })]
            else cmpArg = [mat({ type: "fail", msg: `cmpE${k}` })]
            if (step.op === "sort!") directResults.push(new Chain(run(c, [], "sort", cmpArg, op(`op${k}`), mut), op(`dr${k}`), mode))
            else c = new Chain(run(c, [], "toSorted", cmpArg, op(`op${k}`), obs), op(`c${k}`), mode)
            break
        }
        case "assignIdx": assignPath(c, [step.idx], step.val, op(`op${k}`), 0); break
        case "deleteIdx": deletePath(c, [step.idx], op(`op${k}`), 0); break
        case "assignLen": assignPath(c, ["length"], mat(step.len), op(`op${k}`), 0); break
        case "poisonSlot": poisonPath(c, [step.idx], createPoisonError(new Error(`ps${k}`), op(`ps${k}`), ERROR_KIND.OperationInputFailed), op(`op${k}`)); break
        case "repairSlot": repairPath(c, [step.idx], op(`op${k}`)); break
        case "repairRoot": repairPath(c, [], op(`op${k}`)); break
        case "switchMode":
            mode = step.nextMode
            c = capturePath(c, [], op(`sw${k}`), mode)
            break
        case "openPush": {
            const gate = schedule === "ready" ? null : new OrderedThenable()
            if (gate) pendingList.push(() => gate.resolve())
            const opts = { mayPoisonScope: false, ...(step.maxCount ? { maximumCount: step.maxCount } : {}) }
            enter(c, [], op(`ent${k}`), opts, async entered => {
                if (gate) await gate
                if (step.doPush) run(entered, [], "push", [step.val], op(`entP${k}`), { mutationScopeDepth: 0 })
            })
            break
        }
        }
    }

    const qFrom = mat(prog.queryFrom)
    const qSep = mat(prog.joinSep)
    const obsAt0 = run(c, [], "at", [0], op("qa0"), {})
    const obsAtEnd = run(c, [], "at", [-1], op("qae"), {})
    const obsInc = run(c, [], "includes", [prog.queryNeedle, qFrom], op("qi"), {})
    const obsIo = run(c, [], "indexOf", [prog.queryNeedle, qFrom], op("qio"), {})
    const obsLio = run(c, [], "lastIndexOf", [prog.queryNeedle, qFrom], op("qlio"), {})
    const obsJoin = run(c, [], "join", [qSep], op("qj"), {})
    const obsStr = run(c, [], "toString", [], op("qts"), {})
    const obsIp = isPoisoned(c, [], op("qip"))
    const obsHe = hasError(c, [], op("qhe"))
    const obsGe = getErrors(c, [], op("qge"))
    const obsExp = exportValue(c, [], op("qexp"))
    const slotLookups = [0, 1, 2, 3, 4].map(i => lookupPath(c, [i], op(`ql${i}`)))

    // Bounded cursor (windowEnd = 1 for unordered) + appendMissingOutput check
    const skipOut = new Chain([], op("skipOut"), CHAIN_MODE.Unordered)
    let winR = 1
    const cur = iterate(c, [], op("qcur"), {
        windowEnd: mode === CHAIN_MODE.Unordered ? winR : undefined,
        metadata: ["index0", "index", "first", "last", "revindex0", "revindex", "length"],
        onSkip(_f, _e, cause, count, markers) {
            appendMissingOutput(skipOut, cause, op("amo"), markers)
            winR += count
            cur.setWindow(0, winR)
        },
    })

    if (schedule === "reverse") pendingList.reverse()
    for (const fn of pendingList) fn()

    const iterItems = []
    let iterErr = null
    for (let guard = 0; guard < 50; guard++) {
        try {
            const st = await cur.next()
            if (st.done) break
            const idx0 = await st.metadata.index0
            const idx = await st.metadata.index
            const first = await st.metadata.first
            const last = await st.metadata.last
            const rev0 = await st.metadata.revindex0
            const rev = await st.metadata.revindex
            const len = await st.metadata.length
            const val = summarize(await exportValue(st.value, [], op(`it${guard}`)))
            iterItems.push({ idx0, idx, first, last, rev0, rev, len, val })
            if (mode === CHAIN_MODE.Unordered) {
                winR += 1
                cur.setWindow(0, winR)
            }
        } catch (e) {
            iterErr = summarize(e)
            break
        }
    }
    iterItems.sort((a, b) => a.idx0 - b.idx0)

    const repSnap = capturePath(c, [], op("rs"))
    await repairPath(repSnap, [], op("rr"))
    const postRep = summarize(await exportValue(repSnap, [], op("re")))
    const slots = []
    for (const sl of slotLookups) slots.push(summarize(await sl))
    const drs = []
    for (let i = 0; i < directResults.length; i++) drs.push(summarize(await exportValue(directResults[i], [], op(`dre${i}`))))

    return {
        fatals: fatals.length,
        at0: summarize(await obsAt0),
        atEnd: summarize(await obsAtEnd),
        inc: summarize(await obsInc),
        io: summarize(await obsIo),
        lio: summarize(await obsLio),
        join: summarize(await obsJoin),
        str: summarize(await obsStr),
        ip: await obsIp,
        he: await obsHe,
        ge: summarize(await obsGe),
        exp: summarize(await obsExp),
        slots,
        iterItems,
        iterErr,
        skipOutLen: await lookupPath(skipOut, ["length"], op("sol")),
        postRep,
        drs,
    }
}

// Part A: Hard schedule differential
const modes = [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]
const SEEDS = 150
let totalRuns = 0
const divergences = []
for (let seed = 1001; seed < 1001 + SEEDS; seed++) {
    const prog = genHardProgram(seed)
    for (const [mName, mode] of modes) {
        const out = {}
        for (const sched of ["ready", "forward", "reverse"]) {
            totalRuns++
            out[sched] = await runHardSchedule(prog, mode, sched)
            if (out[sched].fatals > 0) divergences.push({ seed, mName, sched, reason: "FATAL", prog })
        }
        const ref = JSON.stringify(out.ready)
        for (const sched of ["forward", "reverse"]) {
            if (JSON.stringify(out[sched]) !== ref) {
                divergences.push({ seed, mName, sched, prog, ready: out.ready, actual: out[sched] })
                break
            }
        }
    }
}

console.log(`Part A (Hard differential): ${SEEDS} seeds x 3 modes x 3 schedules = ${totalRuns} runs, divergences=${divergences.length}`)
for (const d of divergences.slice(0, 6)) {
    console.log(`\nDIVERGENCE seed=${d.seed} mode=${d.mName} sched=${d.sched}:`)
    console.log("  prog:", JSON.stringify(d.prog))
    if (d.ready && d.actual) {
        for (const k of Object.keys(d.ready)) {
            if (JSON.stringify(d.ready[k]) !== JSON.stringify(d.actual[k]))
                console.log(`  diff[${k}]: ready=${JSON.stringify(d.ready[k])} vs ${d.sched}=${JSON.stringify(d.actual[k])}`)
        }
    }
}

// Part B: Native JS Array oracle on 100 healthy sparse/dense multi-op programs!
let nativeDivs = 0
for (let seed = 5001; seed < 5101; seed++) {
    const rnd = mulberry32(seed)
    const pick = a => a[Math.floor(rnd() * a.length)]
    const initLen = Math.floor(rnd() * 6)
    const nativeArr = new Array(initLen)
    const rawArr = new Array(initLen)
    for (let i = 0; i < initLen; i++) {
        const k = pick(["v", "v", "hole", "undef"])
        if (k === "hole") continue
        const v = k === "undef" ? undefined : pick(["a", "b", "c", 0, 1, 2, null])
        nativeArr[i] = v
        rawArr[i] = v
    }
    const ex = new Execution(e => { throw e })
    const op = n => ({ execution: ex, errorContext: { source: n } })
    let c = new Chain(importValue(rawArr, op("i")), op("r"), pick([CHAIN_MODE.Complete, CHAIN_MODE.Sequential, CHAIN_MODE.Unordered]))
    let ref = nativeArr
    const trace = []
    for (let step = 0; step < 5; step++) {
        const m = pick(["splice!", "toSpliced", "slice", "fill!", "copyWithin!", "push!", "pop!", "shift!", "unshift!", "reverse!", "toReversed", "with", "concat", "flat", "sort!", "toSorted", "assignIdx", "deleteIdx", "assignLen"])
        const mut = { mutationScopeDepth: 0 }
        const obs = {}
        const idx = pick([-4, -1, 0, 1, 2, 4, undefined])
        const idx2 = pick([-3, -1, 0, 1, 2, 5, undefined])
        const idx3 = pick([-2, 0, 1, 3, 5, undefined])
        if (m === "splice!") {
            const ins = rnd() < 0.5 ? [pick(["x", "y"])] : []
            const r1 = ref.splice(idx, idx2, ...ins)
            const r2 = await exportValue(new Chain(run(c, [], "splice", [idx, idx2, ...ins], op(`s${step}`), mut), op(`dr${step}`), CHAIN_MODE.Complete), [], op(`e${step}`))
            trace.push([m, idx, idx2, ins])
            if (JSON.stringify(summarize(r1)) !== JSON.stringify(summarize(r2))) { nativeDivs++; console.log("NATIVE DIV splice! rem", seed, trace, r1, r2); break }
        } else if (m === "toSpliced") {
            const ins = rnd() < 0.5 ? [pick(["x", "y"])] : []
            ref = ref.toSpliced(idx, idx2, ...ins)
            c = new Chain(run(c, [], "toSpliced", [idx, idx2, ...ins], op(`s${step}`), obs), op(`c${step}`), CHAIN_MODE.Unordered)
            trace.push([m, idx, idx2, ins])
        } else if (m === "slice") {
            ref = ref.slice(idx, idx2)
            c = new Chain(run(c, [], "slice", [idx, idx2], op(`s${step}`), obs), op(`c${step}`), CHAIN_MODE.Unordered)
            trace.push([m, idx, idx2])
        } else if (m === "fill!") {
            const v = pick(["f", undefined])
            ref.fill(v, idx, idx2)
            await run(c, [], "fill", [v, idx, idx2], op(`s${step}`), mut)
            trace.push([m, v, idx, idx2])
        } else if (m === "copyWithin!") {
            ref.copyWithin(idx, idx2, idx3)
            await run(c, [], "copyWithin", [idx, idx2, idx3], op(`s${step}`), mut)
            trace.push([m, idx, idx2, idx3])
        } else if (m === "push!") {
            const ins = [pick(["p", 3])]
            const r1 = ref.push(...ins)
            const r2 = await run(c, [], "push", ins, op(`s${step}`), mut)
            trace.push([m, ins])
            if (r1 !== r2) { nativeDivs++; console.log("NATIVE DIV push!", seed, trace, r1, r2); break }
        } else if (m === "unshift!") {
            const ins = [pick(["u", 4])]
            const r1 = ref.unshift(...ins)
            const r2 = await run(c, [], "unshift", ins, op(`s${step}`), mut)
            trace.push([m, ins])
            if (r1 !== r2) { nativeDivs++; console.log("NATIVE DIV unshift!", seed, trace, r1, r2); break }
        } else if (m === "pop!" || m === "shift!") {
            const r1 = ref[m.slice(0, -1)]()
            const r2 = await run(c, [], m.slice(0, -1), [], op(`s${step}`), mut)
            trace.push([m])
            if (r1 !== r2) { nativeDivs++; console.log("NATIVE DIV", m, seed, trace, r1, r2); break }
        } else if (m === "reverse!") {
            ref.reverse()
            await run(c, [], "reverse", [], op(`s${step}`), mut)
            trace.push([m])
        } else if (m === "toReversed") {
            ref = ref.toReversed()
            c = new Chain(run(c, [], "toReversed", [], op(`s${step}`), obs), op(`c${step}`), CHAIN_MODE.Unordered)
            trace.push([m])
        } else if (m === "with") {
            if (ref.length > 0) {
                const wi = pick([-ref.length, -1, 0, ref.length - 1])
                ref = ref.with(wi, "w")
                c = new Chain(run(c, [], "with", [wi, "w"], op(`s${step}`), obs), op(`c${step}`), CHAIN_MODE.Unordered)
                trace.push([m, wi])
            }
        } else if (m === "concat") {
            const part = [pick(["k", undefined])]
            ref = ref.concat(part)
            c = new Chain(run(c, [], "concat", [part], op(`s${step}`), obs), op(`c${step}`), CHAIN_MODE.Unordered)
            trace.push([m, part])
        } else if (m === "flat") {
            const d = pick([0, 1, 2])
            ref = ref.flat(d)
            c = new Chain(run(c, [], "flat", [d], op(`s${step}`), obs), op(`c${step}`), CHAIN_MODE.Unordered)
            trace.push([m, d])
        } else if (m === "sort!") {
            ref.sort()
            await run(c, [], "sort", [], op(`s${step}`), mut)
            trace.push([m])
        } else if (m === "toSorted") {
            ref = ref.toSorted()
            c = new Chain(run(c, [], "toSorted", [], op(`s${step}`), obs), op(`c${step}`), CHAIN_MODE.Unordered)
            trace.push([m])
        } else if (m === "assignIdx") {
            const ai = pick([0, 1, 3])
            ref[ai] = "z"
            assignPath(c, [ai], "z", op(`s${step}`), 0)
            trace.push([m, ai])
        } else if (m === "deleteIdx") {
            const di = pick([0, 1, 2])
            delete ref[di]
            deletePath(c, [di], op(`s${step}`), 0)
            trace.push([m, di])
        } else if (m === "assignLen") {
            const al = pick([0, 1, 3, 5])
            ref.length = al
            assignPath(c, ["length"], al, op(`s${step}`), 0)
            trace.push([m, al])
        }
    }
    const got = await exportValue(c, [], op("final"))
    if (JSON.stringify(summarize(ref)) !== JSON.stringify(summarize(got))) {
        nativeDivs++
        console.log("NATIVE DIV final", seed, trace, summarize(ref), summarize(got))
    }
    // Also compare join, toString, includes, indexOf, lastIndexOf, at
    const needle = pick(["a", "b", "x", undefined, null, "NOPE"])
    const fi = pick([-2, 0, 1, undefined])
    if (ref.join("|") !== await run(c, [], "join", ["|"], op("fj"), {})) { nativeDivs++; console.log("NATIVE DIV join", seed, trace) }
    if (ref.toString() !== await run(c, [], "toString", [], op("fts"), {})) { nativeDivs++; console.log("NATIVE DIV toString", seed, trace) }
    if (ref.at(-1) !== await run(c, [], "at", [-1], op("fat"), {})) { nativeDivs++; console.log("NATIVE DIV at(-1)", seed, trace) }
    if (ref.includes(needle, fi) !== await run(c, [], "includes", [needle, fi], op("finc"), {})) { nativeDivs++; console.log("NATIVE DIV includes", seed, trace) }
    if (ref.indexOf(needle, fi) !== await run(c, [], "indexOf", [needle, fi], op("fio"), {})) { nativeDivs++; console.log("NATIVE DIV indexOf", seed, trace) }
    if (ref.lastIndexOf(needle, fi) !== await run(c, [], "lastIndexOf", [needle, fi], op("flio"), {})) { nativeDivs++; console.log("NATIVE DIV lastIndexOf", seed, trace) }
}
console.log(`Part B (Native JS oracle): 100 healthy sparse/dense programs, divergences=${nativeDivs}`)
if (divergences.length || nativeDivs) process.exit(1)
