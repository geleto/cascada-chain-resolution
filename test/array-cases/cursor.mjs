// Future policy checks. Only the issued commands and controls supply inputs.
import { E, F, undef } from "./program.mjs"

const pending = { $: "pending" }
const marker = { marker: E }, report = { report: E }
const bounds = { kind: "PropertyValidation", source: "edit" }

// Per-reader minima refer to outstanding pulls, independent of the order in
// which the incumbent happened to traverse eligible occurrences. A name in
// eligible identifies a binding, not necessarily a ready payload.
export function cursorPlan(p) {
    if (p.cursor) return p.cursor
    const { id, controls } = p
    if (id.startsWith("rank-")) return { policy: "ordered", before: "K", eligible: ["A", "B"],
        ranks: { A: [0, 1], B: [1, 2] }, minimum: { r: id === "rank-2" ? 1 : 0 }, logical: ["A", "X", "B"] }
    if (id === "metadata-close" || id.startsWith("optional-") && !id.startsWith("optional-key-")) {
        const footer = id === "metadata-close"
        const failed = controls.K.delivery === "reject"
        const items = controls.K.value === 0 ? ["B"] : [undef, "B"]
        return { policy: footer ? "ordered" : "ordered or admitted complete", before: "K",
            readers: footer ? { s: "ordered", t: "ordered" } :
                { s: "ordered or admitted complete", n: "ordered or admitted complete", c: "complete" },
            eligible: footer ? ["T"] : { s: ["B"], n: ["B"], c: [] },
            minimum: footer ? { s: 1, t: 0 } : { s: 1, n: 0, c: 0 },
            logicalByReader: footer ? { s: ["A", "T"], t: ["A", "T"] } :
                { s: items, n: items, c: failed || !controls.K.value ? [] : ["A"] },
            ...failed ? { refused: { c: E } } : {},
            ...footer ? { retainedRanks: { s: [1] } } : {},
            ranks: [[0, 1]], last: true, sourceLast: true, reverseIndex0: 0,
            effects: "A possible earlier body gates copying, conflicting writes and exit. Keep issued fields through close." }
    }
    if (id.startsWith("held-final-")) return { policy: "all", before: "K", minimum: { r: 1, s: 2 },
        eligible: ["slot0", "slot1"], values: [pending, pending], ranks: [[0], [1]], payload: "K", present: "K for deletion",
        logical: ["A", "B"].with(controls.K.value, id.includes("-set-") ? 1 : undef) }
    if (id === "sparse-loop") return { policy: "all", before: "P", eligible: ["hole", "undefined", "tail"],
        values: [undef, undef, pending], logical: [undef, undef, "T"],
        ranks: [[0], [1], [2]], present: [false, true, true], minimum: { r: 1, s: 3 } }
    if (id.startsWith("save-")) return { policy: "saved", before: "K", minimum: { one: 1, two: 1, three: 0, four: 2 },
        eligible: { one: ["H"], two: ["H"], three: [], four: ["H", "T"] }, ranks: { H: [0] },
        ...controls.K.delivery === "reject" ? { refused: { three: E } } : {},
        readers: { one: "prefix", two: "stored prefix", three: "complete", four: "ordered" },
        ...p.schedule.length ? { logicalByReader: savedOrders(controls.K) } : {},
        rejection: { indexed: 3, prefix: ["H", { terminal: E }], ordered: ["H", marker, "T"], complete: "refuse E" } }
    if (id.startsWith("program-six-")) return { policy: "ordered", before: "K", eligible: [1, 2, 3, 5, 6], minimum: { r: 5 },
        minimumByPolicy: { ordered: 5, prefix: 3, complete: 0 }, ranks: [[0], [1], [2]],
        ...controls.K.delivery === "reject" ? { refused: { r: E } } : {},
        rejection: { ordered: [1, 2, 3, marker, 5, 6], prefix: [1, 2, 3, { terminal: E }], complete: [] },
        success: [1, 2, 3, 4, 5, 6] }
    if (id.startsWith("surround-")) return { policy: "ordered", before: p.schedule.length ? "K" : "ready",
        eligible: p.schedule.length ? ["H", "A", "B", "T"] : ["H", "report0", "A", "B", "T"],
        minimum: { loop: p.schedule.length ? 4 : 5 },
        ranks: !p.schedule.length ? [[0], [1], [2], [3], [4]] :
            id.startsWith("surround-1-") ? [[0], [1, 2], [2, 3], [4]] : [[0], [1, 2, 3], [2, 3, 4], [4, 5]],
        logical: id.endsWith("-ok") ? ["H", "A", ...Array(+id.split("-")[1]).fill("lost"), "B", "T"] :
            ["H", report, "A", "B", "T"], afterOmission: {
        indexed: ["H", "A", "B", "T"], ordered: ["H", report, "A", "B", "T"],
        prefix: ["H", { terminal: E }], complete: "refuse E", errorPosition: 1, repaired: ["H", E, "A", "B", "T"] } }
    if (id.startsWith("key-")) {
        const assign = id.startsWith("key-set-"), key = controls.K.value, bad = key.error || key === "01"
        const hit = key === 0 || key === 1 || key === "1"
        const failed = key.error ? E : { kind: "PropertyValidation" }
        const positions = assign ? [7, bad ? failed : +key === 1 ? 9 : "B", "T"] :
            [bad ? failed : key === 0 ? undef : "A", bad ? failed : +key === 1 ? undef : "B", "T"]
        const reported = assign && !hit
        const fixed = !p.schedule.length && reported
        return { policy: "all", logical: [...positions,
            ...reported ? [{ rejection: bad ? failed : bounds }] : []],
            eligible: ["slot0", "slot1", "T", ...fixed ? ["rejection"] : []],
            ...p.schedule.length ? { values: [assign ? 7 : pending, pending, "T"] } : {},
            ranks: [[0], [1], [2], ...fixed ? [[3]] : []],
            present: [assign || key !== 0, assign || !(key === 1 || key === "1"), true],
            errorPosition: undef, prefixLoss: false, admitted: true,
            before: p.schedule.length ? "K" : "ready", minimum: { r: fixed ? 4 : 3 },
            effects: "Append is independent. A surviving terminal diagnostic follows T. The old capture precedes correction." }
    }
    return otherCursorPlan(p)
}

function savedOrders(k) {
    const cells = ["H", ...k.delivery === "reject" ? [marker] : k.value, "T"]
    return k.delivery === "reject" ?
        { one: ["H"], two: ["H", { terminal: E }], three: [], four: cells } :
        { one: ["H"], two: cells, three: cells, four: cells }
}

// These are bindings in successor policy order. A report, a marker and a
// payload can all carry the same Error. Give each a distinct occurrence.
function settledProjection(reader, logical, loss = -1, tags = logical.map((_, i) => "slot" + i)) {
    return { policy: "ordered", before: "ready", minimum: { [reader]: logical.length },
        eligible: tags, ranks: tags.map((_, i) => [i]), logical,
        prefix: loss < 0 ? logical : [...logical.slice(0, loss), { terminal: E }],
        complete: loss < 0 ? "admit" : "refuse E" }
}

function flatProjection(p) {
    const [, form, depth] = p.id.split("-")
    const [zero, one, failure] = {
        empty: [[], [], []],
        child: [[[7]], [7], [marker]],
        two: [[[1, 2], []], [1, 2], [marker, marker]],
        hidden: [[[E]], [E], [marker]],
        leaf: [[E], [marker], [marker]],
        deep: [[[[7]]], [[7]], [marker]],
        holes: [[[1, { $: "hole" }, 2], 3], [1, 2, 3], [marker, 3]]
    }[form]
    const settled = depth === "fail" ? failure : depth === "one" ? one : zero
    const result = settledProjection("r", settled, settled.indexOf(marker))
    if (depth !== "held") return result
    // Separate a guaranteed survivor from a count shared by alternative
    // expansions. The held runs choose K = 0 only at their final checkpoint.
    const tail = form === "holes"
    return { policy: "ordered", before: "K", eligible: tail ? ["tail"] : [],
        criterion: "Surviving scalar occurrences. Fixed count alone is no proof of which occurrence survives.",
        minimum: { r: +tail }, ranks: tail ? [[1, 2]] : [],
        values: tail ? [3] : [],
        positions: form === "deep" ? "The two-level bound can wait." :
            tail ? "2 or 3" : "Compare the depth-zero count with the positive-depth bound.",
        alternatives: { zero, one, failure }, selectedDepth: 0, after: { ...result, before: "settled" } }
}

function otherCursorPlan(p) {
    const { id, controls } = p
    if (id.startsWith("role-")) {
        const lost = id === "role-missing" || id === "role-append"
        return settledProjection("r", ["H", lost ? marker : id === "role-slot" ? "M" : E, "T"],
            lost ? 1 : -1)
    }
    if (id.startsWith("loss-")) {
        const data = { insert: ["A", "B", "C"], delete: ["A", marker],
            both: [marker, marker, marker], all: [marker] }[id.slice(5)]
        const gap = id !== "loss-delete"
        const old = gap ? [report, ...data] : data
        const fixed = gap ? [E, ...data] : data
        const tags = old.map((_, i) => gap && !i ? "report0" : "slot" + (i - Number(gap)))
        return { ...settledProjection("r", old, gap ? 0 : 1, tags),
            afterRepair: settledProjection("after", fixed, fixed.indexOf(marker)),
            effects: "The second repair stores no additional item. A later fill leaves both captures intact." }
    }
    if (id.startsWith("skip-")) return { policy: "ordered", before: "P",
        eligible: ["marker0", "T"], ranks: [[0], [1]], minimum: { r: 1 },
        values: [pending, "T"], logical: [marker, "T"], payload: "P", prefix: [{ terminal: E }], complete: "refuse E",
        effects: "The first item takes one credit even if its payload is unused. Admit T only on a wider grant." }
    if (id.startsWith("admission-")) {
        const small = id.startsWith("admission-1-"), failed = controls.K.delivery === "reject"
        return { policy: "complete", before: "K", minimum: { r: +small }, eligible: small ? ["X"] : [],
            ranks: small ? [[0]] : [], ...!small && failed ? { refused: { r: E }, logical: [] } : { logical: ["X"] },
            earlier: "The old version can refuse at either width." }
    }
    if (id.startsWith("issuer-")) return { policy: "ordered", before: "K",
        minimum: { r: 2 }, eligible: ["H", "reserved"], ranks: [[0], [1]],
        logical: ["H", "reserved", ...controls.K.value ? ["second"] : []],
        effects: "The optional append spends the remaining reservation. A later push is outside the capture." }
    if (id.startsWith("correct-")) {
        const both = id.endsWith("-2"), failed = controls.K.delivery === "reject"
        const final = both ? ["X", "Y"] : failed ? [E, E] : ["A", controls.K.value === 1 ? 9 : "B"]
        const rejection = failed ? E : controls.K.value === 2 ? bounds : null
        return { policy: "all", before: "K", minimum: { r: 3 }, eligible: ["slot0", "slot1", "T"],
            values: both ? ["X", "Y", "T"] : [pending, pending, "T"],
            ranks: [[0], [1], [2]], logical: [...final, "T", ...rejection ? [{ rejection }] : []],
            payload: both ? "All indexed values ready" : "K selects the first two occupants",
            complete: "admit", effects: "The earlier capture retains any rejection after live repair." }
    }
    if (id.startsWith("optional-key-")) return { policy: "all", before: "P", eligible: ["slot0"],
        minimum: { r: 1 }, values: [0], ranks: [[0]], count: 2, complete: "admit",
        logical: [0, id.endsWith("zero") ? { rejection: bounds } : 9],
        second: "Rank 1 is fixed. A terminal rejection and an indexed occurrence have different source fields." }
    if (id.startsWith("presence-")) return { policy: "all", before: "K", minimum: { r: 1 },
        eligible: ["slot0"], values: [undef], ranks: [[0]], logical: [undef], present: "K", after: [!id.endsWith("zero")] }
    if (/^release-(zero|one|reject)-/.test(id)) {
        const beyond = id.split("-")[2] === "3"
        return { policy: "complete", before: "K", minimum: { r: +beyond },
            eligible: beyond ? ["ready"] : [], ranks: beyond ? [[0]] : [],
            ...!beyond && controls.K.delivery === "reject" ? { refused: { r: E }, logical: [] } :
                { logical: beyond ? ["ready"] : [8, "ready"] },
            effects: "The ready suffix can release K only on the out-of-range cut." }
    }
    if (/^flat-(empty|child|two|hidden|leaf|deep|holes)-/.test(id)) return flatProjection(p)
    if (id === "fixed-1" || id === "fixed-2") {
        const one = id === "fixed-1"
        return { policy: "ordered", before: "K", eligible: [7, 8, "X"],
            ranks: one ? [[0, 1], [1, 2], [3]] : [[0, 1, 2], [1, 2, 3], [3, 4]],
            minimum: { r: one ? 3 : 2 }, logical: [report, 7, 8, "X"],
            footer: { last: true, sourceIndex0: one ? [2, 3] : [2, 4] },
            effects: "X needs every possible rank in the grant. Earlier exit on E suppresses its write." }
    }
    if (id.startsWith("terminal-")) return { policy: "prefix", before: controls.K ? "K" : "P",
        eligible: controls.K ? [] : ["terminal"], minimum: { first: controls.K ? 0 : 1 },
        values: [pending], logical: [{ terminal: [E, F] }], binding: controls.K ? "K" : "ready", rank: 0, payload: "P",
        effects: "Only the terminal body runs. Complete refuses with E independently of P." }
    if (id === "body-shift") return { policy: "ordered", before: "shift", minimum: { loop: 1 },
        eligible: ["A", "B", "C"], ranks: [[0], [1], [2]], logical: ["A", "B", "C"],
        effects: "First body shifts the live receiver. The second credit still selects B on its old capture." }
}

// Select the policy for the reader under test. An explicit capture keeps
// its selection even when the surrounding legacy Chain uses a different mode.
export const views = { Scatter: "ordered", Stream: "prefix", Complete: "complete" }

export function comparisonPolicy(cursor, reader, mode) {
    const view = views[mode]
    if (cursor.minimumByPolicy || cursor.policy === "all") return view
    const policy = cursor.readers?.[reader] ?? cursor.policy
    if (policy === "ordered or admitted complete")
        return (cursor.views ?? ["ordered", "complete"]).includes(view) ? view : null
    if (policy === "ordered" && cursor.policy !== "saved") return view === "ordered" ? view : null
    return policy === "stored prefix" ? "prefix" : policy
}

// A marker, report and terminal have different source roles. The old
// cursor exposes only the resulting payload. Managed children stay opaque.
function payload(item) {
    if (Array.isArray(item)) return { $: "managed" }
    return item?.marker ?? item?.terminal ?? item?.report ?? item?.rejection ?? item
}

// Compile the explicit minima at each grant from the issued commands. The
// order of candidates never imposes a tie-break on physical delivery.
export function* readerChecks(p, mode) {
    const c = p.cursor
    if (!c) return
    const readers = new Map()
    function issue(batch = []) {
        for (const [id, op, name, arg, end] of batch) {
            if (op === "open") readers.set(id, { first: 0, end: arg?.end ?? Number.MAX_SAFE_INTEGER, pulls: 0 })
            if (op === "pull") readers.get(name).pulls += arg ?? 1
            if (op === "close") readers.get(name).closed = true
            if (op === "grant") Object.assign(readers.get(name), { first: arg, end })
        }
    }
    function* sample(plan, at) {
        for (const [name, required] of Object.entries(plan.minimum)) {
            const policy = comparisonPolicy(c, name, mode)
            if (!policy) continue
            const { first, end, pulls } = readers.get(name)
            const minimum = plan.minimumByPolicy?.[policy] ?? required
            const eligible = Array.isArray(plan.eligible) ? plan.eligible : plan.eligible[name]
            const logical = plan.logicalByReader?.[name] ?? plan.logical
            const candidates = []
            for (const [i, label] of eligible.entries()) {
                const ranks = Array.isArray(plan.ranks) ? plan.ranks[i] :
                    plan.ranks?.[label] ?? (policy === "prefix" ? [i] : undefined)
                if (ranks?.some(rank => rank < first || rank >= end)) continue
                if (plan.minimumByPolicy && i >= minimum) continue
                const value = plan.values ? plan.values[i] :
                    plan.before === "ready" && logical ? payload(logical[i]) : payload(label)
                const moving = !ranks
                candidates.push({ occurrence: i, label, ranks, value, ...moving ? { moving } : {} })
            }
            const refusal = policy === "complete" && plan.complete?.refusal
            const empty = !minimum && (plan.before === "ready" && logical?.length === 0 || plan.alternatives &&
                Object.values(plan.alternatives).every(items => !items.length))
            yield { name, policy, at, minimum, first, end, pulls, candidates,
                ...refusal ? { refusal } : empty ? { empty: true } : {} }
        }
    }
    issue(p.commands)
    yield* sample(c, "drained")
    if (c.afterRepair) yield* sample(c.afterRepair, "drained")
    issue(p.parked)
    for (const key of p.schedule) {
        issue(p.before?.[key])
        if (key === c.afterFirst?.at) yield* sample(c.afterFirst, key)
        issue(p.after?.[key])
        if (key + ".drained" === c.afterGrant?.at) yield* sample(c.afterGrant, key + ".drained")
    }
    for (const [name, { end, pulls, closed }] of readers) {
        const policy = comparisonPolicy(c, name, mode)
        if (!policy) continue
        const plan = Object.hasOwn(c.afterRepair?.minimum ?? {}, name) ? c.afterRepair :
            c.after?.logical ? c.after : c
        const logical = plan.minimumByPolicy ?
            (p.controls.K.delivery === "reject" ? plan.rejection[policy] : plan.success) :
            plan.logicalByReader?.[name] ?? plan.logical
        if (!logical) continue
        // Every grant in this catalogue grows from zero or advances past
        // ranks already delivered. A partial pull may select any legal subset.
        // Close can freeze a non-prefix subset. Its logical copy starts at
        // offset zero, but each retained item keeps its original source rank.
        const retained = plan.retainedRanks?.[name]
        const candidates = logical.slice(0, end).map((item, i) => ({
            occurrence: i, label: item, value: payload(item), ranks: [i]
        })).filter(item => !retained || retained.includes(item.occurrence))
        const minimum = Math.min(pulls, candidates.length)
        const refusal = policy === "complete" && (plan.complete?.refusal ?? plan.refused?.[name])
        const exhausted = !closed && logical.length < end && minimum < pulls
        yield { name, policy, at: "order", minimum, first: 0, end, pulls, candidates,
            ...refusal ? { refusal } : exhausted ? { exhausted } : {} }
    }
}
