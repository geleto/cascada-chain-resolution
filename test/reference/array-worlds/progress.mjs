// Sufficient progress rules shared by the explicit programs and public
// projections. Apply only after testing agreement (including failures).
import { Sequence, numeric, query, read, visible } from './data.mjs'
import { Site, failed } from './uses.mjs'
import { flatBounds } from './expand.mjs'

const common = supports => supports.length && supports[0].some(label =>
    supports.every(row => row.includes(label)))
const obstructs = c => Boolean(c.flag || c.loss || query(c.data))

export function jointCopy(operations) {
    // Successful recovery with a retained gap or rejection has its own
    // proof. Failed alternatives were already checked for agreement.
    const healthy = operations.filter(({action,owner}) =>
        !action.fault && !action.veto && owner instanceof Sequence && !owner.status &&
        !owner.tokens.length && !owner.rejects.length)
    if (!healthy.length) return false
    const supports = healthy.map(({owner}) => owner.cells.flatMap((c,i) =>
        obstructs(c) ? ['slot.'+i,'source.'+c.source] : []))
    if (common(supports)) return false
    // A subsequent selection can discard a guarantee from the whole
    // receiver. Count cropped positions as well as overwritten slots.
    // Compare each layout's erasure budget with its own predecessor.
    // The largest overwrite can belong to a different, longer layout.
    return healthy.some(({action,owner}) => {
        const erased = action.writes.length + action.before.length - owner.length
        return action.before.cells.filter(obstructs).length <= erased
    })
}

export function jointSearch(operations) {
    return !common(operations.map(({action:{before:a},args:[needle,start]}) => {
        const offset = numeric(start,new Site('from'))
        if (failed(offset) || failed(a)) return []
        const k = Math.trunc(offset) || 0
        const from = k < 0 ? Math.max(a.length+k,0) : k
        return a.cells.flatMap((c,i) => {
            const x = read(a,i)
            const hit = x === needle || Number.isNaN(x) && Number.isNaN(needle)
            return i>=from && hit ? ['slot.'+i,'tag.'+c.tag] : []
        })
    }))
}

// At depth zero, one or failure the two-level walk is exact. Beyond
// that boundary a further expansion has no known maximum width.
// Preserve independent leading positions and unbounded rear deliveries.
export function depthLimits(operations) {
    const depth = operations[0].args[0]
    if (operations.every(o => Object.is(o.args[0],depth) || failed(depth) && failed(o.args[0]))) return
    const limits = operations.map(({action:{before},args:[arg]}) => {
        if (!(before instanceof Sequence) || before.status || arg===undefined) return
        const n = numeric(arg,new Site('depth'))
        if (failed(n) || !(n>=2)) return
        const bounds = flatBounds(before)
        if (bounds.head!==undefined) return bounds
    })
    if (limits.some(Boolean)) return limits
}
export const deeperCount = operations => Boolean(depthLimits(operations))

// An exact list may establish an additional binding or field only by
// walking through a deeper child. That proof remains optional in L1.
export function depthWait(limits,items,end) {
    const before = limits.some((b,i) => b && !(items[i].source.index0 < b.head))
    const after = limits.some((b,i) => b && !(items[i].source.revindex0 < b.tail))
    const held = before && (after || end < Number.MAX_SAFE_INTEGER)
    return field => {
        if (held || field==='length') return true
        if (['index','index0','first'].includes(field)) return before
        if (field==='errorPosition') return before && items.some(i => !i.cell)
        if (['revindex','revindex0','last'].includes(field)) return after
        return false
    }
}

// Fold from the first varying input length. A single binding clamp is
// exact. At the second, project each position across the preceding widths,
// retaining the interval of possible *original* indexes at that position.
function widened(sources,cuts,point,want) {
    const widths = [...new Set(sources.map(a => a.length))]
    if (widths.length < 2) return false
    const hull = spans => [Math.min(...spans.map(s => s[0])),Math.max(...spans.map(s => s[1]))]
    let lists = widths.map(n => Array.from({length:n},(_,i) => [i,i]))
    let breaks = 0
    for (const cut of cuts) {
        const lengths = lists.map(l => l.length)
        const lo = Math.min(...lengths), hi = Math.max(...lengths)
        breaks += new Set(cut.map(Math.abs).filter(i => lo < i && i < hi)).size
        if (breaks < 2) {
            lists = lists.map(l => l.slice(...cut))
        } else {
            const spans = Array.from({length:hi},(_,i) => hull(lists.map(l => l[i]).filter(Boolean)))
            lists = Array.from({length:hi-lo+1},(_,i) => spans.slice(0,lo+i).slice(...cut))
        }
    }
    if (breaks < 2) return false
    // Ask whether the interval admits the opposite Boolean. A whole
    // query needs all slots healthy together in one permitted width.
    const opposite = new Set()
    for (const a of sources) for (const [i,c] of a.cells.entries()) {
        const obstructed = (point===undefined && Boolean(c.loss)) || Boolean(query(visible(c)))
        if (obstructed !== want) opposite.add(i)
    }
    const possible = ([low,high]) => {
        for (let i=low;i<=high;i++) if (opposite.has(i)) return true
        return false
    }
    if (point===undefined) return lists.some(l => want ? l.every(possible) : l.some(possible))
    const candidates = lists.map(l => l.at(point)).filter(Boolean)
    if (want && candidates.length < lists.length) return true
    return candidates.length > 0 && possible(hull(candidates))
}

export function losesBoolean(chains,want) {
    const start = chains[0].steps.findIndex((op,i) =>
        chains.some(c => c.steps[i].action.before.length !== op.action.before.length))
    if (start<0 || start+1===chains[0].steps.length) return false
    const groups = new Map()
    const bound = value => {
        const n = numeric(value,new Site('cut'))
        return failed(n) ? n : Math.trunc(n) || 0
    }
    for (const {steps,point} of chains) {
        const a = steps[start].action.before
        if (!(a instanceof Sequence) || a.status || failed(point)) continue
        if (point===undefined && steps.at(-1).action.result.tokens?.length) continue
        const cuts = steps.slice(start).map(({args:[from,end]}) =>
            [bound(from), end===undefined ? Infinity : bound(end)])
        // Failed controls have their own concrete recovery. Never borrow
        // their marked cells as ordinary siblings of a successful cut.
        if (cuts.some(c => c.some(failed))) continue
        const loss = a.cells.flatMap((c,i) => c.loss ? [i] : [])
        const key = [point,loss,...cuts].join('/')
        if (!groups.has(key)) groups.set(key,{sources:new Set(),cuts,point})
        groups.get(key).sources.add(a)
    }
    for (const {sources,cuts,point} of groups.values()) {
        if (widened([...sources],cuts,point,want)) return true
    }
    return false
}
