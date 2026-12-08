// Review-only probe helpers. SRC selects the tree (default: frozen clone of 3f8f77a3).
import { pathToFileURL } from "node:url"
export const SNAP = "C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/3f8f77a3-claude-opus-20261201/src-clone"
export const SRC = process.env.SRC ?? SNAP
export const r = await import(pathToFileURL(SRC + "/src/index.js"))
export const { OrderedThenable } = await import(pathToFileURL(SRC + "/test/ordered-thenable.js"))
export const M = { mutationScopeDepth: 0 }
export const HELD = Symbol("held")
export const tick = () => new Promise(setImmediate)
export async function drain(n = 8) { for (let i = 0; i < n; i++) await tick() }
export const MODES = ["Complete", "Sequential", "Unordered"]
export function ctxOf(label = "probe") { return { execution: new r.Execution(() => {}), errorContext: label } }
export function deferred() { const d = Promise.withResolvers(); d.promise.catch(() => {}); return d }
export function poison(msg, ctx) { return r.createPoisonError(new Error(msg), ctx, r.ERROR_KIND.OperationInputFailed) }
export async function peek(p) { return Promise.race([Promise.resolve(p).then(v => v, e => ({ rejected: e })), tick().then(() => HELD)]) }
export function errSet(e) {
    const leaves = e instanceof r.CompoundPoisonError ? e.errors : [e]
    return [...new Set(leaves.map(rootCause))].sort().join("|")
}
function rootCause(leaf) {
    let c = leaf, g = 0
    while (r.isPoisonError(c) && c.cause !== undefined && c.cause !== c && g++ < 20) c = c.cause
    if (c && !r.isPoisonError(c) && c instanceof Error) return c.message
    return "K" + leaf?.kind
}
export function canon(v, seen = new Set()) {
    if (v === HELD) return "HELD"
    if (v && typeof v === "object" && "rejected" in v && Object.keys(v).length === 1) return "REJ<" + (r.isPoisonError(v.rejected) ? errSet(v.rejected) : String(v.rejected?.message)) + ">"
    if (r.isPoisonError(v)) return "E<" + errSet(v) + ">"
    if (typeof v === "symbol") return "sym"
    if (v === undefined) return "u"
    if (v === null) return "null"
    if (typeof v === "string") return JSON.stringify(v)
    if (typeof v === "number") return Object.is(v, -0) ? "-0" : String(v)
    if (typeof v === "boolean" || typeof v === "bigint") return String(v)
    if (typeof v === "function") return "fn"
    if (seen.has(v)) return "cyc"
    seen.add(v)
    if (Array.isArray(v)) return "[" + Array.from({ length: v.length }, (_, i) => i in v ? canon(v[i], seen) : "_").join(",") + "]"
    if (v instanceof Error) return "NE<" + v.message + ">"
    return "{" + Object.keys(v).sort().map(k => k + ":" + canon(v[k], seen)).join(",") + "}"
}
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }
