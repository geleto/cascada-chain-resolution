// Short public contrasts at the points where a broad family loses evidence.
import { program, facts, plan, scatter, E, F, K, P, from, now, wait, held, reject, never, hole, undef } from "./program.mjs"

export function* witnesses() {
    // Preserve the difference between the absence of a question and an answer
    // before the enclosing call returns.
    for (const delivery of ["ready", "sync", "held"]) yield program("shared-input-" + delivery,
        plan + ":1732", "D21", [K, K], [["pair", "export", "a"]],
        "Two references to one input supply the same object. Callback count is incidental.",
        [now("pair", [{ x: 7 }, { reference: 1 }], delivery === "held" ? "K" : "issue"),
            ...delivery === "sync" ? [now("sync.K", 1, "callback.K.1")] : []],
        { controls: { K: { delivery, value: { x: 7 } } } })

    // The existing question must still be observable while a later operation
    // is in its synchronous callback. The later receipt need not exist yet.
    for (const delivery of ["sync", "sync-reject"]) {
        const value = delivery === "sync" ? 7 : E
        yield program("callback-" + delivery, plan + ":1732", "D21", ["A"], [
            ["old", "read", "a", 0], ["write", "set", "a", 0, K], ["current", "read", "a", 0]
        ], "The earlier read remains A during delivery. The overwrite is observable on return from the assignment.",
        [now("old", "A", "callback.K.1"), now("sync.K", 1, "callback.K.1"),
            now("old", "A"), now("write", undef), now("current", value)], { controls: { K: { delivery, value } } })
    }

    yield* rearProjections()
    for (const [label, supply] of Object.entries({ ok: held(1), fail: reject(), never })) {
        for (const [method, args] of [["concat", [K, [7]]], ["with", [K, "z"]]]) {
            yield program("empty-projection-" + method + "-" + label, plan + (method === "concat" ? ":502" : ":503"),
                "D17", method === "concat" ? [] : ["A", "B"], [
                    ["base", method, "a", ...args], ["empty", "slice", "base", 0, 0],
                    ["bad", "has", "empty"], ["copy", "export", "empty"], ["full", "has", "base"]
                ], "Empty front selection excludes every position and receiver rejection. Compare the unsliced result.",
                [now("bad", false), now("copy", []), wait("full")], { controls: { K: supply } })
        }
        yield program("bounded-deletion-" + label, plan + ":504", "D17", ["A", "B", "C", "D"], [
            ["edit", "splice!", "a", 1, K], ["front", "read", "a", 5], ["rear", "at", "a", -6],
            ["copy", "slice", "a", 5], ["out", "export", "copy"],
            ["hit", "includes", "a", "Z", 4], ["index", "indexOf", "a", "Z", 4]
        ], "No deletion can grow the receiver. All these points are beyond its upper bound.",
        [now("front", undef), now("rear", undef), now("out", []), now("hit", false), now("index", -1)],
        { controls: { K: supply } })
        yield program("sort-before-prepend-" + label, plan + ":508", "E8", ["B", K, "C"], [
            ["sort", "sort!", "a"], ["head", "unshift!", "a", "x"], ["first", "read", "a", 0]
        ], "A blocking sort failure can prevent the later prepend.",
        [wait("first")], { controls: { K: supply } })
        yield program("retain-one-" + label, plan + ":509", "§5.6", [E], [
            ["b", "toSpliced", "a", K, 0, 0], ["bad", "has", "b"], ["left", "has", "b", 0]
        ], "E survives even if its coordinate moves. A failed start also preserves it.",
        [now("bad", true), wait("left")], { controls: { K: supply } })
        yield program("double-bad-" + label, plan + ":600", "D26", [1, 2], [
            ["edit", "splice!", "a", E, K, "X"], ["bad", "has", "a"], ["exact", "errors", "a"],
            ["direct", "errors", "edit"]
        ], "Omitted insertion proves failure. The deletion can add an independent F.",
        [now("bad", true), wait("exact"), ...label === "never" ? [] :
            [now("exact", label === "fail" ? [E, F] : E, "K")]],
        { controls: { K: label === "fail" ? reject("F") : supply } })
        yield program("priority-fill-" + label, plan + ":598", "D17", [1, 2, 3], [
            ["base", "concat", "a", P], ["edit", "fill!", "base", 0, 0, -2],
            ["copy", "with", "base", 2, "z"], ["point", "read", "copy", 0]
        ], "The prefix has at least three positions, including on failure.",
        [now("point", 0)], { controls: { P: label === "ok" ? held([]) : supply } })
    }

    for (const control of [held(0), held(2), reject(), never]) {
        const name = control.delivery + (typeof control.value === "number" ? control.value : "")
        yield program("assigned-after-delete-" + name, plan + ":594", "D30", [1, 2, 3], [
            ["edit", "splice!", "a", 1, P], ["attempt", "set", "a", 4, "v"], ["far", "read", "a", 4],
            ["write", "set", "a", 0, "v"], ["first", "read", "a", 0]
        ], "A certain miss cannot grow past the upper bound. Index zero is guaranteed.",
        [now("far", undef), now("first", "v")], { controls: { P: control } })
    }
    for (const [method, args] of [["copyWithin!", [K, 0]], ["foo!", []]]) {
        yield program("bad-operation-" + method, plan + ":593", "D26", [7, 8], [
            ["old", "capture", "a"], ["edit", method, "a", ...args], ["bad", "has", "a"],
            ["reason", "errors", "a"], ["oldBad", "has", "old"]
        ], "An unsupported mutator poisons its scope. The known copy method recovers per position.",
        [now("bad", true, args.length ? "K" : "issue"), now("oldBad", false)],
        { controls: args.length ? { K: reject() } : {} })
    }
    yield program("end-count", plan + ":635", "D17", [1, 2], [
        ["old", "capture", "a"], ["edit", "splice!", "a", 2, E], ["out", "export", "edit"],
        ["same", "same", "a", from("old")], ["owner", "export", "a"]
    ], "Count is irrelevant at an empty clean end. The prescribed length write publishes.",
    [now("out", []), now("owner", [1, 2]), now("same", false)])
    for (const d of ["held", "ready"]) yield program("failed-slice-members-" + d, plan + ":514", "D26",
        [F, "B", P], [["out", "slice", "a", E], ["first", "read", "out", 0],
            ["known", "has", "first"], ["cause", "errors", "first"]],
        "Failure certainty at position zero precedes exact membership from the last possible supplier.",
        [now("known", true), ...d === "held" ? [wait("cause")] : [],
            now("cause", [E, F, { error: "G" }], d === "held" ? "P" : "issue")],
        { controls: { P: { delivery: d, value: { error: "G" } } } })
    yield program("remap-gap", plan + ":515", "D26", ["A"], [
        ["loss", "set", "u", "length", F], ["base", "concat", "a", from("u")],
        ["failed", "slice", "base", E], ["clip", "slice", "failed", 0, 1], ["cause", "errors", "clip"]
    ], "A trailing cause can reach the new front after a failed start. Keep both origins.",
    [now("cause", [E, F])], { initial: { a: ["A"], u: [] } })

    for (const start of [1, -1]) for (const [name, supply] of [["ok", held(1)], ["bad", reject()]]) {
        const clean = start === 1
        yield program("repeat-cut-" + start + "-" + name, scatter + "#a-repeated-insertion-can-recover-a-selection",
            "D26", ["A", "B"], [
                ["first", "splice!", "a", K, 0, "X"], ["old", "capture", "a"], ["second", "splice!", "a", start, 0, "X"],
                ["b", "slice", "a", 1, 2], ["before", "capture", "b"], ["repair", "repair", "b"],
                ["same", "same", "b", from("before")], ["count", "push!", "b", "T"],
                ["answer", "export", "b"], ["earlier", "errors", "old"]
            ], "The inserted X survives either way. Only the front cut excludes E on rejection. Require its export to release K.",
            [now("repair", undef), ...clean ? [now("same", true), now("answer", ["X", "T"])] :
                [wait("same"), wait("answer")], now("earlier", name === "bad" ? E : null, "K"),
                ...name === "bad" ? [now("healed", ["T", "A", "X", "B"], "K.issue")] : []],
            { controls: { K: supply }, ...clean ? { feedback: { K: ["answer", ["X", "T"]] } } : {},
                after: { K: [["copy", "capture", "a"], ["fix", "repair", "copy"], ["p0", "read", "copy", 0],
                    ["replace", "splice!", "copy", 0, 1, "T"], ["healed", "export", "copy"],
                    ["still", "errors", "old"]] } })
    }

    for (const [name, supply] of [["same", reject()], ["other", reject("F")], ["zero", held(0)], ["one", held(1)]]) {
        const causes = name === "zero" ? null : name === "other" ? [E, F] : E
        yield program("zero-evidence-" + name, plan + ":1458", "D26", [], [
            ["loss", "set", "a", "length", E], ["old", "capture", "a"], ["out", "slice", "a", 0, K],
            ["size", "read", "out", "length"], ["bad", "has", "out"], ["parked", "errors", "out"],
            ["flat", "flat", "a", K], ["unchanged", "errors", "flat"],
            ["first", "splice!", "a", 0], ["other", "splice!", "a", 0],
            ["batch", "errors", "first"], ["empty", "export", "other"], ["current", "export", "a"]
        ], "Preserve an independent F on the zero-cell cut. Compare reusing E and both clean projections.",
        [now("size", 0), wait("bad"), wait("parked"), now("unchanged", E), now("batch", E),
            now("empty", []), now("current", []), now("parked", causes, "K"), now("fresh", causes, "K.issue")],
        { controls: { K: supply }, after: { K: [["fresh", "errors", "out"], ["prior", "errors", "old"]] } })
    }

    for (const op of ["sort!", "toSorted"]) for (const order of ["numeric", "throw"])
        for (const loss of ["span", "tail"]) {
            const mutation = op === "sort!", failed = order === "throw"
            yield program(["sort-gap", op, order, loss].join("-"), plan + ":587", "D26", [2, 1], [
                ...loss === "span" ? [["gap", "splice!", "a", E, 0, "lost"]] :
                    [["gap", "set", "u", "length", E], ["a", "concat", "a", from("u")]],
                ["old", "capture", "a"], ["out", op, "a", { compare: order }], ["cause", "errors", "a"],
                ["direct", "errors", "out"], ["fix", "repair", "a"], ["left", "read", "a", 0],
                ["middle", "read", "a", 1], ["right", "read", "a", 2], ["remaining", "errors", "a"],
                ["earlier", "errors", "old"]
            ], "Success resets the support on the sorted output. Throwing sort retains the original gap under its status.",
            [now("earlier", E), now("remaining", E), now("left", mutation && !failed || loss === "span" ? E : 2),
                now("right", mutation && !failed ? 2 : loss === "tail" ? E : 1)],
            { initial: { a: [2, 1], u: [] }, actions: true })
        }

    yield* gapControls()

    yield program("singleton-backedge", plan + ":614", "D21", [], [
        ["old", "capture", "a"], ["f", "flat", "old", K], ["edit", "push!", "a", 7],
        ["self", "push!", "b", from("b")], ["out", "set", "bag", [], { a: from("a"), old: from("old"),
            f: from("f"), b: from("b") }], ["all", "export", "bag"], ["length", "read", "a", "length"]
    ], "Retained back edge and flat output point at the old native cycle. A controlled self-push sees its earlier empty receiver.",
    [now("length", 2), wait("all"), now("all", { a: [[{ reference: 2 }], 7], old: { reference: 2 },
        f: [{ reference: 2 }], b: [[]] }, "K")], { initial: { a: { label: "A", value: [{ alias: "A" }] },
        b: [], bag: {} }, imported: true, controls: { K: held(4) } })

    yield program("failed-sparse-delete", plan + ":634", "D30", [1, hole, 3], [
        ["remove", "delete", "a", K], ["p0", "read", "a", 0], ["p1", "read", "a", 1],
        ["p2", "read", "a", 2], ["fix", "repair", "a"], ["data", "export", "a"]
    ], "A failed key marks only present cells. Verify the untouched hole separately.",
    [now("p0", E, "K"), now("p1", undef), now("p2", E, "K")], { controls: { K: reject() } })
}

function* rearProjections() {
    // One trailing slot is deliberate. A second known neighbor would let
    // an implementation prove a suffix using a different lower bound.
    for (const bounded of [false, true]) for (const [name, k] of [
        ["ok", held(bounded ? 1 : [7])], ["reject", reject("F")], ["never", never]
    ]) {
        const part = bounded ? from("part") : K
        const base = bounded ? [["part", "slice", "head", 0, K]] : []
        const prefix = (bounded ? "bounded-" : "host-") + name
        const initial = { head: [7], empty: [] }
        yield program("one-tail-" + prefix, plan + (bounded ? ":501" : ":500"), "D17", [], [
            ...base, bounded ? ["a", "concat", "part", [E]] : ["a", "concat", "empty", K, [E]],
            ...bounded ? [["point", "at", "a", -1]] :
                [["mirror", "toReversed", "a"], ["point", "at", "mirror", 0]],
            ["bad", "has", "point"], ["cause", "errors", "point"]
        ], "The sole suffix cell is E even when the prefix rejects with a different cause.",
        [now("bad", true), now("cause", E)], { initial, controls: { K: k } })

        for (const dense of [false, true]) {
            const source = dense ? "result" : "tail"
            yield program("one-flag-" + (dense ? "dense-" : "sparse-") + prefix,
                plan + (dense ? ":521" : ":520"), "E5", [], [
                    ...base, ["flag", "flag", "child", 0, E],
                    ["a", "concat", "empty", part, from("child")], ["tail", "slice", "a", -1],
                    ["result", dense ? "toReversed" : "reverse!", "tail"],
                    ["flat", "flat", source, 0], ["bad", "has", "flat"], ["data", "export", "flat"]
                ], "In-place reversal preserves the flagged hole. Densification keeps the flag on a present slot.",
                [now("bad", dense), now("data", dense ? E : [])],
                { initial: { ...initial, child: [hole] }, controls: { K: k } })
        }
    }
    for (const [label, supply] of Object.entries({ zero: held(0), ok: held(1), fail: reject(), never })) {
        yield program("fill-rear-" + label, plan + ":505", "D17", ["A", "B"], [
            ["b", "slice", "a", 0, K], ["append", "push!", "b", 9], ["fill", "fill!", "b", 0],
            ["front", "read", "b", 0], ["rear", "at", "b", -1], ["write", "set", "b", 0, 7],
            ["changed", "at", "b", -1]
        ], "A full fill masks all possible slots. After one overwrite a width of one changes the rear.",
        [now("front", 0), now("rear", 0), wait("changed"),
            ...label === "never" ? [] : [now("changed", label === "zero" ? 7 : 0, "K")]],
        { controls: { K: supply } })
    }
}

function* gapControls() {
    const loss = ["loss", "set", "u", "length", E]
    const blank = { a: [], u: [] }
    for (const [label, supply] of [["zero", held(0)], ["one", held(1)], ["two", held(2)], ["failed", reject("F")]]) {
        const failed = label === "failed", zero = label === "zero", one = label === "one"
        yield program("cut-gap-" + label, plan + ":575", "D26", ["A"], [
            loss, ["b", "concat", "a", from("u")], ["branch", "capture", "b"],
            ["cut", "splice!", "b", 1, K], ["select", "slice", "branch", 1, K],
            ["cell", "at", "b", 0], ["receiver", "errors", "b"], ["batch", "errors", "cut"],
            ["width", "read", "select", "length"], ["slice", "errors", "select"]
        ], "Equal selected widths can transfer different gaps. The failed count belongs to the affected gap.",
        [now("cell", "A"), now("width", 0), wait("slice"), wait("receiver"), wait("batch"),
            now("batch", failed ? F : zero ? null : E, "K"), now("receiver", failed ? [E, F] : zero ? E : null, "K"),
            now("slice", failed ? [E, F] : !zero && !one ? E : null, "K")],
        { initial: { a: ["A"], u: [] }, controls: { K: supply } })
        yield program("gap-insert-" + label, plan + ":537", "D26", [], [
            loss, ["batch", "splice!", "u", K, 0, "X"], ["first", "at", "u", 0], ["n", "read", "u", "length"],
            ["direct", "errors", "batch"], ["all", "errors", "u"], ["front", "slice", "u", 0, 1],
            ["rear", "slice", "u", -1], ["f", "errors", "front"], ["r", "errors", "rear"]
        ], "The cell survives. The selected side and direct result can still depend on the start.",
        [now("first", "X"), now("n", 1), wait("direct"), wait("f"), wait("r"),
            now("direct", failed ? F : null, "K"), now("all", failed ? [E, F] : E, "K"),
            now("f", failed ? [E, F] : zero ? null : E, "K"), now("r", failed ? [E, F] : zero ? E : null, "K")],
        { initial: blank, controls: { K: supply } })
        for (const append of [true, false]) yield program("conditional-rear-" + (append ? "push-" : "cut-") + label,
            plan + ":535", "D26", ["A", "B"], [
                ["insert", "splice!", "a", K, 0, "X"], ["add", "push!", "a", F],
                append ? ["end", "push!", "a", "T"] : ["end", "splice!", "a", 3, 0, "T"],
                ["suffix", "slice", "a", -1], ["bad", "has", "suffix"], ["value", "at", "a", -1]
            ], "At a fixed cut the extra insertion can still leave the payload Error last. Appending always protects T.",
            [append ? now("bad", false) : wait("bad"), now("bad", !(append || failed), "K"),
                now("value", append || failed ? "T" : F, "K")], { controls: { K: failed ? reject() : supply } })
        yield program("insertion-search-" + label, plan + ":526", "E6", [7, 8], [
            ["edit", "splice!", "a", K, 0, 9], ["start", "includes", "a", 8, 1],
            ["slice", "slice", "a", 1], ["derived", "includes", "slice", 8], ["rear", "includes", "a", 8, -2],
            ["late", "includes", "a", 8, 2], ["rank", "indexOf", "a", 8, 1]
        ], "The occurrence survives in three search domains. A narrower search and the scan-order winner depend on K.",
        [now("start", true), now("derived", true), now("rear", true), wait("late"), wait("rank")],
        { controls: { K: supply } })
        yield program("resize-support-" + label, plan + ":557", "D26", [0], [
            loss, ["part", "slice", "a", 0, K], ["b", "concat", "part", from("u")],
            ["size", "set", "b", "length", 1], ["overwrite", "set", "b", 0, "X"],
            ["x", "read", "b", 0], ["bad", "has", "b"], ["issue", "errors", "b"]
        ], "A static resize removes evidence at the end but keeps a gap before a newly exposed position.",
        [now("x", "X"), wait("bad"), now("bad", zero, "K"), now("issue", zero ? E : null, "K")],
        { initial: { a: [0], u: [] }, controls: { K: supply } })
    }
    for (const order of [[-1, -2], [-2, -1]]) yield program("rear-order-" + -order[0], plan + ":539",
        "D26", [], [loss, ["insert", "push!", "u", "X"], ...order.flatMap(i => [
            ["cut" + i, "slice", "u", i], ["errors" + i, "errors", "cut" + i],
            ["miss" + i, "includes", "u", "Z", i], ["hit" + i, "includes", "u", "X", i]
        ])], "Both rear selectors cover X. Only the longer one takes the leading gap.",
        [now("errors-1", null), now("errors-2", E), now("miss-1", false), now("miss-2", E),
            now("hit-1", true), now("hit-2", true)], { initial: blank })
    for (const [side, method] of [["leading", "push!"], ["trailing", "unshift!"]]) {
        yield program("replace-gap-" + side, plan + ":540", "D26", [], [
            loss, ["insert", method, "u", "X"], ["copy", "with", "u", 0, "R"],
            ["dense", "toSpliced", "u", 0, 1, "R"], ["removed", "splice!", "u", 0, 1, "R"],
            ...["copy", "dense", "u", "removed"].flatMap(key => [[key + ".e", "errors", key], [key + ".v", "at", key, 0]])
        ], "Replacing a cell and replacing a cut can transfer different gap evidence.",
        [now("copy.e", E), now("dense.e", side === "leading" ? null : E), now("u.e", side === "leading" ? null : E),
            now("removed.e", side === "leading" ? E : null), now("removed.v", "X"),
            ...["copy", "dense", "u"].map(key => now(key + ".v", "R"))], { initial: blank })
    }
    for (const [kind, control] of [["ok", held(0)], ["same", reject("F")], ["other", reject()]])
        for (const insert of [true, false]) {
            const e = kind === "other" ? insert ? E : [E, F] : F
            yield program("supplier-" + (insert ? "new-" : "old-") + kind, plan + (insert ? ":569" : ":568"),
                "D26", [insert ? 7 : F], [
                    ["splice", "splice!", "a", K, 0, insert ? F : 7], ["cut", "slice", "a", 0, 2],
                    ["bad", "has", "cut"], ["selected", "errors", "cut"], ["whole", "errors", "a"]
                ], "An inserted Error can be omitted. An existing payload survives every insertion outcome.",
                [now("bad", true), wait("selected"), now("selected", e, "K"), now("whole", e, "K")],
                { controls: { K: control } })
        }
    yield program("supplier-unused", plan + ":569", "D26", [7], [
        ["cut", "splice!", "a", E, 0, P], ["selected", "slice", "a", 0, 2],
        ["query", "includes", "a", 9], ["exact", "errors", "selected"]
    ], "A discarded payload supplies neither the comparison nor the omitted cell.",
    [now("query", E), now("exact", E)], { controls: { P: never } })
    for (const [name, args] of [["none", [0]], ["one", [1]], ["two", [2]], ["end", []],
        ["infinite", [{ $: "infinity" }]], ["reset", null]]) {
        yield program("gap-transfer-" + name, plan + ":574", "D26", [7, 8], [
            ["gap", "splice!", "a", E, 0, 9], ["old", "capture", "a"],
            args ? ["cut", "splice!", "a", 0, ...args] : ["cut", "set", "a", "length", 0],
            ["receiver", "errors", "a"], ["saved", "errors", "old"],
            ...args ? [["batch", "errors", "cut"]] : []
        ], "A through-end cut transfers gap 2. A finite count of two retains it. Reset discards it.",
        [now("saved", E), now("receiver", ["end", "infinite", "reset"].includes(name) ? null : E),
            ...args ? [now("batch", name === "none" ? null : E)] : []])
    }
    for (const op of ["set", "delete"]) yield program("fill-after-" + op, plan + ":632", "D30", ["A", "B"], [
        ["edit", op, "a", E, ...op === "set" ? [9] : []], ["fill", "fill!", "a", "X"],
        ["copy", "slice", "a"], ["selection", "export", "copy"], ["whole", "errors", "a"],
        ["repair", "repair", "a"], ["data", "export", "a"]
    ], "Only assignment owes a terminal rejection after a full fill.",
    [now("selection", ["X", "X"]), now("whole", op === "set" ? E : null), now("data", ["X", "X"])])
}
