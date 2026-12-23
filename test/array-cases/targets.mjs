import { target, assignment, methods, plan, views, recovery, scatter, hole, now } from "./program.mjs"
import { validate } from "./catalogue.mjs"
import { movingCases } from "./delivery.mjs"
import { typedTargets } from "./typed.mjs"

const policies = ["ordered", "prefix", "complete"]
const schedules = ["ready", "synchronous", "held", "invalid", "rejected", "never"]
const source = ["A", "B"]
const added = [
    ["growTo!", [3], ["A", "B", hole], "growTo!(1) preserves length, identity and the terminal gap."],
    ["trimTo!", [1], ["A"], "growTo!(1) preserves both cells."],
    ["growBy!", [2], ["A", "B", hole, hole], "Zero adjustment preserves identity. Overflow blocks locally."],
    ["trimBy!", [3], [], "trimBy!(0) preserves identity. Positive excess clips to zero."],
    ["setAt!", [-2, "X"], ["X", "B"], "An out-of-bounds write rejects without consuming P."],
    ["deleteAt!", [-1], ["A", hole], "Deleting an absent slot succeeds without publication."],
    ["hasOwnAt", [0], true, "A flagged hole is absent. A held present slot exists."],
    ["lengthAtLeast", [2.5], false, "Three slots give true. A resize by 2.5 fails."],
    ["lastOffsetOf", ["A"], 1, "A hit one from the rear can precede exact front rank."],
    ["sliceCount", [-3, 1], ["A"], "slice(-3,-2) is empty. A count can still select a sole occupied gap."],
    ["fillCount!", ["X", 1, 10], ["A", "X"], "Starting beyond the end makes no write. A point miss rejects."],
    ["copyWithinCount!", [1, 0, 2], ["A", "A"], "A miss makes no write. Overlap reads the original version."]
]

function* additions() {
    for (const [i, [method, args, answer, control]] of added.entries()) {
        const mutates = method.endsWith("!")
        yield target("new-" + method, methods + ":" + (i + 11), "D31",
            { a: source, command: ["direct", method, "a", ...args], extra: "ignored poison or never" },
            mutates ? "Return the published receiver. Retain old [A,B] and check wrong call mode." :
                "No receiver write. Check wrong call mode.", control, 1, {
                unavailable: "New controlled method", policies, schedules, method, mutates,
                checks: [now("direct", answer), now("receiver", mutates ? answer : source)]
            })
    }
    for (const [line, name, setup, result, control] of [
        [125, "growth", "[A,B].growTo!(K) or growBy!(K)", "A at once, direct result may fail.", "A held trim can remove A."],
        [126, "merge", "Growth fails G. Reject an assignment R. trimTo!(0).", "One terminal report at 0. Repair stores only G.", "Static length=0 removes both. Old report still at 2."],
        [127, "noop", "Compare length=1, trimTo!(1) and growTo!(1) on one cell with G at 1.", "Only assignment publishes and removes G.", "A directional shrink on two cells moves G to 1."],
        [128, "clamp", "[A,B,C,D].splice!(1,K), growTo!(3), a[2]=X", "X at 2 now. K=0 keeps D.", "trimTo!(3) excludes 3."],
        [129, "threshold", "A, [X,Y,Z].slice(0,K), B,C,D", "Length at least 4, below 8, 5 pending. C offset 1.", "C front rank needs K."],
        [130, "rear", "From that version growBy!(2), trimBy!(2), setAt!(-2,W) or deleteAt!(-2).",
            "Separate copies give D at -3, B at -1, W at -2 or a hole at -2.", "Old -2 gives C."],
        [131, "presence", "[P,hole,undefined].hasOwnAt(i)", "At 0,1,2,-4 give true,false,true,false now.", "An Error installed over a hole by D30 is present after repair."],
        [132, "miss", "[A].setAt!(-2,P) then append", "Reject, ignore P and keep the tail.", "deleteAt!(-2) preserves identity."],
        [133, "conditional", "[A,B].concat([C].slice(0,K)).setAt!(2,Z)", "A now on receiver. Direct result waits.", "Mirror at -3. Compare deletion."],
        [134, "clip", "Same input with fillCount!(X,1,2)", "X at 1 now.", "copyWithinCount!(5,0,2) preserves identity."],
        [135, "negative", "[A,B].concat([C,D].slice(0,K)).fillCount!(X,-3,2)", "X at 1 for every length.", "fill!(X,-3,-1) misses it at length 2."],
        [136, "overlap", "[A,B,C,D].copyWithinCount!(0,K,1)", "Only 0 can be damaged.", "Check self, zero, both overlaps and a hole over a flag."],
        [137, "loss", "[A,B,C].sliceCount(K,1)", "1 absent now. One marker on rejection.", "Compare count zero and a gap without cells."],
        [138, "extension", "[1].growTo!(E) then fill!(undefined,1)", "Still absent at 1. Repair stores E there.", "Successful growth then fill yields present undefined."],
        [139, "empty", "Empty G at 0, sliceCount(K,1)", "Length 0. K=0 keeps G, 1 excludes, failure keeps both.",
            "Count zero excludes G. lastOffsetOf(P) owes the obstruction without P."],
        [140, "limit", "0, M-1, M. Use zero, one and signed values outside the safe range.", "Clip before adding. Distinguish no-op, repair, actual overflow and capacity-only uncertainty.", "Opposite adjustment, exact reset."],
        [141, "fraction", "Use 2.5 as threshold, resize and range count.", "Real comparison, invalid amount, count 2.", "Try omission, undefined, signed zero, negative and infinite inputs."]
    ]) yield target("additional-" + name, methods + ":" + line, "D31", setup, result, control, 1,
        { unavailable: "New controlled method", policies, schedules })
}

function* future() {
    const cases = [
        ["old-end", assignment, 31, "D30", "On [A,B] assign 2, keep an alias, append T, repair.",
            "Length 3, T at 2 and a separate rejection. Repair drops the rejection. The old alias still has two cells.",
            "Incumbent growth is superseded. Compare deletion, invalid key and explicit growth."],
        ["full-key", assignment, 37, "D30", "On length M fail the bracket key, then setAt! and with on fresh owners.",
            "Bracket failure writes indexed Errors only. Signed methods can miss even here.",
            "M-1 permits a bracket miss. Never enumerate M positions."],
        ["key-release", assignment, 199, "D30", "Old B and new payload held independently while K selects a destination. Overwrite 0.",
            "K=1 drops B. A miss or failure drops the payload. Failure proves true before exact collection.",
            "Run both deliveries in either order with an earlier capture."],
        ["empty-rejection", assignment, 201, "D30", "a=[] then a[K]=9 with K held",
            "Length 0, loop count 1 and a diagnostic binding now. Wait for exact E or bounds cause.",
            "Compare a singleton and deletion. Earlier D7, empty D26 and D29 alternatives are superseded."],
        ["zero-field", assignment, 85, "D30", "Combine a held empty selection with a rejected write using the same E. Close, replace and repair.",
            "One report. Source errorPosition waits for 0 versus undefined. Repair retains only the selected structural contribution.",
            "A standalone rejection has no structural position. Indexed Errors survive."],
        ["view-type", views, 44, "D33", "Feed a String, Record, external Array and async generator to each trusted filter, directly and through a held argument.",
            "InvalidArrayOperation at the filter. Zero pulls, coercions or fallback iteration.",
            "The same generator remains an ordinary iterable outside the trusted filter. An override receives the original input."],
        ["view-failure", views, 44, "D32", "Feed the same E, an ordinary Error use and an int failure into prefix and reuse each result as a splice start.",
            "Propagate the failure and preserve the original use, including skippability. Zero pulls.",
            "A distinct method failure is ordinary. Compare all three views."],
        ["view-identity", views, 47, "D33", "p=a|prefix, q=a|prefix then compare [a].includes(p), [p].includes(q) and [p].includes(p|prefix) on fresh a.",
            "False, false, true as soon as the roots are known. Child identity and unresolved production remain shared until an explicit write.",
            "Selecting a different policy then switching back creates a new logical identity."],
        ["view-default", views, 30, "D33", "Compare a new Array, explicit ordered and a saved prefix visited without another filter.",
            "The first two schedules agree. The saved policy survives an ordinary handoff, Promise and nested lookup.",
            "Explicit complete replaces prefix without admission. Re-selecting the same policy preserves identity."],
        ["view-capture", views, 40, "D33", "p=H,K,T | prefix. Save twice, including through a record. Close one and append later.",
            "Both keep the bound version. length counts cells, loopLength counts the prefix. Reselecting ordered exposes T. Export consumes the full value.",
            "A previously reserved producer can still contribute. A fresh edit cannot."],
        ["child-policy", plan, 1040, "D33", "Store a prefix child by direct assignment, push, literal and temporary. Expand the same operand by concat or flat.",
            "Child keeps prefix as a value. A constructed result inherits its receiver. Structural evidence transfers on expansion.",
            "The ordinary projected Error is payload. A registered override has no view authority."],
        ["roles", views, 68, "D33", "Use E as indexed loss, failed write, payload and unplaced contribution. Cover the marker with F.",
            "A marker keeps structural E. Ordinary access sees F. Prefix owes E and visible omitted members. Complete refuses on structural E only.",
            "Repair of a slot exposes the marker. Whole repair does not visit slots. A certain overwrite removes the role."],
        ["count-only", views, 82, "D28", "Ask for Complete count with one certain obstruction and one held cause. Start a real loop with a declared append target.",
            "Early failure Boolean, exact Error pending. Count alone leaves the target alone. The loop publishes one marker and enters neither arm.",
            "A healthy empty traversal alone takes else. Admitted counts ignore early exit and never request payloads."],
        ["report-demand", recovery, "collecting-member-errors", "D33", "Break at H after two credits, retaining the prefix terminal across close. Then demand its full diagnostic.",
            "Binding alone never inspects omitted members. Demand keeps E, a branch-local inspection failure and independent F exactly once.",
            "Standalone getErrors can fail as a query. Count preparation and diagnostic reads separately."],
        ["ordinal", scatter, "ordinal-delivery", "D33", "Two reports behind an uncertain prefix. Widen [0,2) to [0,4). Close keeping source.errorPosition.",
            "Deliver both reports once and in order. Release K through the second. Its retained field gives 1 for J=0 and 2 for 1 or rejection.",
            "Resolve J=0 before pulling. No need for prior payload or fixed rank."],
        ["fixed", views, 118, "D33", "Insert X at I|int(0) on [A]. Assign or delete J. Give one then two credits.",
            "J=0 releases rank zero. J=2 releases X and A with two credits while both indexes wait. Preserve fresh and parked readers.",
            "With I first the correspondence is fixed. A bounded grant counts logical positions, independently of recovery."],
        ["effect", views, 36, "D33", "Use the guaranteed T behind [A].slice(0,K). Start independent work on T to release K.",
            "Ordered starts T with two credits. A conflicting write, copy or exit uses logical order. A break at A suppresses the later effect.",
            "One credit waits. Compare a fixed slot over [K,T] and reverse body finishes."],
        ["marker-proof", recovery, 29, "D11", "Compare H and a missing E part and T with the same E retained as a payload.",
            "Both have three positions. Only the marker refuses Complete and stops prefix. Shallow repair preserves it.",
            "Overwrite or remove that one cell. Check the removed batch and earlier capture."],
        ["local-causes", scatter, 591, "D26", "For i=1,2 prepend X, omit an insertion at E_i and fail a deletion count F_i at the new end.",
            "The first group owes E2,F2. The second owes E1,F1,F2. slice(0,2) keeps only E2 and E1.",
            "slice() keeps all causes. Repeat at 1024 and 2048 with shared and distinct F and force reports separately."],
        ["patterned", scatter, 605, "D26", "Use four X slots, expand masks {0,1,3} twice, then on a fresh owner use {0,1,3} followed by {0,2,3}.",
            "The same E gives loop counts 7 and 8. Repair stores three and four groups. Compare capped partial repair, truncation and the second repair.",
            "Clean masks give 4. Preserve bit columns at d=26, paired mismatches and irregular overlaps at d=14,18,22,26,30 with seed 23."],
        ["gap-collapse", plan, 1458, "D26", "Empty U at 0. Project slice(0,K), retain old and new readers, also drain with splice!(0).",
            "Length 0 now. Selection and admission wait. The drain transfers U once to the batch, writes length only and leaves a clean second drain.",
            "flat(K) needs no depth. Reversing read order cannot change the two versions."],
        ["two-engines", plan, 1442, "§7.1", "Pass a producer to the other engine in both directions, then rewrap it in a fresh Promise.",
            "Direct handoff preserves exposed evidence. Rewrapping can hide it. Survivors keep their capture after reader close, mutation and issuer seal.",
            "Real mixed-engine dispatch first exists in the adapter."],
        ["retired-capacity", plan, 1461, "D12", "Admit an imported Record with a selected footer. Build counters, verify retirement, restore around M or M-1.",
            "Overflow updates the active or re-entered parent before readers resume. Fresh export sees the original cause. Fitting control keeps the footer.",
            "Settle during retirement and after re-entry. No resubscription or producer replay."],
        ["late-call", plan, 604, "D12", "Queue and start calls through the same producer, commit a sibling and repair before proof.",
            "A committed sibling stands, queued work sees failure, fresh repair restores the captured baseline. Do not replay started effects.",
            "Compare M-1, synchronous overflow and a narrow scope."],
        ["loop-pacing", views, 36, "D33", "Use a bounded two-way for, unbounded for, each and of 1 on a saved view and the same inline selection.",
            "Compare independent starts, retained first/last and reverse fields and rank-ordered writes, break, return and loop copies. Loop length never depends on early exit.",
            "A pending earlier conflicting write still gates the effect. Compare the sibling generator metadata in INTEGRATION.md."],
        ["shared-gc", plan, 1459, "§5.8", "Keep the removed result across replacement or overwrite of the sole insertion use.",
            "Collect the discarded argument while K remains held. Release one reader independently. Measure masked backing separately.",
            "An earlier capture still needs the object."]
    ]
    for (const [id, file, line, clause, setup, goal, control] of cases)
        yield target(id, file + (typeof line === "number" ? ":" : "#") + line, clause, setup, goal, control,
            ["shared-gc", "retired-capacity", "two-engines", "report-demand", "late-call"].includes(id) ? 3 : 1,
            { policies, unavailable: "Successor or adapter semantics" })
}

// These sets cannot be replayed as zero-width structural recovery on the incumbent.
function* gapRelations() {
    const x = "Use captured [X] with E at gap 0 and F at gap 1."
    const u = "Use captured u with zero indexed cells and E at gap 0."
    const ready = "Same version, healthy scalar cells, successful controls and fit."
    const cases = [
        [1314, "rearMiss", x, ['a.includes("Z",-1)', 'a.slice(-1).includes("Z")'],
            "On a miss only F is selected. An X hit succeeds.", "Negative one excludes the leading E."],
        [1314, "frontMiss", x, ['a.lastIndexOf("Z",0)', 'a.slice(0,1).lastIndexOf("Z")'],
            "On a miss only E is selected. An X hit gives 0.", "Omission selects E and F."],
        [1315, "safeReplace", "Use [A,X] with E only at gap 0.", ['a.with(1,V)', 'a.toSpliced(1,1,V)'],
            "Both give A,V and E at 0. Keep the unselected evidence.", "Index 0 can select E and breaks equivalence."],
        [1316, "denseGaps", x, ["a.toSpliced(0,0)", "a.toReversed().toReversed()"],
            "One present X, E before it, F after it.", "A single reversal swaps E and F."],
        [1317, "suffixGap", x + " Call this b. Let a be a clean same-policy Array with length held.",
            ["a.concat(b).slice(a.length)", "b.slice(0)"],
            "X with E at 0 and F at 1. Compare b passed inline and by name.", "An interruption in a invalidates this precondition.", "length"],
        ...[[0, 0, "none"], [0, 1, "E"], [0, 2, "E and F"], [1, 1, "F"],
            [-1, 1, "F"], [-2, 1, "E"], [-1, 2, "F"]].map(([i, d, causes]) =>
            [1318, "remove" + i + "_" + d, x, ["a.splice!(" + i + "," + d + ")", "a.sliceCount(" + i + "," + d + ")",
                ...i >= 0 ? ["a.slice(" + i + "," + (i + d) + ")"] : []],
            "Same slots and flags. Selected causes are " + causes + ".", "The mutated owner retains only the complement."]),
        ...[0, 1, -1].map(i => [1318, "zero" + i, u, ["u.splice!(" + i + ",1)", "u.sliceCount(" + i + ",1)",
            ...i >= 0 ? ["u.slice(" + i + "," + (i + 1) + ")"] : []],
            i > 0 ? "Healthy empty batch, E stays on u." : "Transfer E without an indexed cell.",
            "Count zero selects nothing."]),
        ...[x, u].map((input, i) => [1319, "retain" + i, input, ["[].concat(a)", "[a].flat(1)"],
            "A later push through a cannot change the captured slots or exact supports.",
            "flat(0) retains the child. No outer gap.", "settled"])
    ]
    for (const [line, key, setup, variants, answer, control, agreement = "always"] of cases) {
        const group = "gaps-" + key
        for (const [index, variant] of variants.entries())
            yield target("rel-" + group + "-" + index, plan + ":" + line, "§6.routes",
                setup + " Run " + variant + ".", answer, control, 1,
                { unavailable: "D26 support or counted method", policies,
                    equivalence: { group, variant, agreement, requires: ready + " " + setup,
                        observations: line === 1314 ? ["match or exact selected causes"] :
                            ["indexed slots", "length", "placement status", "gap support", "local causes"] } })
    }
    yield target("rel-with-exclusion", plan + ":1315", "§6.routes", x + " Drop F, then compare with(0,V) and toSpliced(0,1,V).",
        "Both supply V at 0. Only with retains E. Prefix and Complete distinguish them.",
        "With E only at the unselected trailing gap, both retain it.", 1, { unavailable: "D26 support", policies })
}

export function targets() {
    const moving = Array.from(movingCases(true), p => ({ ...validate(p), control: p.id.slice("guaranteed-".length),
        phase: 1, unavailable: "Guaranteed integer input at insertion", policies }))
    return [...additions(), ...typedTargets(), ...future(), ...gapRelations(), ...moving]
}
