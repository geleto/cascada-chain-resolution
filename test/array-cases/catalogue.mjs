// Pure catalogue. No runtime imports, I/O or expected values from recorded runs.
import assert from "node:assert/strict"
import { deliveryCases } from "./delivery.mjs"
import { editCases } from "./edits.mjs"
import { methodCases } from "./methods.mjs"
import { routeCases } from "./routes.mjs"
import { selectionCases } from "./selections.mjs"
import { historyCases } from "./history.mjs"
import { archivedCases } from "./archived.mjs"
import { coordinateCases } from "./coordinates.mjs"
import { declare } from "./observations.mjs"
import { witnesses } from "./witnesses.mjs"
import { crossingCases } from "./crossings.mjs"

export const families = {
    delivery: deliveryCases, edits: editCases, methods: methodCases, routes: routeCases,
    selections: selectionCases, history: historyCases, coordinates: coordinateCases, archived: archivedCases,
    crossings: crossingCases, witnesses
}

export function validate(raw) {
    const p = declare(raw)
    for (const k of Object.keys(p.before ?? {})) assert(p.schedule.includes(k), p.id + " unreachable " + k)
    const { id, controls, schedule, target, source, clause, commands, checks } = p
    assert(id && target && source && clause && commands.length, id + " missing program information")
    assert.deepEqual(JSON.parse(JSON.stringify(p)), p, id + " is not data")
    assert.deepEqual(schedule.toSorted(), Object.keys(controls).filter(k =>
        ["held", "reject"].includes(controls[k].delivery)).sort(), id)
    for (const name of Object.keys(p.after ?? {})) assert(schedule.includes(name), id + " unreachable " + name)
    const stages = new Map([["issue", commands]])
    if (p.parked) stages.set("parked.issue", p.parked)
    for (const k of schedule) {
        if (p.before?.[k]) stages.set(k + ".before", p.before[k])
        if (p.after?.[k]) stages.set(k + ".issue", p.after[k])
    }
    const readers = new Map(), covered = new Set()
    function verifyPlan(plan) {
        if (!plan) return
        const { minimum, eligible, ranks } = plan
        for (const [reader, count] of Object.entries(minimum)) {
            const s = readers.get(reader)
            assert(s && s.pulls > 0, id + " no pull at " + reader)
            const candidates = Array.isArray(eligible) ? eligible : eligible[reader]
            const inGrant = candidates.filter((item, i) => {
                const possible = Array.isArray(ranks) ? ranks[i] : ranks?.[item]
                return !possible || possible.every(rank => rank >= s.first && rank < s.end)
            })
            assert(count <= Math.min(inGrant.length, s.pulls), id + " impossible minimum for " + reader)
            covered.add(reader)
        }
    }
    if (p.cursor) assert(p.cursor.policy, id)
    for (const [phase, batch] of stages) {
        if (phase === schedule[0] + ".issue") verifyPlan(p.cursor?.afterFirst)
        for (const [key, op, reader, a, end] of batch) {
            if (op === "open") readers.set(key, { first: 0, end: a?.end ?? Infinity, pulls: 0 })
            if (op === "pull") readers.get(reader).pulls += a ?? 1
            if (op === "grant") Object.assign(readers.get(reader), { first: a, end })
        }
        if (phase === "issue") {
            verifyPlan(p.cursor)
            verifyPlan(p.cursor?.afterRepair)
        }
        if (phase.replace(".issue", ".drained") === p.cursor?.afterGrant?.at) verifyPlan(p.cursor.afterGrant)
    }
    assert.deepEqual([...covered].sort(), [...readers.keys()].sort(), id + " incomplete grant coverage")
    for (const [when, what, how] of checks) {
        assert(what && ["must-progress", "must-wait", "may-wait"].includes(how), id)
        const callback = /^callback\.(\w+)\.([1-9]\d*)$/.exec(when)
        assert(callback ? ["sync", "sync-reject"].includes(controls[callback[1]]?.delivery) :
            ["issue", "drained", "order", ...stages.keys(), ...p.parked ? ["parked.issue", "parked.drained"] : [], ...schedule, ...Object.keys(p.after ?? {}).map(k => k + ".drained")].includes(when), id + " missing " + when)
    }
    return p
}

export function catalogue() {
    const cases = Object.entries(families).flatMap(([family, build]) =>
        Array.from(build(), p => validate({ family, ...p })))
    assert.equal(new Set(cases.map(p => p.id)).size, cases.length, "Duplicate case ID")
    return cases
}

export function counts(programs, field) {
    const key = typeof field === "string" ? p => p[field] : field
    return Object.fromEntries(Object.entries(Object.groupBy(programs, key)).map(([k, ps]) => [k, ps.length]))
}
