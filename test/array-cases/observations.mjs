// Timing declarations use only the issued program. Never look at a frozen
// return or at the chosen cursor interleaving to decide an obligation.
import { now, wait, allowed, E, F, undef } from "./program.mjs"
import { cursorPlan } from "./cursor.mjs"

const due = (key, phase = "issue") => [phase, key, "must-progress"]
const noReceipt = new Set(["open", "pull", "grant", "capture", "receive", "drop", "close"])

// The route matrix measures selection independently of progress parity.
// Earlier progress on the computed-length route is optional only under §6:1306.
function routeChecks(p) {
    const { group, observations, variant } = p.equivalence
    if (group.includes("-prefix-")) return []
    const family = group.slice(0, group.lastIndexOf("-")), input = group.slice(group.lastIndexOf("-") + 1)
    if (!p.schedule.length) return []
    function rule(key) {
        const part = key.slice(3)
        if (input === "length") {
            if (family === "suffix") return variant === 0 ? allowed(key) : due(key)
            if (["includes", "rear", "computed"].includes(family)) return wait(key)
            if (family === "point-2") return part ? due(key) : wait(key)
            if (["dense", "replace", "batch12"].includes(family)) {
                if (/^\.(p|status)[01]$/.test(part) && !(family === "batch12" && part.endsWith("1")))
                    return due(key)
                return wait(key)
            }
            return due(key)
        }
        const held = input === "held" ? [1] : [0, 2]
        if (family.startsWith("point") || family === "rear" || family === "computed") {
            const i = family === "point0" ? 0 : family === "point1" || family === "point-2" ? 1 : 2
            return held.includes(i) ? wait(key) : due(key)
        }
        if (family === "includes") return input === "held" ? wait(key) : now(key, true)
        if (family === "last") return input === "held" ? due(key) : wait(key)
        const first = family === "batch12" ? 1 : 0
        const n = family === "batch12" ? 2 : family === "batch00" ? 0 : family === "batch01" ? 1 : 3
        const pending = held.filter(i => i >= first && i < first + n && !(i === 0 && family === "replace"))
        if (part === ".n") return now(key, n)
        if (/^\.(p|status)[01]$/.test(part))
            return pending.includes(first + Number(part.at(-1))) ? wait(key) : due(key)
        if (part === ".has" && input === "held" && n) return now(key, true)
        return pending.length ? wait(key) : due(key)
    }
    return observations.map(rule)
}

function cursorChecks(p) {
    const { id, controls, schedule } = p
    if (id.startsWith("held-final-")) {
        const value = controls.K.value ? "A" : id.includes("-set-") ? 1 : undef
        return [now("r.0.index", 0, "drained"), now("r.0.value", value, "K"),
            now("s.1", "bound", "drained"), now("r.0.index0", 0, "K")]
    }
    if (id.startsWith("rank-"))
        return [id === "rank-2" ? wait("r.0.index", "drained") : now("r.0", "bound", "K"),
            now("r.0.index", 0, "K"), now("r.0.value", "A", "K")]
    if (id === "metadata-close") return [
        now("s.0.last", true, "drained"), wait("s.0.length", "drained"),
        wait("s.0.index", "J"), wait("s.0.length", "J"), wait("t.0", "J"),
        due("t.0", "K"), now("s.0.index", 1, "K"), now("s.0.index0", 1, "K"), now("s.0.length", 2, "K")]
    if (id.startsWith("optional-") && !id.startsWith("optional-key-")) {
        const rank = +(id !== "optional-zero")
        return [wait("s.0.length", "drained"), wait("c.0", "drained"),
            due("n.0", "K"), due("c.0", "K"), now("s.0.index", rank, "K"), now("s.0.length", rank + 1, "K")]
    }
    if (id === "sparse-loop") return [now("s.logical", [undef, undef, "T"], "order")]
    if (id.startsWith("grant-")) return [due("free.0.value", "drained"), due("free.0.index", "K"),
        due("both.0.value", "drained"), due("both.1.value", "drained"), due("both.2", "K"), due("small.0", "K")]
    if (id === "fixed-payload") return [now("one.0.value", "H", "P")]
    if (/^(admission-2-|release-(zero|one|reject)-2-)/.test(id)) return [due("r.0", "K")]
    if (id.startsWith("skip-")) return [wait("r.0.value", "drained"), now("r.0.value", E, "P")]
    return []
}

function special(p) {
    const { id, controls } = p
    if (p.equivalence) return routeChecks(p)
    if (id.startsWith("edge-")) return [now("exact", E), now("receiver", E), now("result", E)]
    if (id.startsWith("insert-")) return [wait("removed.errors"), wait("next.errors")]
    if (id.startsWith("terminal-")) return [
        ...(controls.K ? [wait("first.0", "drained"), wait("exact", "K")] : []),
        now("first.0", "bound", controls.K ? "K" : "drained"),
        wait("first.0.value", controls.K ? "K" : "drained"), now("first.0.value", [E, F], "P"), now("exact", [E, F], "P")]
    if (id.startsWith("flagged-hole-")) return ["visible", "saved", "copy"].flatMap(key =>
        controls.P.delivery === "held" ? [wait(key), now(key, E, "P")] : [now(key, E)])
    if (/^key-(set|delete)-/.test(id)) {
        const assign = id.startsWith("key-set-")
        const check = [now("edit", undef), now("a.n", 3), now("repaired.n", 3),
            ...assign ? [now("first", 7)] : []]
        if (p.schedule.length) check.push(wait("second"), wait("old.has"), wait("old.errors"),
            wait("a.has"), wait("a.errors"), wait("a.data"), wait("old.data"),
            ...assign ? [wait("identity")] : [now("identity", true), wait("first")])
        return check
    }
    if (id.startsWith("save-")) return [...p.schedule.length ? [due("three.0", "K")] : [], now("copyExport", ["T"]), wait("saved.n"), wait("built.n"),
        wait("saved.errors"), wait("built.errors"), wait("saved.has"), wait("built.has"),
        wait("saved.data"), wait("built.data")]
    if (id === "known-input") return [wait("saved.data"), wait("saved.errors"), wait("saved.has"),
        now("saved.n", 3), now("slot", E, "P")]
    if (id.startsWith("child-")) return [wait("independent"), now("independent", 5, "J"),
        ...p.schedule[0] === "J" && !id.includes("-flag-") ? [wait("same", "J")] : []]
    if (id === "audit-revisit") return [wait("edit"), wait("edit", "P"), now("fresh", "T", "P.issue")]
    if (id.startsWith("flat-") && id.endsWith("-held") && p.family === "selections") {
        const form = id.split("-")[1]
        if (form === "two" || form === "child") return [now("b.n", form === "two" ? 2 : 1)]
        if (form === "deep") return [allowed("b.n")]
        if (form === "holes") return [wait("b.n"), due("r.0", "drained")]
    }
    if (p.family === "selections" && id.startsWith("independent-")) return [wait("held", "K")]
    if (id.startsWith("e8-")) return [now("host.count", id.includes("ready-2") ? 1 : 0),
        ...p.schedule.length ? [now("host.count", +id.endsWith("-2"), "K")] : []]
    return cursorChecks(p)
}

// Quiescence covers all outstanding public command answers. It does not demand
// a next() outside the grant, a payload nobody requested, or a fresh callback.
// The exceptions below keep a live input forever, or deliberately leave it
// unused after its role has been eliminated.
function quiescent(p) {
    if (!Object.values(p.controls).some(c => c.delivery === "never")) return true
    return /^(signed-copy-|extra-|failed-(set|delete)-|sort-pending-|search-(success|failure)$|copy-self$|separator-one$|plain-sort$)/.test(p.id)
}

export function declare(p) {
    const checks = new Map()
    const add = row => {
        const key = row[0] + "/" + row[1]
        const old = checks.get(key)
        if (old && old[2] !== row[2]) throw Error(p.id + " conflicting rule at " + key)
        if (!old || old.length < row.length) checks.set(key, row)
    }
    for (const row of p.checks) add(row)
    for (const row of special(p)) add(row)
    if (quiescent(p)) {
        const end = p.schedule.at(-1)
        const finish = (commands = [], phase) => {
            for (const [key, op] of commands) if (!noReceipt.has(op) && !p.discard?.includes(key)) add(due(key, phase))
        }
        finish(p.commands, end ?? "issue")
        finish(p.parked, end ?? "parked.issue")
        for (const [at, commands] of Object.entries(p.after ?? {}))
            finish(commands, at === end ? at + ".issue" : end)
    }
    const cursor = cursorPlan(p)
    return { ...p, ...cursor ? { cursor } : {}, checks: Array.from(checks.values()) }
}

// A delivery changes only the questions with a replacement declaration.
// A committed answer stands through unrelated deliveries and reader close.
// Sync counts describe just the callback that observed them.
export function* obligations(p, phases) {
    const active = new Map()
    for (const phase of phases) {
        for (const [key] of active) if (key.startsWith("sync.")) active.delete(key)
        // A wider grant changes what can be delivered even with the same inputs.
        // Payload and rank dependencies of items already bound are unaffected.
        const commands = phase === "parked.issue" ? p.parked :
            phase.endsWith(".issue") ? p.after?.[phase.slice(0, -6)] :
                phase.endsWith(".before") ? p.before?.[phase.slice(0, -7)] : null
        for (const [, op, reader] of commands ?? []) if (op === "grant")
            for (const [key, row] of active) if (row[2] !== "must-progress" &&
                key.startsWith(reader + ".") && /^\d+$/.test(key.slice(reader.length + 1))) active.delete(key)
        for (const row of p.checks) if (row[0] === phase) {
            const prior = active.get(row[1])
            if (prior?.length === 4 && row.length === 3 && row[2] === prior[2]) continue
            active.set(row[1], row)
        }
        yield [phase, Array.from(active.values())]
    }
}
