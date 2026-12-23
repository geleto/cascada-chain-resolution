// Future policy checks. Only the issued commands and controls supply inputs.
import { E, undef } from "./program.mjs"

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
        return { policy: footer ? "ordered" : "ordered or admitted complete", before: "K",
            readers: footer ? { s: "ordered", t: "ordered" } :
                { s: "ordered or admitted complete", n: "ordered or admitted complete", c: "complete" },
            eligible: [footer ? "T" : "B"], minimum: footer ? { s: 1, t: 0 } : { s: 1, n: 0, c: 0 },
            ranks: [[0, 1]], last: true, sourceLast: true, reverseIndex0: 0,
            effects: "A possible earlier body gates copying, conflicting writes and exit. Keep issued fields through close." }
    }
    if (id.startsWith("held-final-")) return { policy: "all", before: "K", minimum: { r: 1, s: 2 },
        eligible: ["slot0", "slot1"], ranks: [[0], [1]], payload: "K", present: "K for deletion" }
    if (id === "sparse-loop") return { policy: "all", before: "P", eligible: ["hole", "undefined", "tail"],
        ranks: [[0], [1], [2]], present: [false, true, true], minimum: { r: 1, s: 3 } }
    if (id.startsWith("save-")) return { policy: "saved", before: "K", minimum: { one: 1, two: 1, three: 0, four: 2 },
        eligible: { one: ["H"], two: ["H"], three: [], four: ["H", "T"] },
        readers: { one: "prefix", two: "stored prefix", three: "complete", four: "ordered" },
        rejection: { indexed: 3, prefix: ["H", "terminal(E)"], ordered: ["H", "marker(E)", "T"], complete: "refuse E" } }
    if (id.startsWith("program-six-")) return { policy: "ordered", before: "K", eligible: [1, 2, 3, 5, 6], minimum: { r: 5 },
        minimumByPolicy: { ordered: 5, prefix: 3, complete: 0 },
        rejection: { ordered: [1, 2, 3, "marker(E)", 5, 6], prefix: [1, 2, 3, "terminal(E)"], complete: "refuse E" },
        success: [1, 2, 3, 4, 5, 6] }
    if (id.startsWith("surround-")) return { policy: "ordered", before: p.schedule.length ? "K" : "ready",
        eligible: p.schedule.length ? ["H", "A", "B", "T"] : ["H", "report0", "A", "B", "T"],
        minimum: { loop: p.schedule.length ? 4 : 5 }, afterOmission: {
        indexed: ["H", "A", "B", "T"], ordered: ["H", "report(E)", "A", "B", "T"],
        prefix: ["H", "terminal(E)"], complete: "refuse E", errorPosition: 1, repaired: ["H", E, "A", "B", "T"] } }
    if (id.startsWith("key-")) {
        const assign = id.startsWith("key-set-"), key = controls.K.value, bad = key.error || key === "01"
        const hit = key === 0 || key === 1 || key === "1"
        const failed = key.error ? E : { kind: "PropertyValidation" }
        const positions = assign ? [7, bad ? failed : +key === 1 ? 9 : "B", "T"] :
            [bad ? failed : key === 0 ? undef : "A", bad ? failed : +key === 1 ? undef : "B", "T"]
        const reported = assign && !hit
        const fixed = !p.schedule.length && reported
        return { policy: "all", logical: [...positions,
            ...reported ? [bad ? failed : { kind: "PropertyValidation", role: "bounds" }] : []],
            eligible: ["slot0", "slot1", "T", ...fixed ? ["rejection"] : []],
            ranks: [[0], [1], [2], ...fixed ? [[3]] : []],
            present: [assign || key !== 0, assign || !(key === 1 || key === "1"), true],
            errorPosition: undef, prefixLoss: false, admitted: true,
            before: p.schedule.length ? "K" : "ready", minimum: { r: fixed ? 4 : 3 },
            effects: "Append is independent. A surviving terminal diagnostic follows T. The old capture precedes correction." }
    }
    return otherCursorPlan(p)
}

// These are bindings in successor policy order. A report, a marker and a
// payload can all carry the same Error. Give each a distinct occurrence.
function settledProjection(reader, logical, loss = -1, tags = logical.map((_, i) => "slot" + i)) {
    return { policy: "ordered", before: "ready", minimum: { [reader]: logical.length },
        eligible: tags, ranks: tags.map((_, i) => [i]), logical,
        prefix: loss < 0 ? logical : [...logical.slice(0, loss), "terminal(E)"],
        complete: loss < 0 ? "admit" : "refuse E" }
}

function flatProjection(p) {
    const [, form, depth] = p.id.split("-")
    const marker = "marker(E)"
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
        stableValue: tail ? 3 : "No common healthy scalar required",
        positions: form === "deep" ? "The two-level bound can wait." :
            tail ? "2 or 3" : "Compare the depth-zero count with the positive-depth bound.",
        alternatives: { zero, one, failure }, selectedDepth: 0, after: { ...result, before: "settled" } }
}

function otherCursorPlan(p) {
    const { id, controls } = p
    if (id.startsWith("role-")) {
        const lost = id === "role-missing" || id === "role-append"
        return settledProjection("r", ["H", lost ? "marker(E)" : id === "role-slot" ? "M" : E, "T"],
            lost ? 1 : -1)
    }
    if (id.startsWith("loss-")) {
        const marker = "marker(E)"
        const data = { insert: ["A", "B", "C"], delete: ["A", marker],
            both: [marker, marker, marker], all: [marker] }[id.slice(5)]
        const gap = id !== "loss-delete"
        const old = gap ? ["report(E)", ...data] : data
        const fixed = gap ? [E, ...data] : data
        const tags = old.map((_, i) => gap && !i ? "report0" : "slot" + (i - Number(gap)))
        return { ...settledProjection("r", old, gap ? 0 : 1, tags),
            afterRepair: settledProjection("after", fixed, fixed.indexOf(marker)),
            effects: "The second repair stores no additional item. A later fill leaves both captures intact." }
    }
    if (id.startsWith("skip-")) return { policy: "ordered", before: "P",
        eligible: ["marker0", "T"], ranks: [[0], [1]], minimum: { r: 1 },
        logical: ["marker(E)", "T"], payload: "P", prefix: ["terminal(E)"], complete: "refuse E",
        effects: "The first item takes one credit even if its payload is unused. Admit T only on a wider grant." }
    if (id.startsWith("admission-")) {
        const small = id.startsWith("admission-1-"), failed = controls.K.delivery === "reject"
        return { policy: "complete", before: "K", minimum: { r: +small }, eligible: small ? ["X"] : [],
            ranks: small ? [[0]] : [], after: !small && failed ? "refuse E" : "X at 0",
            earlier: "The old version can refuse at either width." }
    }
    if (id.startsWith("issuer-")) return { policy: "ordered", before: "K",
        minimum: { r: 2 }, eligible: ["H", "reserved"], ranks: [[0], [1]],
        logical: ["H", "reserved", ...controls.K.value ? ["second"] : []],
        effects: "The optional append spends the remaining reservation. A later push is outside the capture." }
    if (id.startsWith("correct-")) {
        const both = id.endsWith("-2"), failed = controls.K.delivery === "reject"
        const final = both ? ["X", "Y"] : failed ? [E, E] : ["A", controls.K.value === 1 ? 9 : "B"]
        const report = failed ? "rejection(E)" : controls.K.value === 2 ? "rejection(bounds)" : null
        return { policy: "all", before: "K", minimum: { r: 3 }, eligible: ["slot0", "slot1", "T"],
            ranks: [[0], [1], [2]], logical: [...final, "T", ...report ? [report] : []],
            payload: both ? "All indexed values ready" : "K selects the first two occupants",
            complete: "admit", effects: "The earlier capture retains any rejection after live repair." }
    }
    if (id.startsWith("optional-key-")) return { policy: "all", before: "P", eligible: ["slot0"],
        minimum: { r: 1 }, ranks: [[0]], count: 2, complete: "admit",
        logical: [0, id.endsWith("zero") ? "rejection(bounds)" : 9],
        second: "Rank 1 is fixed. A terminal rejection and an indexed occurrence have different source fields." }
    if (id.startsWith("presence-")) return { policy: "all", before: "K", minimum: { r: 1 },
        eligible: ["slot0"], ranks: [[0]], logical: [undef], present: "K", after: [!id.endsWith("zero")] }
    if (/^release-(zero|one|reject)-/.test(id)) {
        const beyond = id.split("-")[2] === "3"
        return { policy: "complete", before: "K", minimum: { r: +beyond },
            eligible: beyond ? ["ready"] : [], ranks: beyond ? [[0]] : [],
            after: beyond ? ["ready"] : controls.K.delivery === "reject" ? "refuse E" : [8, "ready"],
            effects: "The ready suffix can release K only on the out-of-range cut." }
    }
    if (/^flat-(empty|child|two|hidden|leaf|deep|holes)-/.test(id)) return flatProjection(p)
    if (id === "fixed-1" || id === "fixed-2") {
        const one = id === "fixed-1"
        return { policy: "ordered", before: "K", eligible: [7, 8, "X"],
            ranks: one ? [[0, 1], [1, 2], [3]] : [[0, 1, 2], [1, 2, 3], [3, 4]],
            minimum: { r: one ? 3 : 2 }, logical: ["report(E)", 7, 8, "X"],
            footer: { last: true, sourceIndex0: one ? [2, 3] : [2, 4] },
            effects: "X needs every possible rank in the grant. Earlier exit on E suppresses its write." }
    }
    if (id.startsWith("terminal-")) return { policy: "prefix", before: controls.K ? "K" : "P",
        eligible: controls.K ? [] : ["terminal"], minimum: { first: controls.K ? 0 : 1 },
        logical: ["terminal(E,F)"], binding: controls.K ? "K" : "ready", rank: 0, payload: "P",
        effects: "Only the terminal body runs. Complete refuses with E independently of P." }
    if (id === "body-shift") return { policy: "ordered", before: "shift", minimum: { loop: 1 },
        eligible: ["A", "B", "C"], ranks: [[0], [1], [2]], logical: ["A", "B", "C"],
        effects: "First body shifts the live receiver. The second credit still selects B on its old capture." }
}
