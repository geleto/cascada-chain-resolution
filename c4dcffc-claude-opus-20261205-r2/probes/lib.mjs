// Shared probe helpers. SRC env var selects the kernel checkout (default: the audited clone).
import { pathToFileURL } from "node:url"
import path from "node:path"
import util from "node:util"

const SRC = process.env.SRC ?? "C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/c4dcffc-claude-opus-20261205-r2/src-clone"
export const r = await import(pathToFileURL(path.join(SRC, "src/index.js")).href)
const ot = await import(pathToFileURL(path.join(SRC, "test/ordered-thenable.js")).href)
export const { OrderedThenable, ready, rejected } = ot
export const MODES = Object.values(r.CHAIN_MODE)
export const MODE_NAME = Object.fromEntries(Object.entries(r.CHAIN_MODE).map(([k, v]) => [v, k]))

export const context = (label = "probe") => ({ execution: new r.Execution(), errorContext: label })
export const turn = () => new Promise(resolve => setImmediate(resolve))
export async function turns(n = 3) { for (let i = 0; i < n; i++) await turn() }

// A held control in one of four delivery forms. settle() fixes the outcome.
// kind: ready | sync | native | ordered. For ready/sync the outcome must be known up front.
export function control(kind, outcome) {
    // outcome: { value } or { error }
    if (kind === "ready") return { input: outcome.error ?? outcome.value, settle() {} }
    if (kind === "sync") return { input: outcome.error ? rejected(outcome.error) : ready(outcome.value), settle() {} }
    if (kind === "native") {
        const d = Promise.withResolvers()
        d.promise.catch(() => {})
        return { input: d.promise, settle() { outcome.error ? d.reject(outcome.error) : d.resolve(outcome.value) } }
    }
    if (kind === "ordered") {
        const t = new OrderedThenable()
        return { input: t, settle() { outcome.error ? t.reject(outcome.error) : t.resolve(outcome.value) } }
    }
    throw new Error("kind " + kind)
}
export const KINDS = ["ready", "sync", "native", "ordered"]

// Track a kernel result without holding a managed value: settle state + formatted value.
export function track(result, format = fmt) {
    const box = { done: false, value: undefined }
    if (result !== null && (typeof result === "object" || typeof result === "function") && typeof result.then === "function") {
        result.then(v => { box.done = true; box.value = format(v) }, e => { box.done = true; box.value = "REJECT:" + format(e) })
    } else { box.done = true; box.value = format(result) }
    return box
}
export const show = box => box.done ? box.value : "<pending>"

export function fmt(v, seen = new Set()) {
    if (v instanceof Error) {
        const kind = v.kind ? v.kind + ":" : ""
        if (v.errors) return "Err{" + [...v.errors].map(e => fmt(e, seen)).sort().join("|") + "}"
        return "Err(" + kind + rootMessage(v) + ")"
    }
    if (Array.isArray(v)) {
        if (seen.has(v)) return "<cycle>"
        seen.add(v)
        const parts = []
        for (let i = 0; i < v.length; i++) parts.push(i in v ? fmt(v[i], seen) : "_")
        seen.delete(v)
        return "[" + parts.join(",") + "]"
    }
    if (v && typeof v === "object") {
        if (seen.has(v)) return "<cycle>"
        seen.add(v)
        const s = "{" + Object.keys(v).map(k => k + ":" + fmt(v[k], seen)).join(",") + "}"
        seen.delete(v)
        return s
    }
    if (typeof v === "string") return v
    return String(v)
}
function rootMessage(e) {
    let c = e
    while (c && c.cause instanceof Error) c = c.cause
    return c?.message ?? e.message
}
export const inspect = v => util.inspect(v, { depth: 4 })
export const poisonE = (ctx, msg = "E") => r.validationError(msg, ctx, r.ERROR_KIND.OperationInputFailed)
export function watchdog(ms, label) {
    const t = setTimeout(() => { console.log("WATCHDOG", label); process.exit(3) }, ms)
    t.unref()
    return t
}
