// Shared helpers for Claude's Array sweep probes. Public API only.
// Usage: import * as h from "./lib.mjs"; h.r is the kernel's public index.
import { pathToFileURL } from "node:url"
import path from "node:path"

const CHECKOUT = process.env.CASCADA_CHECKOUT ?? process.cwd()
export const r = await import(pathToFileURL(path.join(CHECKOUT, "src/index.js")).href)
const ot = await import(pathToFileURL(path.join(CHECKOUT, "test/ordered-thenable.js")).href)
export const { OrderedThenable, ready, rejected } = ot
export const MODES = { Complete: r.CHAIN_MODE.Complete, Sequential: r.CHAIN_MODE.Sequential, Unordered: r.CHAIN_MODE.Unordered }
export const MODE_NAME = Object.fromEntries(Object.entries(MODES).map(([k, v]) => [v, k]))

export function context(label = "claude-probe") {
    return { execution: new r.Execution(), errorContext: label }
}
export const poison = (message, ctx) => r.validationError(message, ctx, r.ERROR_KIND.OperationInputFailed)
export const turn = () => new Promise(resolve => setImmediate(resolve))
export async function turns(n = 3) { for (let i = 0; i < n; i++) await turn() }

// Synchronous classification of an already returned value.
export function now(value, ctx, names = {}) {
    if (r.isPending(value, ctx)) return "pending"
    return describe(value, names)
}
export function describe(value, names = {}, seen = new Set()) {
    if (r.isPoisonError(value)) {
        for (const [name, e] of Object.entries(names)) if (value === e) return name
        if (value instanceof r.CompoundPoisonError)
            return "compound[" + value.errors.map(e => describe(e, names, seen)).sort().join(",") + "]"
        return `poison(${value.kind}:${value.message})`
    }
    if (value instanceof Error) return `native-error(${value.message})`
    if (Array.isArray(value)) {
        if (seen.has(value)) return "<cycle>"
        seen.add(value)
        const out = []
        for (let i = 0; i < value.length; i++) out.push(i in value ? describe(value[i], names, seen) : "<hole>")
        seen.delete(value)
        return "[" + out.join(",") + "]"
    }
    if (value && typeof value === "object") { try { return JSON.stringify(value) } catch { return "<object>" } }
    return value === undefined ? "undefined" : typeof value === "string" ? value : String(value)
}

// Await with a watchdog. A timeout alone never proves a stall; callers pair it
// with a manual-supply control.
export async function settle(value, ctx, names = {}, ms = 2000) {
    if (!r.isPending(value, ctx)) return describe(value, names)
    let timer
    const watchdog = new Promise(resolve => { timer = setTimeout(() => resolve("<still-pending>"), ms) })
    try {
        const result = await Promise.race([Promise.resolve(value).then(v => describe(v, names), e => "rejected:" + describe(e, names)), watchdog])
        return result
    } finally { clearTimeout(timer) }
}

export function control(timing, ctx) {
    // Returns { value, resolve(v), reject(e) } for a held input in the given timing.
    if (timing === "ordered") {
        const t = new OrderedThenable()
        return { value: t, resolve: v => t.resolve(v), reject: e => t.reject(e) }
    }
    if (timing === "native") {
        const d = Promise.withResolvers()
        d.promise.catch(() => {})
        return { value: d.promise, resolve: d.resolve, reject: d.reject }
    }
    throw new Error("control() is for held timings")
}

export function immediate(timing, outcome) {
    // outcome: { ok: value } or { err: poison }
    if (timing === "ready") return "ok" in outcome ? outcome.ok : outcome.err
    if (timing === "sync") return "ok" in outcome ? ready(outcome.ok) : rejected(outcome.err)
    throw new Error("immediate() is for ready/sync")
}

export class Log {
    lines = []
    add(...parts) { const line = parts.join(" "); this.lines.push(line); return line }
    print() { console.log(this.lines.join("\n")) }
}
