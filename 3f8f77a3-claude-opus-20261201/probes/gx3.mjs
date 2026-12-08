// Generated checkpoint oracle (review-only, 3f8f77a3 audit).
// Reference = the same program run with every held input ready (values or ready poison) in a
// fresh execution, one run per completion of the held domains. Deferred runs deliver the actual
// completion in a random order (native Promise or ordered thenable, optional batching).
// Checks per checkpoint k (k inputs delivered):
//   PREMATURE  a settled reader differs from the unanimous reference over remaining completions
//   FINAL      after all deliveries a reader differs from the reference of the actual completion
//   STALL      a reader issued fresh (alone) at k settles by k; the same reader issued early (alone) does not
//   MASKED     early reader settles at k only when a fresh reader is also issued (interference)
//   FATAL      execution failed
//   NATIVE     ready reference disagrees with native JS for healthy completions (exports only)
// Usage: node gx.mjs [programs] [startSeed]   env MODE, PROG=seed, V=1, WAITS=1, NOSTALL=1
import { r, OrderedThenable, canon, rng, poison, tick, M } from "./h.mjs"
process.on("unhandledRejection", () => {})
const N = +(process.argv[2] ?? 40), START = +(process.argv[3] ?? 1)
const ONLY = process.env.PROG ? +process.env.PROG : undefined
const MODES = ["Complete", "Sequential", "Unordered"]
async function drain(n = 6) { for (let i = 0; i < n; i++) await tick() }

const BASES = [["A", "$S"], ["$S", "B", "A"], ["A", "B", "C", "D"], ["A", "B", "C"], ["A", , "C", "D"], ["A", "$E", "C"], ["A"], [], ["B", "A", "C"],
    [, "A"], ["A", "B", "A", "C"], ["A", ["B", "C"], "D"], ["$E", "A"], ["C", "A", "B"]]
const DOMS = {
    idx: [0, 1, 2, -1, -2, 5], cnt: [0, 1, 2, 3], pay: ["X", "Y"], part: [[], ["X"], ["X", "Y"], "X"],
    depth: [0, 1, Infinity], cmp: ["asc", "desc", "bad", "thr"], act: ["none", "w", "del"], len: [0, 1, 2, 5],
}
const CMP = { asc: (x, y) => x < y ? -1 : x > y ? 1 : 0, desc: (x, y) => x < y ? 1 : x > y ? -1 : 0, bad: 42, thr: () => { throw new Error("cmp") } }

function gen(seed) {
    const R = rng(seed), pick = l => l[Math.floor(R() * l.length)], int = n => Math.floor(R() * n)
    const p = { seed, mode: process.env.MODE ?? pick(MODES), base: pick(BASES), steps: [], held: [] }
    p.anc = process.env.ANC ? process.env.ANC === "1" : R() < 0.5
    p.open = process.env.OPEN ? process.env.OPEN === "1" : R() < 0.35
    if (R() < 0.3 && p.base.length) {
        const name = "h" + p.held.length, i = int(p.base.length)
        p.base = p.base.slice(); p.base[i] = "$P"
        p.held.push({ name, dom: R() < 0.5 ? ["P1", "F"] : ["P1", "A"], kind: "pay", shape: pick(["native", "ordered"]) })
        p.basePay = { held: name }
    }
    const arg = (dom, allowF = true) => {
        if (p.held.length < 3 && R() < 0.45) {
            const name = "h" + p.held.length, d = [...DOMS[dom]], values = []
            const n = 2 + int(2)
            while (values.length < n && d.length) values.push(d.splice(int(d.length), 1)[0])
            if (allowF && R() < 0.5) values.push("F")
            p.held.push({ name, dom: values, kind: dom, shape: pick(["native", "ordered"]) })
            return { held: name }
        }
        return { lit: pick(DOMS[dom]) }
    }
    if (p.open) {
        const name = "h" + p.held.length
        const d = [[], ["X"], ["X", "Y"], [, "Y"]].sort(() => R() - 0.5).slice(0, 2)
        if (R() < 0.5) d.push("F")
        p.held.push({ name, dom: d, kind: "part", shape: pick(["native", "ordered"]) })
        p.openTail = { held: name }
    }
    const nsteps = 1 + int(3)
    let holder = 0, holders = 1
    for (let s = 0; s < nsteps; s++) {
        const kind = pick(["mut", "mut", "copy", "copy", "path"])
        if (kind === "mut") {
            const m = pick(["push", "unshift", "pop", "shift", "reverse", "splice", "splice", "fill", "copyWithin", "sort"])
            const args = m === "push" || m === "unshift" ? [arg("pay")]
                : m === "splice" ? [arg("idx"), arg("cnt"), ...(R() < 0.6 ? [arg("pay")] : [])]
                : m === "fill" ? [arg("pay"), arg("idx"), ...(R() < 0.6 ? [arg("idx")] : [])]
                : m === "copyWithin" ? [arg("idx"), arg("idx"), ...(R() < 0.5 ? [arg("idx")] : [])]
                : m === "sort" ? (R() < 0.6 ? [arg("cmp")] : []) : []
            p.steps.push({ kind, holder, m, args, root: p.anc && holder === 0 && R() < 0.5 })
        } else if (kind === "copy") {
            const m = pick(["slice", "concat", "concat", "flat", "with", "toSpliced", "toReversed", "toSorted", "splice", "fill", "push"])
            const args = m === "slice" ? [arg("idx"), ...(R() < 0.6 ? [arg("idx")] : [])]
                : m === "concat" ? [arg("part"), ...(R() < 0.3 ? [{ lit: ["Z"] }] : [])]
                : m === "flat" ? (R() < 0.7 ? [arg("depth")] : [])
                : m === "with" ? [arg("idx"), arg("pay")]
                : m === "toSpliced" || m === "splice" ? [arg("idx"), arg("cnt"), ...(R() < 0.5 ? [arg("pay")] : [])]
                : m === "toSorted" ? (R() < 0.6 ? [arg("cmp")] : [])
                : m === "fill" ? [arg("pay"), arg("idx")]
                : m === "push" ? [arg("pay")] : []
            const toMode = R() < 0.25 ? pick(MODES) : undefined
            p.steps.push({ kind, holder, m, args, toMode, out: holders })
            holder = holders++
        } else {
            const op = pick(["assign", "length", "delete", "repair", "enter", "append", "append", "poison", ...(p.anc && holder === 0 ? ["sib", "sib", "rootRepair"] : [])])
            if (op === "append") {
                if (p.held.length >= 3) { s--; continue }
                const name = "h" + p.held.length
                const mc = pick([1, 2, undefined])
                const acts = ["none", "push1", "miss", ...(mc === 1 ? [] : ["push2", "pushmiss"])]
                p.held.push({ name, dom: acts.sort(() => R() - 0.5).slice(0, 2), kind: "act", shape: "native" })
                p.steps.push({ kind, holder, op, mc, act: { held: name }, mayMiss: true })
                continue
            }
            if (op === "poison") { p.steps.push({ kind, holder, op, k: R() < 0.5 ? int(4) : undefined }); continue }
            if (op === "enter") {
                if (p.held.length >= 3) { s--; continue }
                const name = "h" + p.held.length
                p.held.push({ name, dom: ["none", "w", "del"].sort(() => R() - 0.5).slice(0, 2), kind: "act", shape: "native" })
                p.steps.push({ kind, holder, op, k: int(5), act: { held: name } })
            } else if (op === "length") p.steps.push({ kind, holder, op, n: arg("len", true), root: p.anc && holder === 0 && R() < 0.5 })
            else if (op === "sib" || op === "rootRepair") p.steps.push({ kind, holder, op })
            else p.steps.push({ kind, holder, op, k: int(5), v: op === "assign" ? arg("pay") : undefined })
        }
    }
    p.final = holder
    return p
}

const READERS = ["lk0", "lk1", "lk2", "lk3", "atm1", "len", "exp", "incA", "incX", "idxA", "lidxA", "incU", "idxU",
    "join", "has", "isp", "errs", "cur", "cur1", "curB", "sexp", "atE", "incAE", "idxAE", "joinE", "str", "meta"]

function materialize(v, kind, name, ctx) {
    if (v === "F") return poison("F:" + name, ctx)
    if (kind === "cmp") return CMP[v]
    if (Array.isArray(v)) return v.slice()
    return v
}
function baseValue(base, ctx, value, p) {
    const out = new Array(base.length)
    for (let i = 0; i < base.length; i++) if (i in base) {
        const x = base[i]
        out[i] = x === "$S" ? Symbol("s") : x === "$E" ? poison("E", ctx) : x === "$P" ? value(p.basePay) : Array.isArray(x) ? x.slice() : x
    }
    return out
}

async function runProg(p, comp, plan) {
    const ctx = { execution: new r.Execution(() => {}), errorContext: "gx" }
    const deliveries = {}
    const value = spec => {
        if ("lit" in spec) return materialize(spec.lit, undefined, "lit", ctx)
        const h = p.held.find(x => x.name === spec.held), v = comp[spec.held]
        if (plan.ready) return materialize(v, h.kind, h.name, ctx)
        if (h.shape === "native") {
            const d = Promise.withResolvers(); d.promise.catch(() => {})
            deliveries[h.name] = () => v === "F" ? d.reject(poison("F:" + h.name, ctx)) : d.resolve(materialize(v, h.kind, h.name, ctx))
            return d.promise
        }
        const t = new OrderedThenable()
        deliveries[h.name] = () => v === "F" ? t.reject(poison("F:" + h.name, ctx)) : t.resolve(materialize(v, h.kind, h.name, ctx))
        return t
    }
    const mode = r.CHAIN_MODE[p.mode]
    let rootChain
    if (p.open) {
        const pre = new r.Chain(baseValue(p.base, ctx, value, p), ctx, mode)
        const opened = r.run(pre, [], "concat", [value(p.openTail)], ctx, {})
        rootChain = new r.Chain(p.anc ? { a: opened, t: "t0" } : opened, ctx, mode)
    } else rootChain = new r.Chain(p.anc ? { a: baseValue(p.base, ctx, value, p), t: "t0" } : baseValue(p.base, ctx, value, p), ctx, mode)
    const holders = [[rootChain, p.anc ? ["a"] : []]]
    const S = r.capturePath(rootChain, p.anc ? ["a"] : [], ctx)
    const results = []
    for (const st of p.steps) {
        const [X, P] = holders[st.holder]
        if (st.kind === "mut") results.push(new r.Chain(r.run(X, P, st.m, st.args.map(value), ctx, st.root ? M : { mutationScopeDepth: P.length }), ctx))
        else if (st.kind === "copy") {
            const out = r.run(X, P, st.m, st.args.map(value), ctx, {})
            holders[st.out] = [st.toMode ? new r.Chain(out, ctx, r.CHAIN_MODE[st.toMode]) : new r.Chain(out, ctx, X._mode), []]
        } else if (st.op === "assign") r.assignPath(X, [...P, st.k], value(st.v), ctx)
        else if (st.op === "length") r.assignPath(X, [...P, "length"], value(st.n), ctx, st.root ? 0 : P.length + 1)
        else if (st.op === "delete") r.deletePath(X, [...P, st.k], ctx)
        else if (st.op === "repair") r.repairPath(X, P, ctx)
        else if (st.op === "sib") r.assignPath(X, ["t"], "t9", ctx)
        else if (st.op === "poison") r.poisonPath(X, st.k === undefined ? P : [...P, st.k], poison("PP", ctx), ctx)
        else if (st.op === "append") {
            const name = st.act.held, act = comp[name]
            const doIt = child => {
                const pushes = act === "push1" ? ["a1"] : act === "push2" ? ["a1", "a2"] : act === "pushmiss" ? ["a1"] : []
                for (const v of pushes) r.run(child, [], "push", [v], ctx, M)
                if (act === "miss" || act === "pushmiss") r.appendMissingOutput(child, poison("MISS", ctx), ctx)
            }
            const facts = { mayPoisonScope: false, mayEmitMissingOutput: true, ...(st.mc ? { maximumCount: st.mc } : {}) }
            if (plan.ready) r.enter(X, P, ctx, facts, child => { doIt(child) })
            else {
                const gate = Promise.withResolvers()
                r.enter(X, P, ctx, facts, child => gate.promise.then(() => doIt(child)))
                deliveries[name] = () => gate.resolve()
            }
        }
        else if (st.op === "rootRepair") r.repairPath(X, [], ctx)
        else if (st.op === "enter") {
            const name = st.act.held, act = comp[name], k = st.k
            const doIt = child => act === "del" ? r.deletePath(child, [], ctx) : act === "w" ? r.assignPath(child, [], "w" + k, ctx) : undefined
            if (plan.ready) r.enter(X, [...P, k], ctx, true, child => { doIt(child) })
            else {
                const gate = Promise.withResolvers()
                r.enter(X, [...P, k], ctx, true, child => gate.promise.then(() => doIt(child)))
                deliveries[name] = () => gate.resolve()
            }
        }
    }
    const [X, XP] = holders[p.final]
    const records = new Map()
    const call = (m, args) => r.run(X, XP, m, args, ctx, {})
    const issue = (id, tag) => {
        const rec = { settled: false }
        records.set(tag, rec)
        let pr
        switch (id) {
        case "lk0": case "lk1": case "lk2": case "lk3": pr = r.lookupPath(X, [...XP, +id.slice(2)], ctx); break
        case "lkt": pr = r.lookupPath(X, ["t"], ctx); break
        case "atE": pr = call("at", [poison("ARG", ctx)]); break
        case "incAE": pr = call("includes", ["A", poison("ARG", ctx)]); break
        case "idxAE": pr = call("indexOf", ["A", poison("ARG", ctx)]); break
        case "joinE": pr = call("join", [poison("ARG", ctx)]); break
        case "str": pr = call("toString", []); break
        case "meta": {
            if (X._mode === r.CHAIN_MODE.Unordered) { pr = "skip"; break }
            const cursor = r.iterate(X, XP, ctx, { metadata: ["index0", "length", "last", "revindex0"] })
            pr = cursor.next().then(s => s.done ? "done" : Promise.all([s.metadata.index0, s.metadata.length, s.metadata.last, s.metadata.revindex0])
                .then(v => v.join("/"), e => "MREJ<" + canon(e) + ">"))
            cursor.return()
            break
        }
        case "rexp": pr = r.export(X, [], ctx); break
        case "atm1": pr = call("at", [-1]); break
        case "len": pr = r.lookupPath(X, [...XP, "length"], ctx); break
        case "exp": pr = r.export(X, XP, ctx); break
        case "incA": pr = call("includes", ["A"]); break
        case "incX": pr = call("includes", ["X"]); break
        case "idxA": pr = call("indexOf", ["A"]); break
        case "lidxA": pr = call("lastIndexOf", ["A"]); break
        case "incU": pr = call("includes", [undefined]); break
        case "idxU": pr = call("indexOf", [undefined]); break
        case "join": pr = call("join", ["-"]); break
        case "has": pr = r.hasError(X, XP, ctx); break
        case "isp": pr = r.isPoisoned(X, XP, ctx); break
        case "errs": pr = r.getErrors(X, XP, ctx); break
        case "sexp": pr = r.export(S, [], ctx); break
        case "cur1": {
            const cursor = r.iterate(X, XP, ctx, {})
            const un = X._mode === r.CHAIN_MODE.Unordered
            pr = cursor.next().then(s => s.done ? "done" : un ? "item" : Promise.all([s.index, r.export(s.value, [], ctx)]).then(([i, v]) => i + ":" + canon(v)))
            cursor.return()
            break
        }
        case "curB": case "cur": {
            let rEnd = 1
            const cursor = r.iterate(X, XP, ctx, id === "curB" ? { windowEnd: 1, onSkip: (f, e, c, count) => { rEnd += count; cursor.setWindow(0, rEnd) } } : {}), items = []
            rec.items = items
            const unordered = X._mode === r.CHAIN_MODE.Unordered
            const finish = tail => { rec.settled = true; rec.value = (unordered ? items.map(x => x[0] + ":" + x[1]).sort() : items.map(x => x[1])).join(" ; ") + " | " + tail }
            const pull = () => cursor.next().then(async s => {
                if (s.done) { await Promise.all(items.map(x => x.p)); return finish("END") }
                const entry = [typeof s.index === "number" ? s.index : "?", "?"]
                items.push(entry)
                entry.p = Promise.all([s.index, r.export(s.value, [], ctx)]).then(([i, v]) => { entry[0] = i; entry[1] = canon(v) }, e => { entry[1] = "IREJ" })
                if (id === "curB") { rEnd += 1; cursor.setWindow(0, rEnd) }
                return pull()
            }, async e => { await Promise.all(items.map(x => x.p)); finish("REJ<" + canon(e) + ">") })
            pull()
            return
        }
        default: {
            const k = +id.slice(1)
            pr = r.export(results[k], [], ctx)
        }
        }
        Promise.resolve(pr).then(v => { rec.settled = true; rec.value = Array.isArray(v) && id.startsWith("lk") ? "ARR" : canon(v) },
            e => { rec.settled = true; rec.value = "REJ<" + canon(e) + ">" })
    }
    const readers = plan.readers
    for (const id of plan.early ?? []) issue(id, "E:" + id)
    const snap = () => { const s = {}; for (const [t, rec] of records) s[t] = rec.settled ? rec.value : rec.items ? { partial: rec.items.map(x => x.slice(0, 2)) } : undefined; return s }
    const snaps = []
    await drain()
    if (plan.fresh?.[0]) { for (const id of plan.fresh[0]) issue(id, "F0:" + id); await drain() }
    snaps.push(snap())
    const order = plan.order ?? []
    for (let k = 0; k < order.length; k++) {
        const batch = plan.batch && k % 2 === 0 && k + 1 < order.length
        deliveries[order[k]]?.()
        if (!batch) await drain()
        const kk = k + 1
        if (plan.fresh?.[kk]) { for (const id of plan.fresh[kk]) issue(id, "F" + kk + ":" + id); await drain() }
        const sn = snap(); sn.__undrained = batch && !plan.fresh?.[kk]
        snaps.push(sn)
    }
    await drain(12)
    return { snaps, fin: snap(), fatal: ctx.execution.fatalError }
}

function finalMode(p) {
    const modes = [p.mode]
    for (const st of p.steps) if (st.kind === "copy") modes[st.out] = st.toMode ?? modes[st.holder]
    return modes[p.final]
}
function enumerate(held, fixed) {
    let comps = [{ ...fixed }]
    for (const h of held) if (!(h.name in fixed)) comps = comps.flatMap(c => h.dom.map(v => ({ ...c, [h.name]: v })))
    return comps
}
const key = c => JSON.stringify(Object.keys(c).sort().map(k => [k, c[k]]))

let programs = 0, checks = 0, issues = [], waits = new Map(), counts = {}
const bump = k => counts[k] = (counts[k] ?? 0) + 1
for (let seed = START; seed < START + N; seed++) {
    if (ONLY !== undefined && seed !== ONLY) continue
    const p = gen(seed)
    if (!p.held.length) continue
    programs++
    const readers = [...READERS, ...(p.anc ? ["lkt", "rexp"] : [])]
    const nres = p.steps.filter(s => s.kind === "mut").length
    for (let i = 0; i < nres; i++) readers.push("R" + i)
    const R = rng(seed * 7 + 3)
    const actual = {}
    for (const h of p.held) actual[h.name] = h.dom[Math.floor(R() * h.dom.length)]
    const order = p.held.map(h => h.name)
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
    const batch = R() < 0.25
    const ref = new Map()
    for (const c of enumerate(p.held, {})) {
        const run = await runProg(p, c, { ready: true, early: readers, readers })
        if (run.fatal) issues.push(`seed ${seed} FATAL-READY ${run.fatal.cause?.message ?? run.fatal.message} comp=${key(c)} :: ${JSON.stringify(p)}`)
        const v = {}
        for (const id of readers) v[id] = run.fin["E:" + id]
        ref.set(key(c), v)
    }
    const note = (kind, msg) => { bump(kind); issues.push(`seed ${seed} ${kind} ${msg} :: ${JSON.stringify(p)} actual=${JSON.stringify(actual)} order=${order} batch=${batch}`) }
    for (const id of readers) {
        const vals = [...ref.values()].map(v => v[id])
        if (vals.some(v => typeof v !== "string")) note("READY-UNSETTLED", `${id} ${JSON.stringify(vals)}`)
    }
    const unan = []
    for (let k = 0; k <= order.length; k++) {
        const fixed = Object.fromEntries(order.slice(0, k).map(n => [n, actual[n]]))
        const comps = enumerate(p.held, fixed).map(key)
        const u = {}
        for (const id of readers) { const s = new Set(comps.map(c => ref.get(c)[id])); u[id] = s.size === 1 ? [...s][0] : undefined }
        u.__comps = comps
        unan.push(u)
    }
    const finalAns = ref.get(key(actual))
    const checkRun = (run, tag, id, k0) => {
        for (let k = k0; k < run.snaps.length; k++) {
            const v = run.snaps[k]?.[tag]
            if (v === undefined) continue
            checks++
            if (typeof v === "object") {
                for (let i = 0; i < v.partial.length; i++) {
                    const [ix, val] = v.partial[i]
                    if (val === "?" || ix === "?") continue
                    const unordered = finalMode(p) === "Unordered"
                    const ok = unan[k].__comps.every(c => {
                        const full = ref.get(c)[id]
                        if (typeof full !== "string") return false
                        const [items] = full.split(" | ")
                        const list = items ? items.split(" ; ") : []
                        return unordered ? list.includes(ix + ":" + val) : list[i] === val
                    })
                    if (!ok) { note("PREMATURE-ITEM", `${tag} k=${k} item ${i} ${ix}:${val}`); break }
                }
                continue
            }
            if (unan[k][id] !== v) note("PREMATURE", `${tag} k=${k} got ${v} unanimous ${unan[k][id]}`)
        }
        const f = run.fin[tag]
        if (typeof f !== "string" || f !== finalAns[id]) note("FINAL", `${tag} got ${JSON.stringify(f)} want ${finalAns[id]}`)
    }
    const all = await runProg(p, actual, { early: readers, order, batch, readers })
    if (all.fatal) note("FATAL", all.fatal.cause?.message ?? all.fatal.message)
    for (const id of readers) checkRun(all, "E:" + id, id, 0)
    if (process.env.NOSTALL) continue
    for (const id of readers) {
        const early = await runProg(p, actual, { early: [id], order, batch, readers })
        checkRun(early, "E:" + id, id, 0)
        for (let k = 0; k < order.length; k++) {
            const ev = early.snaps[k]?.["E:" + id]
            if (typeof ev === "string" || unan[k][id] === undefined || early.snaps[k]?.__undrained) continue
            const fresh = await runProg(p, actual, { fresh: { [k]: [id] }, order, batch, readers })
            checkRun(fresh, "F" + k + ":" + id, id, k)
            const fv = fresh.snaps[k]?.["F" + k + ":" + id]
            if (typeof fv === "string") {
                const both = await runProg(p, actual, { early: [id], fresh: { [k]: [id] }, order, batch, readers })
                const be = both.snaps[k]?.["E:" + id]
                note("STALL", `${id} k=${k} fresh=${fv} early-alone=${JSON.stringify(ev)} early-with-fresh=${JSON.stringify(be)}`)
            } else {
                const wk = `${p.mode}/${id}`
                waits.set(wk, (waits.get(wk) ?? 0) + 1)
                if (process.env.WAITLOG?.split(",").includes(id)) console.log("WAIT", id, "seed", seed, "k=" + k, "answer", unan[k][id], JSON.stringify(Object.fromEntries(order.slice(0, k).map(n => [n, actual[n]]))))
            }
        }
    }
}
console.log(`programs ${programs} checks ${checks} ${JSON.stringify(counts)}`)
const seen = new Set()
for (const i of issues) { const kk = i.split(" :: ")[0].replace(/seed \d+ /, "").replace(/k=\d+/, ""); if (process.env.V || !seen.has(kk)) { seen.add(kk); console.log(i.slice(0, 1200)) } }
if (process.env.WAITS) for (const [k, v] of [...waits].sort()) console.log("unanimous-wait", k, v)
