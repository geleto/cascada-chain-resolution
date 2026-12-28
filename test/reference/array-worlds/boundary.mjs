// Sparse boundary witnesses can have 4,294,967,295 slots. The boundaries
// partition the receiver into runs with uniform presence and structural loss.
// A point write splits its run. A count needs just one slot per surviving run.
// The payload may still vary at every position.
import { M, cell, damage, entries, hole, occupied, visible } from './data.mjs'
import { ARRAY, NUMBER, Site, asUse, failed, report } from './uses.mjs'
import { firstGroups, occurrence, resizeTokens, union } from './tokens.mjs'
import { extent, target } from './points.mjs'

const blocked = a => failed(a) ? a : a.status
const block = (a,status) => ({...a, status, baseline:a})
function boundaries(n, cuts) {
    return [...new Set([0,n,...cuts.filter(i => i>0 && i<n)])].sort((a,b) => a-b)
}

export function sparse(input, policy = 'ordered', tokens = [], rejects = []) {
    const n = input.length
    const values = new Map(entries(input).map(([k,v]) => [+k,v]))
    const cuts = boundaries(n,[...values.keys()].flatMap(i => [i,i+1]))
    return { length:n, policy, tokens, rejects, cuts, status:null, slot:i =>
        cell(values.has(i) ? values.get(i) : hole, 'sparse.' + i) }
}

export function peek(a, i, limit = M) {
    if (blocked(a)) return blocked(a)
    if (i < -limit || i >= limit) return undefined
    if (i < 0) i += a.length
    return i >= 0 && i < a.length ? visible(a.slot(i)) : undefined
}

export function sparseCount(a, policy = a.policy) {
    if (blocked(a)) return blocked(a)
    const groups = firstGroups(a.tokens)
    if (policy !== 'ordered') {
        const losses = groups.flatMap(g => g.causes)
        let first = groups[0]?.gap
        for (const i of a.cuts.slice(0,-1)) {
            const { loss } = a.slot(i)
            if (loss) {
                losses.push(loss)
                first = Math.min(first ?? i,i)
            }
        }
        if (losses.length) return policy === 'prefix' ? first+1 : asUse(report(losses),NUMBER)
    }
    return a.length + groups.length + Number(!!a.rejects.length && !groups.some(g => g.gap === a.length))
}

// D30 at the physical endpoint. A signed point may miss at M, even when
// every canonical bracket address fits.
export function sparseWrite(a, raw, payload, { signed = false, dense = false, limit = M, source = 'write' } = {}) {
    if (blocked(a)) return dense ? blocked(a) : a
    const site = new Site(source), n = a.length
    const { key,index,hit } = target(n,raw,!signed && !dense,limit,site)
    const rejects = dense ? [] : [...a.rejects]
    const before = i => dense ? { ...a.slot(i), present:true } : a.slot(i)
    if (failed(key)) {
        if (key.skip) return dense ? asUse(key,ARRAY) : { ...a, rejects:[...rejects,report([key])] }
        if (signed || dense || n < limit) rejects.push(report([key]))
        return { ...a, rejects, slot:j => damage([key],[before(j)],'slot.'+j,false,site) }
    }
    if (!hit) {
        rejects.push(site.failure('PropertyValidation','bounds:'+key))
        return { ...a, rejects, slot:before }
    }
    return { ...a, rejects, cuts:boundaries(n,[...a.cuts,index,index+1]),
        slot:j => j === index ? cell(payload,source) : before(j) }
}

export function sparseRepair(a, limit = M) {
    if (failed(a)) return a
    if (a.status) a = a.baseline
    let b = a.rejects.length ? { ...a, rejects:[] } : a
    while (b.length < limit && b.tokens.length) {
        const old = b
        const { gap:i, ids, causes } = firstGroups(old.tokens)[0]
        const stored = report(causes)
        b = { ...old, length:old.length+1,
            cuts:boundaries(old.length+1,[i,i+1,...old.cuts.map(j => j < i ? j : j+1)]),
            slot:j => j === i ? cell(stored,'repair') : old.slot(j < i ? j : j-1),
            tokens:old.tokens.filter(t => !ids.includes(t.id)).map(t => ({...t,gap:t.gap+1})) }
    }
    return b
}

export function sparseReverse(a) {
    if (blocked(a)) return a
    const n = a.length
    const writes = a.cuts.slice(0,-1).some((i,k) =>
        (i !== n-1-i || a.cuts[k+1] > i+1) && occupied(a.slot(i)))
    if (!writes && !a.tokens.some(t => t.gap !== n-t.gap)) return a
    return { ...a, slot:i => a.slot(n - i - 1), cuts:a.cuts.toReversed().map(i => n-i),
        tokens:a.tokens.toReversed().map(t => ({...t,gap:n-t.gap})) }
}

export function sparseResize(a, raw, { limit = M, source = 'length', name = 'length' } = {}) {
    if (blocked(a)) return a
    const site = new Site(source)
    const plan = extent(a.length,name,raw,limit,site)
    if (!plan) return a
    const { grow, trim, length, error } = plan
    if (error) {
        if (error.skip) return { ...a, rejects:[...a.rejects,report([error])] }
        if (grow || !a.length) {
            const tokens = [...a.tokens,...occurrence(Symbol(source),error,a.length)]
            return { ...a, tokens }
        }
        return { ...a, slot:i => damage([error],[a.slot(i)],'trim.'+i,true,site) }
    }
    if (length > limit) return block(a,site.failure('ArrayCapacityExceeded'))
    const tokens = trim ? union(a.tokens.map(t => ({...t,gap:Math.min(t.gap,length)})))
        : grow ? a.tokens : resizeTokens(a.tokens,length)
    return { ...a, length, tokens, rejects:!length && !grow && !trim ? [] : a.rejects,
        slot:i => i < a.length ? a.slot(i) : cell(hole,'new.'+i), cuts:boundaries(length,a.cuts) }
}

// Each output counts its actual positions. A local proof has no use for
// discarded payloads. A failed operation can still owe its control causes.
export function overflow(width, site, limit = M, required = []) {
    if (width > limit) return report([site.failure('ArrayCapacityExceeded'), ...required],site)
    return null
}

export function sparsePush(a, args, site, limit = M) {
    if (blocked(a)) return { result:blocked(a), after:a }
    const n = a.length + args.length
    const status = overflow(n,site,limit)
    if (status) return { result:asUse(status,NUMBER), after:block(a,status) }
    // The old end already separates the first append from its predecessor.
    const cuts=a.cuts.slice()
    for (let i=1;i<args.length;i++) {
        if ((args[i]===hole)!==(args[i-1]===hole)) cuts.push(a.length+i)
    }
    if (args.length) cuts.push(n)
    return { result:n, after:{ ...a, length:n, cuts,
        slot:i => i < a.length ? a.slot(i) : cell(args[i-a.length],'push') } }
}

// Factor the unchanged leading holes from a tail witness. Evaluate only the
// last one or two cells by ordinary L0 and test the full *output* width.
export function attachTail(a, keep, tail, site, limit = M, dense = false, required = []) {
    if (blocked(a)) return dense ? blocked(a) : a
    const length = keep + tail.length
    const error = overflow(length,site,limit,required)
    if (error) return dense ? asUse(error,ARRAY) : block(a,error)
    return { ...a, length, rejects:dense ? [] : a.rejects,
        cuts:boundaries(length,[...a.cuts.filter(i => i < keep),...tail.cells.map((_,i) => keep+i)]),
        tokens:[...a.tokens.filter(t => t.gap < keep),
            ...tail.tokens.map(t => ({...t,gap:t.gap+keep}))],
        slot:i => i < keep ? dense ? { ...a.slot(i),present:true } : a.slot(i) : tail.cells[i-keep] }
}
