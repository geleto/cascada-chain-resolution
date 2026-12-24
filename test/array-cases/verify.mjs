// Verify the internal consistency and the recorded claims of the freeze.
// This file never compares a live implementation to a historical answer.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { coordinateReports, lostProofs } from "./coordinates.mjs"
import { obligations } from "./observations.mjs"
import { readerChecks } from "./cursor.mjs"
import { describeLimits, readEvidence, executionInputs } from "./evidence.mjs"
import { witnessRows } from "./sources.mjs"
import { checkSites } from "./inventory.mjs"
import { compareRoutes, compareReception, expand, validateTrace } from "./record.mjs"
import { at } from "./trace.mjs"
import { finalWaits } from "./waits.mjs"
import { groups } from "./limits.mjs"

const unique = xs => assert.equal(new Set(xs).size, xs.length)
const pending = value => assert.equal(value?.$, "pending")
const normalized = data => JSON.parse(JSON.stringify(data))

// Compare only the program prefix that a reader could have observed.
// A planned fulfillment, rejection or indefinitely held input looks the
// same until its delivery. Later commands must not decide today's answer.
export function checkHistories(programs) {
    const seen = new Map()
    let shared = 0
    for (const p of programs) {
        const { id, controls, schedule, parked, before, after, feedback, ...issued } = executionInputs(p)
        const inputs = Object.entries(controls).map(([key, c]) => [key,
            ["ready", "sync", "sync-reject"].includes(c.delivery) ? c : p.controls[key].domain])
        const history = [issued, inputs, p.keyForm, p.uses]
        const events = new Map([["issue"], ["drained"]])
        if (parked) events.set("parked.issue", parked).set("parked.drained")
        for (const k of schedule) {
            if (before?.[k]) events.set(k + ".before", before[k])
            events.set(k, [controls[k], feedback?.[k]])
            if (after?.[k]) events.set(k + ".issue", after[k]).set(k + ".drained")
        }
        const readers = new Map()
        if (p.cursor) for (const mode of p.modes) for (const plan of readerChecks(p, mode)) {
            assert(plan.minimum <= Math.min(plan.pulls, plan.candidates.length), id + "/" + plan.name)
            if (plan.at === "order") continue
            if (!readers.has(plan.at)) readers.set(plan.at, [])
            readers.get(plan.at).push([plan.at, mode + "/" + plan.name, "membership", plan])
        }
        for (const [phase, active] of obligations(p, events.keys())) {
            history.push([phase, events.get(phase)])
            const signature = JSON.stringify(history)
            let answers = seen.get(signature)
            if (!answers) seen.set(signature, answers = new Map())
            else shared++
            for (const [, key, rule, value] of active.concat(readers.get(phase) ?? [])) {
                if (rule === "may-wait") continue
                const prior = answers.get(key)
                if (prior) {
                    const where = prior.id + " and " + id + " disagree before delivery at " + phase + "/" + key
                    assert.equal(rule, prior.rule, where)
                    if (value !== undefined && prior.value !== undefined) assert.deepEqual(value, prior.value, where)
                }
                if (!prior || value !== undefined) answers.set(key, { id, rule, value })
            }
        }
    }
    return shared
}

export function checkCoverage(programs, rows, future) {
    assert.deepEqual(rows.map(row => row.id), programs.map(p => p.id))
    const catalogue = new Map(programs.map(p => [p.id, p]))
    for (const row of rows) {
        const p = catalogue.get(row.id)
        const variants = row.cases.flatMap(c => c.on)
        unique(variants)
        const required = p.modes.flatMap(mode => p.routes.map(route => mode + "/" + route))
        assert.deepEqual(variants.sort(), required.sort(), row.id)
        for (const name of required) {
            const trace = expand(row, name)
            validateTrace(p, trace)
            const checkpoints = trace.map(([k]) => k).filter(k => !k.startsWith("callback.") && k !== "order")
            assert.deepEqual(checkpoints, ["issue", "drained", ...p.parked ? ["parked.issue", "parked.drained"] : [],
                ...p.schedule.flatMap(k => [...p.before?.[k] ? [k + ".before"] : [], k,
                    ...p.after?.[k] ? [k + ".issue", k + ".drained"] : []])], row.id)
            assert.equal(trace.some(([, changes]) => Object.keys(changes).some(k => k.startsWith("move."))),
                name.endsWith("/move"), row.id + "/" + name)
        }
    }
    const all = [...programs, ...future]
    unique(all.map(p => p.id))
    for (const p of future) {
        assert(p.id && p.source && p.target && p.unavailable && p.clause && p.control && p.phase, p.id)
        assert.deepEqual(normalized(p), p, p.id)
    }
    const methods = future.filter(p => p.id.startsWith("new-")).map(p => p.method)
    unique(methods)
    assert.equal(methods.length, 12)
    const relations = Object.groupBy(all.filter(p => p.equivalence), p => p.equivalence.group)
    for (const peers of Object.values(relations)) {
        const [{ equivalence: first }] = peers
        assert(peers.length > 1, first.group)
        unique(peers.map(p => p.equivalence.variant))
        assert(first.requires && first.observations.length && ["always", "length", "settled"].includes(first.agreement))
        for (const { equivalence } of peers)
            for (const k of ["agreement", "requires", "observations", "readyAt", "partial"])
                assert.deepEqual(equivalence[k], first[k], first.group + "/" + k)
    }
    const comparison = compareRoutes(programs, rows)
    const frozen = readEvidence("relations.json")
    assert.deepEqual(comparison, frozen.methods, "Different or missing route comparison")
    assert.deepEqual(compareReception(programs, rows), frozen.reception, "Reception evidence changed")
    return comparison
}

function checkCoordinates(programs, records, isolated, future) {
    const report = coordinateReports([...programs, ...isolated, ...future])
    assert.equal(report.screen.modeled, programs.filter(p => p.coordinate).length)
    assert.deepEqual(readEvidence("coordinates.json"), normalized(report))
    const frozen = new Map(records.map(row => [row.id, row]))
    let delays = 0
    for (const p of programs.filter(p => p.coordinate)) {
        const loss = lostProofs(p), slower = Object.keys(loss).length > 0
        assert.deepEqual(lostProofs(p, true), loss)
        if (slower) {
            delays++
            assert.deepEqual(Object.keys(loss), ["bad", "any"])
        }
        for (const { trace } of frozen.get(p.id).cases) {
            const first = p.schedule[0]
            if (slower) for (const key of ["bad", "any"]) {
                pending(at(trace, "drained")[key])
                if (first === "J") for (const prefix of ["", "fresh."])
                    pending(at(trace, "J.drained")[prefix + key])
                const expected = loss[key]
                assert.equal(at(trace, "K")[key], expected, p.id)
                const fresh = at(trace, first === "J" ? "K" : "K.drained")
                assert.equal(fresh["fresh." + key], expected, p.id)
            }
            const final = at(trace, first === "J" ? "K" : "K.drained")
            for (const [phase, key, , value] of p.checks) {
                if (!["K", "K.issue"].includes(phase) || value === undefined) continue
                const actual = value.error ? { error: final[key].error } : final[key]
                assert.deepEqual(actual, value, p.id + " " + key)
            }
        }
    }
    assert.equal(delays, 90)
}

function checkLimits(programs) {
    const batches = readEvidence("limits.jsonl")
    assert.deepEqual(batches.map(row => row.group), groups)
    const stats = describeLimits(batches)
    const lookup = new Map(programs.map(p => [p.id, p]))
    const completed = batches.flatMap(batch => batch.runs)
    unique(completed.map(r => r.id))
    for (const { id, trace } of completed) validateTrace(lookup.get(id.split("/")[0]), trace)
    for (const row of stats) {
        if (row.status === 0) assert(!row.stopped && !row.unrun, row.group)
        else {
            assert(row.stopped?.startsWith(row.group + "-"), row.group)
            assert(row.knownFailure || row.status === "ETIMEDOUT", row.group)
        }
    }
    assert.equal(completed.length + stats.reduce((sum, s) => sum + s.unrun + Number(!!s.stopped), 0),
        programs.reduce((sum, p) => sum + p.routes.length * p.modes.length, 0))
    const trace = id => completed.find(r => r.id === id + "/Scatter/direct").trace
    assert.deepEqual(at(trace("feedback-empty"), "P.issue").whole, ["A", "A"])
    pending(at(trace("feedback-empty"), "K").count)
    const started = trace("started-full-K")
    assert.equal(at(started, "issue")["host.count"], 1)
    assert.equal(at(started, "P")["host.count"], 2)
}

// Dictionary ids preserve enumeration order in the selection-model script.
// A plain section already has one unique, ordered value per observation.
export function experiments() {
    const sections = []
    for (const row of readEvidence("experiments.jsonl")) {
        if (row.source) {
            sections.push({ ...row, values: [], rows: [] })
            continue
        }
        const { encoded, values, rows } = sections.at(-1)
        if (Array.isArray(row)) {
            values.push(row)
            if (!encoded) rows.push(row)
        } else {
            assert(encoded)
            assert.equal(row.start, rows.length)
            for (const entry of row.keys) {
                const [key, ...point] = Array.isArray(entry) ? entry : [entry]
                assert(Number.isInteger(key) && values[key])
                rows.push(point.length ? [...point, ...values[key]] : values[key])
            }
        }
    }
    for (const section of sections) assert.equal(section.count, section.rows.length)
    return sections
}

function checkMeasurements() {
    const [architecture, sparse, model] = experiments()
    assert.deepEqual([architecture.status, sparse.status, model.status], [1, 1, 0])
    for (const [i, name] of ["edge", "consumer", "with"].entries()) {
        const rows = architecture.rows.filter(row => row[0] === name)
        const totals = architecture.totals[i]
        assert.equal(rows.length, totals.cases)
        assert.equal(totals.early + totals.missed, totals.required)
        assert.equal(totals.finalDisagreements, 0)
    }
    assert.deepEqual(architecture.modes, ["Complete", "Stream", "Scatter"])
    const splice = architecture.rows.filter(row => row[0] === "splice")
    assert.equal(splice.length, 27)
    for (const row of splice) assert.deepEqual(row[7][0], [7, 8])
    for (const row of architecture.rows.filter(row => row[0] === "with")) {
        const { survives, scored, required } = row.at(-1)
        assert.equal(scored, row[2] || !row[4])
        assert.equal(survives, row[6] || row[3] === "one slot, two causes" && row[5] === 1)
        assert.equal(required, row[4] ? row[2] && survives : row[6])
    }
    const points = model.rows.filter(row => row[0] !== "erase")
    unique(points.map(row => JSON.stringify(row.slice(0, 3))))
    assert.equal(sparse.count, Object.values(sparse.totals[0]).reduce((a, b) => a + b))
    assert.equal(model.rows.filter(row => row[0] === "erase").length, model.totals.overwriteCounts.arrays)
    assert.equal(model.count, model.totals.pointCounts.demands + model.totals.overwriteCounts.arrays)
    const probes = readEvidence("physical.json")
    unique(probes.map(p => [p.mode, p.method, p.form].join("/")))
    assert.equal(probes.length, 51)
    for (const p of probes) {
        assert(p.valuesChecked)
        assert.equal(p.changed, ["splice", "copyWithin"].includes(p.method))
        for (const snapshot of [p.issued, p.settled]) {
            assert.match(snapshot.keys, /^[01]{128}$/)
            assert.equal(snapshot.total, snapshot.keys.split("1").length - 1)
            assert(snapshot.scans >= 0)
            if (["ready", "sync", "item"].includes(p.form)) {
                assert.equal(snapshot.total, p.method === "toSpliced" ? 64 : p.method === "with" ? 127 : 128)
                if (p.method === "toSpliced") assert.equal(snapshot.keys.slice(32, 96), "0".repeat(64))
                if (p.method === "with") assert.equal(snapshot.keys[40], "0")
            }
        }
    }
    const healthy = readEvidence("healthy.json")
    const median = list => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)]
    unique(healthy.rows.map(r => [r.name, r.mode, r.form].join("/")))
    assert.equal(healthy.rows.length, Object.keys(healthy.fixtures).length * 9)
    for (const row of healthy.rows) {
        assert.deepEqual(row.samples.map(s => s.n), healthy.sizes)
        const append = row.name === "append", overwrite = row.name === "overwrite"
        assert.deepEqual(row.prescribedWrites, append ? ["index", "length"] : overwrite ? ["index"] : [])
        for (const sample of row.samples) {
            const { n, publication } = sample
            assert.deepEqual(publication.before, [0, n])
            assert.deepEqual(publication.after, [overwrite ? 9 : 0, append ? n + 1 : n])
            assert.equal(publication.same, !append && !overwrite)
            assert.equal(publication.rear, append ? 9 : n - 1)
            assert.equal(sample.micros.length, healthy.repeats)
            assert.equal(sample.bytes.length, 3)
            assert.equal(median(sample.micros), sample.us)
            assert.equal(median(sample.bytes), sample.allocated)
            assert(sample.counters.inspections >= 0 && sample.counters.subscriptions >= 0)
        }
    }
}

function checkProbes(rows) {
    const trace = id => expand(rows.find(row => row.id === id), "Scatter/direct")
    const closed = trace("metadata-close")
    pending(at(closed, "J.drained")["s.0.index"])
    assert.equal(at(closed, "J.drained").stop, true)
    assert.equal(at(closed, "K")["s.0.index0"], 1)
    assert.equal(at(closed, "K")["s.0.length"], 2)
    pending(at(trace("rank-1"), "drained")["r.0"])
    assert.equal(at(trace("rank-2"), "drained")["r.0.value"], "A")
    assert.equal(at(trace("capture-slot-value"), "issue").saved, 7)
    assert.equal(at(trace("capture-slot-value"), "issue").stored.error, "F")
    const receipt = (id, mode, route, phase) => at(expand(rows.find(row => row.id === id), mode + "/" + route), phase)
    for (const mode of ["Complete", "Stream", "Scatter"]) for (const route of ["direct", "move", "select"]) {
        const direct = receipt("ignored-from-index", mode, route, "issue")
        assert.equal(direct.miss, -1)
        pending(direct.hit)
        const sync = receipt("key-set-syncError", mode, route, "issue")
        const later = receipt("key-set-failure", mode, route, "K")
        assert.equal(sync.edit.error, "E")
        assert.equal(later.edit.$, "undefined")
        assert.deepEqual(sync["old.n"], later["old.n"])
        for (const method of ["dense", "suffix"]) for (const shape of ["shared", "distinct"])
            for (const i of [0, 1]) {
                const state = receipt("eq-" + method + "-identity-" + shape + "-" + i, mode, route, "issue")
                assert.equal(state.exact.error, "E")
                assert.equal(state.alias, shape === "shared")
                assert(state.kept && !state.outer)
            }
    }
    assert.equal(at(trace("key-set-end"), "K")["old.n"], 3)
    assert.equal(at(trace("key-set-end"), "K")["K.release"], "manual rescue")
    assert.equal(at(trace("repeat-cut-1-ok"), "K")["K.release"], "answer")
    assert.equal(at(trace("release-one-3-flat"), "K")["K.release"], "answer")
    const fill = at(trace("extra-fill"), "issue")
    assert.deepEqual(fill.owner, [5, "B"])
    assert.equal(fill.same, false)
    const unused = at(trace("e8-ok-held-2"), "K")
    assert.equal(unused["host.count"], 1)
    assert(!Object.hasOwn(unused, "unused"))
    const peer = at(trace("eq-rear-shared-0"), "issue")
    assert.equal(peer["out.same"], true)
    assert.equal(peer["out.member"].error, "E")
    const meta = at(closed, "order")
    assert.equal(meta["s.0.metadata.index"], 2)
    assert.equal(meta["s.0.index"], 1)
    for (const op of ["set", "delete"]) for (const i of [0, 1]) {
        const t = trace("moving-" + op + "-2-" + i + "-J")
        pending(at(t, "J")["one.0"])
        const closed = at(t, "K.before"), final = at(t, "K")
        assert.equal(closed.closed, true)
        for (const name of ["one", "two", "fresh"]) for (const j of [0, 1]) {
            const step = name + "." + j
            assert.equal(closed[step], "bound")
            pending(closed[step + ".index"])
            pending(closed[step + ".index0"])
            const rank = closed[step + ".value"] === "X" ? i : 1 - i
            assert.equal(final[step + ".index"], rank)
            assert.equal(final[step + ".index0"], rank)
        }
    }
    for (const delivery of ["ready", "sync", "held"]) {
        const input = trace("shared-input-" + delivery)
        assert.deepEqual(at(input, input.at(-1)[0]).pair, [{ x: 7 }, { reference: 1 }])
    }
    for (const row of rows.filter(r => r.id.startsWith("audit-flat-fill-"))) {
        const [observer, held, start] = row.id.split("-").slice(-3).map(Number)
        for (const { trace } of row.cases) {
            const atCut = at(trace, held ? "J.drained" : "K.drained")
            const end = at(trace, "P")
            for (const k of observer ? ["early", "fresh"] : ["fresh"]) {
                if (start) assert.equal(atCut[k], true)
                else pending(atCut[k])
                assert.equal(end[k], !!start)
            }
        }
    }
    const cycle = at(trace("singleton-backedge"), "K")
    assert.deepEqual(cycle.all, { a: [[{ reference: 2 }], 7], old: { reference: 2 },
        f: [{ reference: 2 }], b: [[]] })
    const old = readEvidence("reference.jsonl")
    assert.equal(old.length, 18)
    for (const row of old) {
        if (row.id.startsWith("probe29")) {
            assert(row.healthy && !row.present)
            assert.equal(row.issue[2], true)
            assert.deepEqual(row.issue[6], [1, ...Array(row.length - 1).fill({ $: "hole" })])
            if (row.id.endsWith("pending")) assert.equal(row.issue[3], "pending")
        } else {
            assert.equal(row.final, "undefined")
            assert.equal(row.held, row.name === "Complete" ? "pending" : "undefined")
        }
    }
    const host = readEvidence("boundaries.json")
    for (const kind of ["direct", "await", "resolve", "forward"])
        assert.deepEqual(host["handoff-" + kind].snapshot, kind === "forward" ? [2, 1] : [1, 1])
    for (const name of Object.keys(host).filter(k => k.startsWith("host-"))) {
        assert(host[name].blocked)
        assert.deepEqual(host[name].calls, [7])
    }
    assert.equal(host["cursor-true"].rejection.kind, "LookupReflectionFailed")
    assert.equal(host["getErrors-true"].answer.kind, "QueryReflectionFailed")
    assert.equal(host["authority-true"].calls, 0)
    assert.equal(host["authority-false"].calls, 1)
    for (const k of ["alias-during", "alias-after"]) assert(host[k].isolated && host[k].settled)
    for (const mode of ["Complete", "Stream", "Scatter"]) for (const k of [0, 1]) {
        const a = host["origins-" + mode + "-A-" + k]
        assert.equal(a.selected.id, k === 0 ? "right" : "left")
        assert.equal(a.stored, a.selected.id)
        assert.deepEqual(a.joins.map(j => j.id), ["left", "right"])
        const b = host["origins-" + mode + "-B-" + k]
        assert(b.joins.every(j => j.leaves.length === 2))
        assert.equal(b.stored, b.selected.id)
        assert.deepEqual(b.joins[0].leaves.map(l => l.source).sort(), ["A", "B"])
        assert(b.joins.every(j => j.leaves.every(l => l.host === "host")))
        assert.equal(a.has, true)
        assert.equal(host["origins-" + mode + "-repeat-" + k].selected.id, "left")
    }
    assert.deepEqual(host["markers-0"].positions, ["E", "F", "E", "F"])
    assert.deepEqual(host["markers-1"].positions, ["F", "E", "F", "E"])
    for (const id of ["markers-0", "markers-1"]) {
        const { complete, positions, batches, rank } = host[id]
        assert.equal(complete, positions[0])
        assert.equal(rank, 32)
        assert.equal(batches.reduce((n, b) => n + b.count, 0), 32)
    }
    for (const mode of ["Complete", "Stream", "Scatter"]) {
        const read = suffix => host["issuer-" + mode + "-" + suffix]
        assert.equal(read("seal-seal").open.binding, "A")
        assert.equal(read("scope-seal").open.first, "pending")
        assert.equal(read("nested-append-seal").spent.length, 2)
        assert.equal(read("possible-seal").open.binding, mode === "Complete" ? "pending" : "A")
        assert.equal(read("possible-seal").final.binding, "A")
        for (const order of ["payload", "seal"]) for (const first of ["append", "missing"]) {
            const { open, final } = read(first + "-first-" + order)
            if (mode === "Complete") {
                assert.equal(open.absent, "pending")
                assert.equal(final.binding.kind, "OperationInputFailed")
            } else {
                assert.deepEqual(open.absent, { $: "undefined" })
                assert.equal(final[first === "append" ? "one" : "two"], "B")
                assert.equal(final[first === "append" ? "two" : "one"].kind, "OperationInputFailed")
                assert.equal(final.later, 4)
            }
        }
    }
    const release = readEvidence("release.jsonl")
    unique(release.map(r => r.id))
    assert.equal(release.length, 48)
    const overwrite = release.filter(r => /-(Stream|Scatter)-overwrite-/.test(r.id))
    assert.equal(overwrite.length, 16)
    for (const r of overwrite) assert(r.live && r.after, r.id)
    for (const row of release) {
        if (row.id.includes("-saved-")) assert(row.live)
        if (row.id.includes("-replace-unused-") && row.committed) assert(!row.live)
    }
    const c = readEvidence("companion.json")
    assert.equal(c.dirty, "")
    assert.deepEqual([c.expressions.length, c.loops.length], [80, 56])
    assert.equal(c.revision, "6c1524d94250b892ece8b63a2c861bc201ba4471")
    assert.equal(c.controls.length, 16)
    unique([...c.expressions, ...c.loops, ...c.controls].map(row => row.id))
    for (const row of c.controls) {
        const exit = row.id.endsWith("-return"), reverse = row.id.split("-")[2] === "1"
        assert.equal(row.output, exit ? "H" : "HT")
        if (exit && reverse) assert.deepEqual(row.before, { seen: [], returned: false })
        if (!exit && reverse) assert.deepEqual(row.before, { seen: ["T"], returned: false })
    }
    for (const row of c.expressions.filter(r => r.id.includes("override-reject"))) {
        assert.equal(row.calls.length, 0)
        assert.equal(row.answer.failed, "ContextValueRejected")
    }
    for (const row of c.loops.filter(r => r.id.endsWith("-reverse"))) assert.equal(row.output, "HT")
}

export async function verify(programs, rows, isolated, future, schedule, harvest) {
    checkCoverage(programs, rows, future)
    checkHistories([...programs, ...isolated, ...future.filter(p => p.commands)])
    witnessRows([...programs, ...isolated, ...future].map(p => p.id)
        .concat(Object.keys(readEvidence("boundaries.json")), readEvidence("release.jsonl").map(r => r.id)))
    assert.deepEqual(schedule.gate.map(g => g.group), [1, 2, 3, 4, 5, 6, 7])
    assert.equal(schedule.boundaries.length, 11)
    assert.equal(schedule.acceptance.length, 6)
    for (const b of schedule.boundaries) assert(b.control && b.required && b.phases.includes(0) && b.cases.length)
    for (const k of ["ok", "E", "F"]) assert(schedule.gate[1].cases.includes("typed-ordinary-start-" + k))
    for (const k of ["empty", "pair", "failure", "never"]) assert(schedule.gate[2].cases.includes("save-" + k))
    const waits = finalWaits(programs, rows, isolated, readEvidence("limits.jsonl"))
    assert.deepEqual([waits.programs, waits.programModes, waits.runs], [32, 62, 186])
    assert(waits.cases.every(c => c.reason && c.disposition))
    assert(schedule.gate[6].cases.includes("feedback-overflow"))
    assert(!schedule.gate[6].cases.includes("fixed-1"))
    checkCoordinates(programs, rows, isolated, future)
    checkLimits(isolated)
    checkMeasurements()
    checkProbes(rows)
    if (!harvest) return
    const { markdown } = await import("./invariants.mjs")
    unique(harvest.rows.map(r => r.id))
    for (const r of harvest.rows) assert(r.reason && r.source && r.clause && (r.related.length || r.status === "retained"), r.id)
    assert.equal(harvest.routes.length, 78)
    const files = new Map(harvest.docs.map(d => [d.path, d.lines]))
    const archive = new Set(harvest.archive.cases.map(c => c.path))
    for (const p of [...programs, ...isolated, ...future]) {
        const [file, ref] = p.source.split(/[:#]/)
        if (file === "refs/snapshots/array-audits") assert(archive.has(ref), p.id + " missing archived witness")
        else {
            assert(files.has(file), p.id + " missing original document")
            if (/^\d+$/.test(ref)) assert(Number(ref) <= files.get(file), p.id + " missing line")
        }
    }
    for (const entry of harvest.archive.cases) {
        assert(entry.reason || entry.related, entry.path)
        if (entry.kind === "witness") assert(entry.related !== "audit-*", entry.path + " needs a specific control")
    }
    const { sources, tests } = checkSites()
    const filesByPath = new Map(tests.map(t => [t.path, t]))
    const dynamic = tests.flatMap(t => t.imports.filter(d => d.kind === "dynamic"))
    assert.equal(dynamic.length, 19)
    for (const name of ["lifetime-overflow", "lifetime-remaps", "work-histories"])
        assert(filesByPath.get("docs/phase5-probes/" + name + ".mjs").hits.probe)
    const histories = filesByPath.get("docs/phase5-probes/work-histories.mjs")
    assert(histories.imports.some(d => d.module === "meta" && d.names.includes("metaOf")))
    assert(histories.hits.storage && histories.hits.hooks)
    assert.equal(sources.find(s => s.path === "src/index.js").methods.calls, "117")
    assert(filesByPath.get("test/fixtures/length-fork-work.js").imports.some(d => d.names.includes("LengthState")))
    assert(filesByPath.get("test/publication-trace.test.js").imports.some(d => d.start === 10 && d.reads.split(", ").includes("10") && d.module === "error"))
    assert(filesByPath.get("test/support.js").imports.some(d => d.kind === "export" && d.names.includes("logicalKeys")))
    for (const name of ["join-internal-failure", "argument-preparation-failure"])
        assert(filesByPath.get("test/fixtures/" + name + ".js").hits.hooks)
    const count = key => sources.reduce((n, s) => n + s.methods[key], 0)
    assert.deepEqual([count("operators"), count("lines"), count("labels")], [123, 91, 5])
    assert.equal(readFileSync(new URL("INVARIANTS.md", import.meta.url), "utf8").replaceAll("\r", ""), markdown())
}
