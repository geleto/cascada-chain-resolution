// Test-only interface experiment in a fresh process. Exercise the existing
// private constructor, receipt and combiner with the proposed extensions
// in memory. No exported Error class, production routing or module on disk
// is changed. The held use has no pointer to an execution or a source.
import { instrumentRuntime } from "../runtime-transform.js"

export function install() {
    const factory=`
const transformed = Symbol("selected failed use")
const missing = Symbol("unattributed children")
export function diagnostic(value) {
    return value[transformed]?.diagnostic ?? value
}
export function useOf(value,ctx) {
    const entry=value[transformed]
    return entry?.scope===ctx.execution.proofScope ? entry?.read : undefined
}
export function failAs(value,read,ctx) {
    const d=diagnostic(value)
    const scope=ctx.execution.proofScope ??= {}
    const children=value.errors ?? Object.freeze([d])
    return Object.freeze(new CompoundPoisonError(children, {diagnostic:d,scope,read}))
}
`
    return instrumentRuntime([
        ["error.js",[
            ["class CompoundPoisonError extends PoisonError {",factory+"\nclass CompoundPoisonError extends PoisonError {"],
            ["constructor(leaves) {",`constructor(leaves,entry) {
        if (entry) {
            const d=entry.diagnostic
            super("Multiple Errors",d.errorContext,d.kind)
            this.name="CompoundPoisonError"
            this.errors=leaves
            this[transformed]=entry
            return
        }
        globalThis.countHandoff("children",leaves.length)`],
            ["this.errors = Object.freeze(leaves)",`this.errors = Object.freeze(leaves)
        this[missing]=leaves.some(leaf=>leaf.errorContext===undefined)`],
            ["if (reason.errorContext !== undefined || operationContext.errorContext === undefined) return reason",
                `const d=diagnostic(reason)
        if (reason!==d) {
            const read=useOf(reason,operationContext)
            const entered=createPoisonError(d,operationContext,kind)
            return !read ? entered : d===entered ? reason : failAs(entered,read,operationContext)
        }
        if (reason.errorContext !== undefined || operationContext.errorContext === undefined) return reason`],
            ["if (reason.errors.every(error => error.errorContext !== undefined)) return reason",
                "if (!reason[missing]) return reason\n            globalThis.countHandoff('attribution',reason.errors.length)"],
            ["for (const error of errors) {","for (const input of errors) {\n        const error = diagnostic(input)"],
            ["function addLeaf(error) {","function addLeaf(error) {\n        globalThis.countHandoff('combine',1)"]
        ]],
        ["observations.js",[["if (!this.errors && errorUtils.isPoisonError(result)) result = true",
            "if (errorUtils.isPoisonError(result)) result = this.errors ? errorUtils.diagnostic(result) : true"]]],
        ["error-evidence.js",[["pending.delete(result);","pending.delete(result); evidence.use = undefined;"]]],
        ["execution.js",[
            ["this.#pendingResultRejectors.add(reject)","this.#pendingResultRejectors.add(reject)\n        globalThis.countHandoff('register',1)"],
            ["return () => this.#pendingResultRejectors.delete(reject)",
                "return () => {globalThis.countHandoff('unregister',1);this.#pendingResultRejectors.delete(reject)}"]
        ]]
    ])
}
