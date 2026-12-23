// No kernel imports here. A model or another runtime can consume the expanded records.
export const modes = ["Complete", "Stream", "Scatter"]
export const routes = ["direct", "move", "select"]
export const hole = { $: "hole" }, undef = { $: "undefined" }
export const error = name => ({ error: name })
export const from = (name, ...path) => ({ from: name, path })
export const input = name => ({ control: name })
export const held = value => ({ delivery: "held", value })
export const reject = (name = "E") => ({ delivery: "reject", value: error(name) })
export const never = { delivery: "never" }
export const K = input("K"), J = input("J"), P = input("P")
export const E = error("E"), F = error("F")
export const now = (name, value, at = "issue") => [at, name, "must-progress", value]
export const wait = (name, at = "issue") => [at, name, "must-wait"]
export const allowed = (name, at = "issue") => [at, name, "may-wait"]
export const facts = (holder, prefix = holder) => [
    [prefix + ".n", "read", holder, "length"], [prefix + ".has", "has", holder],
    [prefix + ".errors", "errors", holder], [prefix + ".data", "export", holder]
]

export const plan = "docs/array-rewrite-plan-claude.md"
export const views = "docs/array-iteration-views.md"
export const scatter = "docs/array-scatter.md"
export const assignment = "docs/array-scatter-assignment.md"
export const methods = "docs/array-method-additions.md"
export const typed = "docs/array-typed-thenables.md"
export const recovery = "docs/array-recovery.md"
export const spec = "docs/array-method-specification.md"

export function program(id, source, clause, initial, commands, target, checks, extra = {}) {
    // A scheduled example value is no proof about an unresolved use.
    // Prompt 1 expands these input classes in the context of each argument.
    const controls = Object.fromEntries(Object.entries(extra.controls ?? {}).map(([key, c]) =>
        [key, { ...c, domain: c.domain ?? (["held", "reject", "never"].includes(c.delivery) ?
            ["valid", "invalid", "failure"] : ["delivered"]) }]))
    const schedule = Object.entries(controls)
        .filter(([, c]) => ["held", "reject"].includes(c.delivery)).map(([name]) => name)
    return { id, source, clause, initial: { a: initial }, commands, schedule,
        checks, target, modes, routes, ...extra, controls }
}

// Target-only descriptions must never be run through a superficially similar incumbent method.
export function target(id, source, clause, setup, check, control, phase, extra = {}) {
    return { id, source, clause, setup, target: check, control, phase, ...extra }
}
