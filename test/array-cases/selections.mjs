import {
    program, facts, held, reject, never, hole, undef, from, E, P, K, J,
    now, wait, plan, scatter
} from "./program.mjs"

export function* selectionCases() {
    for (const op of ["pop!", "shift!", "none"]) {
        const index = op === "none" ? 4 : 3
        yield program("probe40-" + op, plan + ":904", "E6", ["A", "B", "C", "D"], [
            ["cut", "splice!", "a", 1, P], ...op === "none" ? [] : [["drop", op, "a"]],
            ["point", "read", "a", index], ["prev", "read", "a", index - 1]
        ], "The definite removal tightens the upper bound despite a pending earlier count. The adjacent point still has two outcomes.",
        [now("point", undef), wait("prev")], { controls: { P: never } })
    }
    for (const end of [1, 2]) yield program("rank-" + end, plan + ":904", "E6", ["A", "B"], [
        ["insert", "splice!", "a", K, 0, "X"], ["r", "open", "a", { end }],
        ["start", "pull", "r"], ["bounded", "includes", "a", "B", 1],
        ["unbounded", "includes", "a", "A"], ["position", "indexOf", "a", "A"]
    ], "Ordered cursor can release A only at two credits. X is conditional. Index and membership are different answers.",
    [now("unbounded", true), now("bounded", true), wait("position"), end === 1 ? wait("r.0", "drained") : now("r.0.value", "A", "drained")],
    { controls: { K: held(1) } })

    for (const [label, control] of Object.entries({ zero: held(0), one: held(1), reject: reject() })) {
        yield program("clip-" + label, plan + ":595", "D17", [1], [
            ["cut", "slice", "a", 0, K], ["joined", "concat", "cut", [9]],
            ["full", "slice", "joined", 0, 2], ["first", "slice", "joined", 0, 1],
            ["rear", "at", "full", -1], ["conditional", "read", "first", 0],
            ["mirror", "toReversed", "joined"], ["suffix", "slice", "mirror", -2],
            ["front", "read", "suffix", 0]
        ], "Clamping the full cut never drops 9. A one-cell front cut follows the optional position.",
        [now("rear", 9), now("front", 9), wait("conditional")], { controls: { K: control } })
        yield program("presence-" + label, plan + ":596", "D17", [1], [
            ["cut", "slice", "a", 0, K], ["fill", "fill!", "cut", undef],
            ["raw", "at", "cut", 0], ["joined", "concat", "cut", [hole]],
            ["first", "slice", "joined", 0, 1], ["read", "read", "first", 0],
            ["hit", "includes", "first", undef], ["position", "indexOf", "first", undef],
            ["r", "open", "first"], ["scan", "pull", "r", 2], ...facts("first")
        ], "First value and count agree. Presence and indexOf distinguish a hole from present undefined.",
        [now("raw", undef), now("read", undef), now("first.n", 1), now("hit", true), wait("position")],
        { controls: { K: control } })
        yield program("independent-" + label, plan + ":617", "D17", [1], [
            ["cut", "slice", "a", 0, K], ["joined", "concat", "cut", [P, 0, 0]],
            ["front", "read", "joined", 2], ["mirror", "toReversed", "joined"],
            ["rear", "at", "mirror", -3], ["either", "has", "front"], ["held", "at", "joined", -3]
        ], "Neither coordinate can select the held payload. At -3 on the original that payload really is needed.",
        [now("front", 0), now("rear", 0), now("either", false), wait("held")], { controls: { K: control, P: never } })
        for (const cut of [2, 3]) for (const method of ["concat", "flat"]) {
            yield program("release-" + [label, cut, method].join("-"), plan + ":527", "D33", [7, 8], [
                ["batch", "splice!", "a", K, 0, 9],
                ...method === "concat" ? [["b", "concat", "empty", from("a")]] :
                    [["child", "concat", "empty", [from("a")]], ["b", "flat", "child", 1]],
                ["complete", "capture", "b", [], "Complete"], ["cut", "slice", "complete", cut],
                ["out", "concat", "cut", ["ready"]], ["view", "capture", "out", [], "Complete"],
                ["r", "open", "view"], ["begin", "pull", "r"], ...facts("out")
            ], "On Complete only cut 3 excludes every survivor and refusal cause. Its body can release K.",
            [cut === 3 ? now("r.0.value", "ready", "drained") : wait("r.0", "drained")],
            { initial: { a: [7, 8], empty: [] }, controls: { K: control },
                ...cut === 3 ? { feedback: { K: ["r.0.value", "ready"] } } : {} })
        }
    }

    for (const kind of ["host", "bounded"]) for (const start of [-3, 1]) {
        const part = kind === "host" ? K : from("part")
        yield program("probe32-" + kind + "-" + start, plan + ":599", "D17", start === 1 ? [] : [1], [
            ...kind === "host" ? [] : [["part", "slice", "other", 0, K]],
            ["joined", "concat", "a", part, [9]],
            ["removed", "splice!", "joined", start, start === 1 ? 0 : 1], ["last", "at", "joined", -1],
            ["length", "read", "joined", "length"]
        ], "A bounded or unbounded earlier part cannot deprive the rear of 9 on these cuts.",
        [now("last", 9)], { initial: { a: start === 1 ? [] : [1], other: [7, 8] },
            controls: { K: held(kind === "host" ? [7] : 1) } })
    }

    for (const [variant, control] of [["", held([])], ["-extra", held(["W"])], ["-reject", reject()]])
    for (const schedule of [["K", "J"], ["J", "K"]]) {
        const commands = []
        let source = "a"
        for (const [i, control] of [K, J].entries()) {
            commands.push(["part" + i, "concat", source, control], ["u" + i, "concat", "part" + i, ["U"]],
                ["v" + i, "concat", "u" + i, ["V"]], ["round" + i, "slice", "v" + i, 2],
                ["point" + i, "at", "round" + i, -1], ["front" + i, "at", "round" + i, 0], ["n" + i, "read", "round" + i, "length"])
            source = "round" + i
        }
        yield program("coordinate-order-" + schedule[0] + variant, plan + ":411", "§5.4", [0, 1, 2], commands,
            "Compare fresh and parked answers after each tightening. Empty parts leave length three after both rounds.",
            [now("point0", "V"), now("point1", "V"), now("n1", variant ? 4 : 3, schedule[1])],
            { controls: { K: control, J: held([]) }, schedule, after: {
                [schedule[0]]: [["fresh", "at", source, -1], ["freshFront", "at", source, 0], ["freshN", "read", source, "length"]]
            } })
    }

    for (const [name, control] of Object.entries({ same: held(0), lost: reject(), late: held(1) })) {
        yield program("repair-" + name, plan + ":523", "D3", [7, 8], [
            ["cut", "splice!", "a", K, 0, 9], ["old", "capture", "a"],
            ["repair", "repair", "a"], ["same", "same", "a", from("old")], ...facts("a"), ...facts("old")
        ], "Repair acknowledges immediately. Either success inserts 9 or an omitted contribution is stored. The old capture still awaits K.",
        [now("repair", undef), now("a.n", 3), wait("old.n"), wait("same")], { controls: { K: control } })
        yield program("split-" + name, scatter + "#a-repeated-insertion-can-recover-a-selection", "D26", [7, 8], [
            ["first", "splice!", "a", K, 0, 9], ["second", "splice!", "a", 1, 0, "X"],
            ["middle", "slice", "a", 1, 2], ["rear", "slice", "a", -3, -2],
            ["point", "at", "a", 1], ...facts("middle"), ...facts("rear"), ...facts("a")
        ], "An insertion inside the possible gap splits its support. Preserve local cause selection and the marker-free point.",
        [now("point", "X")], { controls: { K: control } })
        yield program("empty-gap-" + name, plan + ":538", "D26", [], [
            ["empty", "set", "a", "length", E], ["old", "capture", "a"], ["parent", "set", "record", "a", from("a")],
            ["parentError", "has", "record"], ["selected", "slice", "a", 0, K], ["all", "slice", "a"],
            ["excluded", "slice", "a", 0, 0], ["flat", "flat", "a", K], ["batch", "splice!", "a", 0],
            ["second", "splice!", "a", 0], ...facts("selected"), ...facts("flat"),
            ...facts("excluded"), ...facts("batch"), ...facts("second"), ...facts("a")
        ], "A zero-cell structural loss survives slice() and through-end drain on the selected batch. An empty front cut excludes it. flat needs no depth.",
        [now("selected.n", 0), wait("selected.has"), now("flat.n", 0), now("excluded.data", []), now("second.data", [])],
        { initial: { a: [], record: {} }, controls: { K: control } })
    }

    for (const [name, gaps] of Object.entries({ front: [[0, 1]], middle: [[1, 2]], rear: [[-1]], joined: [[-1], [0, 1]],
        direct: [[2, 3]], again: [[2, 3], [-1]], zero: [[0, 0]], all: [[]] })) {
        const commands = [["edit", "splice!", "a", E, 0, "lost"], ["tail", "push!", "a", "T"]]
        let source = "a"
        for (const [i, args] of gaps.entries()) {
            commands.push(["part" + i, "slice", source, ...args])
            source = "part" + i
        }
        yield program("gaps-" + name, plan + ":398", "D26", ["A", "B"], [
            ...commands, ...facts(source, "cut"), ["repaired", "repair", source],
            ...facts(source, "fixed"), ...facts("a")
        ], "Select gaps relative to each immediate source. Equal final cells can retain different evidence.",
        [now("cut.has", ["front", "middle", "direct", "all"].includes(name))])
    }

    for (const [name, data] of Object.entries({ empty: [], child: [[7]], two: [[1, 2], []],
        hidden: [[E]], leaf: [E], deep: [[[7]]], holes: [hole, [1, hole, 2], 3] })) {
        for (const [label, depth] of Object.entries({ zero: 0, one: 1, fail: E, held: K })) {
            yield program("flat-" + name + "-" + label, plan + ":584", "D11", data, [
                ["b", "flat", "a", depth], ...facts("b"), ["r", "open", "b"], ["p", "pull", "r", 6],
                ["fix", "repair", "b"], ["again", "has", "b"]
            ], "Distinguish a retained child, a classified leaf, positive-depth discovery and failure on the depth-zero skeleton. Repair preserves indexed roles.",
            name === "empty" ? [now("b.n", 0)] : [now("b.n", label === "one" ?
                data.flat(1).filter(x => x !== hole).length : data.filter(x => x !== hole).length, label === "held" ? "K" : "issue")],
            { controls: depth === K ? { K: held(0) } : {} })
        }
    }

    for (const [name, data] of Object.entries({
        native: ["A", { label: "cycle", value: ["X", { alias: "cycle" }] }, "B"],
        singleton: { label: "cycle", value: [{ alias: "cycle" }] }
    })) yield program("flat-cycle-" + name, plan + ":612", "D11", data, [
        ["flat", "flat", "a", { $: "infinity" }], ["early", "read", "flat", "length"], ["has", "has", "flat"]
    ], "Unlimited depth cuts an active ancestry cycle with one marker.", [now("has", true)], { imported: true })

    yield program("self-capture", plan + ":612", "D21", ["X"], [
        ["push", "push!", "a", from("a")], ["result", "flat", "a", { $: "infinity" }], ["data", "export", "result"]
    ], "A logical self insertion captures its predecessor and introduces no native back-edge.", [now("data", ["X", "X"])])

    for (const count of [1, 2]) yield program("fixed-" + count, plan + ":566", "D26", [7, 8], [
        ["insert", "splice!", "a", K, 0, ...Array(count).fill(9)], ["push", "push!", "a", "X"],
        ["point", "at", "a", -1], ["r", "open", "a", { end: 4 }], ["start", "pull", "r", 4]
    ], "The footer stays last. One insertion leaves its logical rank fixed on failure, two do not.",
    [now("point", "X"), wait("push")], { controls: { K: reject() } })
}
