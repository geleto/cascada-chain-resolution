// Checkpoints are compact JSONL. The programs and rewrite expectations live separately.
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import assert from "node:assert/strict"
import { groups, limits, hazardous } from "./limits.mjs"

export const base = new URL("evidence/", import.meta.url)
export const root = new URL("../../", import.meta.url)
export const git = (...args) => execFileSync("git", args, { cwd: fileURLToPath(root),
    encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true }).trimEnd()

export const revision = "4699554a4582add923812ea3fd562e1e221cd980"
export const original = "12d6ef46926fe7c8d61454c6a71da090fa8515a6"
export const archive = "95837f705ce715a9e246b541cb7221aa5fa858af"

export function readEvidence(name) {
    const text = readFileSync(new URL(name, base), "utf8")
    return name.endsWith(".jsonl") ? text.trimEnd().split("\n").map(line => JSON.parse(line)) : JSON.parse(text)
}

export function save(name, data) {
    mkdirSync(base, { recursive: true })
    const content = name.endsWith(".jsonl") ? data.map(v => JSON.stringify(v)).join("\n") : JSON.stringify(data, null, 2)
    writeFileSync(new URL(name, base), content + "\n")
}

export function requireHistory(commits = [revision, original, archive]) {
    for (const id of commits) {
        try { git("cat-file", "-e", id + "^{commit}") }
        catch {
            throw Error("Missing historical commit " + id +
                (id === archive ? " (fetch origin archive/array-audits with history)" : "") +
                ". Run --check for the portable verification. See README.md for history replay.")
        }
    }
}

const digest = value => createHash("sha256").update(value).digest("hex")
const hashFile = name => digest(readFileSync(new URL(name, import.meta.url), "utf8").replaceAll("\r\n", "\n"))
// Only these inputs reach the interpreter. Keep controls in registration
// order, including scheduled outcomes and the test for manual rescue.
export function executionInputs(p) {
    const { id, initial, commands, parked, before, after, schedule, feedback,
        modes, routes, imported, inspect, dynamic, discard } = p
    const controls = Object.fromEntries(Object.entries(p.controls).map(([name, { delivery, value }]) =>
        [name, { delivery, value }]))
    return { id, initial, commands, parked, before, after, controls, schedule, feedback,
        modes, routes, imported, inspect, dynamic, discard, actions: p.clause === "E8" || !!p.actions }
}

let interpreter
export function binding(program) {
    interpreter ??= ["runner.mjs", "trace.mjs"].map(hashFile)
    const inputs = Array.isArray(program) ? program.map(executionInputs) : executionInputs(program)
    return { revision, sha256: digest(JSON.stringify([revision, interpreter, inputs])) }
}

export function verifyBindings(programs, rows, isolated) {
    assert.equal(rows.length, programs.length)
    for (const [i, p] of programs.entries()) {
        assert.equal(rows[i].id, p.id)
        assert.deepEqual(rows[i].binding, binding(p), "Stale recording for " + p.id)
    }
    const saved = readEvidence("limits.jsonl")
    for (const group of groups)
        assert.deepEqual(saved.find(r => r.group === group)?.binding, binding(isolated(group)),
            "Stale isolated recording for " + group)
}

// Include the target-only data, derived indexes and unchanged historical
// inputs. Normalize CRLF so a fresh checkout can use either Git setting.
export function manifest(all, write = false, comparison) {
    const evidence = readdirSync(base).filter(f => /\.(?:jsonl?|tsv)$/.test(f) && f !== "manifest.json")
        .map(f => "evidence/" + f)
    // These jobs have independent entry points outside the ordinary interpreter.
    const probes = ["boundaries", "probes", "companion", "reference", "healthy", "release",
        "experiments", "coordinates", "limits", "phases"].map(name => name + ".mjs")
    const files = [...evidence, ...probes, "INVARIANTS.md", "SITES.md", "SOURCES.md", "WITNESSES.md"]
    const prior = readEvidence("manifest.json")
    const checks = comparison ?? prior?.contrasts
    assert(checks?.differences, "Provide the recorded contrast digest")
    const description = {
        revision, original, archive, companion: readEvidence("companion.json").revision,
        catalogue: digest(JSON.stringify(all)), contrasts: checks,
        files: Object.fromEntries(files.sort().map(file => [file, hashFile(file)]))
    }
    if (write) {
        // A contract correction can be indexed in a portable copy. Changes
        // to the actual observations still require the frozen kernel.
        if (evidence.some(file => prior.files[file] !== description.files[file])) checkFreeze()
        save("manifest.json", description)
    }
    else assert.deepEqual(description, prior,
        "Frozen inputs or observations changed. Inspect the diff before recording a new baseline.")
    return description
}

export function checkFreeze() {
    assert.equal(git("rev-parse", "HEAD:src"), git("rev-parse", revision + ":src"), "Changed incumbent source")
    assert.equal(git("status", "--porcelain", "--", "src"), "", "Uncommitted source edits")
    assert.equal(git("diff", "--name-only", revision, "--", "test/experiments"), "", "Changed experiment")
}

export function describeLimits(records) {
    return groups.map(group => {
        const record = records.find(r => r.group === group)
        const planned = Array.from(limits(group)).flatMap(p => p.routes.flatMap(route =>
            p.modes.map(mode => [p.id, mode, route].join("/"))))
        const completed = new Set(record.runs.map(r => r.id))
        for (const id of completed) assert(planned.includes(id), id)
        const unrun = planned.filter(id => !completed.has(id) && id !== record.unfinished)
        if (!hazardous(group)) assert.equal(unrun.length, 0, "Missing runs for " + group)
        const tooWide = record.runs.filter(row => row.trace.some(([, changes]) =>
            Object.values(changes).some(v => typeof v === "number" && v > 0xffffffff))).map(row => row.id)
        return { group, status: record.status, knownFailure: record.diagnostic, stopped: record.unfinished,
            small: group.startsWith("flat-") ? "flat-2" : group === "native-cycle" ? "depth 3 and depth 1 at limit four" :
                "Use M=4 in the model. Use M=1 on the singleton splice.",
            complete: completed.size, unrun: unrun.length, tooWide }
    })
}

// Keep all original rows, including the ordered codebook of the selection model.
export function experimentRows(experiments) {
    return experiments.flatMap(({ source, status, totals, tables, count, values, rows }) => {
        const encoded = values.length !== rows.length
        return [{ source, status, totals, tables, count, encoded,
            ...source.endsWith("architecture-audit.mjs") ? { modes: ["Complete", "Stream", "Scatter"],
                splice: ["producer", "receiver", "delivery", "before", "after", "lengths", "earlier/source/direct/successor"] } : {}
        }, ...values,
            ...encoded ? Array.from({ length: Math.ceil(rows.length / 100) }, (_, i) => ({
                start: i * 100, keys: rows.slice(i * 100, i * 100 + 100)
            })) : []]
    })
}
