import {
    program, facts, held, reject, never, hole, undef, from, K, J, P, E,
    F, now, wait, plan, views, recovery
} from "./program.mjs"

// Same handoffs and settlement order. Only the typed use guarantees X.
export function* movingCases(guaranteed) {
    for (const op of ["set", "delete"]) for (const key of [0, 2]) for (const start of [0, 1])
        for (const schedule of [["J", "K"], ["K", "J"]]) {
            const miss = key === 2, write = op === "set", [first, last] = schedule
            const id = "moving-" + [op, key, start, first].join("-")
            const ordered = start === 0 ? ["X", "A"] : ["A", "X"]
            if (!miss) ordered[0] = write ? 1 : undef
            const close = miss && first === "J"
            const firstK = first === "K"
            const checks = [now("before", 2, "K"), now("a.n", 2, "K"),
                now("one.logical", ordered, "order"), now("fresh.logical", close && !guaranteed ? ["A"] : ordered, "order")]
            const minimum = { one: 0, two: 0 }
            const cursor = { policy: "ordered or admitted complete", before: first,
                minimum, eligible: [], views: ["ordered", "complete"],
                ...close && !guaranteed ? { retainedRanks: { fresh: [ordered.indexOf("A")] } } : {},
                logicalByReader: { one: ordered, fresh: ordered,
                    two: write && miss ? [...ordered, { rejection: { kind: "PropertyValidation", source: "edit" } }] : ordered },
                prefix: guaranteed ? "Bind slot zero even with both controls held." :
                    "A failed insertion can interrupt at the first gap.",
                report: write && miss ? "After successful insertion the missed assignment reports at rank 2." : "none",
                effects: "Copy by logical rank. Neither old occupant is safe before J." }
            if (guaranteed) checks.push(now("before", 2), now("a.n", 2))
            else checks.push(wait("before"), wait("a.n"))
            checks.push(wait("one.0", "drained"), wait("two.0", "drained"))
            let eligible, ranks, count
            if (firstK) {
                eligible = ["slot0", "slot1"]
                ranks = [[0], [1]]
                count = 2
                checks.push(now("one.0", "bound", "K"), now("two.0", "bound", "K"),
                    now("one.0.index", 0, "K"), wait("one.0.value", "K"), now("one.0.value", ordered[0], "J"))
            } else if (miss || !guaranteed) {
                // With a bare start the failure alternative is report,A.
                // J = 0 leaves report,corrected. The corrected position is
                // certain, but the report can still shift its logical rank.
                eligible = miss ? guaranteed ? ["A", "X"] : ["A"] : ["slot0"]
                ranks = eligible.map(() => [0, 1])
                count = eligible.length
                if (!guaranteed) cursor.views = ["ordered"]
                checks.push(wait("one.0", "J"))
                for (const reader of ["two", "one", "fresh"]) {
                    const phase = reader === "two" ? "J" : "J.drained"
                    for (let i = 0; i < count; i++) {
                        const step = reader + "." + i
                        const value = miss ? "A" : ordered[0]
                        checks.push(now(step, "bound", phase),
                            guaranteed ? [phase, step + ".value", "must-progress"] : now(step + ".value", value, phase),
                            wait(step + ".index", phase), wait(step + ".index0", phase))
                        for (const field of [".index", ".index0"])
                            checks.push(guaranteed ? [last, step + field, "must-progress"] :
                                now(step + field, ordered.indexOf(value), last))
                    }
                }
            } else {
                eligible = ["slot0"]
                ranks = [[0]]
                count = 1
                checks.push(now("one.0", "bound", "J"), now("two.0", "bound", "J"),
                    now("one.0.value", ordered[0], "J"), now("one.0.index", 0, "J"))
            }
            const values = firstK ? [{ $: "pending" }, { $: "pending" }] : miss ? eligible : [ordered[0]]
            cursor.afterFirst = { at: first, eligible, ranks, values, minimum: { one: +ranks[0].every(rank => rank === 0), two: count } }
            cursor.afterGrant = { at: first + ".drained", eligible, ranks, values, minimum: { one: count, fresh: count } }
            yield program((guaranteed ? "guaranteed-" : "") + id, views + "#fixed-slots-and-moving-occurrences",
                guaranteed ? "D33" : "D26", ["A"], [
                    ["insert", "splice!", "a", K, 0, "X"], ["before", "read", "a", "length"],
                    ["edit", op, "a", J, ...write ? [1] : []],
                    ["one", "open", "a", { end: 1 }], ["onePull", "pull", "one", 2],
                    ["two", "open", "a", { end: 2 }], ["twoPull", "pull", "two", 2], ...facts("a")
                ], guaranteed ? "K | int(0) guarantees X. Compare widened, fresh and closed readers, including deferred ranks." :
                    "Bare K can reject and omit X. Neither the old length answer nor the old growth rule transfers.",
                checks, { controls: { K: held(start), J: held(key) }, schedule, cursor,
                    ...guaranteed ? { uses: [{ occurrence: "insert.start", input: "K", filter: "int", fallback: 0,
                        domain: "Number", possibleFailures: [], role: "start", handoffs: ["direct"] }] } : {},
                    after: { [first]: [
                        ["wide", "grant", "one", 0, 2], ["fresh", "open", "a", { end: 2 }], ["freshPull", "pull", "fresh", 2]
                    ], [last]: [["end", "grant", "two", 0, 4], ["tail", "pull", "two", 2]] },
                    ...close ? { before: { K: [["closed", "close", "fresh"]] } } : {} })
        }
}

// Emit independent programs. There is no shared runtime between controls.
export function* deliveryCases() {
    const two = { end: 2 }, one = { end: 1 }
    for (const control of [held([]), reject(), never]) {
        yield program("edge-" + control.delivery, plan + ":63", "§2", [], [
            ["joined", "concat", "a", K, [7, E]], ["back", "at", "joined", -1],
            ["direct", "has", "back"], ["reversed", "toReversed", "joined"],
            ["front", "at", "reversed", 0], ["reflected", "has", "front"],
            ["neighbor", "at", "joined", -2], ["single", "slice", "joined", -1],
            ["exact", "errors", "single"], ["before", "capture", "joined"],
            ["mutated", "reverse!", "joined"], ["receiver", "read", "joined", 0],
            ["result", "read", "mutated", 0], ["snapshot", "at", "before", -1]
        ], "A held prefix cannot change the two known rear cells. Compare all orientations and the saved version.",
        [now("direct", true), now("reflected", true), now("neighbor", 7), now("snapshot", E)],
        { controls: { K: control },
            ...control.delivery === "never" ? {} : { feedback: { K: ["reflected", true] } } })
    }

    for (const receiver of ["Complete", "Stream", "Scatter"]) {
        for (const [choice, control] of Object.entries({ front: held(0), rear: held(2), reject: reject() })) {
            const failed = choice === "reject"
            const exported = failed ? E : choice === "front" ? [9, 7, 8] : [7, 8, 9]
            yield program("insert-" + receiver + "-" + choice, plan + ":522", "D26", [7, 8], [
                ["old", "capture", "a", [], receiver], ["removed", "splice!", "a", K, 0, 9],
                ["next", "capture", "a", [], receiver], ["alias", "move", "next"],
                ["same", "same", "next", from("old")], ["eight", "includes", "alias", 8, 1],
                ["nine", "includes", "next", 9], ...facts("old"), ...facts("removed"), ...facts("a"), ...facts("next")
            ], "The removed result owes failure independently. On failed start omit 9, preserve 7 and 8, report E once. Old remains clean.",
            [now("old.data", [7, 8]), now("eight", true), wait("nine"), wait("a.n"), wait("a.has"), wait("removed.has"),
                now("same", false, "K"), now("nine", failed ? E : true, "K"),
                now("removed.has", failed, "K"), now("removed.data", failed ? E : [], "K"),
                now("removed.errors", failed ? E : null, "K"), now("removed.n", failed ? E : 0, "K"),
                ...["a", "next"].flatMap(key => [now(key + ".n", failed ? 2 : 3, "K"),
                    now(key + ".has", failed, "K"), now(key + ".errors", failed ? E : null, "K"),
                    now(key + ".data", exported, "K")])],
            { controls: { K: control } })
        }
    }

    yield* movingCases(false)

    for (const [label, control] of Object.entries({ empty: held([]), pair: held(["M", "N"]), failure: reject(), never })) {
        yield program("save-" + label, views + "#capture-and-composition", "D33", ["H"], [
            ["built", "concat", "a", K, ["T"]], ["saved", "capture", "built"],
            ["p", "capture", "saved", [], "Stream"], ["nested", "set", "record", "arr", from("p")],
            ["again", "move", "record", "arr"], ["c", "capture", "p", [], "Complete"],
            ["other", "capture", "saved", [], "Stream"], ["same", "capture", "p", [], "Stream"],
            ["reselect", "same", "p", from("same")], ["sibling", "same", "p", from("other")],
            ["retained", "same", "p", from("again")],
            ["relax", "capture", "p", [], "Scatter"], ["later", "push!", "built", "later"],
            ["last", "at", "p", -1], ["first", "read", "c", 0],
            ["one", "open", "p", one], ["start", "pull", "one"], ["two", "open", "again"],
            ["all", "pull", "two", 6], ["three", "open", "c"], ["complete", "pull", "three", 6],
            ["four", "open", "relax"], ["ordered", "pull", "four", 6],
            ["copy", "slice", "p", -1], ["copyExport", "export", "copy"],
            ["child", "concat", "a", [from("p")]], ["expand", "concat", "a", from("p")],
            ["flat", "flat", "child", 1], ["childHead", "read", "child", 1, 0],
            ["spreadTail", "at", "expand", -1], ["flatTail", "at", "flat", -1],
            ["full", "export", "p"], ["indexed", "read", "p", "length"], ...facts("saved"), ...facts("built")
        ], "Both saved readers and the nested child keep H … T. Appending later changes only built. View selection does not validate, truncate or force export.",
        [now("last", "T"), now("first", "H"), now("one.0", "bound", "drained"), wait("three.0", "drained"),
            now("retained", true), now("reselect", true), now("sibling", false),
            now("childHead", "H"), now("spreadTail", "T"), now("flatTail", "T"), wait("full"), wait("indexed"),
            now("two.0.value", "H", "drained"), now("againNow", "T", "parked.issue")],
        { initial: { a: ["H"], record: {} }, controls: { K: control },
            parked: [["stop", "close", "one"], ["againNow", "at", "again", -1]],
            after: label === "never" ? {} :
                { K: [["fix", "repair", "built"], ["savedAgain", "at", "again", -1]] } })
    }

    for (const part of ["missing", "payload", "slot", "append"]) {
        const make = part === "append" ? [["base", "slice", "a"], ["marker", "missing", "base", E],
            ["foot", "push!", "base", "T"]] : [["base", "concat", "a", part === "missing" ? E :
                part === "slot" ? ["M"] : [E], ["T"]]]
        yield program("role-" + part, views + "#first-loss-and-admission", "D33", ["H"], [
            ...make, ["old", "capture", "base"], ["flag", "flag", "base", 1, F],
            ["visible", "read", "base", 1], ["before", "errors", "base"], ["flagCopy", "capture", "base", [1]],
            ["plain", "move", "base", 1], ["wholeFix", "repair", "base"], ["show", "read", "base", 1],
            ["r", "open", "old"], ["scan", "pull", "r", 5],
            ["fix", "repair", "base", 1], ["revealed", "read", "base", 1],
            ["childFix", "repair", "flagCopy"], ["child", "read", "flagCopy"],
            ["ordinary", "repair", "plain"], ["projected", "read", "plain"],
            ["replace", "set", "base", 1, "X"], ...facts("base"), ...facts("old")
        ], "A flag hides the occupant from ordinary collection. Structural refusal still uses E on a marker. Slot repair reveals the captured baseline, whole repair leaves it alone. The plain projected flag stays F.",
        [now("visible", F), now("show", F), now("projected", F), now("base.data", ["H", "X", "T"])])
    }

    for (const [label, control] of Object.entries({ zero: held(0), one: held(1), fail: reject() })) {
        yield program("optional-" + label, views + "#scheduling-after-admission", "D33", ["A"], [
            ["slice", "slice", "a", 0, K], ["old", "capture", "slice", [], "Complete"],
            ["del", "delete", "slice", 0], ["append", "push!", "slice", "B"],
            ["s", "open", "slice", two], ["read", "pull", "s", 2],
            ["n", "open", "slice", one], ["small", "pull", "n"],
            ["c", "open", "old"], ["prior", "pull", "c"],
            ["replace", "set", "slice", [], ["later"]]
        ], "On ordered and admitted Complete the two-credit B has last true, index pending. The original Complete still risks refusal.",
        [now("s.0.value", "B", "drained"), now("s.0.last", true, "drained"), wait("s.0.index", "drained"), wait("n.0", "drained")],
        { controls: { K: control } })
    }

    for (const replenish of [false, true]) yield program("skip-" + (replenish ? "advance" : "hold"),
        "iterate-plan.md:745", "D13", [], [
            ["marker", "missing", "a", P], ["tail", "push!", "a", "T"],
            ["r", "open", "a", { end: 1, replenish }], ["pull", "pull", "r", 3],
            ["next", "read", "a", 1], ...facts("a")
        ], "Old onSkip can credit a proved marker before P. Under ordered the report binds one body now. Reading only its rank releases the next credit. Rendering waits for P.",
        [now("next", "T"), now("r.0", "bound", "drained")], { controls: { P: held(E) },
            after: !replenish ? { P: [["more", "grant", "r", 0, 3]] } : {} })

    yield program("sparse-loop", views + "#captured-source-metadata", "D33", [hole, undef, P], [
        ["r", "open", "a"], ["begin", "pull", "r"], ["s", "open", "a"], ["both", "pull", "s", 4],
        ["shift", "shift!", "a"], ["captured", "export", "a"]
    ], "Both holes and present undefined get a body. A shift after loop issuance cannot redirect either reader.",
    [now("s.0", "bound", "drained"), now("s.2", "bound", "drained")],
    { controls: { P: held("T") }, after: { P: [["stop", "close", "r"]] } })

    yield program("metadata-close", views + "#captured-source-metadata", "D33", ["A"], [
        ["cut", "slice", "a", 0, K], ["joined", "concat", "cut", ["T"]],
        ["s", "open", "joined", { ...two, fields: ["index", "index0", "length", "last", "first", "revindex", "revindex0"] }],
        ["read", "pull", "s"],
        ["t", "open", "joined", one], ["narrow", "pull", "t"]
    ], "On ordered the guaranteed footer can release K. Retain index0 and length after close and owner replacement.",
    [now("s.0.value", "T", "drained"), wait("s.0.index", "drained"), wait("t.0", "drained"),
        now("s.0.revindex0", 0, "drained"), now("s.0.revindex", 1, "drained"),
        wait("s.0.first", "drained"), now("s.0.metadata.index", 2, "K"), now("s.0.first", false, "K")],
    { controls: { J: held(0), K: held(1) }, after: { J: [
        ["stop", "close", "s"], ["edit", "set", "joined", [], []]
    ] } })

    for (const outcome of [held([4]), reject()]) yield program("program-six-" + outcome.delivery, plan + ":1443",
        "D33", [1, 2, 3], [
            ["joined", "concat", "a", K, [5, 6]], ["holder", "set", "record", "a", from("joined")],
            ["old", "move", "record", "a"], ["head", "read", "old", 0], ["tail", "at", "old", -1],
            ["found", "includes", "old", 1], ["r", "open", "old"], ["run", "pull", "r", 8]
        ], "Prefix stops at one terminal after 3 on rejection. Ordered offers six bindings. Complete refuses without issuing either arm. Repair keeps the indexed marker.",
        [now("head", 1), now("tail", 6), now("found", true)], {
            controls: { K: outcome }, initial: { a: [1, 2, 3], record: {} },
            after: { K: [["fix", "repair", "joined"], ["check", "has", "joined"],
                ["correct", "set", "joined", 3, "X"], ...facts("old"), ...facts("joined")] }
        })

    for (const role of ["lost", "payload"]) for (const [label, supply] of Object.entries({
        healthy: held(6), failed: reject("F"), never
    })) {
        const lost = role === "lost"
        yield program("program-six-" + role + "-" + label, views + ":179", "D33", [1, 2, 3], [
            ["joined", "concat", "a", lost ? E : [E], [5, P]], ["copy", "set", "bag", "a", from("joined")],
            ["p", "capture", "bag", ["a"], "Stream"], ["c", "capture", "bag", ["a"], "Complete"],
            ["prefix", "open", "p", { end: 4 }], ["head", "pull", "prefix", 4],
            ["full", "open", "c"], ["read", "pull", "full", 7],
            ["early", "has", "p"], ["point", "read", "p", 3], ["exact", "errors", "p"],
            ["old", "capture", "p"], ["fix", "repair", "p"], ["still", "has", "p"],
            ["write", "set", "p", 3, 4], ["corrected", "has", "p"]
        ], "The prefix terminal includes the omitted suffix. A stored payload E is an ordinary fourth binding. The lost part refuses Complete on E alone. Repair leaves either cell, correction affects only p.",
        [now("early", true), now("point", E), now("still", true), wait("exact"), wait("corrected"),
            now("prefix.3", "bound", "drained"), now("prefix.3.last", lost, "drained"),
            now("prefix.3.length", lost ? 4 : 6, "drained"),
            lost ? wait("prefix.3.value", "drained") : now("prefix.3.value", E, "drained"),
            ...label === "never" ? [] : [...lost ? [now("prefix.3.value", label === "failed" ? [E, F] : E, "P")] : [],
                now("exact", label === "failed" ? [E, F] : E, "P"),
                now("corrected", label === "failed", "P")]],
        { initial: { a: [1, 2, 3], bag: {} }, controls: { P: supply },
            parked: [["stop", "close", "prefix"], ["clear", "set", "bag", [], {}], ["prior", "errors", "old"]],
            cursor: { policy: "prefix", readers: { prefix: "prefix", full: "complete" },
                before: "P", minimum: { prefix: 4, full: lost ? 0 : 6 }, ranks: [[0], [1], [2], [3], [4], [5]],
                eligible: { prefix: lost ? [1, 2, 3, { terminal: { $: "pending" } }] : [1, 2, 3, E, 5, { $: "pending" }],
                    full: lost ? [] : [1, 2, 3, E, 5, { $: "pending" }] },
                logicalByReader: {
                    prefix: lost ? [1, 2, 3, { terminal: label === "never" ? { $: "pending" } : label === "failed" ? [E, F] : E }] :
                        [1, 2, 3, E, 5, label === "never" ? { $: "pending" } : supply.value],
                    full: lost ? [] : [1, 2, 3, E, 5, label === "never" ? { $: "pending" } : supply.value]
                },
                complete: lost ? { refusal: E, bodies: 0, otherwise: false } : { count: 6 },
                retained: "prefix.3.value" } })
    }

    for (const [choice, control] of Object.entries({ zero: held(0), one: held(1), reject: reject() })) {
        yield program("later-rank-" + choice, views + ":184", "D26", ["A"], [
            ["edit", "splice!", "a", K, 0, "X"], ["append", "push!", "a", "T"],
            ["old", "slice", "a", -1], ["position", "set", "a", 1, "R"],
            ["tail", "slice", "a", -1], ["first", "at", "old", 0], ["second", "at", "tail", 0],
            ...facts("tail"), ...facts("old"), ...facts("a")
        ], "Omission can move T into the overwritten position. Neither rear cut includes a tied leading gap. The earlier capture still contains T.",
        [now("first", "T"), now("old.data", ["T"]), wait("second"), now("tail.has", false),
            now("tail.n", 1), now("second", choice === "reject" ? "R" : "T", "K")],
        { controls: { K: control } })

        for (const width of [1, 2]) yield program("admission-" + width + "-" + choice, views + ":183", "D33",
            width === 1 ? ["A"] : ["A", "B"], [
                ["part", "slice", "a", 0, K], ["base", "concat", "part", ["T"]],
                ["old", "capture", "base"], ["edit", "set", "base", 0, "X"],
                ["saved", "capture", "base", [], "Complete"], ["r", "open", "saved", { end: 1 }],
                ["pull", "pull", "r"], ["head", "read", "saved", 0], ["deep", "has", "saved"],
                ["earlier", "has", "old"]
            ], "A possible loss at zero was overwritten. A second possible marker still gates Complete. Keep the saved pre-edit risk.",
            [now("head", "X"), wait("earlier"), width === 1 ? now("deep", false) : wait("deep"),
                width === 1 ? now("r.0.value", "X", "drained") : wait("r.0", "drained")],
            { controls: { K: control } })
    }

    for (const id of ["miss", "hit"]) yield program("issuer-" + id, recovery + "#open-producers",
        "D11", ["H"], [
            ["producer", "entry", "a", 2, "reserved", K],
            ["saved", "capture", "a"], ["r", "open", "saved"], ["two", "pull", "r", 3],
            ["new", "push!", "a", "later"], ...facts("saved"), ...facts("a")
        ], "Capture includes earlier reserved commands and excludes later mutations. Check remaining capacity separately from actual length.",
        [now("r.0", "bound", "drained")], { controls: { K: held(id === "miss" ? 0 : 1) } })
}
