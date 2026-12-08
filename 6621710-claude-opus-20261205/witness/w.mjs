// Shared helpers for the standalone witnesses. Usage: node witness/<file>.mjs <checkout path>
import { pathToFileURL } from "node:url"
import path from "node:path"

const root = process.argv[2]
if (!root) { console.error("usage: node <witness> <checkout path>"); process.exit(2) }
export const r = await import(pathToFileURL(path.join(root, "src/index.js")).href)
const { OrderedThenable } = await import(pathToFileURL(path.join(root, "test/ordered-thenable.js")).href)
export const ctxOf = label => ({ execution: new r.Execution(), errorContext: label })
export const turns = async n => { for (let i = 0; i < n; i++) await new Promise(res => setImmediate(res)) }
export const M = { mutationScopeDepth: 0 }

// A held input delivered as a native Promise or an OrderedThenable; ready/sync forms bypass the wait.
export function held(kind) {
    if (kind === "native") {
        const d = Promise.withResolvers()
        d.promise.catch(() => {})
        return { input: d.promise, resolve: v => d.resolve(v), reject: e => d.reject(e) }
    }
    const t = new OrderedThenable()
    return { input: t, resolve: v => t.resolve(v), reject: e => t.reject(e) }
}

export function box(result) {
    const b = { done: false }
    if (result && typeof result.then === "function") result.then(v => { b.done = true; b.v = v }, e => { b.done = true; b.v = e; b.rejected = true })
    else { b.done = true; b.v = result }
    return b
}
export const show = b => !b.done ? "<pending>" : b.rejected ? "REJECT " + (b.v?.message ?? b.v) : fmt(b.v)
export function fmt(v) {
    if (v instanceof Error) return "Error(" + v.message + ")"
    if (Array.isArray(v)) { const p = []; for (let i = 0; i < v.length; i++) p.push(i in v ? fmt(v[i]) : "_"); return "[" + p.join(",") + "]" }
    return String(v)
}
export function cpu() { const u = process.cpuUsage(); return (u.user + u.system) / 1000 }
export function quadratic(n) { const t = cpu(); let x = 0; for (let i = 0; i < n * 40; i++) for (let j = 0; j < n * 40; j++) x += i ^ j; return cpu() - t + (x & 0) }

let failed = false
export function check(label, actual, expected) {
    const ok = actual === expected
    if (!ok) failed = true
    console.log(`${ok ? "ok  " : "FAIL"} ${label}: ${actual}${ok ? "" : ` (expected ${expected})`}`)
}
export function finish() { process.exitCode = failed ? 1 : 0 }
