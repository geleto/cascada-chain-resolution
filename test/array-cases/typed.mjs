// Future-facing, hand-labelled contracts. A failure use has a role independent of its leaf.
// No synthetic thenables implement these contracts on the incumbent.
import { target, typed, now, wait, E, F, undef } from "./program.mjs"

const omit = { $: "omitted" }
const no = { $: "conversion-failure" }
const extraction = { kind: "InvalidExpressionValue", source: "extraction" }
const unknown = { $: "pending" }
const all = ["ordered", "prefix", "complete"]
const timings = ["ready", "synchronous", "held", "reverse", "reject", "never"]
const handoffs = ["direct", "binding", "placement+lookup", "compiler temporary"]
const defaults = { int: 1, number: 0, string: "" }

// Input spelling and explicit answers. Numeric spellings avoid JSON loss of -0, NaN and infinity.
const conversions = [
    ["23", 23, 23, "23"], ['"23"', no, 23, "23"], ["2.75", no, 2.75, "2.75"],
    ['"2.75"', no, 2.75, "2.75"], ["false", no, 0, "false"], ["true", no, 1, "true"],
    ["23n", no, no, "23"], ["-0", { $: "-0" }, { $: "-0" }, "0"],
    ["NaN", no, { $: "NaN" }, "NaN"], ["Infinity", no, { $: "Infinity" }, "Infinity"],
    ["9007199254740992", no, 9007199254740992, "9007199254740992"],
    ['"0x10"', no, 16, "0x10"], ['"1e2"', no, 100, "1e2"], ['"NaN"', no, no, "NaN"],
    ['""', no, no, ""], ['" "', no, no, " "], ['"123abc"', no, no, "123abc"],
    ...["{}", "[23]", "new Error()", "null", "undefined", "Symbol()", "hostile coercion"].map(
        x => [x, extraction, extraction, extraction]),
    ["badE", E, E, E], ["rejection E", E, E, E], ['"Infinity"', no, { $: "Infinity" }, "Infinity"]
]

function typedTarget(id, line, setup, goal, control, extra) {
    return target("typed-" + id, typed + ":" + line, "D32", setup, goal, control, 1,
        { unavailable: "Trusted typed-use transfer", views: all, ...extra })
}

// Pending raw K is not constrained by its eventual example. Reverse a second,
// independent input to exercise a committed result across unrelated settlement.
function conversionRuns(spelling, value, failed, fallback) {
    const defaults = fallback !== omit
    return (spelling === "rejection E" ? ["reject"] : timings).map(delivery => {
        const ready = delivery === "ready" || delivery === "synchronous"
        const schedule = ready || delivery === "never" ? [] : delivery === "reverse" ? ["P", "K"] : ["K"]
        const checks = [now("coercions", 0)]
        if (!ready) {
            checks.push(wait("value"), defaults ? now("hasError", false) : wait("hasError"),
                defaults ? now("permission", false) : wait("permission"))
        }
        if (delivery !== "never") {
            const at = ready ? "issue" : "K", rejected = delivery === "reject"
            const bad = rejected ? !defaults : failed
            checks.push(now("value", rejected ? defaults ? fallback : E : value, at),
                now("hasError", bad, at), now("permission", bad, at), ...ready ? [] : [now("coercions", 0, at)])
        }
        return { delivery, input: delivery === "reject" ? E : spelling, schedule, checks }
    })
}

export function* typedTargets() {
    for (const [i, [spelling, ...answers]] of conversions.entries()) {
        for (const [index, filter] of ["int", "number", "string"].entries()) for (const withDefault of [false, true]) {
            const value = answers[index]
            const failed = value === no || value === extraction || value === E
            const fallback = withDefault ? defaults[filter] : omit
            const outcome = !failed ? value : withDefault ? fallback : value === no ?
                { kind: "ScalarConversionFailed", source: "filter" } : value
            const active = failed && !withDefault
            const uses = [{ occurrence: "K", filter, fallback, role: "value then control",
                domain: filter === "string" ? "String" : "Number",
                possibleFailures: withDefault ? [] : ["propagated", "extraction", "conversion"],
                handoffs }]
            yield typedTarget(["convert", i, filter, withDefault ? "default" : "bare"].join("-"),
                filter === "string" ? 53 : filter === "int" ? 46 : 52,
                spelling + " | " + filter + (withDefault ? "(" + JSON.stringify(fallback) + ")" : ""),
                "Preserve upstream attribution. Zero object conversion calls. Reuse a failed check as a veto only at a required control.",
                "Use the same input without a filter and compare assignment as a payload.", {
                    uses, scenarios: conversionRuns(spelling, outcome, active, fallback)
                })
        }
    }

    for (const [i, filter] of [null, "int", "int(1)"].entries()) for (const route of handoffs)
        for (const reverse of [true, false]) {
            const expected = i === 0 ? [E, E] : ["A", i === 1 ? "B" : "X"]
            const uses = [{ occurrence: "uses[" + i + "]", leaf: "E", role: "computed final key", filter,
                fallback: i === 2 ? 1 : omit, domain: i === 0 ? "unknown" : "Number",
                skippable: i === 1, handoffs: [route, "retained capture", "overwrite source", "selection"] }]
            yield typedTarget("uses-" + [i, handoffs.indexOf(route), +reverse].join("-"), 23,
                'uses=[badE,badE|int,badE|int(1)]. Save, supersede, then a=["A","B"]. Assign a[uses[i]]="X".',
                "Return undefined. Inspect both cells and repair. Exact collection alone cannot tell the two failure uses apart.",
                "Same program with ordinary E, filtered E and default 1.", { uses, delivery: ["held"], schedule: ["K"],
                    order: reverse ? [2, 1, 0] : [0, 1, 2],
                    equivalence: { line: 1311, group: "typed-" + i + "-" + +reverse, variant: route,
                        agreement: "always", requires: "same captured use and authority across transparent handoffs",
                        observations: ["relevance", "ack", "reuse permission", "identity", "receiver", "subsequent search"] },
                    checks: [now("ack", undef), now("identityChanged", true), now("uses.errors", E, "K"),
                        now("receiver.rejection", i !== 2, "K"), now("cells", expected, "K"),
                        now("afterRepair", expected, "K")] })
        }

    for (const filter of ["bare", "int"]) for (const other of ["ok", "E", "F"]) {
        const skip = filter === "int" || other === "ok"
        yield typedTarget("twice-" + filter + "-" + other, 343,
            'r = ["A","B"].splice!(badE|int, ' + (filter === "bare" ? "P" : "P|int") +
                ', "X"). b = ["B"]. b.splice!(r,0,"Y"). Export b.slice().',
            "The first receiver has a rejection. Permission on r requires all contributing failures to be skippable. Keep both receiver duties after repair.",
            "Refilter r or default the start to zero. Reverse arrivals and reuse E in both roles.", {
                uses: [
                    { occurrence: "start", domain: "Number", filter: "int", leaf: "E", role: "required", skippable: true },
                    { occurrence: "count", domain: filter === "int" ? "Number" : "unknown",
                        filter, role: "required", held: "P", outcome: other, skippable: filter === "int" && other !== "ok" },
                    { occurrence: "r", role: "reused start", handoffs, skippable: skip }
                ], checks: [now("r.has", true), now("a.rejected", true), now("a.edited", false),
                    now("b.0", "B"), wait("r.exact"), filter === "int" ? now("r.permission", true) : wait("r.permission"),
                    filter === "int" ? now("clean", ["B"]) : wait("clean"),
                    now("r.exact", other === "F" ? [E, F] : E, "P"), now("r.permission", skip, "P"),
                    now("b.rejected", skip, "P"), now("b.gap", !skip, "P")]
            })
    }

    // The failed ordinary start rules out skip permission on r. The receiver
    // still has two possible recoveries while the filtered count is open.
    for (const outcome of ["ok", "E", "F"]) {
        const veto = outcome !== "ok", exact = outcome === "F" ? [E, F] : E
        const scenarios = [["P"], ["S", "P"], ["P", "S"]].map(schedule => {
            const start = schedule.length === 1 ? "issue" : "S", final = schedule.at(-1)
            return { schedule, delivery: start === "issue" ? "ready" : schedule[0] === "S" ? "held" : "reverse",
                checks: [now("r.has", true, start), now("r.permission", false, start), now("b.gap", true, start),
                    ...final === "P" ? [wait("r.exact", start), wait("a.rejected", start)] : [],
                    now("r.exact", exact, final), now("a.rejected", veto, final), now("a.gap", !veto, final),
                    now("b.rejected", false, final), now("clean.export", exact, final)] }
        })
        yield typedTarget("ordinary-start-" + outcome, 351,
            'r = ["A","B"].splice!(S, P | int, "X"). S fails with E. b = ["B"]. b.splice!(r,0,"Y"). Export b.slice().',
            "An ordinary start rules out permission on the result. A required filtered count failure vetoes the first edit. Keep its effects ordered until that decision.",
            "Filter the start too. Compare a successful count of 1, repeated E and distinct F in either order.",
            { uses: [{ occurrence: "start", input: "S", filter: "bare", leaf: "E", skippable: false },
                { occurrence: "count", input: "P", filter: "int", domain: "Number", outcome: veto ? outcome : 1, skippable: veto },
                { occurrence: "r", role: "reused start", handoffs, skippable: false }], scenarios })
    }

    const rows = [
        ["copy", 193, "Copy ordinary E over E|number with copyWithin!(0,1,L|number(0)). Use b[0] as a start.",
            "E is exact now. At L=0 veto, at L=2 an unplaced loss. Inspect slice, admission and repair.",
            "Only the copied occurrence changes permission."],
        ["selection", 204, "Insert E|string at K|int(0) in [E|number]. Search both ways and expand the selected slot.",
            "Exact E now. Boolean mismatch false, length one, Complete admits. String comparison waits.",
            "Select an absent with-copy instead. Same E and permission, possible D11 marker."],
        ["permission", 231, "q=[7].indexOf(b[0]) with the held shared-E copy. Reuse q as a splice start.",
            "Text mismatch and one scalar now. Control use waits for permission.", "Compare b[0] without the Number result."],
        ["retirement", 522, "Receive Record fields E|int, E, r at first import. Release its last holder with L pending.",
            "Confirm retirement independently. Re-enter before or after L. Exact E can release L. Preserve all three subsequent splice and repair answers.",
            "A plain host Record with three E fields grants no permission. Writing fields later can select a COW copy."],
        ["converted", 363, "Compare splice!(E|int,F,Y), splice!([E|int,F],0,Y) and explicit join. Repeat with F=E.",
            "Separate controls veto. Mixed conversion gives ordinary recovery. Both direct failures ordinary. Preserve each contribution before deduplicating.",
            "A Symbol creates a fresh ordinary conversion failure. Compare a healthy number and a fully filtered pair."],
        ["nested", 514, "Expected splice through x.a. Keep two captures, write x.b and ignore the direct result.",
            "Veto changes x and x.a identity, preserves cells and x.b, never blocks x. Repair while one reader survives.",
            "Compare a real no-write, success, a broad scope and an ordinary managed or external method.", 5],
        ["authority", 406, "Ignore a failed required argument on a managed method and on a registered external Array push.",
            "No body. Retry stays blocked. Repair and call once. Earlier query keeps the failure.",
            "A logical push stores E. A default can actually call the service."],
        ["handoff", 170, "Deliver a pending native method result to direct .then and to immediate await. Issue a competing write.",
            "Both receivers keep [1,1], the later owner sees [2,1]. Retain the selected use through storage and lookup.",
            "One forwarding Promise changes capture timing."],
        ["length", 459, "n=[].concat(P,[footer]).length. Compare against text and 2. Extract before and after proof.",
            "Text mismatch false releases P. Compatible result waits. A marker gives 2, overflow affects still-dependent and fresh reads.",
            "A bare P can be text. Compare M and M-1 slots, scalar expansion, with and without a literal default."],
        ["shape", 475, "Splice X at K, K|int and K|int(0) on [A,B]. Ask count, length, removed, hit, rank and effects.",
            "Default gives length 3 and hit now. Expected can skip. Both loop counts 3. No partial publication.",
            "An irrelevant count cannot veto. A failed copy has no usable outside point."],
        ["delete", 479, "On [A], compare assignment and deletion with K|int, then append T.",
            "Assignment publishes in all outcomes. Deletion can hit, miss without publishing or veto. Require T and the old length now.",
            "Clean holes alone exclude a deletion key. A defaulted length may reset to zero."],
        ["moving", 474, "Copy X by copyWithin!(0,1,K|number) on [A,X,B].",
            "Hit now, index pending. Keep skip and success distinct.", "An untyped end may damage the match."],
        ["boolean", 227, "Expand y=[42].includes(P|int) and the version with bare P.",
            "Length 1 before P. On E the two payloads differ on reuse.", "Bare P as a part can spread."],
        ["control", 477, "Issue splice!(1,K|int,X) on [A,B]. Read both positions and the direct result.",
            "A now, second waits. Default yields X immediately. A skip leaves both positions untouched.",
            "Ordinary failure still inserts X."],
        ["copy-root", 480, "Observe [A].with(K|int,X) and [A].slice(0,K|int)[1].",
            "Length, empty selection and outside read wait on possible absence of the copy.",
            "A bare or defaulted control retains the outside answer."],
        ["operator", 122, "Compare [text].includes((E|number)+P) through a binding and inline.",
            "Numeric P excludes E. String P still owes E in both languages. Wait for P.",
            "Successful mixed + is IncompatibleOperands in scripts. In templates it concatenates. Check ~ and NaNResult independently."],
        ["search", 443, "Compare [K|string,7].indexOf(7), [K|string,X].indexOf(X), lastIndexOf and includes.",
            "The Number match and the nearer reverse match are early. The compatible forward search waits and owes E on rejection.",
            "Mirror values and swap needle and cell. A fresh unrelated Boolean comparison cannot consume a pending permission."],
        ["compile", 48, "Compile int(1), number(0), string(\"\") and signed literal defaults against invalid, extra and dynamic defaults.",
            "Only valid literals grant guarantees. Never inspect objects or subscribe to a default.",
            "An overridden filter of the same name is an ordinary call. Test both languages."]
    ]
    for (const [id, line, setup, result, control] of rows)
        yield typedTarget(id, line, setup, result, control, { delivery: timings })
}
