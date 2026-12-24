import {
    program, facts, held, reject, never, hole, undef, input, from, error, K, J,
    P, E, F, now, wait, plan, views, assignment
} from "./program.mjs"

export function* editCases() {
    const keys = { first: held(0), second: held(1), end: held(2), far: held(100),
        invalid: held("01"), failure: reject(), sync: { delivery: "sync", value: 2 },
        syncError: { delivery: "sync-reject", value: E }, canonical: { delivery: "ready", value: "1" } }
    for (const op of ["set", "delete"]) for (const [name, key] of Object.entries(keys)) {
        const write = op === "set"
        const failed = key.value?.error ? E : name === "invalid" ? { kind: "PropertyValidation" } : null
        const missed = ["end", "far", "sync"].includes(name)
        const rejection = write && (failed || missed) ? failed ?? { kind: "PropertyValidation" } : null
        const old = ["A", "B"].map((item, i) => failed ?? (Number(key.value) === i ? write ? 9 : hole : item))
        const data = [write ? 7 : old[0], old[1], "T"]
        const read = v => v === hole ? undef : v
        const settled = ["held", "reject"].includes(key.delivery)
        const at = settled ? "K" : "issue"
        const cause = rejection ?? failed
        yield program("key-" + op + "-" + name, assignment + "#required-progress", "D30", ["A", "B"], [
            ["edit", op, "a", K, ...write ? [9] : []], ["old", "capture", "a"],
            ...write ? [["fix", "set", "a", 0, 7]] : [],
            ["n", "push!", "a", "T"], ["rear", "at", "a", -1], ["beyond", "read", "old", 2],
            ["tail", "read", "a", 2], ["far", "read", "a", 100], ["oldFar", "read", "old", 100],
            ["projection", "slice", "a", ...write ? [0, 1] : [-1]], ["release", "export", "projection"],
            ["first", "read", "a", 0], ["second", "read", "a", 1], ...facts("a"), ...facts("old"),
            ["r", "open", "a", { end: 4 }], ["bind", "pull", "r", 5],
            ["beforeRepair", "capture", "a"], ["repair", "repair", "a"], ["again", "repair", "a"],
            ["identity", "same", "a", from("beforeRepair")], ...facts("a", "repaired")
        ], "A late key cannot change the appended T. Only assignment adds a bounds rejection. A failed key leaves indexed errors. Supersede automatic growth and the earlier D7, D26 empty-key and D29 alternatives.",
        [now("old.n", 2), now("beyond", undef), now("n", 3), now("rear", "T"), now("release", write ? [7] : ["T"]),
            now("tail", "T"), now("far", undef), now("oldFar", undef),
            now("first", read(data[0]), at), now("second", read(data[1]), at),
            now("old.data", cause ?? old, at), now("old.has", !!cause, at), now("old.errors", cause, at),
            now("a.data", cause ?? data, at), now("a.has", !!cause, at), now("a.errors", cause, at),
            now("repaired.data", failed ?? data, at), now("repaired.errors", failed, at),
            now("repaired.has", !!failed, at), now("identity", !rejection, at),
            now("r.logical", [...data.map(read), ...rejection ? [rejection] : []], "order")],
        { controls: { K: key }, ...settled ? { feedback: { K: ["release", write ? [7] : ["T"]] } } : {} })
    }

    for (const empty of [true, false]) for (const op of ["set", "delete"]) {
        const initial = empty ? [] : [1, hole, 3]
        yield program("failed-" + op + (empty ? "-empty" : "-sparse"), assignment + "#failed-final-key",
            "D30", initial, [
                ["edit", op, "a", K, ...op === "set" ? [P] : []],
                ["old", "capture", "a"], ["first", "read", "a", 0], ["middle", "read", "a", 1],
                ["last", "read", "a", 2], ...facts("a"), ["clear", "repair", "a"],
                ...facts("a", "fixed"), ["reported", "errors", "old"]
            ], "No failed key needs the unused payload. Empty assignment always rejects. Empty deletion is irrelevant. Sparse deletion preserves absence while assignment marks every reachable index.",
            [now("a.n", initial.length), ...empty ? [now("a.has", op === "set")] :
                [now("middle", op === "set" ? E : undef, "K")]], { controls: { K: reject(), P: never } })
    }

    for (const [label, key] of Object.entries({ hit: held(1), oldEnd: held(2), reject: reject() }))
        for (const corrections of [0, 2]) {
            const both = corrections === 2
            yield program("correct-" + label + "-" + corrections, assignment + ":195", "D30", ["A", "B"], [
                ["edit", "set", "a", K, 9], ["old", "capture", "a"],
                ...both ? [["x", "set", "a", 0, "X"], ["y", "set", "a", 1, "Y"]] : [],
                ["n", "push!", "a", "T"], ["tail", "read", "a", 2], ["point", "read", "old", 2],
                ["current", "capture", "a"], ["r", "open", "current", { end: 4 }], ["pull", "pull", "r", 5],
                ["clean", "slice", "a"], ["exported", "export", "clean"], ...facts("current"),
                ["repair", "repair", "a"], ...facts("a"), ...facts("old")
            ], "The late key cannot select T. Earlier snapshots retain rejected attempts after the live slots are replaced. Repair clears only the rejection.",
            [now("n", 3), now("point", undef), now("tail", "T"), wait("current.has"), wait("current.errors"),
                now("current.has", label !== "hit", "K"), ...both ? [now("exported", ["X", "Y", "T"]),
                    now("a.data", ["X", "Y", "T"])] : [wait("exported")]],
            { controls: { K: key }, keyForm: { edit: "computed" } })
        }

    for (const [name, key] of Object.entries({ hit: held(1), covered: held(0), miss: held(100), failed: reject() }))
        for (const order of ["oldFirst", "payloadFirst", "discarded"]) {
            const hit = name === "hit", failed = name === "failed", miss = name === "miss"
            const P0 = order === "discarded" && hit ? never : reject("F")
            const V = order === "discarded" && !hit ? never : reject("V")
            const schedule = ["K", ...order === "oldFirst" ? ["P", "V"] : ["V", "P"]]
                .filter(key => key === "K" || (key === "P" ? P0 : V).delivery !== "never")
            const need = hit ? "V" : "P"
            yield program("payload-" + name + "-" + order, assignment + ":199", "D30", ["A", P], [
                ["edit", "set", "a", K, input("V")], ["old", "capture", "a"],
                ["correct", "set", "a", 0, 7], ["point", "read", "a", 0], ["value", "read", "a", 1],
                ["hit", "has", "a"], ["exact", "errors", "a"], ["earlier", "errors", "old"]
            ], "Separate the current and saved uses of the old member F and incoming payload V. A failed key still owes F. Only a hit at 1 needs V after correction.",
            [now("edit", undef), now("point", 7), wait("hit"), wait("exact"), wait("value"),
                failed || miss ? now("hit", true, "K") : wait("hit", "K"), wait("exact", "K"),
                now("value", hit ? error("V") : failed ? [E, F] : F, need),
                now("hit", true, need), now("exact", hit ? error("V") : failed ? [E, F] :
                    miss ? [{ kind: "PropertyValidation", source: "edit" }, F] : F, need),
                ...order === "discarded" && name === "covered" ? [wait("earlier", "P")] : []],
            { controls: { K: key, P: P0, V }, schedule })
        }

    yield program("payload-two-errors", assignment + ":199", "D30", ["A", F], [
        ["edit", "set", "a", K, error("V")], ["correct", "set", "a", 0, 7],
        ["has", "has", "a"], ["exact", "errors", "a"]
    ], "Every choice keeps F or V, even before a possible rejection is known.",
    [now("has", true), wait("exact"), now("exact", error("V"), "K")], { controls: { K: held(1) } })

    for (const [name, supply] of Object.entries({ zero: held(0), one: held(1), failure: reject() })) {
        yield program("optional-key-" + name, assignment + ":201", "D30", [0], [
            ["part", "slice", "b", 0, P], ["joined", "concat", "a", from("part")],
            ["edit", "set", "joined", 1, 9], ["value", "read", "joined", 1],
            ["r", "open", "joined", { end: 2 }], ["pull", "pull", "r", 3], ...facts("joined")
        ], "The optional second index and a terminal rejection are mutually exclusive. Every outcome has exactly two logical items. A hit replaces any indexed marker.",
        [wait("value"), wait("joined.n"), wait("joined.has"), now("r.0.length", 2, "drained"),
            now("value", name === "zero" ? undef : 9, "P"), now("joined.has", name === "zero", "P")],
        { initial: { a: [0], b: [1] }, controls: { P: supply } })
    }

    yield program("known-input", assignment + "#required-progress", "D30", ["A", "B"], [
        ["w", "set", "a", 0, P], ["count", "push!", "a", "T"], ["tail", "at", "a", -1],
        ["slot", "read", "a", 0], ["saved", "capture", "a"], ["replace", "set", "a", 0, 7],
        ...facts("a"), ...facts("saved")
    ], "Replacing a held payload discharges that use only on the live version.",
    [now("count", 3), now("tail", "T"), wait("slot"), now("a.data", [7, "B", "T"])],
    { controls: { P: reject() } })

    for (const [name, a, key, v, data] of [
        ["dense", [hole, "B"], -1, "Z", [undef, "Z"]],
        ["far", ["A", "B"], 5, P, ["A", "B"]],
        ["single", ["A"], 5, "Z", ["A"]],
        ["empty", [], K, P, []],
        ["failed", ["A", "B"], E, P, [E, E]],
        ["sparse", [hole, "B"], 100, P, [undef, "B"]]
    ]) yield program("signed-copy-" + name, assignment + ":43", "D30", a, [
        ["b", "with", "a", key, v], ["old", "capture", "b"], ["root", "poisoned", "b"],
        ["first", "read", "b", 0], ["scan", "includes", "b", undef], ["ack", "repair", "b"],
        ...facts("a"), ...facts("old"), ...facts("b")
    ], "A signed miss returns a dense Array with its own rejection. Clear the rejection by repair. A failed key also leaves indexed Errors. Preserve the source.",
    [now("a.data", a), now("old.n", a.length), now("root", false), now("old.has", name !== "dense"),
        now("first", data[0] ?? undef), now("b.has", name === "failed"), now("b.data", name === "failed" ? E : data),
        ...name === "empty" ? [wait("old.errors"), now("old.errors", E, "K")] : []],
    { controls: { ...key === K ? { K: reject() } : {}, ...v === P ? { P: never } : {} } })

    for (const [name, control] of Object.entries({ zero: held(0), one: held(1), fail: reject() })) {
        yield program("length-edit-" + name, plan + ":625", "D25", ["A"], [
            ["write", "set", "a", "length", P], ["empty", "slice", "a", 0, 0],
            ["cut", "export", "empty"], ["first", "read", "a", 0], ...facts("a")
        ], "Static resize permits an immediate empty cut while the first position depends on the new extent.",
        [now("write", undef), now("cut", []), wait("first"), now("first", name === "zero" ? undef : name === "one" ? "A" : E, "P")],
        { controls: { P: control }, keyForm: { write: "static" } })

        yield program("discover-" + name, assignment + ":145", "D30", [[], 1], [
            ["edit", "set", "a", K, 9], ["before", "capture", "a"], ["flat", "flat", "a", 1],
            ["tail", "slice", "flat", 1], ["repair", "repair", "a"],
            ...facts("before"), ...facts("tail"), ...facts("a")
        ], "All positions are present. Only writing 0 prevents the empty child from disappearing. Failed discovery supplies two indexed markers.",
        [wait("tail.data"), now("tail.data", name === "zero" ? [1] : name === "one" ? [] : E, "K")],
        { controls: { K: control } })
    }

    for (const [kind, data] of Object.entries({ empty: [], present: [7], record: { length: 1 } })) {
        for (const computed of [false, true]) {
            const key = computed ? K : "length", staticBlock = kind !== "record" && !computed
            yield program("delete-length-" + kind + "-" + (computed ? "key" : "literal"), plan + ":624", "D25", data, [
                ["original", "capture", "a"], ["write", "delete", "a", key], ["blocked", "poisoned", "a"],
                ["bad", "has", "a"], ["visible", "read", "a", "length"], ["fix", "repair", "a"],
                ["restored", "read", "a", "length"], ["same", "same", "a", from("original")]
            ], "Static Array deletion fails at the receiver. A computed key is an index attempt. Empty deletion has no effect. A record simply loses its own property.",
            [now("write", undef), now("blocked", staticBlock), now("bad", staticBlock || kind === "present"),
                now("restored", kind === "record" ? undef : data.length),
                ...kind === "empty" && computed ? [now("same", true)] : []], {
                keyForm: { write: computed ? "computed" : "static" },
                controls: computed ? { K: { delivery: "ready", value: "length" } } : {}
            })
        }
    }

    for (const computed of [false, true]) yield program("nested-length-" + (computed ? "key" : "literal"),
        plan + ":1808", "D25", [[7, 8]], [
            ["edit", "set", "a", [J, computed ? K : "length"], 1],
            ["n", "read", "a", 0, "length"], ["has", "has", "a", 0], ["data", "export", "a"]
        ], "Both paths have firstDynamicSegment zero. The static last key resizes. A computed final length is invalid. The incumbent API cannot communicate this last distinction.",
        [now("edit", undef), now("n", computed ? 2 : 1, "J"), now("has", computed, "J")],
        { controls: { J: held(0), ...computed ? { K: { delivery: "ready", value: "length" } } : {} },
            keyForm: { edit: computed ? "computed" : "static" } })

    for (const reset of ["resize", "zero", "repair"]) yield program("bounds-" + reset, plan + ":630", "D30", [1, 2], [
        ["miss", "set", "a", 100, 9], ["old", "capture", "a"],
        ["resize", "set", "a", "length", 101], ["retry", "set", "a", 100, 9],
        ["retried", "read", "a", 100], ["before", "export", "a"],
        ["retryHas", "has", "a"], ["compare", "same", "a", from("old")],
        ...reset === "zero" ? [["clear", "set", "a", "length", 0]] :
            reset === "repair" ? [["clear", "repair", "a"]] : [],
        ["has", "has", "a"], ["n", "read", "a", "length"], ["oldLength", "read", "old", "length"],
        ["prior", "errors", "old"]
    ], "Growing to reach the missed address and retrying does not acknowledge a rejection. Repair and zero reset do.",
    [now("retried", 9), now("retryHas", true), now("before", { kind: "PropertyValidation" }),
        now("has", reset === "resize"), now("n", reset === "zero" ? 0 : 101),
        now("oldLength", 2), now("prior", { kind: "PropertyValidation" })])

    yield program("bounds-drain", plan + ":630", "D30", [1, 2], [
        ["miss", "set", "a", 100, 9], ["save", "capture", "a"],
        ["add", "push!", "a", "T"], ["reverse", "reverse!", "a"], ["batch", "splice!", "a", 0],
        ["data", "export", "batch"], ["n", "read", "a", "length"], ["left", "errors", "a"],
        ["fix", "repair", "a"], ["clean", "export", "a"], ["prior", "errors", "save"]
    ], "A full drain moves the indexed cells. The rejected assignment stays with the receiver until repair.",
    [now("data", ["T", 2, 1]), now("n", 0), now("left", { kind: "PropertyValidation" }),
        now("clean", []), now("prior", { kind: "PropertyValidation" })])

    for (const [name, initial, path] of [["broken", [], [1, "x"]], ["in-range", [hole, hole], [1, "x"]],
        ["out", [], 1], ["flagged-hole", [hole], [0, "x"]]]) {
        yield program("path-" + name, assignment + ":65", "D30", initial, [
            ["write", "set", "a", path, 1], ["old", "capture", "a"], ...facts("old"),
            ["repair", "repair", "a"], ...facts("a")
        ], "A failed intermediate path can mark an in-bounds placement. A broken prefix outside the bounds cannot grow the Array.",
        [now("old.n", initial.length), now("a.n", initial.length)])
    }

    for (const op of ["set", "delete"]) for (const index of [0, 1]) {
        yield program("held-final-" + op + "-" + index, views + "#fixed-slots-and-moving-occurrences",
            "D33", ["A", "B"], [
                ["edit", op, "a", K, ...op === "set" ? [1] : []], ["r", "open", "a", { end: 1 }],
                ["start", "pull", "r"], ["s", "open", "a"], ["both", "pull", "s", 3],
                ["before", "capture", "a"], ["new", "set", "a", 0, "later"], ...facts("before"), ...facts("a")
            ], "First slot can bind with the selection pending. Check its earlier occupant after the key arrives.",
            [now("r.0", "bound", "drained"), wait("r.0.value", "drained"), now("before.n", 2)],
            { controls: { K: held(index) } })
    }

    for (const [name, input] of Object.entries({ hit: held(1), end: held(3), fail: reject() })) {
        for (const correct of [0, 1, 4]) yield program("after-cut-" + name + "-" + correct,
            plan + ":594", "D30", [1, 2, 3], [
                ["remove", "splice!", "a", 1, P], ["earlier", "capture", "a"],
                ["overwrite", "set", "a", correct, "v"], ["point", "read", "a", correct],
                ...facts("earlier"), ...facts("a")
            ], "At 4 every possible predecessor misses. At 0 every one admits. At 1 count can change the outcome.",
            [correct === 1 ? wait("point") : now("point", correct ? undef : "v")], { controls: { P: input } })
    }

    for (const [name, input] of [["hold", held(1)], ["bad", reject()]]) {
        for (const action of ["set", "delete", "splice", "grow"]) {
            const edit = { set: [["write", "set", "a", 4, "X"]], delete: [["remove", "delete", "a", 99]],
                splice: [["batch", "splice!", "a", 99, P], ["empty", "export", "batch"]],
                grow: [["resize", "set", "a", "length", 5], ["write", "set", "a", 4, "X"]] }[action]
            const grow = action === "grow", miss = action === "set", cut = action === "splice"
            yield program("far-" + action + "-" + name, plan + ":641", "D30", [1, 2], [
                ["earlier", "splice!", "a", 0, K], ["old", "capture", "a"], ...edit,
                ["n", "read", "a", "length"], ["same", "same", "a", from("old")],
                ...[2, 3, 4].map(i => ["p" + i, "read", "a", i]), ["bad", "has", "a"]
            ], "The earlier deletion cannot extend to 4. Only resizing before the write makes 4 reachable.",
            [now("p2", undef), now("p3", undef), now("p4", grow ? "X" : undef),
                grow ? now("n", 5) : wait("n"), now("same", action === "delete"),
                ...miss ? [now("bad", true)] : [], ...cut ? [now("empty", []), now("n", name === "bad" ? 2 : 1, "K")] : []],
            { controls: { K: input, ...cut ? { P: never } : {} } })
        }
    }

    for (const name of ["old", "full", "ordinary"]) yield program("failed-cover-" + name, plan + (name === "full" ? ":632" : ":631"),
        "D30", ["A", F], [
            ["miss", "set", "a", name === "ordinary" ? E : K, 9], ["saved", "capture", "a"],
            ["overwrite", "set", "a", 0, "X"], ...name === "full" ? [["cover", "fill!", "a", "X"]] : [],
            ["p", "read", "a", 0], ["e", "errors", "a"], ["fix", "repair", "a"],
            ["second", "errors", "a", 1], ["savedSecond", "errors", "saved", 1],
            ["after", "capture", "a"], ["twice", "repair", "a"], ["same", "same", "a", from("after")],
            ...facts("a"), ...facts("saved")
        ], "Covering every slot can discard indexed errors and still owe a terminal rejection until repair.",
        [now("p", "X"), now("a.has", name !== "full", name === "ordinary" ? "issue" : "K"),
            now("same", true, name === "ordinary" ? "issue" : "K"),
            now("savedSecond", [E, F], name === "ordinary" ? "issue" : "K"),
            now("second", name === "full" ? null : [E, F], name === "ordinary" ? "issue" : "K")],
        { controls: name === "ordinary" ? {} : { K: reject() } })

    for (const op of ["insert", "delete", "both", "all"]) {
        const start = op === "delete" ? 1 : E
        const count = op === "insert" ? 0 : op === "all" ? E : 1
        yield program("loss-" + op, "docs/array-recovery.md:25", "D26", ["A", "B", "C"], [
            ["before", "capture", "a"],
            ["edit", "splice!", "a", start, op === "delete" ? E : count, ...op === "delete" ? [] : ["X"]],
            ["old", "capture", "a"], ["r", "open", "old"], ["scan", "pull", "r", 7],
            ["repair", "repair", "a"], ["fixed", "capture", "a"],
            ["repeat", "repair", "a"], ["same", "same", "a", from("fixed")],
            ["after", "open", "a"], ["read", "pull", "after", 6],
            ["cover", "fill!", "a", 0], ...facts("a"), ...facts("old"), ...facts("fixed"), ...facts("before")
        ], "Shallow repair stores unplaced groups when they fit. It preserves every indexed marker and never restores a deleted run. A covering fill corrects the indexed cells.",
        [now("before.data", ["A", "B", "C"]), now("old.has", true), now("fixed.has", true), now("same", true), now("a.has", false)])
    }

    for (const width of [1, 2]) for (const kind of ["ordinary", "reject", "ok"]) {
        const control = kind === "ordinary" ? { delivery: "ready", value: E } : kind === "ok" ? held(1) : reject()
        yield program("surround-" + width + "-" + kind, plan + ":530", "D26", ["A", "B"], [
            ["splice", "splice!", "a", K, 0, ...Array(width).fill("lost")],
            ["prepend", "unshift!", "a", "H"], ["append", "push!", "a", "T"],
            ["old", "capture", "a"], ["first", "read", "old", 0], ["last", "at", "old", -1],
            ["tail", "slice", "old", -1], ...facts("tail"), ["loop", "open", "old"], ["drain", "pull", "loop", 8],
            ["repair", "repair", "a"], ["repaired", "capture", "a"], ["overwrite", "set", "a", 1, "R"],
            ...facts("old"), ...facts("repaired"), ...facts("a")
        ], "On rejection retain H,A,B,T and one report at 1 for either width. Repair stores H,E,A,B,T. All views admit that repaired capture. Overwriting the ordinary Error payload clears it on the new owner only.",
        [now("first", "H"), now("last", "T"), now("tail.data", ["T"])], { controls: { K: control } })
    }

    for (const schedule of [["K", "J"], ["J", "K"]]) {
        yield program("double-" + schedule[0], plan + ":536", "D26", ["A", "B"], [
            ["first", "splice!", "a", K, 0, "X"], ["tail", "push!", "a", "T"],
            ["before", "slice", "a", -1], ["second", "splice!", "a", J, 0, "Y"],
            ["after", "slice", "a", -1], ...facts("before"), ...facts("after"), ...facts("a")
        ], "The earlier suffix stays clean. The second failure contributes F alone on its selected suffix.",
        [now("before.data", ["T"]), wait("after.has"), now("after.has", true, "J"), now("after.errors", F, "J")],
        { controls: { K: reject(), J: reject("F") }, schedule })
    }

    for (const start of [1, -1]) yield program("tie-" + start, plan + ":541", "D26", ["A", "B"], [
        ["failure", "splice!", "a", E, 0, "lost"], ["h", "unshift!", "a", "H"], ["t", "push!", "a", "T"],
        ["batch", "splice!", "a", 1, 2], ["prior", "capture", "a"],
        ["insert", "splice!", "a", start, 0, "M"], ["fix", "repair", "a"],
        ...facts("a"), ...facts("batch"), ...facts("prior"), ["point", "read", "a", 1]
    ], "The same cut takes opposite sides of a tied gap. The remaining report belongs after M on a front insertion and before M on a rear insertion.",
    [now("point", start === 1 ? "M" : E), now("a.n", 4)])

    for (const [name, control] of Object.entries({ ordinary: reject(), valid: held(1), zero: held(0) })) {
        yield program("collapse-" + name, views + "#recovery-controls", "D33", [1, 2, 3], [
            ["removed", "splice!", "a", 1, K], ["resize", "set", "a", "length", 2],
            ["saved", "capture", "a"], ["e", "read", "saved", 1], ["replace", "set", "a", 1, "X"],
            ...facts("a"), ...facts("saved")
        ], "Overwrite removes ordinary loss on this capture. K | int on a fresh run can instead leave a D30 rejection.",
        [now("a.data", [1, "X"]), wait("saved.has")], { controls: { K: control } })
    }
}
