import { program, facts, held, reject, hole, undef, K, P, E, F, from, now, wait, plan } from "./program.mjs"

// Programs are separate so a sibling cannot warm caches or prove an answer for its peer.
// Each row is one equivalence under the listed preconditions. Typed handoff (1311) is a target.
const copy = [".n", ".has", ".errors", ".data", ".p0", ".p1", ".status0", ".status1"], point = ["", ".has", ".errors"]
export const relations = [
    [1310, "rear", "always", "fits capacity", point, [
        [["out", "at", "a", -1]],
        [["r", "toReversed", "a"], ["out", "at", "r", 0]],
        [["s", "slice", "a", -1], ["out", "at", "s", 0]]
    ]],
    [1312, "computed", "length", "nonempty, fits, no registered mutable identity", point, [
        [["out", "at", "a", -1]], [["out", "lengthKey", "a"]]
    ]],
    ...[0, 1, -2].map(i => [1313, "point" + i, "always", "accessible source and valid coordinate", point, [
        [["out", "at", "a", i]], [["s", "slice", "a", i, i + 1], ["out", "at", "s", 0]]
    ]]),
    [1314, "includes", "always", "accessible root, ordinary needle and positive rear count", [""], [
        [["out", "includes", "a", "X", -2]],
        [["s", "slice", "a", -2], ["out", "includes", "s", "X"]]
    ]],
    [1314, "last", "always", "index 0 always in bounds, same comparisons", [""], [
        [["out", "lastIndexOf", "a", "X", 0]],
        [["s", "slice", "a", 0, 1], ["out", "lastIndexOf", "s", "X"]]
    ]],
    [1315, "replace", "always", "in bounds with no structural gap at the cut", copy, [
        [["out", "with", "a", 0, 7]], [["out", "toSpliced", "a", 0, 1, 7]]
    ]],
    [1316, "dense", "always", "fits capacity, two new copies", copy, [
        [["out", "toSpliced", "a", 0, 0]],
        [["r", "toReversed", "a"], ["out", "toReversed", "r"]]
    ]],
    [1317, "suffix", "length", "same policy, clean first operand, valid roots, fit", copy, [
        [["j", "concat", "a", from("b")], ["out", "slice", "j", from("a", "length")]],
        [["out", "slice", "b", 0]]
    ]],
    ...[[0, 0], [0, 1], [1, 2]].map(([i, d]) => [1318, "batch" + i + d, "always",
        "ready front cut, exact sum, same pre-edit version", copy, [
            [["out", "splice!", "a", i, d]], [["out", "slice", "a", i, i + d]]
        ]]),
    [1319, "expand", "settled", "dense healthy scalar cells, same issued version", copy, [
        [["out", "concat", "empty", from("a")]],
        [["child", "concat", "empty", [from("a")]], ["out", "flat", "child", 1]]
    ]]
]

export function* routeCases() {
    const alias = { label: "shared", value: { n: E } }
    const fixtures = {
        clean: [1, "X"], hole: [hole, "X"], undefined: [1, undef], flagHole: [hole, 7],
        flagValue: ["X", 7], leaf: [1, E], record: [{ p: F }, E],
        shared: [alias, { alias: "shared" }], sparse: [1, hole, hole],
        held: [E, P, F], repeated: [P, "X", P], length: [1, 2],
        empty: []
    }
    for (const [line, family, agreement, requires, fields, variants] of relations) {
        for (const [label, initial] of Object.entries(fixtures)) {
            if (label === "empty" && !family.startsWith("batch") && family !== "expand") continue
            if (family === "expand" && !["clean", "undefined", "empty"].includes(label)) continue
            const setup = label.startsWith("flag") ? [["flag", "flag", "a", 0, F]] : []
            const controls = label === "length" ? { K: held(1) } :
                label === "held" ? { P: reject("P") } : label === "repeated" ? { P: held(3) } : {}
            if (label === "length") setup.push(["part", "slice", "other", 0, K],
                ["a", "concat", "a", from("part")])
            const group = family + "-" + label
            for (const [variant, operations] of variants.entries()) {
                const prefix = family === "suffix" ? [] : setup
                const initialOwners = family === "suffix" ?
                    { a: ["prefix"], b: initial } : { a: initial }
                if (family === "suffix") {
                    if (label.startsWith("flag")) prefix.push(["flag", "flag", "b", 0, F])
                    if (label === "length") prefix.push(["a", "slice", "a", 0, K])
                }
                const shared = label === "shared" && fields === point
                yield program("eq-" + group + "-" + variant, plan + ":" + line, "§6.routes",
                    initial, [...prefix, ["length", "read", "a", "length"], ...operations,
                        ...family === "expand" ? [["edit", "push!", "a", 9]] : [],
                        ...fields === copy ? [...facts("out"),
                            ["out.p0", "read", "out", 0], ["out.p1", "read", "out", 1],
                            ["out.status0", "poisoned", "out", 0], ["out.status1", "poisoned", "out", 1]] : fields === point ?
                            [["out.has", "has", "out"], ["out.errors", "errors", "out"],
                                ...shared ? [["out.same", "same", "out", from("a", 0)],
                                    ["out.member", "read", "out", "n"]] : []] : []],
                    "Compare " + family + " routes under " + requires + ". Preserve the selected occupant separately from any independent gap.",
                    label === "length" ? [wait("length"), now("length", family === "suffix" ? 1 : 3, "K")] :
                        [now("length", initialOwners.a.length), ...shared ? [now("out.same", true), now("out.member", E)] : []], {
                        initial: { ...initialOwners, empty: [], other: [9] }, controls,
                        equivalence: { group, variant, requires, agreement,
                            ...agreement === "length" ? { readyAt: label === "length" ? "K" : "issue" } : {},
                            ...family === "batch12" && label === "length" ?
                                { partial: { until: "K", observations: ["out.p0", "out.status0"] } } : {},
                            observations: fields.map(f => "out" + f).concat(shared ? ["out.same", "out.member"] : []) }
                    })
            }
        }
    }

    // Equal deep diagnostics hide a split alias in both managed receipts
    // and failed exports. A membership test compares the actual identities.
    for (const [line, family, agreement, requires, , peers] of relations) {
        if (!["dense", "suffix"].includes(family)) continue
        for (const shared of [true, false]) for (const [variant, operations] of peers.entries()) {
            const group = family + "-identity-" + (shared ? "shared" : "distinct")
            const source = family === "suffix" ? "b" : "a"
            const members = [alias, shared ? { alias: "shared" } : { n: E }]
            yield program("eq-" + group + "-" + variant, plan + ":" + line, "§6.routes", members, [
                ["length", "read", "a", "length"], ...operations,
                ["member", "move", "out", 0], ["alias", "same", "member", from("out", 1)],
                ["kept", "same", "member", from(source, 0)], ["outer", "same", "out", from(source)],
                ["exact", "errors", "out"]
            ], "Keep the exact child and distinguish repeated references from two records carrying the same E.",
            [now("alias", shared), now("kept", true), now("outer", false), now("exact", E)],
            { initial: source === "a" ? { a: members } : { a: ["prefix"], b: members },
                equivalence: { group, variant, agreement, requires, ...agreement === "length" ? { readyAt: "issue" } : {},
                    observations: ["alias", "kept", "outer", "exact"] } })
        }
    }

    // Start fresh peers with the undecided width BEFORE the known suffix.
    // Hand off the derived version and then replace the producer's owner.
    for (const [line, family, agreement, requires, fields, variants] of relations.filter(
        ([, name]) => ["rear", "includes"].includes(name))) {
        for (const source of ["bounded", "host"]) for (const [name, control] of [
            ["ok", held(source === "bounded" ? 1 : [1])], ["reject", reject()], ["never", { delivery: "never" }]
        ]) for (const [variant, operations] of variants.entries()) {
            const rear = family === "rear", group = family + "-prefix-" + source + "-" + name
            yield program("eq-" + group + "-" + variant, plan + ":" + line, "§6.routes", [], [
                ...source === "bounded" ? [["part", "slice", "seed", 0, K]] : [],
                ["joined", "concat", "empty", source === "bounded" ? from("part") : K, rear ? [7, E] : ["X", 7]],
                ["a", "receive", "joined"], ["replace", "set", "joined", [], []], ...operations,
                ...rear ? [["out.has", "has", "out"], ["out.errors", "errors", "out"]] : []
            ], "The prefix has no effect on the last two cells. Keep this early answer through handoff and replacement.",
            rear ? [now("out", E), now("out.has", true), now("out.errors", E)] : [now("out", true)],
            { initial: { empty: [], seed: [1] }, controls: { K: control },
                equivalence: { group, variant, requires, agreement, observations: fields.map(f => "out" + f) } })
        }
    }

    yield program("eq-computed-control", plan + ":1306", "§6.routes", [7], [
        ["part", "slice", "a", 0, K], ["j", "concat", "part", [E]],
        ["rear", "at", "j", -1], ["byKey", "lengthKey", "j"],
        ["direct", "has", "rear"], ["viaKey", "has", "byKey"]
    ], "The computed key consumes length. A coordinate derived from the rear can answer directly.",
    [now("direct", true), wait("viaKey")], { controls: { K: held(1) } })
}
