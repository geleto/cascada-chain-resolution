import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { isDeepStrictEqual } from "node:util"
import { binding } from "./evidence.mjs"
import { at } from "./trace.mjs"
import { obligations } from "./observations.mjs"
import { comparisonPolicy, readerChecks, views } from "./cursor.mjs"

const pending = value => value?.$ === "pending"

// Keep the move acknowledgements separately so equal runs are one row. No merge across
// cases, no dropped checkpoint, no normalization of legal cursor choices.
export async function record(p) {
    const { execute } = await import("./runner.mjs")
    const table = new Map(), moves = {}
    for (const mode of p.modes) for (const route of p.routes) {
        const id = mode + "/" + route
        const trace = await execute(p, mode, route)
        const receipt = []
        for (const [phase, changes] of trace) {
            for (const key in changes) if (key.startsWith("move.")) {
                receipt.push([phase, key, changes[key]])
                delete changes[key]
            }
        }
        if (receipt.length) moves[id] = receipt
        const key = JSON.stringify(trace)
        if (!table.has(key)) table.set(key, { on: [], trace })
        table.get(key).on.push(id)
    }
    const receipts = Object.values(moves)
    const shared = receipts.length === p.modes.length && receipts.every(r => isDeepStrictEqual(r, receipts[0]))
    return { id: p.id, binding: binding(p), cases: Array.from(table.values()), moves: shared ? receipts[0] : moves }
}

export function expand(row, id) {
    const trace = row.cases.find(c => c.on.includes(id))?.trace
    assert(trace, "Missing variant " + row.id + "/" + id)
    const receipts = id.endsWith("/move") && (Array.isArray(row.moves) ? row.moves : row.moves[id])
    if (!receipts) return trace
    return trace.map(([phase, changes]) => [phase, {
        ...Object.fromEntries(receipts.filter(r => r[0] === phase).map(([, k, v]) => [k, v])), ...changes
    }])
}

export function validateTrace(p, trace) {
    const phases = trace.map(([k]) => k)
    assert.equal(new Set(phases).size, phases.length, p.id)
    const state = at(trace, phases.at(-1))
    for (const phase of ["issue", "drained", ...p.schedule]) assert(phases.includes(phase), p.id)
    for (const [phase, name] of p.checks) {
        assert(phases.includes(phase), p.id + " absent phase " + phase)
        // Payloads and ranks of an undelivered occurrence need not have a property yet.
        assert(Object.hasOwn(state, name) || /\.\d+\b/.test(name), p.id + " missing " + name)
    }
}

const projected = (state, names) => Object.fromEntries(names.map(k => {
    assert(Object.hasOwn(state, k), k)
    return [k, state[k]]
}))

export function compareRoutes(programs, records) {
    const differences = []
    let variants = 0, checkpoints = 0
    const rows = new Map(records.map(r => [r.id, r]))
    for (const [group, peers] of Object.entries(Object.groupBy(programs.filter(p => p.equivalence),
        p => p.equivalence.group))) {
        const first = peers[0], { observations, agreement } = first.equivalence
        assert(peers.length >= 2, group + " has no peer")
        for (const mode of first.modes) for (const route of first.routes) {
            variants++
            const id = mode + "/" + route
            const traces = peers.map(p => expand(rows.get(p.id), id))
            const phases = traces[0].map(([k]) => k)
            for (const t of traces) assert.deepEqual(t.map(([k]) => k), phases, group + " phase mismatch")
            const { readyAt, partial } = first.equivalence
            if (agreement === "length") assert(phases.includes(readyAt), group + " missing length deadline")
            if (partial) assert(phases.includes(partial.until))
            for (const [index, phase] of phases.entries()) {
                if (agreement === "settled" && index !== phases.length - 1) continue
                if (agreement === "length" && index < phases.indexOf(readyAt)) continue
                const states = traces.map(t => at(t, phase))
                const before = partial && index < phases.indexOf(partial.until)
                const keys = before ? partial.observations : observations
                const answers = states.map(s => projected(s, keys))
                checkpoints++
                const late = agreement === "length" && states.some(s => !Object.hasOwn(s, "length") ||
                    pending(s.length) || s.length !== states[0].length)
                if (late || !answers.every(v => isDeepStrictEqual(v, answers[0])))
                    differences.push({ group, id, phase, answers, ...late ? { lengths: states.map(s => s.length) } : {} })
            }
        }
    }
    return { variants, checkpoints, differences }
}

// Compare the transports as well as the method peers within each transport.
// Move acknowledgments are extra observations belonging only to that route.
export function compareReception(programs, rows) {
    const differences = []
    let checkpoints = 0
    const saved = new Map(rows.map(row => [row.id, row]))
    for (const p of programs) for (const mode of p.modes) {
        const traces = p.routes.map(route => saved.get(p.id).cases.find(c => c.on.includes(mode + "/" + route)).trace)
        const phases = traces[0].map(([phase]) => phase)
        for (const t of traces) assert.deepEqual(t.map(([phase]) => phase), phases, p.id)
        for (const phase of phases) {
            checkpoints++
            const states = traces.map(t => at(t, phase))
            for (const key of new Set(states.flatMap(s => Object.keys(s)))) {
                const answers = states.map(s => Object.hasOwn(s, key) ? s[key] : { $: "unissued" })
                if (!answers.every(v => isDeepStrictEqual(v, answers[0])))
                    differences.push({ id: p.id, mode, phase, key, answers })
            }
        }
    }
    return { checkpoints, differences }
}

export async function runAll(programs) {
    const rows = []
    for (const p of programs) {
        const row = await record(p)
        for (const variant of row.cases) validateTrace(p, variant.trace)
        rows.push(row)
    }
    return rows
}

const contribution = v => !!v && typeof v === "object" && (Object.hasOwn(v, "error") || !!v.kind)

// A partial description may match more than one contribution or pull.
// Reassign an earlier match when a later, more specific observation needs
// that occurrence. Follow each occupied match at most once per search.
function matchDistinct(items, candidates, accepts) {
    const matched = new Map()
    function place(item, seen) {
        for (const [i, candidate] of candidates.entries()) {
            if (seen.has(i) || !accepts(item, candidate)) continue
            seen.add(i)
            if (matched.has(i) && !place(matched.get(i), seen)) continue
            matched.set(i, item)
            return true
        }
        return false
    }
    return items.every(item => place(item, new Set()))
}

// An Error expectation can name a single contribution or exact membership.
// Extra diagnostic fields are observable but only constrained when declared.
// Native lists retain order, cardinality, holes and aliases.
export function agrees(expected, observed) {
    if (contribution(expected))
        return Object.entries(expected).every(([k, v]) => isDeepStrictEqual(v, observed?.[k]))
    if (!Array.isArray(expected)) return isDeepStrictEqual(expected, observed)
    if (expected.length && expected.every(contribution) && !Array.isArray(observed)) {
        return observed?.causes?.length === expected.length && matchDistinct(expected, observed.causes, agrees)
    }
    return Array.isArray(observed) && expected.length === observed.length &&
        expected.every((v, i) => agrees(v, observed[i]))
}

function classify(rule, expected, observed) {
    if (observed?.$ === "unissued") return "unissued"
    if (rule === "may-wait") return "permitted"
    if (rule === "must-wait") return pending(observed) ? "wait" : "early"
    if (pending(observed)) return "pending"
    if (expected === undefined) return "timing only"
    return agrees(expected, observed) ? "match" : "different"
}

function bindings(state, name) {
    const result = []
    for (const key of Object.keys(state)) {
        const [reader, number, field] = key.split(".")
        if (reader !== name || field || !/^\d+$/.test(number) || state[key] !== "bound") continue
        const index = state[key + ".index"], metadata = state[key + ".index0"]
        result.push({ pull: +number, value: state[key + ".value"], metadata,
            rank: index === undefined || index?.$ === "undefined" ? metadata : index })
    }
    return result.sort((a, b) => a.pull - b.pull)
}

export function readerVerdict(plan, state, items = bindings(state, plan.name)) {
    const { name, minimum, candidates, first, end, pulls, policy, refusal } = plan
    const initial = state[name + ".0"]
    // Closing before a pending step arrives can leave a provably empty
    // retained copy even though the reader itself never exhausted.
    if (plan.at === "order" && !items.length && !minimum && !refusal && !plan.exhausted &&
        isDeepStrictEqual(state[name + ".byRank"], []) && isDeepStrictEqual(state[name + ".logical"], []))
        return "match"
    if (initial === undefined) return "unissued"
    if (refusal) return !items.length && agrees(refusal, initial.rejected) ? "match" : "different"
    if (!items.length && !minimum) {
        if (plan.empty || plan.at === "order" && !candidates.length)
            return initial === "done" ? "match" : pending(initial) ? "pending" : "different"
        return pending(initial) ? "match" : "early"
    }
    if (items.length > pulls || items.length > candidates.length) return "different"
    const ranks = new Set()
    for (const [i, { pull, rank, value, metadata }] of items.entries()) {
        if (pull !== i || value === undefined || rank === undefined) return "unissued"
        if (metadata !== undefined && rank !== metadata && !(pending(rank) && pending(metadata))) return "different"
        if (!pending(rank)) {
            if (!Number.isInteger(rank) || rank < first || rank >= end || ranks.has(rank)) return "different"
            if (policy === "prefix" && rank !== i) return "different"
            ranks.add(rank)
        }
    }
    const matches = matchDistinct(items, candidates, ({ rank, value }, candidate) => {
        if (candidate.moving && !pending(rank)) return false
        const possible = candidate.ranks
        if (possible && (possible.length > 1 ? !pending(rank) : possible[0] !== rank)) return false
        return agrees(candidate.value, value)
    })
    if (!matches) return "different"
    if (items.length < minimum)
        return pending(state[name + "." + items.length]) ? "pending" : "different"
    if (plan.exhausted) {
        const terminal = state[name + "." + items.length]
        if (terminal === undefined) return "unissued"
        if (terminal !== "done") return pending(terminal) ? "pending" : "different"
    }
    if (plan.at === "order") {
        const ordered = items.toSorted((a, b) => a.rank - b.rank)
        // A partial receipt can give only the ranks and logical copy.
        // When the runner also supplies the order, it must agree.
        const byRank = state[name + ".byRank"]
        if (byRank !== undefined && !isDeepStrictEqual(byRank,
            ordered.map(({ rank, pull }) => [rank, name + "." + pull]))) return "different"
        if (!isDeepStrictEqual(ordered.map(item => item.value), state[name + ".logical"])) return "different"
    }
    return "match"
}

export function progress(p, trace, mode = "Scatter") {
    const questions = []
    for (const [phase, active] of obligations(p, trace.map(([k]) => k))) {
        const state = at(trace, phase)
        // A sync callback can occur inside an operation before its result
        // exists. Compare only questions already issued by the preceding code.
        if (phase.startsWith("callback.")) {
            const issue = p.checks.filter(row => row[0] === "issue" && Object.hasOwn(state, row[1]))
            active.push(...issue.filter(row => !active.some(other => other[1] === row[1])))
        }
        for (const [since, key, rule, expected] of active) {
            const observed = Object.hasOwn(state, key) ? state[key] : { $: "unissued" }
            const reader = key.split(".")[0]
            const policy = [p.cursor, p.cursor?.afterGrant, p.cursor?.afterRepair].some(plan =>
                plan?.minimum && Object.hasOwn(plan.minimum, reader)) ?
                comparisonPolicy(p.cursor, reader, mode) : undefined
            if (policy === null) continue
            questions.push({ phase, since, key, rule, clause: p.clause, policy, expected, observed,
                comparison: classify(rule, expected, observed) })
        }
    }
    for (const plan of readerChecks(p, mode)) {
        const { name, policy, at: phase } = plan
        if (!trace.some(([id]) => id === phase) && phase !== "order") continue
        const state = at(trace, phase === "order" ? trace.at(-1)[0] : phase)
        const observed = bindings(state, name)
        questions.push({ phase, since: phase, key: name + ".deliveries", rule: "membership",
            clause: p.clause, policy, expected: plan, observed, comparison: readerVerdict(plan, state, observed) })
    }
    return questions
}

// Report incumbent contrasts. The old modes are comparison labels only.
// No observed answer is a default for a missing L0 value.
export function* contrasts(programs, rows, isolated, batches) {
    const saved = new Map(rows.map(row => [row.id, row]))
    const limited = new Map(isolated.map(p => [p.id, p]))
    function* examine(p, mode, route, trace) {
        const analogousView = views[mode]
        for (const q of progress(p, trace, mode)) yield { id: p.id, source: p.source, mode, route, analogousView, ...q,
            decision: decisions[p.clause] ?? "Compare the specific contract and control in --frozen" }
    }
    for (const p of programs) for (const mode of p.modes) for (const route of p.routes)
        yield* examine(p, mode, route, expand(saved.get(p.id), mode + "/" + route))
    for (const { runs } of batches) for (const { id, trace } of runs) {
        const [name, mode, route] = id.split("/")
        yield* examine(limited.get(name), mode, route, trace)
    }
}

export const difference = q => ["early", "pending", "different", "unissued"].includes(q.comparison)

// Tag each comparison with the rule under examination, without claiming
// that every observed deviation is an approved change or a runtime defect.
export const decisions = {
    D12: "Capacity proof, local failure and committed results",
    D24: "Mutating versus observing call syntax and scope failure",
    D25: "Static versus computed length and resize authority",
    D26: "Omitted insertion, indexed loss, gap selection and reporting",
    D30: "Issued bounds, indexed recovery and rejected writes",
    D32: "Typed uses and permission independent of leaf identity",
    D33: "Shared recovery, admission and logical traversal"
}

export function contrastSummary(questions) {
    const totals = {}, byClause = {}, byMode = {}
    const programs = new Set(), unique = new Set(), byQuestion = {}
    const delta = createHash("sha256")
    const count = (object, key) => { object[key] = (object[key] ?? 0) + 1 }
    for (const q of questions) {
        count(totals, q.comparison)
        if (!difference(q)) continue
        delta.update(JSON.stringify(q) + "\n")
        programs.add(q.id)
        const key = JSON.stringify([q.id, q.mode, q.key, q.comparison])
        if (!unique.has(key)) count(byQuestion, q.comparison)
        unique.add(key)
        count(byClause[q.clause] ??= {}, q.comparison)
        count(byMode[q.mode] ??= {}, q.comparison)
    }
    return { affectedPrograms: programs.size, distinctQuestions: unique.size, byQuestion,
        totals, byClause, byMode, differences: delta.digest("hex") }
}
