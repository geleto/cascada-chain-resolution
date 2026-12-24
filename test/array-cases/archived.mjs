// Transcriptions through the public API. Original programs, opposites and
// instrumented scale runs remain available by blob ID in the archive index.
import { program, K, J, P, E, held, reject, never, now, wait, facts, undef, from } from "./program.mjs"

const folder = {
    early: "3f8f77a3-claude-opus-20261201/", report: "5c340cc7/",
    first: "6621710-claude-opus-20261205/witness/", next: "c4dcffc-claude-opus-20261205-r2/witness/",
    plan: "12d6ef4-rewrite-plan-20261206/"
}
const archive = (key, name) => "refs/snapshots/array-audits:" + folder[key] + name
const orders = [["K", "P"], ["P", "K"]]
export function* archivedCases() {
    // 5c340cc7 F2 used the legacy copying fill. Its timing belongs to that
    // API. Preserve the observer pair separately from the D24 wrong-kind rule.
    for (const observer of [false, true]) for (const heldStart of [false, true]) for (const start of [0, 1]) {
        const at = heldStart ? "J" : "K"
        yield program(["audit-flat-fill", +observer, +heldStart, start].join("-"),
            archive("report", "report-claude.md"), "D24", ["A"], [
                ["source", "capture", "a", [], "Scatter"], ["cut", "splice!", "source", K, 2, P],
                ["flat", "flat", "source", 1], ["stream", "capture", "flat", [], "Scatter"],
                ["copy", "fill", "stream", "X", heldStart ? J : start],
                ...observer ? [["early", "has", "copy"]] : []
            ], "Replay the old observer-sensitive flat then fill copy. D24 rejects a plain fill. Keep the two-transform dependency for the replacement test.",
            [now("copy", { kind: "MutationCalledAsObservation" }), now("fresh", true, at + ".issue"), ...observer ? [now("early", true)] : []],
            { controls: { K: reject(), ...heldStart ? { J: held(start) } : {}, P: held("A") },
                after: { [at]: [["fresh", "has", "copy"]] }, historical: { origin: "5c340cc7:145",
                    beforePayload: start === 1 ? true : "no positive proof", final: Boolean(start) } })
        // Repeat the data operation on a private result. The failed splice
        // leaves both an indexed marker and a gap. Only the point separates
        // the two fill starts under D26. The whole still owes the gap.
        yield program(["audit-flat-write", +observer, +heldStart, start].join("-"),
            archive("report", "report-claude.md"), "D26", ["A"], [
                ["source", "capture", "a", [], "Scatter"], ["cut", "splice!", "source", K, 2, P],
                ["flat", "flat", "source", 1], ["copy", "capture", "flat", [], "Scatter"],
                ["write", "fill!", "copy", "X", heldStart ? J : start],
                ...observer ? [["early", "has", "copy"], ["point", "has", "copy", 0]] : []
            ], "The unplaced insertion still reports E. Start zero replaces the indexed marker. Start one leaves it. The discarded payload cannot delay either Boolean.",
            [now("fresh", true, at + ".issue"), now("selected", !!start, at + ".issue"),
                now("whole", E, at + ".issue"), now("original", true, at + ".issue"),
                ...observer ? [now("early", true, "K"), now("point", !!start, at),
                    ...heldStart ? [wait("point", "K")] : []] : []],
            { controls: { K: reject(), ...heldStart ? { J: held(start) } : {}, P: held("A") },
                after: { [at]: [["fresh", "has", "copy"], ["selected", "has", "copy", 0],
                    ["whole", "errors", "copy"], ["original", "has", "flat", 0]] } })
    }
    for (const schedule of orders) {
        yield program("audit-payload-" + schedule[0], archive("early", "report-claude.md"), "D21", ["Z", "A"], [
            ["removed", "splice!", "a", K, 0, P], ...facts("removed"), ...facts("a")
        ], "An inserted payload that resolves first is still captured. Compare a start delivered first.",
        [now("a.data", ["Z", "A", "Y"], schedule[1])], { controls: { K: held(2), P: held("Y") }, schedule })

        for (const size of [2, 3]) yield program("audit-f2-" + size + "-" + schedule[0],
            archive("first", "f2-copywithin-window.mjs"), "D8", ["a", "b", "d", "e"], [
                ["fill", "fill!", "a", "x", 1, K], ["copy", "copyWithin!", "a", 1, 2, P],
                ["shrink", "set", "a", "length", size], ["early", "export", "a"]
            ], "Read the predecessor once, even with a cropped destination. Compare the freshly issued export.",
            [now("early", ["a", "x", "x"].slice(0, size), schedule[1])],
            { controls: { K: held(5), P: held(4) }, schedule, after: { [schedule[1]]: [["fresh", "export", "a"]] } })

        yield program("audit-fh-" + schedule[0], archive("next", "fH-includes-fatal.mjs"), "D17",
            ["a", "b", "a", "b"], [
                ["part", "toSpliced", "a", K, 3, P, "x"], ["hit", "includes", "part", "k", 4],
                ["early", "has", "part"], ["old", "export", "a"]
            ], "No fatal when either operand arrives first. Check recovery at the bounded start independently of the root.",
            [now("old", ["a", "b", "a", "b"])], { controls: { K: reject(), P: held("q") }, schedule })
    }

    for (const index of [0, 3]) for (const first of [true, false]) {
        const requests = [["point", "export", "b", index], ["bad", "has", "b"]]
        yield program("audit-f3-" + index + "-" + first, archive("first", "f3-haserror-after-point-reader.mjs"),
            "D17", ["A", "B"], [
                ["b", "slice", "a", 0, K], ["tail", "push!", "b", P], ...first ? requests : requests.reverse()
            ], "The guaranteed appended Error proves true independently of a previous point reader.",
            [now("bad", true, "P")], { controls: { P: reject(), K: held(1) },
                after: { P: [["fresh", "has", "b"]] } })
    }

    for (const reads of [true, false]) {
        yield program("audit-f4-" + reads, archive("first", "f4-includes-double-reversal.mjs"), "D17", ["A"], [
            ["b", "concat", "a", K], ["r", "reverse!", "b"], ["rr", "reverse!", "b"],
            ...reads ? [["early", "includes", "b", "A"]] : []
        ], "No stranded early membership question after the sole input arrives. Compare a fresh search.",
        reads ? [now("early", true)] : [now("b.data", ["A", "K"], "K.drained")],
        { controls: { K: held(["K"]) }, after: { K: [["fresh", "includes", "b", "A"], ...facts("b")] } })

        yield program("audit-fg-" + reads, archive("next", "fG-reverse-indexof-stall.mjs"), "D17", ["a", "b", "c", "d"], [
            ["b", "toSpliced", "a", -1, P, "b"], ["w", "copyWithin!", "b", -1, 2],
            ["c", "toReversed", "b"], ...reads ? [["search", "indexOf", "c", "x"]] : [], ...facts("c")
        ], "The earlier search may not strand export or Error collection. A drained pending result here has no remaining input.",
        [now("c.data", ["c", "c", "b", "a"], "P"), now("c.has", false, "P")], { controls: { P: held(1) } })
    }

    for (const n of [2, 8]) {
        const repeated = create => Array.from({ length: n }, (_, i) => create(i)).flat()
        yield program("audit-f5-" + n, archive("first", "f5-reverse-history-work.mjs"), "§5.7", ["A", "B"], [
            ["b", "concat", "a", P], ...repeated(i => [["r" + i, "reverse!", "b"]]), ...facts("b")
        ], "Even reversals preserve all three cells. Keep the archived work measurement separate.",
        [now("b.data", ["A", "B", "K"], "P")], { controls: { P: held(["K"]) } })
        yield program("audit-f6-" + n, archive("first", "f6-copywithin-settlement-work.mjs"), "§5.7", ["A", "B", "C"], [
            ["start", "splice!", "a", 1, P], ...repeated(i =>
                [["p" + i, "push!", "a", i], ["c" + i, "copyWithin!", "a", 0, 1]]), ...facts("a")
        ], "Each copied source is the pre-copy version. Charge settlement work separately from the final extent.",
        [now("a.n", n + 2, "P")], { controls: { P: held(1) } })
        yield program("audit-fa-" + n, archive("next", "fA-atlast.mjs"), "§5.7", ["a"], [
            ["b", "concat", "a", P], ...repeated(i =>
                [["add" + i, "push!", "b", "p" + i], ["read" + i, "at", "b", -1]]), ...facts("b")
        ], "Each issued rear read captures just that append. Compare the first and last independently.",
        [now("read0", "p0"), now("read" + (n - 1), "p" + (n - 1))], { controls: { P: held(["k"]) } })
    }
    yield program("audit-revisit", archive("report", "report-claude.md"), "D17", ["B", "A"], [
        ["edit", "splice!", "a", -1, K], ["b", "concat", "a", P], ["early", "at", "b", -1]
    ], "A newly supplied rear part releases both the parked and the new reader before the earlier cut resolves.",
    [wait("early"), now("early", "T", "P")],
    { controls: { K: never, P: held(["T"]) }, after: { P: [["fresh", "at", "b", -1]] } })

    yield program("probe29", archive("plan", "probe29-path-flag.mjs"), "E5", [1], [
        ["write", "set", "a", [3, "x"], 1], ["old", "capture", "a"],
        ["before", "read", "a", 3], ["n", "read", "a", "length"], ["bad", "has", "a"],
        ["restore", "repair", "a", 3], ["after", "read", "a", 3], ...facts("a")
    ], "Preserve the older out-of-range growth control separately from D30. Use path-flagged-hole for the in-bounds successor.",
    [now("n", 1), now("after", undef)])
}
