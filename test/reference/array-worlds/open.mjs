// Finite push-only grammar. An issuer is a list of contributions in issuance
// order. Nested lists add ceilings, never a new allowance on the parent.
// The caller supplies alternatives for what each open position can still do.
import { M, version } from './data.mjs'
import { run } from './index.mjs'
import { worlds } from './worlds.mjs'
import { failed } from './uses.mjs'
import { effects, traversal } from './traversal.mjs'

export const OMIT = 0, APPEND = 1, MISSING = 2
export const omit = {kind:OMIT}
export const append = value => ({kind:APPEND,value})
export const missing = value => ({kind:MISSING,value})

export function contribute(a, event, source = 'issuer', limit = M, ordinal) {
    if (event.kind === OMIT) return a
    const out = run(a,'push',[event.value],{source,limit,ordinal})
    if (!out.changed || out.fault || event.kind === APPEND) return out.after
    const cells = out.after.cells.slice()
    cells[a.length] = { ...cells[a.length], loss:event.value }
    return version(out.after,{cells})
}

export function openings(a, tree, domains) {
    return worlds(domains,controls => {
        let issued = a, ordinal = a.step
        function apply(node) {
            const n = issued.length
            for (const entry of node.events) {
                if (typeof entry !== 'string') {
                    if (!apply(entry)) return false
                    continue
                }
                const event = controls[entry]
                issued = contribute(issued,event,entry,M,++ordinal)
            }
            return issued.length-n <= node.maximumCount
        }
        if (!apply(tree)) return null
        const remaining = tree.maximumCount - (issued.length-a.length)
        if (failed(controls.scope)) issued = version(issued,{status:controls.scope,baseline:issued})
        return { issued, remaining }
    }).filter(row => row.result)
}

// A required one-for-one copy of the logical traversal. Refusal fails the
// target once. Stored values are ordinary payloads, even for marker bindings.
export function loopCopy(a, output, options = {}) {
    const { limit = M, source = 'loop' } = options
    const result = effects(traversal(a),options)
    if (result.targets.length) return contribute(output,missing(result.targets[0]),source,limit)
    // Each body issues a separate append. A later capacity failure retains
    // earlier commits in its repair baseline, even within the same loop.
    for (const body of result.bodies) output = contribute(output,append(body),source,limit)
    return output
}
