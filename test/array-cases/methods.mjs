import {
    program, facts, held, reject, never, hole, undef, input, from, K, P, E,
    F, now, wait, plan, spec, typed
} from "./program.mjs"

export function* methodCases() {
    for (const [name, data] of Object.entries({
        sparse: [hole, 1], present: [undef, 1], flaggedHole: [hole, 1], flaggedUndefined: [undef, 1],
        nested: [{ child: E }, 1], payload: [E, 1], symbol: [{ $: "symbol", name: "s" }, 1], marker: [1]
    })) for (const op of ["reverse!", "toReversed"]) {
        const slot = name === "marker" ? 1 : 0
        const source = op === "reverse!" ? "s" : "r"
        yield program("reflect-" + name + "-" + op, plan + ":1439", "§7.1", data, [
            ...name === "marker" ? [["marker", "missing", "a", E]] : [],
            ...name.startsWith("flagged") ? [["flag", "flag", "a", slot, E]] : [],
            ["s", "slice", "a"], ["r", op, "s"], ["flat", "flat", source, 0],
            ["text", "join", source, "|"], ["select", "slice", source, 1 - slot, 2 - slot],
            ["status", "poisoned", "select", 0], ["old", "capture", "select"],
            ["fix", "repair", "select", 0], ...facts("old"), ...facts("select"), ...facts("flat"), ...facts(source)
        ], "Reverse preserves absence. The dense copy makes undefined present. flat(0) drops holes including flagged holes. Repair preserves the captured baseline.",
        [now(source + ".n", 2), now("select.n", 1)])
    }

    for (const [name, cells] of Object.entries({ two: [E, F], one: [E, 0], child: [{ e: E, f: F }, 0],
        alias: [{ label: "same", value: { e: E } }, { alias: "same" }], healthy: [0, 0] })) {
        for (const [label, control] of Object.entries({ first: held(0), second: held(1), reject: reject("G") })) {
            const blocked = name === "two" || name === "alias" || name === "healthy"
            yield program("erasure-" + name + "-" + label, plan + ":510", "§5.6", cells, [
                ["b", "with", "a", K, name === "healthy" ? E : 0],
                ["c", "toSpliced", "a", K, 1, 0], ["point", "has", "b", 0],
                ["other", "has", "b", 1], ...facts("b"), ...facts("c"), ...facts("a")
            ], "Count bad positions separately from distinct causes and aliases. A bad replacement or a rejected with always yields an Error here.",
            [blocked ? now("b.has", true) : wait("b.has"), now("a.n", 2),
                ...name === "two" || name === "alias" ? [wait("point"), wait("other"), now("c.has", true)] : []],
            { controls: { K: control } })
        }
    }

    for (const [name, data] of Object.entries({ pair: ["A", E, F, "Z"], one: ["A", E, "Z"],
        equal: ["b", "b"], moving: ["A", "X", "B"], sparse: [hole, 1, undef] })) {
        for (const [choice, control] of Object.entries({ small: held(1), large: held(3), fail: reject() })) {
            const target = name === "moving" ? 0 : 1, start = target ? 0 : 1
            yield program("copy-" + name + "-" + choice, plan + ":517", "D8", data, [
                ["old", "capture", "a"], ["result", "copyWithin!", "a", target, start, K],
                ["point", "read", "a", target], ["x", "includes", "a", "X"],
                ...name === "pair" ? [["second", "at", "a", 2], ["bad", "has", "second"]] : [],
                ["position", "indexOf", "a", "X"], ["identity", "same", "a", from("old")],
                ...facts("a"), ...facts("old")
            ], "Read overlap from the predecessor. Equal payloads cannot hide a prescribed failing write. Compare one bad slot with two and an occurrence that moves.",
            [now("a.n", data.length), ...name === "pair" ? [now("a.has", true), now("bad", true), wait("second")] :
                name === "one" ? [wait("a.has")] : name === "equal" ? [wait("point")] : []], { controls: { K: control } })
        }
    }

    yield program("copy-self", spec + ":187", "D23", [hole, 1], [
        ["flag", "flag", "a", 0, E], ["old", "capture", "a"], ["edit", "copyWithin!", "a", 0, 0, K],
        ["same", "same", "a", from("old")], ["visible", "read", "a", 0], ["clear", "repair", "a", 0],
        ["data", "export", "a"]
    ], "Self-copy writes nothing. A flag on a hole remains repairable to a hole.",
    [now("same", true), now("data", [hole, 1])], { controls: { K: never } })

    for (const [name, op, args, result] of [
        ["slice", "slice", [0, 1], ["A"]], ["fill", "fill!", [5, 0, 1], [5, "B"]],
        ["copy", "copyWithin!", [0, 1, 2], ["B", "B"]], ["join", "join", ["-"], "A-B"],
        ["at", "at", [-1], "B"], ["includes", "includes", ["B", 0], true],
        ["index", "indexOf", ["B", 0], 1], ["last", "lastIndexOf", ["B", 1], 1],
        ["with", "with", [1, "X"], ["A", "X"]], ["flat", "flat", [0], ["A", "B"]],
        ["reverse", "toReversed", [], ["B", "A"]], ["sort", "toSorted", [undef], ["A", "B"]]
    ]) yield program("extra-" + name, "docs/array-method-additions.md:24", "D31", ["A", "B"], [
        ["ordinary", op, "a", ...args], ["copy", "export", "ordinary"],
        ...op.endsWith("!") ? [["old", "capture", "b"]] : [],
        ["extra", op, "b", ...args, K], ["data", "export", "extra"],
        ...op.endsWith("!") ? [["same", "same", "b", from("old")], ["owner", "export", "b"]] : []
    ], "Additional methods use distinct names. An ignored extra operand cannot delay the ordinary positional form.",
    [now("copy", result), now("data", result), ...op.endsWith("!") ? [now("same", false), now("owner", result)] : []],
    { initial: { a: ["A", "B"], b: ["A", "B"] }, controls: { K: never } })

    for (const [id, data, arg] of [
        ["ordered", [2, 1, 1, hole, undef], { compare: "numeric" }],
        ["ties", [2, 1, 3], { compare: "ties" }], ["throw", [2, 1], { compare: "throw" }],
        ["held", [2, 1], K], ["unused", [hole, 1], K], ["pending", [P], K]
    ]) for (const op of ["sort!", "toSorted"]) {
        yield program("sort-" + id + "-" + op, spec + ":227", "E8", data, [
            ["before", "capture", "a"], ["sorted", op, "a", arg], ["status", "poisoned", "a"],
            ...facts("sorted"), ["repair", "repair", "a"], ...facts("a"), ...facts("before")
        ], "Comparator demand requires two sortable values. A required throwing comparison blocks a mutation until repair. A pure failure leaves the owner alone. Keep ties stable.",
        [now("before.n", data.length), ...id === "held" ? [wait("sorted.has")] : [],
            ...id === "unused" ? [now("sorted.data", [1, op === "sort!" ? hole : undef]),
                now("a.data", op === "sort!" ? [1, hole] : [hole, 1])] : []], {
            controls: id === "pending" ? { P: held(4), K: never } : arg === K ? { K: reject() } : {},
        })
    }

    for (const [caseId, failure] of [["ok", held(1)], ["rejected", reject()]]) {
        for (const op of ["pop!", "shift!"]) yield program("remove-" + caseId + "-" + op, plan + ":649",
            "D23", [7], [
                ["s", "slice", "a", 0, K], ["old", "capture", "s"], ["item", op, "s"],
                ["different", "same", "s", from("old")], ...facts("s"), ...facts("old")
            ], "Removing the only possible cell leaves an empty receiver and a conditional direct result.",
            [now("s.n", 0), now("s.has", false), now("s.data", []), wait("item")], { controls: { K: failure } })

        yield program("zero-splice-" + caseId, plan + ":619", "D23", [7], [
            ["old", "capture", "a"], ["batch", "splice!", "a", K, 0],
            ["same", "same", "old", from("a")], ...facts("a"), ...facts("batch")
        ], "A successful splice prescribes a length write even when nothing moves. Keep no-op control independent of the insertion case.",
        [now("a.n", 1)], { controls: { K: failure } })
    }

    for (const [name, control] of Object.entries({ ready: { delivery: "ready", value: E },
        sync: { delivery: "sync-reject", value: E }, held: reject(), valid: held(1), invalid: held("x") })) {
        for (const [what, member] of Object.entries({ string: "2", repeated: E, unconvertible: { $: "symbol", name: "S" } })) {
            yield program("conversion-" + name + "-" + what, typed + "#one-converted-argument", "D32", ["A", "B"], [
                ["inner", "concat", "empty", [K, member]], ["saved", "capture", "inner"], ["savedLength", "read", "saved", "length"],
                ["join", "join", "inner", ","], ["implicit", "splice!", "a", from("inner"), 0, "X"],
                ["explicit", "splice!", "b", from("join"), 0, "X"],
                ["diagnostic", "errors", "saved"], ...facts("a"), ...facts("b"),
                ["returned", "errors", "implicit"], ["reported", "errors", "explicit"]
            ], "Record the original conversion uses and one resulting control. A repeated E can deduplicate for display. A Symbol can introduce a fresh ordinary conversion failure.",
            [now("savedLength", 2)], { initial: { a: ["A", "B"], b: ["A", "B"], empty: [] },
                controls: { K: control }, uses: [{ source: "inner[0]", role: "join member", input: "K",
                    filter: null, possible: ["ordinary"], handoff: ["inner", "saved", "join", "splice start"] }] })
        }
    }
    for (const [name, list, control] of [["one", [E], never], ["two", [1, 2], held("-")], ["first", [1], reject()]]) {
        yield program("separator-" + name, plan + ":646", "D17", list,
            [["text", "join", "a", K], ["error", "has", "text"]],
            "An unused separator creates no obligation. Contrast the two-cell join.",
            [list.length === 2 ? wait("text") : now("text", list[0] === E ? E : "1")], { controls: { K: control } })
    }

    yield program("ignored-from-index", plan + ":1636", "D17", [1], [
        ["miss", "indexOf", "a", 2, K], ["hit", "indexOf", "a", 1, K]
    ], "Only a possible match needs the start. Keep the §10.2 freeze example beside its dependent control.",
    [now("miss", -1), wait("hit")], { controls: { K: never } })

    for (const [name, signal] of Object.entries({ success: held(2), failure: reject(), never })) {
        yield program("search-" + name, plan + ":636", "D17", [P, "Alice"], [
            ["hit", "includes", "a", "Alice"], ["index", "indexOf", "a", "Alice"],
            ["last", "lastIndexOf", "a", "Alice"], ["sub", "slice", "a", 0, 1],
            ["miss", "includes", "sub", "Alice"], ["none", "includes", "a", K, 2]
        ], "One healthy match proves membership. A first index still depends on earlier comparisons. An excluded needle adds no failure.",
        [now("hit", true), wait("index"), now("last", 1), wait("miss"), now("none", false)],
        { controls: { P: signal, K: never } })
    }

    const wrong = { kind: "ObservationCalledAsMutation", source: "result" }
    yield program("mutating-includes", plan + ":672", "D24", [1, 2], [
        ["saved", "capture", "a"], ["result", "includes!", "a", 1],
        ["failed", "errors", "result"], ["blocked", "errors", "a"], ["before", "export", "saved"],
        ["fix", "repair", "a"], ["clean", "includes", "a", 1]
    ], "Replace InvalidArrayOperation with the D24 kind, preserve whole-receiver status until repair.",
    [now("result", wrong), now("failed", wrong), now("blocked", wrong), now("before", [1, 2]), now("clean", true)])
    for (const [op, args] of [["push", [3]], ["pop", []], ["sort", [K]], ["shift", []], ["unshift", [0]],
        ["fill", [3]], ["copyWithin", [0, 1]], ["reverse", []], ["splice", [0, 1]]]) {
        yield program("plain-" + op, plan + ":672", "D24", [1, 2], [
            ["result", op, "a", ...args], ["same", "same", "a", from("result")],
            ...facts("a"), ...facts("result")
        ], "Preserve the incumbent copy as evidence. The new contract requires explicit mutation authority on this method.",
        [now("result", { kind: "MutationCalledAsObservation", source: "result" }), now("a.data", [1, 2]),
            now("a.has", false)], { controls: op === "sort" ? { K: never } : {} })
    }
}
