import { BOOLEAN, NUMBER, asUse, combine, disjoint, failed, report } from './uses.mjs'
import { copy, dense, join, nativeExport, numeric, textOf, visible } from './data.mjs'
import { cuts, partition, redistribute } from './tokens.mjs'

export function search(ctx) {
    const { a, name, args, site } = ctx
    const includes = name === 'includes'
    const rear = name === 'lastIndexOf' || name === 'lastOffsetOf'
    const needle = args[0]
    const miss = includes ? false : -1
    const resultDomain = includes ? BOOLEAN : NUMBER
    const bounds = name !== 'lastOffsetOf' && args.length > 1 ? [numeric(args[1], site)] : []
    const [start] = bounds
    if (failed(start)) {
        // With a gap the start can change the result for *every* healthy
        // needle. On clean data a known mismatch can discharge the start.
        if (a.tokens.length) return ctx.answer(asUse(start, resultDomain))
        const any = a.cells.some(c => (includes || c.present) &&
            (failed(compare(c)) || compare(c)))
        return ctx.answer(any ? combine([start, needle], resultDomain, site) : miss)
    }
    const interval = cuts(a.length, name, bounds)
    const { moved, inside } = partition(a.cells, a.tokens, interval)
    const obstruction = []
    for (let k = 0; k < moved.length; k++) {
        const j = rear ? moved.length - k - 1 : k
        const c = moved[j]
        if (!includes && !c.present) continue
        const comparison = compare(c)
        if (failed(comparison)) {
            if (!includes) return ctx.answer(asUse(comparison, NUMBER))
            obstruction.push(comparison)
        } else if (comparison) {
            const index = interval[0].i + j
            return ctx.answer(includes ? true : name === 'lastOffsetOf' ? a.length - 1 - index : index)
        }
    }
    const gap = report(inside.flatMap(t => t.causes),site)
    return ctx.answer(combine([...obstruction, gap], resultDomain, site) || miss)

    function compare(c) {
        const value = visible(c)
        if (!c.loss && !c.flag && disjoint(value, needle)) return false
        if (failed(needle) || failed(value)) return combine([value, needle], resultDomain, site)
        return value === needle || (includes && Number.isNaN(value) && Number.isNaN(needle))
    }
}

export function scalarResult(ctx) {
    const { a, name, args, site } = ctx
    if (name === 'lengthAtLeast') {
        const n = numeric(args[0], site)
        return ctx.answer(failed(n) ? asUse(n, BOOLEAN) : a.length >= n)
    }
    return ctx.answer(join(a, name === 'join' ? args[0] : undefined, site))
}

// Host outcomes are finite declarations. L0 never calls a user function.
// Native stable sort chooses the required comparison sequence on these labels.
export const ascending = { order: 1 }
export const descending = { order: -1 }
export const throwing = { throws: true }
export const invalidResult = { invalid: true }
export const equal = { order: 0 }

export function sort(ctx) {
    const { a, name, args: [cmp], site } = ctx
    const holes = [], undef = [], values = []
    for (const c of a.cells) {
        if (!c.present) holes.push(c)
        else if (visible(c) === undefined) undef.push(c)
        else values.push(c)
    }
    let ordered = values
    if (values.length > 1) {
        if (failed(cmp)) return cmp.skip ? ctx.veto([cmp]) : ctx.block(cmp)
        if (cmp !== undefined && ![ascending, descending, throwing, invalidResult, equal].includes(cmp)) {
            return ctx.block(site.failure('NotAFunction'))
        }
        let keys
        if (cmp === undefined) {
            keys = values.map(c => textOf(visible(c), site))
            const failure = report(keys,site)
            if (failure) return ctx.block(failure)
        } else {
            keys = nativeExport(copy(a, values),ctx)
            if (failed(keys)) return ctx.block(keys)
        }
        const order = values.map((_, i) => i)
        try {
            order.sort((i, j) => {
                const x = keys[i], y = keys[j]
                if (cmp === undefined) return x < y ? -1 : x > y ? 1 : 0
                site.actions.push({ call: 'compare', args: [x, y] })
                if (cmp.throws) throw site.failure('ControlledCallbackFailed')
                if (cmp === equal) return 0
                let result
                try {
                    if (!cmp.invalid) result = cmp === ascending ? x - y : y - x
                } catch {
                    throw site.failure('ControlledCallbackFailed')
                }
                if (typeof result !== 'number') throw site.failure('InvalidCallbackResult')
                return result
            })
        } catch (e) {
            if (!failed(e)) throw e
            return ctx.block(e)
        }
        ordered = order.map(i => values[i])
    }
    const cells = [...ordered, ...undef, ...holes]
    const denseCopy = name === 'toSorted'
    const write = denseCopy ? a.length > 0 : values.length + undef.length > 0
    const tokens = write ? redistribute(a.tokens, a.length) : a.tokens
    if (denseCopy) return ctx.answer(copy(a, cells.map(dense), tokens))
    return ctx.publish({ cells, tokens }, write ? cells.flatMap((c, i) =>
        c.present || a.cells[i].present ? ['slot:' + i] : []) : [])
}
