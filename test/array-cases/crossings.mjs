import { program, facts, held, reject, hole, undef, from, K, P, E, F, now, wait, plan, views } from "./program.mjs"

export function* crossingCases() {
    for (const [label, base] of Object.entries({ value: 7, absent: hole, data: E, marker: null })) {
        const initial = { a: label === "marker" ? [] : [base], bag: {} }
        const baseline = label === "marker" ? E : label === "absent" ? undef : base
        yield program("capture-slot-" + label, plan + ":1252", "D21", [], [
            ...label === "marker" ? [["marker", "missing", "a", E]] : [],
            ["flag", "flag", "a", 0, F], ["before", "capture", "a"],
            ["slot", "capture", "a", [0]], ["visible", "set", "bag", "v", from("a", 0)],
            ["fixed", "repair", "slot"], ["ordinary", "repair", "bag", "v"],
            ["saved", "read", "slot"], ["stored", "read", "bag", "v"],
            ["masked", "read", "a", 0], ["old", "poisoned", "before", 0],
            ["correct", "repair", "a", 0], ["after", "read", "a", 0],
            ["still", "read", "before", 0], ["remaining", "poisoned", "a", 0],
            ...facts("a"), ...facts("before")
        ], "State-preserving reception repairs to the selected baseline. Assignment of a visible Error stores F permanently. Neither repair changes the earlier capture.",
        [now("saved", baseline), now("stored", F), now("masked", F), now("old", true),
            now("after", baseline), now("still", F), now("remaining", label === "marker" || label === "data")], { initial })
    }

    for (const [name, control] of Object.entries({ zero: held(0), one: held(1), failed: reject() }))
        for (const op of ["write", "absent", "distinct", "repair"]) {
            const distinct = op === "distinct", miss = op === "absent", failure = op === "repair"
            yield program("destination-" + op + "-" + name, plan + ":754", "§5.9", [], [
                ["a", "slice", "source", 0, K], ["count", "push!", "a", from("v")],
                ...distinct ? [] : [["fill", "fill!", "a", from("v")]],
                ["old", "capture", "a"], ["unchanged", "read", "v", "n"],
                ...miss ? [["change", "delete", "a", [0, "absent"]]] :
                    failure ? [["call", "scoped", "a", 1, [0], "absent"],
                        ["flagged", "poisoned", "a", 0], ["change", "repair", "a", 0]] :
                        [["change", "set", "a", [0, "n"], 5]],
                ["same", "same", "a", from("old")], ["value", "read", "a", 0, "n"],
                ["previous", "read", "old", 0, "n"], ["vNow", "read", "v", "n"],
                ["second", "read", "a", 1], ...facts("a"), ...facts("old")
            ], "One shared child at rank zero is a single destination. Do the operation once. A missing deletion preserves identity. Compare a different first candidate, then a failed nested invocation and explicit repair.",
            [now("unchanged", 1), now("vNow", 1),
                ...distinct ? [wait("previous")] : [now("previous", 1), now("same", miss),
                    now("value", miss || failure ? 1 : 5)],
                ...failure ? [now("flagged", true)] : []], {
                initial: { source: [distinct ? { n: 2 } : 1], v: { n: 1 } }, controls: { K: control }
            })
        }

    for (const status of ["flagged", "clean"]) for (const width of [0, 1, 3]) {
        const flagged = status === "flagged", clears = flagged && width > 0
        yield program("copy-hole-" + status + "-" + width, plan + ":1440", "D23", [hole, hole], [
            ...flagged ? [["flag", "flag", "a", 1, F]] : [],
            ["old", "capture", "a"], ["edit", "copyWithin!", "a", 1, 0, width],
            ["same", "same", "a", from("old")], ["previous", "poisoned", "old", 1],
            ["blocked", "poisoned", "a", 1], ...facts("old"), ...facts("a")
        ], "Clearing a destination flag prescribes a write even though both slots are absent. An empty cut and clean holes preserve identity. Crop to the remaining target.",
        [now("same", !clears), now("previous", flagged), now("blocked", flagged && !clears),
            now("a.n", 2), now("a.has", flagged && !clears)])
    }

    for (const [label, data] of Object.entries({ pair: [E, F], child: [{ e: E, f: F }, 7], good: [7, 8] }))
        for (const [name, control] of Object.entries({ front: held(0), end: held(1), fail: reject("G") })) {
            yield program("correlated-" + label + "-" + name, plan + ":1440", "§7.1", data, [
                ["old", "capture", "a"], ["removed", "splice!", "a", K, 1, label === "good" ? E : 9],
                ["first", "has", "a", 0], ["second", "has", "a", 1],
                ...facts("a"), ...facts("removed"), ...facts("old")
            ], "The same start governs the retained and removed ranges. Compare bad positions with a child holding two causes. A bad replacement obstructs every successful start.",
            [now("old.n", 2), label === "child" ? wait("a.has") : now("a.has", true)],
            { controls: { K: control } })
        }

    for (const [choice, control] of Object.entries({ front: held(0), back: held(2), fail: reject() })) {
        yield program("grant-" + choice, plan + ":904", "E6", ["A", "B"], [
            ["edit", "splice!", "a", K, 0, "X"],
            ["free", "open", "a"], ["one", "pull", "free"],
            ["small", "open", "a", { end: 1 }], ["narrow", "pull", "small"],
            ["both", "open", "a", { end: 3 }], ["many", "pull", "both", 3]
        ], "Ordered can offer A or B to one unbounded request. Neither is proven inside [0,1). A and B can both bind inside [0,3). X is conditional. Closing free must keep its issued index.",
        [now("free.0", "bound", "drained"), wait("free.0.index", "drained"), wait("small.0", "drained"),
            now("both.0", "bound", "drained"), now("both.1", "bound", "drained"), wait("both.2", "drained")],
        { controls: { K: control }, parked: [["stop", "close", "free"]],
            cursor: { policy: "ordered", before: "K", eligible: ["A", "B"],
                minimum: { free: 1, small: 0, both: 2 }, ranks: { A: [0, 1], B: [1, 2] },
                logical: choice === "fail" ? [{ report: E }, "A", "B"] :
                    choice === "front" ? ["X", "A", "B"] : ["A", "B", "X"] } })
    }

    yield program("body-shift", views + ":170", "D33", ["A", "B", "C"], [
        ["loop", "open", "a", { end: 1 }], ["first", "pull", "loop"]
    ], "A shift on the first body changes the live receiver. The next issued binding still addresses the original B.",
    [now("loop.0.value", "A", "drained"), now("loop.0.length", 3, "drained"),
        now("loop.1.value", "B", "parked.drained"), now("loop.1.index", 1, "parked.drained"),
        now("live", "C", "parked.issue")],
    { parked: [["shift", "shift!", "a"], ["live", "read", "a", 1],
        ["widen", "grant", "loop", 1, 2], ["second", "pull", "loop"]] })

    yield program("fixed-payload", views + ":122", "D33", [P, "T"], [
        ["one", "open", "a", { end: 1 }], ["first", "pull", "one"],
        ["two", "open", "a", { end: 2 }], ["both", "pull", "two", 2],
        ["status", "has", "a"]
    ], "Both fixed slots can bind before P. Reading the payload at zero still needs P. Effects and early exit use logical order.",
    [now("one.0", "bound", "drained"), wait("one.0.value", "drained"),
        now("two.1", "bound", "drained"), wait("status")],
    { controls: { P: held("H") }, cursor: { policy: "ordered", before: "P",
        eligible: ["head", "T"], values: [{ $: "pending" }, "T"], minimum: { one: 1, two: 2 }, ranks: { head: [0], T: [1] }, logical: ["H", "T"] } })
}
