// Phase 0. No write by default. Model inputs and incumbent evidence never flow
// into each other. All invocations are relative to this module.
import assert from "node:assert/strict"
import { isDeepStrictEqual } from "node:util"
import { catalogue, counts, validate } from "./catalogue.mjs"
import { targets } from "./targets.mjs"
import { contrasts, contrastSummary, difference, decisions, compareRoutes, compareReception, expand, progress, record, runAll } from "./record.mjs"
import { coverage } from "./phases.mjs"
import { finalWaits } from "./waits.mjs"
import { groups, limits, isolated } from "./limits.mjs"
import { binding, original, manifest, requireHistory, verifyBindings, checkFreeze, readEvidence, save, describeLimits, experimentRows, revision } from "./evidence.mjs"
import { harvest, writeSources, witnessRows } from "./sources.mjs"

const args = process.argv.slice(2)
const mode = args[0] ?? "--run"
const writing = args.includes("--record")
const print = value => console.log(JSON.stringify(value, null, 2))
const show = (name, data) => {
    if (writing) save(name, data)
    else print(data)
}
const programs = catalogue(), future = targets()
const groupPrograms = g => Array.from(limits(g), p => validate(p))
const isolatedPrograms = groups.flatMap(groupPrograms)
const all = [...programs, ...isolatedPrograms, ...future]

function ids() {
    const named = all.map(p => p.id).concat(Object.keys(readEvidence("boundaries.json")),
        readEvidence("release.jsonl").map(r => r.id))
    assert.equal(new Set(named).size, named.length)
    return named
}

function summarize(rows, verification) {
    const routes = compareRoutes(programs, rows)
    const reception = compareReception(programs, rows)
    const table = [...witnessRows(ids()).values()]
    const participants = rows.flatMap(row => row.cases.flatMap(c => c.on.map(() => c.trace.length)))
    const scheduled = coverage(ids())
    const data = readEvidence("healthy.json")
    const limits = describeLimits(readEvidence("limits.jsonl"))
    const source = p => p.source.startsWith("refs/") ? "audits" : p.source.split(/[:#]/)[0]
    const checks = programs.flatMap(p => p.checks)
    const summary = {
        verification, freeze: revision, publicPrograms: programs.length, publicRuns: participants.length,
        checkpoints: participants.reduce((sum, n) => n + sum, 0),
        checks: counts(checks, c => c[2]),
        timingOnly: checks.filter(c => c[2] === "must-progress" && c.length === 3).length,
        derivedReception: programs.filter(p => p.commands.some(command => command[1] === "receive")).length,
        futureForms: counts(future, p => p.commands ? "commands" : typeof p.setup === "string" ? "prose" : "method"),
        futureWithoutDeclaredChecks: future.filter(p => !p.checks?.length && !p.scenarios?.some(s => s.checks?.length)).length,
        families: counts(programs, "family"), publicByClause: counts(programs, "clause"),
        publicBySource: counts(programs, source), futurePrograms: future.length,
        futureByClause: counts(future, "clause"), futureBySource: counts(future, source),
        isolatedPrograms: isolatedPrograms.length, isolatedBySource: counts(isolatedPrograms, source),
        isolatedByClause: counts(isolatedPrograms, "clause"),
        isolatedRuns: limits.reduce((n, v) => n + v.complete, 0),
        knownStops: limits.filter(g => g.status !== 0).map(g => g.stopped),
        unrun: limits.reduce((n, v) => n + v.unrun, 0), overNativeLimit: limits.reduce((n, v) => n + v.tooWide.length, 0),
        host: Object.keys(readEvidence("boundaries.json")).length, release: readEvidence("release.jsonl").length,
        targetGroups: new Set(future.map(p => p.equivalence?.group).filter(Boolean)).size,
        witnessRows: counts(table, "status"), receptionCheckpoints: reception.checkpoints,
        receptionDifferences: reception.differences.length,
        methodGroups: new Set(programs.map(p => p.equivalence?.group).filter(Boolean)).size,
        routeComparisons: routes.variants, comparableCheckpoints: routes.checkpoints,
        routeDifferences: routes.differences.length,
        boundaries: scheduled.boundaries.map(b => [b.id, b.phases, b.cases.length]),
        gateA: scheduled.gate.map(g => [g.group, g.cases.length]),
        fullAcceptance: scheduled.acceptance.map(g => [g.id, g.cases.length]),
        healthy: { node: data.node, cpu: data.cpu, sizes: data.sizes, variants: data.rows.length,
            n8: data.rows.filter(r => r.mode === "Scatter").map(r =>
                [r.name, r.form, r.samples[1].us, r.samples[1].allocated]) }
    }
    print(summary)
    return summary
}

async function main() {
    if (writing && mode !== "--manifest") checkFreeze()
    if (["--check-history", "--sources", "--audits"].includes(mode)) requireHistory()
    if (["--source", "--tests"].includes(mode)) requireHistory([revision])
    if (mode === "--sites") requireHistory([revision, original])
    if (["--check", "--check-history", "--summary", "--frozen", "--routes", "--stops", "--contrasts", "--waits", "--manifest"].includes(mode)) {
        const rows = readEvidence("traces.jsonl")
        verifyBindings(programs, rows, groupPrograms)
        const comparison = ["--manifest", "--check", "--check-history"].includes(mode) ?
            contrastSummary(contrasts(programs, rows, isolatedPrograms, readEvidence("limits.jsonl"))) : undefined
        const inventory = manifest(all, mode === "--manifest" && writing, comparison)
        if (mode === "--manifest") return print(inventory)
    }
    if (["--run", "--check", "--check-history", "--summary"].includes(mode)) {
        const records = mode === "--run" ? await runAll(programs) : readEvidence("traces.jsonl")
        if (writing && mode === "--run") {
            save("traces.jsonl", records)
            save("relations.json", { methods: compareRoutes(programs, records), reception: compareReception(programs, records) })
        }
        let verification
        if (mode === "--check" || mode === "--check-history") {
            const data = mode === "--check-history" ? harvest(ids()) : null
            if (data) writeSources(data)
            const { verify } = await import("./verify.mjs")
            await verify(programs, records, isolatedPrograms, future, coverage(ids()), data)
            verification = data ? "portable + pinned Git inputs" : "portable evidence only"
        }
        summarize(records, verification)
    } else if (mode === "--waits") {
        print(finalWaits(programs, readEvidence("traces.jsonl"), isolatedPrograms, readEvidence("limits.jsonl")))
    } else if (mode === "--contrasts") {
        const questions = contrasts(programs, readEvidence("traces.jsonl"), isolatedPrograms, readEvidence("limits.jsonl"))
        if (!args[1]) return print(contrastSummary(questions))
        assert(args[1] === "all" || all.some(p => p.id === args[1]), "Unknown program " + args[1])
        for (const q of questions) if (difference(q) && (args[1] === "all" || q.id === args[1]) &&
            (!args[2] || q.mode === args[2]) && (!args[3] || q.route === args[3])) console.log(JSON.stringify(q))
    } else if (mode === "--case" || mode === "--frozen") {
        const p = all.find(v => v.id === args[1])
        if (!p && mode === "--frozen") {
            const id = args[1]
            const host = readEvidence("boundaries.json")
            const saved = Object.hasOwn(host, id) ? host[id] :
                readEvidence("release.jsonl").find(r => r.id === id)
            if (saved) {
                const { boundaries, gate } = coverage(ids())
                return print({ id, freeze: revision, observed: saved,
                    boundaries: boundaries.filter(b => b.cases.includes(id)).map(({ cases, ...b }) => b),
                    gate: gate.filter(g => g.cases.includes(id)).map(g => g.group) })
            }
        }
        assert(p, "Unknown program " + args[1] + ". Use --host or --release for live boundary probes.")
        if (future.includes(p)) return print(p)
        if (isolatedPrograms.includes(p)) {
            const g = groups.find(group => Array.from(limits(group)).some(v => v.id === p.id))
            const data = mode === "--case" ? isolated(g) : readEvidence("limits.jsonl").find(r => r.group === g)
            return print({ program: p, group: g, status: data.status, stopped: data.unfinished,
                diagnostic: data.diagnostic, completed: data.runs.filter(r => r.id.startsWith(p.id + "/"))
                    .map(r => ({ ...r, comparison: progress(p, r.trace, r.id.split("/")[1]) })) })
        }
        const m = args[2] ?? "Scatter", route = args[3] ?? "direct"
        assert(p.modes.includes(m) && p.routes.includes(route))
        const trace = mode === "--case" ? await (await import("./runner.mjs")).execute(p, m, route) :
            expand(readEvidence("traces.jsonl").find(row => row.id === p.id), m + "/" + route)
        print({ program: p, mode: m, route, decision: decisions[p.clause] ?? p.clause,
            trace, comparison: progress(p, trace, m) })
    } else if (mode === "--list") print(all.map(p => [p.id, p.clause, p.source]))
    else if (mode === "--programs") print(all)
    else if (mode === "--routes") print(readEvidence("relations.json"))
    else if (mode === "--phases") print(coverage(ids()))
    else if (mode === "--witnesses") {
        const ledger = witnessRows(ids())
        if (args[1]) assert(ledger.has(+args[1]), "Unknown §5.6 row")
        print(args[1] ? ledger.get(+args[1]) : Object.fromEntries(ledger))
    }
    else if (mode === "--limits") {
        const keys = args[1] && args[1] !== "--record" ? [args[1]] : groups
        assert(keys.every(g => groups.includes(g)))
        const records = keys.map(g => ({ ...isolated(g), binding: binding(groupPrograms(g)) }))
        if (writing) {
            const keep = keys.length === groups.length ? [] : readEvidence("limits.jsonl")
            const updated = new Map([...keep, ...records].map(row => [row.group, row]))
            const rows = groups.map(g => updated.get(g))
            describeLimits(rows)
            save("limits.jsonl", rows)
        }
        print(records.map(({ runs, ...info }) => ({ ...info, runs: runs.length })))
    } else if (mode === "--stops") print(describeLimits(readEvidence("limits.jsonl")))
    else if (mode === "--host") {
        const { boundaryRuns } = await import("./boundaries.mjs")
        show("boundaries.json", await boundaryRuns())
    } else if (mode === "--release") {
        const { releaseRuns } = await import("./release.mjs")
        show("release.jsonl", await releaseRuns())
    } else if (mode === "--physical") {
        const { physicalProbes } = await import("./probes.mjs")
        show("physical.json", await physicalProbes())
    } else if (mode === "--healthy") {
        const { healthy } = await import("./healthy.mjs")
        assert(global.gc, "Use node --expose-gc for a comparable sample")
        show("healthy.json", await healthy())
    } else if (mode === "--companion") {
        const { companion } = await import("./companion.mjs")
        const result = await companion(args[1] === "--record" ? undefined : args[1])
        if (writing) {
            assert.equal(result.dirty, "", "Uncommitted companion changes")
            assert.equal(result.revision, "6c1524d94250b892ece8b63a2c861bc201ba4471", "Unexpected companion revision")
        }
        show("companion.json", result)
    } else if (mode === "--reference") {
        const { reference } = await import("./reference.mjs")
        show("reference.jsonl", await reference(args[1]))
    } else if (mode === "--experiments") {
        const { originalExperiments } = await import("./experiments.mjs")
        const results = originalExperiments()
        if (writing) save("experiments.jsonl", experimentRows(results))
        print(results.map(({ source, status, totals, count }) => ({ source, status, totals, count })))
    } else if (mode === "--sites") {
        const { checkSites } = await import("./inventory.mjs")
        const { sources, tests } = checkSites(writing)
        print({ sources: sources.length, changed: sources.filter(s => s.changes).map(s => s.path),
            secondLimit: sources.filter(s => s.count).map(s => s.path),
            testsWithPrivateImports: tests.filter(t => t.imports.length).length,
            indexedTests: tests.length })
    } else if (mode === "--coordinates") {
        const { coordinateReports } = await import("./coordinates.mjs")
        show("coordinates.json", coordinateReports(all))
    } else if (["--source", "--sources", "--tests", "--audits"].includes(mode)) {
        const data = harvest(ids(), !["--source", "--tests"].includes(mode))
        if (mode === "--tests") return print(data.tests)
        if (mode === "--audits") return print(data.archive)
        if (mode === "--source") {
            const [doc, at] = args[1].split(":")
            const rows = data.rows.filter(r => r.id.startsWith(doc + ":") &&
                (!at || r.start <= +at && r.end >= +at))
            assert(rows.length, "Pick the first content line of a paragraph or a row")
            return print(rows)
        }
        writeSources(data, writing)
        print({ docs: data.docs, blocks: data.rows.length, byClause: counts(data.rows, "clause"),
            families: data.routes.length, archive: counts(data.archive.cases, "kind") })
    } else if (mode === "--diff") {
        const reference = readEvidence("traces.jsonl")
        const diffs = []
        for (const p of programs) {
            const prior = reference.find(r => r.id === p.id)
            const live = await record(p)
            if (!isDeepStrictEqual(live, prior)) diffs.push(p.id)
        }
        print({ observedDifferences: diffs, note: "Adjudicate by clause. Includes incidental physical delivery choices." })
    } else throw new Error("Unknown command. See test/array-cases/README.md")
}

await main()
