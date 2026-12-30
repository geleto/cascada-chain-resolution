// Cheap contract checks belong in the ordinary run. Full Cartesian programs,
// the pinned checkout and fault injection run through npm run test:array-worlds.
import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { posix } from "node:path"
import { parse } from "acorn"
import { visit } from "./fixtures/array-dependencies.mjs"
import { publicChecks } from "./reference/array-worlds/checks/public.mjs"
import { catalogue } from "./array-cases/catalogue.mjs"
import { agrees, readerVerdict } from "./array-cases/record.mjs"
import { groups, limits } from "./array-cases/limits.mjs"
import { inspect as migrationSites } from "./array-worlds/migrate/scan.mjs"
import { instructions } from "./reference/array-worlds/program/inputs.mjs"
import { isolated } from "./reference/array-worlds/program/isolated.mjs"
import { declarations, derive, inputOf } from "./array-worlds/ordinary.mjs"
import { membership } from "./array-worlds/delivery.mjs"
import { Peers } from "./array-worlds/relations.mjs"
import { compareModel, contrast } from "./array-worlds/comparisons.mjs"
import { REQUIRED, UNSAFE, OPTIONAL } from "./reference/array-worlds/index.mjs"
import { oracle } from "./reference/array-worlds/program/index.mjs"
import { programChecks } from "./reference/array-worlds/checks/programs.mjs"
import { creditChecks } from "./reference/array-worlds/checks/credit.mjs"
import { gapChecks } from "./reference/array-worlds/checks/gaps.mjs"
import { probes } from "./reference/array-worlds/checks/power.mjs"
import { handoffChecks } from "./reference/array-worlds/checks/handoff.mjs"

describe("Array executable contract (L0)", () => {
    it("keeps all oracle modules independent of production and recorded answers", () => {
        const root = new URL("./reference/array-worlds/", import.meta.url)
        const modules = new Set(readdirSync(root, { recursive: true })
            .map(p => p.replaceAll("\\", "/")).filter(p => p.endsWith(".mjs")))
        const allowed = new Set(["node:assert/strict", "node:util", "node:perf_hooks", "node:os"])
        assert(modules.has("index.mjs"))
        for (const file of modules) {
            const code = readFileSync(new URL(file, root), "utf8")
            visit(parse(code, { ecmaVersion: "latest", sourceType: "module" }), node => {
                if (!["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"]
                    .includes(node.type) || !node.source) return
                const spec = node.source.value
                if (allowed.has(spec)) return
                if (file === "checks/grammar.mjs" &&
                    ["node:fs", "../coverage.json", "../words.json"].includes(spec)) return
                assert(spec?.startsWith(".") && modules.has(posix.join(posix.dirname(file), spec)),
                    file + " imports outside L0 from " + spec)
            })
        }
    }).timeout(10_000)
    it("preserves indexed and structural projections separately", gapChecks)
    it("offers every established binding within logical credit across refinements", creditChecks)
    it("checks held and synchronous public decisions", publicChecks)
    it("retains issued versions, pulls and path effects across delivery", programChecks)
    it("requires a proof across all eligible orders, including the final copy", () => {
        const K = { control: "K" }
        const p = {
            initial: { a: [K, "Z"], b: [] }, controls: { K: { delivery: "never" } }, schedule: [],
            commands: [
                ["r", "open", "a"], ["p", "pull", "r", 2],
                ["c", "concat", "b", K], ["s", "slice", "c", 300], ["t", "open", "s"], ["q", "pull", "t"]
            ],
            checks: [
                ["drained", "r.0", "must-progress", "bound"],
                ["drained", "r.0.value", "must-progress", "Z"],
                ["order", "t.logical", "must-progress", []]
            ]
        }
        const result = declarations(p, derive(p, "Scatter", "direct"))
        // One legal order gives Z first. The sampled tail is always
        // empty. Neither fact proves a general deadline.
        assert.deepEqual(result.errors, [])
        assert.equal(result.deadlines, 3)
        assert.deepEqual(result.ungraded, [{ when: "drained", q: "r.0.value" }, { when: "order", q: "t.logical" }])
    })
    it("keeps decisions independent of a borrowed command's name", () => {
        const prefixes = new Set()
        for (const p of catalogue()) {
            if (!p.id.startsWith("child-") || !p.commands.some(([id]) => id === "child")) continue
            const original = inputOf(p)
            original.schedule = []
            for (const c of Object.values(original.controls)) {
                if (c.delivery === "held") {
                    c.delivery = "never"
                    delete c.value
                }
            }
            const prefix = JSON.stringify(original)
            if (prefixes.has(prefix)) continue
            prefixes.add(prefix)
            const renamed = JSON.parse(JSON.stringify(original).replaceAll('"child"', '"resultX"'))
            const timing = input => oracle(input).timeline[0].values.same.timing
            assert.equal(timing(renamed), timing(original), p.id)
        }
        assert(prefixes.size > 0)
    }).timeout(10_000)
    it("binds sparse observations and publication to the issued instructions", () => {
        for (const group of groups) for (const p of limits(group)) {
            const input = inputOf(p)
            const renamed = structuredClone(input)
            const ids = instructions(input).map(([id]) => id)
            const names = new Map(ids.map((id, i) => [id, "result_" + i]))
            for (const cmd of instructions(renamed)) {
                cmd[0] = names.get(cmd[0])
                cmd[2] = names.get(cmd[2]) ?? cmd[2]
            }
            const rename = v => {
                if (!v || typeof v !== "object") return
                if (names.has(v.from)) v.from = names.get(v.from)
                for (const child of Object.values(v)) rename(child)
            }
            rename(renamed)
            const run = script => isolated(script, "ordered", "direct").timeline
            const expected = run(input)
            const actual = JSON.stringify(run(renamed)).replace(/result_(\d+)/g, (_, i) => ids[i])
            assert.deepEqual(JSON.parse(actual), JSON.parse(JSON.stringify(expected)), p.id)
        }
    }).timeout(10_000)
    it("distinguishes test declarations and runtime calls from helpers and RegExp checks", () => {
        const lines = [
            'it.only("first", () => {',
            '    /x/.test(run(0)); helper.run(receiver, path)',
            '    run(receiver, path, "push", [], ctx)',
            '})',
            'test.skip("second", () => { if (/ok/.test(s)) run(a, [], name) })',
            'it("third", () => run())'
        ]
        const sites = Array.from(migrationSites("fixture", lines))
        assert.deepEqual(sites.map(s => [s.kind, s.line, s.title]), [
            ["test", 1, 1], ["run", 3, 1], ["test", 5, 5], ["run", 5, 5], ["test", 6, 6]
        ])
    })
    it("matches overlapping descriptions to distinct occurrences in either order", () => {
        const any = {kind: "OperationInputFailed"}
        const x = {...any, source: "x"}, y = {...any, source: "y"}
        const pending = {$: "pending"}
        const plan = { name: "r", minimum: 2, pulls: 2, policy: "ordered", first: 0, end: 3,
            candidates: [x, y].map((value, occurrence) => ({ value, occurrence, ranks: [0, 1, 2] })) }
        const state = { "r.0": "bound", "r.1": "bound", "r.0.index": pending, "r.1.index": pending,
            "r.0.value": x, "r.1.value": y }
        for (const order of [[any, x], [x, any]]) {
            assert(agrees(order, {causes: [x, y]}))
            assert(!agrees(order, {causes: [y, {...y, source: "z"}]}))
            plan.candidates.forEach((c, i) => { c.value = order[i] })
            assert.equal(readerVerdict(plan, state), "match")
            assert.equal(readerVerdict(plan, {...state, "r.0.value": y}), "different")
            assert.equal(readerVerdict(plan, {...state, "r.0.index0": 1}), "different")
        }
    })
    it("validates retained copies and both sources of a reader's rank", () => {
        const plan = { name: "r", minimum: 1, pulls: 1, policy: "ordered", first: 0, end: 1,
            candidates: [{ value: "A", ranks: [0] }] }
        const state = { "r.0": "bound", "r.0.index": 0, "r.0.value": "A" }
        assert.equal(readerVerdict(plan, state), "match")
        assert.equal(readerVerdict(plan, {...state, "r.0.index0": {$: "pending"}}), "different")
        const p = { commands: [["r", "open", "a"], ["b", "pull", "r"], ["return", "close", "r"]],
            schedule: [], cursor: { policy: "ordered", minimum: {r: 0}, eligible: [], logical: [] } }
        const ready = value => ({timing: REQUIRED, value})
        const drained = Object.fromEntries(Object.entries(state).map(([k, v]) => [k, ready(v)]))
        const final = { "r.byRank": ready([]), "r.logical": ready([]) }
        const model = { policy: "ordered", readers: {r: [[["drained", drained], ["order", final]]]} }
        const result = () => membership(p, model).find(t => t.at === "order")
        assert.equal(result().failures, 0)
        for (const key of ["r.byRank", "r.logical"]) {
            final[key] = {timing: UNSAFE, value: []}
            assert.equal(result().reason, "unobserved")
            final[key] = ready([])
        }
        final["r.logical"] = ready(["A"])
        assert.equal(result().failures, 1)
    })
    it("rejects premature ranks and wrong refusal causes", () => {
        const programs = catalogue()
        for (const [id, name, at, q, value] of [
            ["fixed-1", "r", "drained", "r.2.index", 3],
            ["moving-set-0-0-J", "two", "J", "two.0.index", 1],
            ["moving-set-0-0-J", "two", "order", "two.byRank", [[1, "two.0"], [0, "two.1"]]],
            ["save-failure", "three", "order", "three.0",
                {rejected: {error: "F", kind: "OperationInputFailed", source: "leaf:F"}}]
        ]) {
            const p = programs.find(p => p.id === id)
            const model = derive(p, "Scatter", "direct")
            const failures = () => membership(p, model).find(t => t.name === name && t.at === at).failures
            const path = model.readers[name][0]
            const phase = path.find(([when]) => when === at)
            const receipt = at === "order" && !phase[1][q] ? path.at(-2) : phase
            assert.equal(failures(), 0)
            receipt[1][q] = {timing: REQUIRED, value}
            assert(failures() > 0, q)
        }
    }).timeout(10_000)
    it("checks all reception routes in either order", () => {
        const p = catalogue().find(p => !p.equivalence && p.routes.length === 3)
        const mode = p.modes[0]
        const routes = p.routes.map(route => [route, derive(p, mode, route)])
        const compare = runs => {
            const peers = new Peers()
            for (const [route,model] of runs) peers.observe(p, mode, route, model)
            return peers.finish()
        }
        assert.deepEqual(compare(routes.toReversed()), compare(routes))
        assert.throws(() => compare(routes.slice(1)), /incomplete reception/)
        const [route,model] = routes.find(([r]) => r === "move")
        model.timeline[0].values.fault = {timing: REQUIRED, value: route}
        assert.throws(() => compare(routes.toReversed()), /changed on reception/)
    })
    it("suppresses the queued service call when the first mutation rejects", () => {
        let cases = 0
        for (const p of limits("capacity")) {
            if (!p.initial.service) continue
            const input = inputOf(p)
            input.controls.P = {delivery: "reject", value: {error: "F"}}
            const {timeline} = isolated(input, "ordered", "direct")
            for (const {values, effects} of timeline.slice(timeline.findIndex(row => row.when === "P"))) {
                assert.equal(values.one.value.error, "F")
                assert.deepEqual(values.two.value, values.one.value)
                assert.equal(values["host.count"].value, 1)
                assert(!values["host.2"])
                assert.equal(effects.two.action.value, "suppressed")
            }
            cases++
        }
        assert.equal(cases, 8)
    })
    it("requires a runtime proof for reader membership outside the sampled cuts", () => {
        const p = {
            initial: { a: [] }, controls: { K: { delivery: "never" } }, schedule: [],
            commands: [
                ["b", "concat", "a", {control: "K"}], ["s", "slice", "b", 300],
                ["d", "concat", "s", ["Z"]], ["r", "open", "d", {end: 1}], ["p", "pull", "r"]
            ],
            cursor: { policy: "all", before: "K", minimum: { r: 1 }, eligible: ["Z"], ranks: [[0]] }
        }
        const check = () => membership(p, oracle(p))[0]
        assert.equal(check().reason, "ungraded")
        p.controls.K.choices = [[], [1]]
        assert.equal(check().failures, 0)
        p.controls.K.choices.push(Array(301).fill(7))
        assert(check().failures > 0)
    })
    it("keeps the string bound as data in the retained copy", () => {
        const p = {
            initial: { a: ["bound"] }, controls: {}, schedule: [],
            commands: [["r", "open", "a"], ["p", "pull", "r"]],
            cursor: { policy: "all", before: "ready", minimum: { r: 1 },
                eligible: ["slot0"], ranks: [[0]], logical: ["bound"] }
        }
        const checks = membership(p, oracle(p))
        assert.deepEqual(checks.map(c => [c.at, c.failures]), [["drained", 0], ["order", 0]])
    })
    it("projects Symbol descriptions only at the incumbent comparison boundary", () => {
        const value = {nested: [{$: "symbol", name: "s", identity: "original.a.0"}]}
        assert.equal(contrast({timing: REQUIRED, value}, {nested: [{symbol: "s"}]}), "same")
        assert.equal(contrast({timing: REQUIRED, value}, {nested: [{symbol: "t"}]}), "changed")
    })
    it("preserves ordinary records with diagnostic field names", () => {
        const compare = (value, seen) => contrast({timing: REQUIRED, value}, seen)
        const item = {kind: "widget", source: "ui", count: 2}
        assert.equal(compare([item], [{...item, count: 1}]), "changed")
        assert.equal(compare({causes: ["L","R"]}, {causes: ["R","L"]}), "changed")
        assert.equal(compare({causes: "abc"}, {causes: "abc"}), "same")
        const records = [item, {...item, count: 1}]
        assert.equal(compare({causes: records}, {causes: records.toReversed()}), "changed")
        assert.equal(compare({...item, error: "E"}, {...item, error: "E", count: 1}), "changed")
        const leaf = error => ({error, kind: "OperationInputFailed", source: "leaf:" + error})
        const causes = [leaf("E"), leaf("F")]
        assert.equal(compare({causes}, {causes: causes.toReversed()}), "same")
        assert.equal(compare({causes}, {causes: [leaf("E"), leaf("G")]}), "changed")
    })
    it("compares the enumeration order of exported records", () => {
        const value = [{first: 1, last: 2}]
        const expected = {timing: REQUIRED, value}
        assert.equal(contrast(expected, [{last: 2, first: 1}]), "changed")
        assert.equal(contrast(expected, structuredClone(value)), "same")
        // The initial record already owns "independent" when the cut
        // is stored under "t". Preserve that order on both schedules.
        const exports = groups.flatMap(group => Array.from(limits(group)))
            .filter(p => p.id === "exports-room-K" || p.id === "exports-room-P")
        assert.equal(exports.length, 2)
        for (const p of exports) {
            const trace = isolated(inputOf(p), "ordered", "direct").timeline
            const answer = trace.at(-1).values.both
            assert.equal(answer.timing, REQUIRED)
            assert.deepEqual(Object.keys(answer.value), ["independent", "t"])
        }
    })
    it("checks source inspections and links surplus waits to the premature binding", () => {
        const input = {initial:{a:[1]}, inspect:"a"}
        const reader = [["issue", {"r.0":{timing:UNSAFE}}]]
        const model = {timeline:[{when:"issue",values:{}}], readers:{r:[reader]}}
        const held = {$:"pending"}
        const compare = changes => compareModel(model, [["issue",changes]], input)
        const receipt = {"probe.0":1,"r.0":"bound","r.0.length":held,"r.1":held}
        const {fields, counts} = compare(receipt)
        assert.equal(counts.early, 1)
        assert.equal(fields["pull after early binding"], 1)
        assert.equal(fields["field after early binding"], 1)
        assert.throws(() => compare({...receipt,"r.0":held}), /unexplained pending/)
        assert.throws(() => compare({...receipt,"probe.1":1}), /unexpected inspection/)
        assert.throws(() => compare({"r.0":held}), /missing initial inspection/)
    })
    it("keeps absent receipts distinct from waits and compares singleton identity", () => {
        for (const timing of [UNSAFE, OPTIONAL]) {
            assert.equal(contrast({timing}, {$:"unissued"}), "unobserved")
            assert.equal(contrast({timing}, {$:"pending"}), timing === UNSAFE ? "wait" : "allowed delay")
        }
        const leaf = {error:"E", kind:"OperationInputFailed", source:"leaf:E", identity:"x"}
        assert.equal(contrast({timing: REQUIRED, value: leaf}, {...leaf, identity:"y"}), "changed")
    })
    it("distinguishes selected values, host arguments and retained placements", handoffChecks)
    it("keeps every model fault witness and its opposing control green before injection", () => {
        for (const [name, [run, expected, control]] of Object.entries(probes)) {
            assert.deepEqual(run(true), expected, name)
            assert.deepEqual(run(false), control, name + " control")
        }
    })
})
