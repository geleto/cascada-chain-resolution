import assert from "node:assert/strict"
import { binding } from "./evidence.mjs"
import { limits } from "./limits.mjs"
import { catalogue, validate } from "./catalogue.mjs"
import { compare, compositionSurvey, lostProofs } from "./coordinates.mjs"
import { agrees, compareRoutes, compareReception, contrastSummary, expand, progress } from "./record.mjs"
import { at } from "./trace.mjs"
import { targets } from "./targets.mjs"
import { checkHistories } from "./verify.mjs"
import { finalWaits } from "./waits.mjs"

// Ordinary tests check the portable interchange, independently of a checkout,
// a compiler, large historical programs and any particular engine's behavior.
describe("Array behavior catalogue", () => {
    let cases
    before(() => { cases = new Map(catalogue().map(p => [p.id, p])) })

    it("keeps unavailable methods and typed handoffs separate from runnable programs", () => {
        const future = targets()
        for (const p of future) assert(!cases.has(p.id) && p.unavailable, p.id)
        assert.equal(new Set(future.filter(p => p.method).map(p => p.method)).size, 12)
        const paths = future.filter(p => p.equivalence?.group === "typed-1-0")
        assert.equal(new Set(paths.map(p => p.equivalence.variant)).size, 4)
    })

    it("restores move receipts only to their own route without losing sparse values", () => {
        const data = [{ $: "hole" }, { $: "undefined" }]
        const trace = [["issue", { data, rank: { $: "pending" } }], ["K", { rank: 1 }]]
        const row = { cases: [{ on: ["Scatter/direct", "Scatter/move"], trace }],
            moves: [["issue", "move.a", { $: "undefined" }]] }
        const direct = at(expand(row, "Scatter/direct"), "K")
        const moved = at(expand(row, "Scatter/move"), "K")
        assert.deepEqual(direct, { data, rank: 1 })
        assert.deepEqual(moved, { ...direct, "move.a": { $: "undefined" } })
        assert.deepEqual(at(trace, "issue").rank, { $: "pending" })
    })

    it("exposes each valid early binding without imposing a physical order", () => {
        const p = cases.get("grant-front")
        assert.deepEqual(p.cursor.eligible, ["A", "B"])
        assert.deepEqual(p.cursor.minimum, { free: 1, small: 0, both: 2 })
        for (const choice of p.cursor.eligible) {
            const trace = [["issue", {}], ["drained", { "free.0.value": choice }], ["parked.issue", {}]]
            const labels = progress(p, trace).filter(r => r.phase === "parked.issue")
            const binding = labels.find(r => r.key === "free.0.value")
            assert.equal(binding.observed, choice)
            assert.equal(binding.expected, undefined)
            assert.equal(binding.rule, "must-progress")
            assert.equal(labels.find(r => r.key === "small.0").rule, "must-wait")
        }
    })

    it("distinguishes a rank grant from a fixed count after both kinds of point edit", () => {
        const typed = new Map(targets().map(p => [p.id, p]))
        for (const op of ["set", "delete"]) {
            const id = "moving-" + op + "-2-1-J"
            const bare = cases.get(id), miss = typed.get("guaranteed-" + id)
            const hit = typed.get("guaranteed-moving-" + op + "-0-1-J")
            const rule = (p, key) => p.checks.find(([phase, name]) => phase === "J" && name === key)
            assert.deepEqual(bare.controls.K.domain, ["valid", "invalid", "failure"])
            assert.deepEqual(bare.cursor.afterFirst.eligible, ["A"])
            assert.equal(rule(bare, "two.1"), undefined)
            assert.equal(miss.uses[0].fallback, 0)
            assert.deepEqual(miss.cursor.afterFirst.eligible, ["A", "X"])
            assert.equal(rule(miss, "one.0")[2], "must-wait")
            assert.equal(rule(miss, "two.1")[2], "must-progress")
            assert.equal(rule(miss, "two.1.index")[2], "must-wait")
            assert.deepEqual(rule(hit, "one.0.value")[3], op === "set" ? 1 : { $: "undefined" })
            for (const p of [bare, miss]) {
                const trace = ["issue", "drained", "J", "J.issue", "J.drained", "K.before", "K"].map(k => [k, {}])
                const checks = progress(p, trace)
                const at = (phase, key) => checks.find(c => c.phase === phase && c.key === key)?.rule
                assert.equal(at("J.issue", "one.0"), undefined)
                assert.equal(at("J.drained", "one.0"), "must-progress")
                assert.equal(at("K.before", "fresh.0.index"), "must-wait")
                assert.equal(at("K", "fresh.0.index"), "must-progress")
            }
        }
    })

    it("checks occurrence membership, grants and ranks without picking a physical order", () => {
        const pending = { $: "pending" }
        function check(items, p = cases.get("grant-front"), mode = "Scatter", reader = "both") {
            const state = {}
            for (const [i, [value, rank = pending]] of items.entries()) {
                const key = reader + "." + i
                state[key] = "bound"
                state[key + ".index"] = rank
                state[key + ".value"] = value
            }
            const rows = progress(p, [["issue", {}], ["drained", state]], mode)
            return rows.find(q => q.key === reader + ".deliveries" && q.phase === "drained")?.comparison
        }
        for (const pair of [["A", "B"], ["B", "A"]]) assert.equal(check(pair.map(v => [v])), "match")
        for (const bad of [[["A"], ["A"]], [["X"], ["A"]], [["A", 2], ["B"]], [["B"], ["A"], ["X"]]])
            assert.equal(check(bad), "different")
        assert.equal(check([["A"]], cases.get("grant-front"), "Scatter", "small"), "different")
        assert.equal(check([["A"]], cases.get("grant-front"), "Stream"), undefined)
        for (const id of ["fixed-1", "program-six-held"])
            assert.equal(check([], cases.get(id), "Scatter", "r"), "unissued")
        const fixed = cases.get("fixed-1")
        assert.equal(check([["X", 3], [8], [7]], fixed, "Scatter", "r"), "match")
        assert.equal(check([["X", 4], [8], [7]], fixed, "Scatter", "r"), "different")
        const prefix = [[1, 0], [2, 1], [3, 2]]
        assert.equal(check(prefix, cases.get("program-six-held"), "Stream", "r"), "match")
        assert.equal(check(prefix, cases.get("program-six-held"), "Complete", "r"), "different")
        assert.equal(check(prefix, cases.get("program-six-held"), "Scatter", "r"), "different")
        const lost = cases.get("program-six-lost-failed")
        assert.deepEqual(lost.cursor.logicalByReader.full, [])
        assert.deepEqual(lost.cursor.logicalByReader.prefix[3].terminal, [{ error: "E" }, { error: "F" }])
        assert.equal(check([[1, 0]], lost, "Scatter", "full"), "different")
    })

    it("separates a pending admission from refusal, healthy exhaustion and lost markers", () => {
        function first(p, name, value) {
            const trace = [["issue", {}], ["drained", { [name + ".0"]: value }]]
            return progress(cases.get(p), trace).find(q => q.key === name + ".deliveries" && q.phase === "drained").comparison
        }
        const refused = { rejected: { error: "E" } }
        for (const id of ["save-empty", "save-pair", "save-never", "save-failure"]) {
            assert.equal(first(id, "three", { $: "pending" }), "match")
            assert.equal(first(id, "three", "done"), "early")
        }
        for (const outcome of [refused, "done"]) assert.equal(first("save-never", "three", outcome), "early")
        assert.equal(first("program-six-lost-healthy", "full", refused), "match")
        assert.equal(first("program-six-lost-healthy", "full", "done"), "different")
        assert.equal(first("flat-empty-held", "r", "done"), "match")
        assert.deepEqual(cases.get("role-missing").cursor.logical[1], { marker: { error: "E" } })
    })

    it("checks delivered copies through a wider grant, close, healthy end and Complete refusal", () => {
        function verdict(id, name, items, terminal, logical = items.toSorted((a, b) => a[0] - b[0]).map(i => i[1])) {
            const state = { [name + ".logical"]: logical }
            for (const [i, [rank, value]] of items.entries()) {
                const key = name + "." + i
                state[key] = "bound"
                state[key + ".index"] = rank
                state[key + ".value"] = value
            }
            if (terminal) state[name + "." + items.length] = terminal
            return progress(cases.get(id), [["order", state]]).find(q =>
                q.key === name + ".deliveries" && q.phase === "order").comparison
        }
        const id = "moving-set-2-0-J"
        const a = [1, "A"], x = [0, "X"], rejection = [2, { kind: "PropertyValidation", source: "edit" }]
        assert.equal(verdict(id, "fresh", [a]), "match")
        assert.equal(verdict(id, "fresh", [[0, "A"]]), "different")
        assert.equal(verdict("moving-set-2-1-J", "fresh", [[0, "A"]]), "match")
        assert.equal(verdict(id, "fresh", [a, x]), "different")
        assert.equal(verdict(id, "two", [a, x, rejection], "done"), "match")
        assert.equal(verdict(id, "two", [a, x], "done"), "different")
        assert.equal(verdict(id, "two", [a, x, rejection], { $: "pending" }), "pending")
        assert.equal(verdict(id, "one", [a, x], null, ["A", "X"]), "different")
        assert.equal(verdict("optional-zero", "c", [], "done"), "match")
        const refused = { rejected: { error: "E" } }
        for (const [id, name] of [["optional-fail", "c"], ["save-failure", "three"],
            ["admission-2-reject", "r"], ["release-reject-2-concat", "r"]]) {
            assert.equal(verdict(id, name, [], refused), "match")
            assert.equal(verdict(id, name, [], "done"), "different")
        }
    })

    it("lists only final unresolved deadlines and counts one contrast across repeated phases and routes", () => {
        const base = cases.get("fill-rear-never")
        const p = { ...base, modes: ["Scatter"], routes: ["move", "direct"], checks: [["issue", "rear", "must-progress", 0]] }
        const trace = [["issue", { rear: { $: "pending" } }], ["drained", {}]]
        const on = p.routes.map(route => "Scatter/" + route)
        const row = { id: p.id, cases: [{ on, trace }], moves: [] }
        const result = () => finalWaits([p], [row], [], [])
        assert.deepEqual(result().cases[0].keys, ["rear"])
        assert.equal(result().runs, 2)
        assert.equal(result().programModes, 1)
        const questions = on.flatMap(route => progress(p, trace).map(q => ({ ...q, id: p.id, mode: "Scatter", route })))
        assert.equal(contrastSummary(questions).totals.pending, 4)
        assert.equal(contrastSummary(questions).byQuestion.pending, 1)
        trace[1][1].rear = 0
        assert.equal(result().runs, 0)
    })

    it("retains waits across unrelated facts and checks fresh answers and effects when due", () => {
        function verdict(p, phases, key, value) {
            const trace = phases.map(phase => [phase, { [key]: value }])
            return progress(p, trace).find(q => q.phase === phases.at(-1) && q.key === key)?.comparison
        }
        const pending = { $: "pending" }
        for (const op of ["set", "delete"]) {
            const hit = cases.get("moving-" + op + "-0-1-J")
            assert.deepEqual(hit.cursor.afterFirst.minimum, { one: 0, two: 1 })
            assert.deepEqual(hit.cursor.afterFirst.ranks, [[0, 1]])
            assert.deepEqual(hit.cursor.afterGrant.minimum, { one: 1, fresh: 1 })
            assert.equal(verdict(hit, ["drained", "J"], "two.0.value", op === "set" ? 1 : { $: "undefined" }), "match")
            const miss = cases.get("moving-" + op + "-2-1-J")
            assert.equal(verdict(miss, ["issue", "J", "J.issue", "J.drained", "K.before"], "a.n", 2), "early")
            assert.equal(verdict(miss, ["issue", "J", "K"], "a.n", 2), "match")
            assert.equal(verdict(miss, ["order"], "fresh.logical", ["A"]), "match")
            assert.equal(verdict(miss, ["order"], "fresh.logical", ["A", "X"]), "different")
        }
        const first = cases.get("coord-signed-allBad-4-J")
        assert.equal(verdict(first, ["issue", "J", "J.issue"], "fresh.bad", pending), "pending")
        assert.equal(verdict(first, ["issue", "J", "J.issue", "J.drained"], "fresh.any", pending), "pending")
        const p = cases.get("payload-hit-oldFirst")
        assert.equal(verdict(p, ["issue", "K", "P"], "exact", true), "early")
        const capacity = Array.from(limits("capacity"), validate)
        for (const prefix of ["started", "service"]) {
            const full = first => capacity.find(p => p.id === prefix + "-full-" + first)
            assert.equal(verdict(full("K"), ["issue", "K"], "two", 2), "early")
            assert.equal(verdict(full("P"), ["issue", "P"], "host.count", 1), "different")
            assert.equal(verdict(full("P"), ["issue", "P"], "two", 2), "match")
            assert.equal(verdict(full("K"), ["issue", "K", "P"], "host.count", 1), "match")
        }
    })

    it("does not use a hidden settlement to choose an earlier obligation", () => {
        const a = cases.get("insert-Scatter-front"), b = structuredClone(cases.get("insert-Scatter-reject"))
        assert(checkHistories([a, b]) > 0)
        const wait = b.checks.find(c => c[0] === "issue" && c[1] === "a.n")
        wait[2] = "must-progress"
        assert.throws(() => checkHistories([a, b]), /disagree before delivery/)
        const saved = structuredClone(cases.get("save-failure"))
        saved.cursor.minimum.two = 0
        assert.throws(() => checkHistories([saved, cases.get("save-pair")]), /disagree before delivery/)
        const miss = cases.get("payload-miss-oldFirst").checks.find(c => c[1] === "exact" && c[3])
        assert(agrees(miss[3], { causes: [{ error: "F" }, { kind: "PropertyValidation", source: "edit" }] }))
        assert(!agrees(miss[3], { causes: [{ error: "F" }, { kind: "PropertyValidation", source: "other" }] }))
    })

    it("keeps a guaranteed footer distinct from admission under a bounded grant", () => {
        const once = cases.get("fixed-1").cursor, twice = cases.get("fixed-2").cursor
        assert.deepEqual(once.eligible, twice.eligible)
        assert.deepEqual(once.ranks.at(-1), [3])
        assert.deepEqual(twice.ranks.at(-1), [3, 4])
        assert.equal(once.minimum.r, 3)
        assert.equal(twice.minimum.r, 2)
        assert.deepEqual(once.logical, twice.logical)
    })

    it("keeps marker and report occurrences distinct across shallow repair", () => {
        const lost = cases.get("loss-all").cursor
        assert.deepEqual(lost.logical, [{ report: { error: "E" } }, { marker: { error: "E" } }])
        assert.deepEqual(lost.afterRepair.logical, [{ error: "E" }, { marker: { error: "E" } }])
        assert.equal(lost.afterRepair.complete, "refuse E")
        assert.equal(cases.get("loss-insert").cursor.afterRepair.complete, "admit")
        assert.equal(cases.get("role-payload").cursor.complete, "admit")
        assert.equal(cases.get("role-missing").cursor.complete, "refuse E")
    })

    it("counts a missing early answer, except before a required length is ready", () => {
        const pair = agreement => ["direct", "via"].map(id => ({
            id, modes: ["Scatter"], routes: ["move"],
            equivalence: { group: "peers", agreement, readyAt: "K", observations: ["out"] }
        }))
        const pending = { $: "pending" }
        const rows = ["direct", "via"].map((id, i) => ({ id, moves: {}, cases: [{ on: ["Scatter/move"],
            trace: [["issue", { length: pending, out: i ? pending : 7 }], ["K", { length: 1, out: 7 }]] }] }))
        assert.deepEqual(compareRoutes(pair("always"), rows).differences.map(d => d.phase), ["issue"])
        assert.deepEqual(compareRoutes(pair("length"), rows), { variants: 1, checkpoints: 1, differences: [] })
        rows[1].cases[0].trace[1][1].length = pending
        assert.deepEqual(compareRoutes(pair("length"), rows).differences[0].lengths, [1, pending])
        rows[0].cases[0].trace[1][1].length = pending
        assert.deepEqual(compareRoutes(pair("length"), rows).differences[0].lengths, [pending, pending])
        const peers = pair("always")
        for (const p of peers) p.equivalence.partial = { until: "K", observations: ["out"] }
        assert.equal(compareRoutes(peers, rows).differences[0].phase, "issue")
        const p = { id: "route", modes: ["Scatter"], routes: ["direct", "select"] }
        const cases = rows.map((r, i) => ({ ...r.cases[0], on: ["Scatter/" + p.routes[i]] }))
        const result = compareReception([p], [{ id: p.id, cases }])
        assert.deepEqual(result.differences.map(d => d.key), ["out"])
    })

    it("binds observations to execution independently of the proposed contract", () => {
        const original = cases.get("edge-held")
        for (const edit of [
            p => { p.commands[0][4][0] = 1234 }, p => { p.initial.a.push(1) },
            p => { p.controls.K.delivery = "reject" }, p => { p.controls.K.value = [1] },
            p => { p.schedule = [] }, p => { p.parked = [["h", "has", "a"]] },
            p => { p.before = { K: [["h", "has", "a"]] } }, p => { p.after = { K: [["h", "has", "a"]] } },
            p => { p.routes.pop() }, p => { p.modes.pop() }, p => { p.inspect = "a" },
            p => { p.imported = true }, p => { p.actions = true }, p => { p.feedback.K[1] = false },
            p => { p.dynamic = { edit: 1 } }, p => { p.discard = ["direct"] }
        ]) {
            const changed = structuredClone(original)
            edit(changed)
            assert.notDeepEqual(binding(changed), binding(original))
            assert.notDeepEqual(binding([changed]), binding([original]))
        }
        const revised = structuredClone(original)
        revised.checks[0][3] = false
        revised.target += " revised"
        revised.controls.K.domain = ["valid"]
        revised.source = "another clause"
        assert.deepEqual(binding(revised), binding(original))
        assert.deepEqual(binding([revised]), binding([original]))
        const cursor = cases.get("grant-front")
        assert.deepEqual(binding({ ...cursor, cursor: {} }), binding(cursor))
        const p = structuredClone(cases.get("shared-input-sync"))
        assert.equal(validate(p).checks.find(c => c[0] === "callback.K.1")[1], "sync.K")
        p.checks.push(["K.issue", "pair", "must-progress"])
        assert.throws(() => validate(p), /missing K.issue/)
    })

    it("keeps typed conversions, extraction and rejected or absent delivery separate", () => {
        const future = targets().filter(p => p.scenarios)
        const scenario = (setup, delivery) => future.find(p => p.setup === setup).scenarios.find(s => s.delivery === delivery)
        const value = (setup, delivery) => scenario(setup, delivery).checks.find(row => row[1] === "value" && row[2] === "must-progress")?.[3]
        assert.deepEqual(value('"Infinity" | number', "ready"), { $: "Infinity" })
        assert.equal(value("null | int", "synchronous").kind, "InvalidExpressionValue")
        assert.equal(value("2.75 | int", "held").kind, "ScalarConversionFailed")
        assert.deepEqual(value("23 | int", "reject"), { error: "E" })
        assert.equal(value("23 | int(1)", "reject"), 1)
        assert.equal(value("23 | int", "never"), undefined)
        assert.deepEqual(scenario("23 | int", "reverse").schedule, ["P", "K"])
        for (const p of future) for (const s of p.scenarios)
            for (const [phase] of s.checks) assert(phase === "issue" || s.schedule.includes(phase), p.id)
    })

    it("distinguishes publication before and after overflow and a reduced model limit", () => {
        const lookup = (group, id) => Array.from(limits(group)).find(p => p.id === id)
        const answer = (p, phase, key) => p.checks.find(c => c[0] === phase && c[1] === key)?.[3]
        const capacity = { kind: "ArrayCapacityExceeded" }
        const held = lookup("splice", "splice!-held-add-full")
        assert.deepEqual(answer(held, "K", "survivor"), capacity)
        assert.equal(answer(held, "K.issue", "restored"), "A")
        assert.deepEqual(answer(lookup("footer", "exports-full-P"), "P", "cutExport"), [5])
        assert.deepEqual(answer(lookup("footer", "exports-full-K"), "K", "cutExport"), capacity)
        const cycle = lookup("native-cycle", "native-cycle-limited-1")
        assert.equal(answer(cycle, "P", "n"), 5)
        assert.deepEqual(answer(cycle.model, "P", "n"), capacity)
    })

    it("distinguishes value, timing, contribution membership and an unavailable step", () => {
        const e = { error: "E" }, f = { error: "F" }
        assert(agrees([e, f], { causes: [{ ...f, kind: "original" }, e] }))
        assert(!agrees([e, e], { causes: [e, f] }))
        assert(!agrees([e, f], [f, e]))
        assert(!agrees([{ $: "undefined" }], [{ $: "hole" }]))
        assert(!agrees({ kind: "PropertyValidation", source: "write" }, { kind: "PropertyValidation", source: "read" }))
        const p = { clause: "D26", schedule: [], checks: [
            ["issue", "answer", "must-progress", 7], ["issue", "out", "must-progress"],
            ["issue", "hold", "must-wait"], ["issue", "r.0.index", "must-progress", 0]
        ] }
        const check = answer => contrastSummary(progress(p, [["issue", { answer, out: false, hold: 0 }]]))
        assert.deepEqual(check(7).totals, { match: 1, "timing only": 1, early: 1, unissued: 1 })
        assert.equal(check({ $: "pending" }).totals.pending, 1)
        assert.notEqual(check(99).differences, check(101).differences)
    })

    it("screens both original and later cuts without using their case names", () => {
        const data = { controls: { K: { delivery: "held" } }, commands: [["b", "slice", "a", 0, { control: "K" }]] }
        const second = [["c", "slice", "b", -1]]
        const scan = compositionSurvey([
            data, { ...data, id: "park", parked: second }, { ...data, id: "deliver", after: { K: second } },
            { ...data, id: "prior", before: { K: second } }, { ...data, controls: {} }, { setup: "future" }
        ])
        assert.deepEqual(scan, { descriptions: 1, noHeldInput: 1, fewerThanTwo: 1, modeled: 0,
            inspect: ["park", "deliver", "prior"] })
    })

    it("finds a lost coordinate answer from the suppliers even after renaming", () => {
        const p = structuredClone(cases.get("coord-many-unreachable-3-K"))
        p.id = "unrelated name"
        assert.deepEqual(lostProofs(p), { bad: false, any: false })
        p.initial.b[2] = 2
        assert.deepEqual(lostProofs(p), {})
        p.initial.b[0] = { control: "J" }
        assert.deepEqual(lostProofs(p), {})
    })

    it("exhibits both a tight fold and a second clamp that admits an impossible candidate", () => {
        const tight = compare(1, 4, [["slice", -3], ["slice", 0, 2], ["slice", -1]])
        assert.deepEqual(tight.front.byLength, [0, 1, 1, 2])
        assert.deepEqual(tight.front.extra, [])
        const loss = compare(1, 4, [["slice", -3, 3], ["slice", -2]])
        assert.deepEqual(loss.front.byLength, [0, 0, 1, 1])
        assert.deepEqual(loss.front.extra, [2])
    })
})
