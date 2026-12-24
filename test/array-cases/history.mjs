import {
    program, plan, K, J, P, E, F, undef, hole, from, input, held,
    reject, now, wait, facts
} from "./program.mjs"

// The oldest two slices form one balanced width block. Cross a read
// threshold while the third contribution can still change the length.
export function* widthCases() {
    for (const n of [0, 2]) for (const fill of [false, true]) for (const [first, second] of [["K", "J"], ["J", "K"]]) {
        const value = n === 0 ? undef : fill ? 1 : 8
        yield program(["width", n ? "rise" : "fall", fill ? "fill" : "raw", first].join("-"),
            plan + ":1510", "§8.2", [7, 8, 9], [
                ["left", "slice", "a", 0, K], ["middle", "slice", "a", 0, J], ["right", "slice", "a", 0, P],
                ["pair", "concat", "left", from("middle")], ["whole", "concat", "pair", from("right")],
                ...fill ? [["fill", "fill!", "whole", 1]] : [],
                ["point", "read", "whole", 3], ["lower", "read", "whole", 2], ["upper", "read", "whole", 4],
                ["length", "read", "whole", "length"]
            ], "Read 3 after two widths settle. A maximum of three proves absence. A minimum of four puts it in the second part. The other boundary still depends on P.",
            [wait("point"), wait("point", first), now("point", value, second), now("fresh", value, second + ".issue"),
                wait("length"), wait("length", first), wait("length", second), now("length", 2 * n + 1, "P"),
                wait(n ? "upper" : "lower", second), now(n ? "lower" : "upper", n ? fill ? 1 : 7 : undef, second),
                now("lower", n ? fill ? 1 : 7 : undef, "P"), now("upper", n ? fill ? 1 : 7 : undef, "P")],
            { controls: { K: held(n), J: held(n), P: held(1) }, schedule: [first, second, "P"],
                after: { [second]: [["fresh", "read", "whole", 3]] } })
    }
}

export function* historyCases() {
    yield* widthCases()
    for (const [name, supply] of Object.entries({
        clean: held([1, 9]), scalar: held(7), record: held({ name: 1 }), leaf: held(E),
        reject: reject(), damage: held(from("child")), nested: held({ wrapped: from("child") })
    })) for (const flagged of [true, false]) for (const schedule of [["P", "J"], ["J", "P"]]) {
        const setup = [["gap", "set", "u", "length", E],
            ["child", "concat", "head", from("u"), [9]]]
        if (flagged) setup.push(["parentFlag", "flag", "a", "arr", F])
        yield program(["child", name, flagged ? "flag" : "clean", schedule[0]].join("-"), plan + ":528", "D3", {}, [
            ...setup, ["old", "capture", "a"], ["first", "repair", "a", "arr"], ["v", "capture", "a"],
            ["again", "repair", "a", "arr"], ["same", "same", "a", from("old")],
            ["repeated", "same", "a", from("v")], ["sibling", "read", "a", "other"],
            ["correct", "set", "a", [], { replaced: 1 }], ["prior", "export", "old", "arr"],
            ["issued", "export", "v", "arr"],
            ...name === "damage" ? [0, 1, 2].map(i => ["cell" + i, "read", "v", "arr", i]) : [], ["new", "export", "a"], ["independent", "read", "v", "second"]
        ], "Status clearing writes the parent now. Otherwise identity changes only for an Array with a storable group. Preserve a nested Array as data. The later root replacement cannot change either capture.",
        [now("first", undef), now("again", undef), now("sibling", 7), now("new", { replaced: 1 }),
            flagged ? now("same", false) : wait("same"), now("same", !flagged && name !== "damage", "P"),
            ...name === "damage" ? [now("cell0", 1, "P"), now("cell1", E, "P"), now("cell2", 9, "P")] : []],
        { initial: { a: { arr: P, other: 7, second: J }, head: [1], u: [] },
            controls: { P: supply, J: held(5) }, schedule })
    }

    for (const [id, p] of Object.entries({ clean: held([1]), rejected: reject(), leaf: held(E) })) {
        yield program("repair-call-" + id, plan + ":1168", "D3", { x: P, other: 7 }, [
            ["status", "flag", "a", "x", F], ["old", "capture", "a"],
            ["call", "repairCall", "a", ["x"], "push", 9], ["next", "read", "a", "other"],
            ["before", "read", "old", "x"], ["actual", "export", "a", "x"]
        ], "Successful repair orders exactly one push. A remaining blocker prevents it. The old owner still projects F.",
        [wait("call"), now("before", F)], { controls: { P: p } })
    }

    for (const [label, control] of Object.entries({ ready: { delivery: "ready", value: 1 },
        sync: { delivery: "sync", value: 1 }, hold: held(1), fail: reject() })) {
        for (const op of ["none", "one", "remove"]) {
            const source = op === "remove" ? [P] : [7, 8]
            const commands = op === "remove" ? [["batch", "splice!", "a", 0, 1]] :
                [["batch", "splice!", "a", K, 0, ...op === "none" ? [] : ["X"]]]
            yield program("share-" + op + "-" + label, plan + ":1450", "D23", source, [
                ["before", "capture", "a"], ...commands, ["copy", "receive", "batch"],
                ...facts("copy"), ...facts("a"), ["same", "same", "a", from("before")],
                ["baseline", "export", "before"]
            ], "Measure the source separately. A zero-count cut still writes length. The batch containing P has one cell before its payload is ready. Splice failure is a direct Error even on a recovered owner.",
            op === "remove" ? [now("copy.n", 1), now("a.n", 0)] :
                [now("same", false), ...(op === "none" ? [now("a.n", 2)] : [])],
            { controls: op === "remove" ? { P: control } : { K: control }, inspect: "a" })
        }
    }

    for (const label of ["ok", "throw"]) for (const delivery of ["ready", "held"])
        for (const n of [1, 2]) {
            const comparator = { compare: label === "ok" ? "ties" : "throw" }
            const cmd = [["old", "capture", "a"], ["unused", "sort!", "a", K]]
            if (delivery === "held") cmd.push(["left", "capture", "a"], ["right", "capture", "a"],
                ["replace", "set", "a", [], []])
            yield program("e8-" + [label, delivery, n].join("-"), plan + ":906", "E8", Array(n).fill(1),
                cmd, "No read can be needed to trigger comparison. One call for two cells, zero for one. Attribute a throw to the sort and keep the old reader.",
                n === 2 ? [now("host.1", [1, 1], delivery === "ready" ? "issue" : "K")] :
                    [now("host.count", 0, delivery === "ready" ? "issue" : "K")],
                { controls: { K: { delivery, value: comparator } }, discard: ["unused"],
                    after: delivery === "held" ? { K: [["first", "export", "left"], ["second", "export", "right"],
                        ["original", "export", "old"], ["owner", "export", "a"]] } : {} })
        }

    for (const [name, material] of Object.entries({ known: held([]), bad: reject() })) {
        yield program("narrow-" + name, plan + ":747", "D17", [E, 7], [
            ["result", "concat", "a", K], ["reader", "receive", "result"],
            ["bad", "read", "reader", 0], ["good", "read", "reader", 1],
            ["badHas", "has", "bad"], ["goodHas", "has", "good"], ["whole", "has", "reader"],
            ["native", "read", "outer", 1], ["own", "has", "native"]
        ], "Index zero obstructs, index one stays healthy. A fresh host root may itself fail.",
        [now("badHas", true), now("goodHas", false), wait("own")],
        { controls: { K: material }, initial: { a: [E, 7], outer: K } })
    }

    for (const control of [held(E), { delivery: "ready", value: E }]) for (const replace of [true, false])
        yield program("flagged-hole-" + control.delivery + "-" + replace, plan + ":903", "E5", [hole, 7], [
            ["flag", "flag", "a", 0, P], ["prior", "capture", "a"], ["visible", "read", "prior", 0],
            ["deep", "has", "prior"], ["dense", "toReversed", "a"], ["flat", "flat", "a", 0],
            ["repair", "repair", "a", 0], ["restored", "export", "a"],
            ...(replace ? [["write", "set", "a", 0, 9]] : []),
            ["fresh", "has", "a"], ["saved", "errors", "prior"], ["copy", "errors", "dense"],
            ["dropped", "export", "flat"]
        ], "Flag certainty precedes its exact cause. Repair exposes a hole. The dense copy retains status while sparse flat drops it.",
        [now("deep", true), now("restored", [hole, 7]), now("fresh", false), now("dropped", [7])],
        { controls: { P: control } })

    for (const [name, source] of Object.entries({ gap: E, input: K })) {
        yield program("terminal-" + name, plan + ":529", "D33", [P, 8], [
            ["lost", "splice!", "a", source, 0, 9], ["tail", "push!", "a", 0, 0, 0, 0],
            ["before", "capture", "a", [], "Stream"], ["visible", "at", "before", 2],
            ["rear", "slice", "before", -4], ["clean", "export", "rear"], ["tied", "slice", "before", 2],
            ["first", "open", "before", { end: 2 }], ["pull", "pull", "first"],
            ["exact", "errors", "before"], ["correct", "set", "a", 0, 1], ["new", "errors", "a"]
        ], "After omission the terminal can bind before F. Its exact collection owes E,F. The selected protected tail is independent. The earlier capture still owes F.",
        [now("clean", [0, 0, 0, 0]), wait("exact")], { controls: name === "input" ?
            { K: reject(), P: reject("F") } : { P: reject("F") } })
    }

    for (const [name, control] of Object.entries({ true: held(1), bad: reject(), invalid: held({}) }))
        yield program("search-ranks-" + name, plan + ":526", "E6", [7, 8], [
            ["edit", "splice!", "a", K, 0, 9], ["front", "includes", "a", 8, 1],
            ["cut", "slice", "a", 1], ["cropped", "includes", "cut", 8], ["rear", "includes", "a", 8, -2],
            ["beyond", "includes", "a", 8, 2], ["index", "indexOf", "a", 8, 1],
            ["mirror", "toReversed", "a"], ["left", "lastIndexOf", "mirror", 8, 1]
        ], "Guaranteed membership needs the upper and lower bounds. An exact index still varies.",
        [now("front", true), now("cropped", true), now("rear", true), wait("beyond"), wait("index")],
        { controls: { K: control } })

    for (const [name, p] of Object.entries({ left: held(0), right: held(2), failure: reject() })) {
        yield program("footer-ties-" + name, plan + ":533", "D26", ["A", "B"], [
            ["insert", "splice!", "a", K, 0, "X"], ["append", "push!", "a", "T"],
            ["rear", "slice", "a", -1, 4], ["before", "slice", "a", 0, -1],
            ["prefix", "slice", "a", -1, 3], ["interior", "slice", "a", 2, 3],
            ...facts("rear"), ...facts("before"), ...facts("prefix"), ...facts("interior")
        ], "The mixed tail is clean. A tie retains the gap on the interior selection. Do not infer purity of the complementary range.",
        [now("rear.data", ["T"]), now("prefix.has", false), wait("prefix.n"), wait("before.has")],
        { controls: { K: p } })
    }
}
