import { choices } from './choices.mjs'
import { cell, copy, damage, dense, numeric, occupied } from './data.mjs'
import { anchor, contract, cuts, occurrence, partition, union } from './tokens.mjs'

// Preserve the pre-edit token identity across all projected placements.
function possibleImages(a, table, side, local) {
    const output = []
    for (const [k, t] of a.tokens.entries()) {
        const get = row => row[side].find(x => x.old === k)?.gap
        const images = new Set(table.rows.map(r => get(r.out)))
        images.delete(undefined)
        for (const gap of images) {
            const extra = local ? table.causes(row => get(row) === gap) : []
            output.push({ id: t.id, gap, causes: [...t.causes, ...extra] })
        }
    }
    return union(output)
}

export function selectRange(ctx) {
    const { a, name, args, site, label } = ctx
    const n = a.length
    const splice = name === 'splice' || name === 'toSpliced'
    const items = splice ? args.slice(2).map((v, i) => cell(v, label('insert', i))) : []
    const tokens = a.tokens.map((t, old) => ({ ...t, old }))
    const controls = args.slice(0, 2).map(v => v === undefined ? undefined : numeric(v, site))
    const table = choices(controls, n, choice => {
        const range = cuts(n, name, choice)
        const result = partition(a.cells, tokens, range, items)
        return { ...result, start: range[0], selected: result.moved.map((_, j) => range[0].i + j) }
    }, out => JSON.stringify([out.selected, items.length ? out.start.i : null,
        out.inside.map(t => [t.old, t.gap]), splice && out.outside.map(t => [t.old, t.gap])]))
    const { sample, rows, errors, relevant } = table
    if (errors.some(e => e.skip)) return ctx.veto(errors)
    if (!errors.length) {
        const moved = copy(a, sample.moved, sample.inside.map(({ old, ...t }) => t))
        if (!splice) return ctx.answer(moved)
        const outside = sample.outside.map(({ old, ...t }) => t)
        if (name === 'toSpliced') return ctx.answer(copy(a, sample.keep.map(dense), outside))
        return ctx.publish({ cells: sample.keep, tokens: outside }, ['length',
            ...sample.selected.map(i => 'remove:' + i), ...items.map(c => c.source)], moved)
    }
    const candidates = [...new Set(rows.flatMap(r => r.out.selected))].sort((a, b) => a - b)
    if (!splice) {
        const length = Math.max(...rows.map(r => r.out.moved.length))
        const cells = Array.from({ length }, (_, i) => {
            const drivers = table.causes(out => out.selected[i])
            if (!drivers.length) return sample.moved[i]
            return damage(drivers, rows.map(r => r.out.moved[i]), label('slice-loss', i), true, site.source)
        })
        return ctx.answer(copy(a, cells, possibleImages(a, table, 'inside', length === 0)))
    }
    const omitted = n > 0 && items.length && relevant.includes(0)
    const inserted = omitted ? [] : items
    let cells, retained
    if (!candidates.length) {
        // Zero indexed input may still have both a movable tie and a transfer.
        // On nonempty input with omitted items, the old gaps stay exactly put.
        cells = omitted ? a.cells : sample.keep
        retained = omitted ? a.tokens : possibleImages(a, table, 'outside', true)
    } else {
        const [i] = candidates
        const start = sample.start
        const placed = partition(a.cells, a.tokens, [start, start], inserted)
        cells = placed.keep
        retained = placed.outside
        const canLoseAll = rows.some(r => r.out.selected.length === candidates.length)
        if (canLoseAll) {
            const lost = damage(errors, candidates.map(j => a.cells[j]), label('compress'), true, site.source)
            const at = i + inserted.length
            const compressed = contract(cells, retained, at, at + candidates.length, lost)
            cells = compressed.keep
            retained = compressed.outside
        } else {
            for (const j of candidates) {
                const why = table.causes(o => o.selected.includes(j))
                cells[j] = damage(why, [a.cells[j]], label('mark', j), true, site.source)
            }
        }
    }
    if (omitted) {
        const gaps = Array.from({ length: cells.length + 1 }, (_, i) => i)
        retained = [...retained, ...occurrence(label('omitted'), controls[0], ...gaps)]
    }
    if (name === 'toSpliced') return ctx.answer(copy(a, cells.map(dense), retained), ctx.failure(errors))
    return ctx.publish({ cells, tokens: retained }, ['length', ...candidates.map(i => 'loss:' + i),
        ...inserted.map(c => c.source), ...retained.length ? ['evidence'] : []], ctx.failure(errors))
}

// For each concrete choice record the *predecessor index* that would be
// written. Equal values are never a substitute for equal prescribed effects.
export function fixedRange(ctx) {
    const { a, name, args, site, label } = ctx
    const fill = name === 'fill' || name === 'fillCount'
    const counted = name.endsWith('Count')
    const n = a.length
    const values = [args[0], args[1], args[2]].map((v, i) => {
        if (fill && i === 0) return 0
        if (!counted && i === 2 && v === undefined) return n
        return numeric(v, site)
    })
    const table = choices(values, n, ([target, start, end]) => {
        const s = anchor(n, start).i
        const t = fill ? s : anchor(n, target).i
        const count = counted ? Math.max(0, Math.trunc(end) || 0) : anchor(n, end).i - s
        return a.cells.map((old, i) => {
            const offset = i - t
            if (offset < 0 || offset >= count || offset + s >= n) return null
            if (fill) return -1
            if (t === s || (!occupied(old) && !occupied(a.cells[s + offset]))) return null
            return s + offset
        })
    }, out => out.join(','))
    if (table.errors.some(e => e.skip)) return ctx.veto(table.errors)
    const writes = []
    const cells = a.cells.map((old, i) => {
        const sources = [...new Set(table.rows.map(r => r.out[i]))]
        if (sources.length === 1 && sources[0] === null) return old
        writes.push('slot:' + i)
        const alternatives = sources.map(j => j === null ? old
            : j === -1 ? cell(args[0], label('fill', i)) : a.cells[j])
        const c = sources.length > 1 ? damage(table.causes(out => out[i]), alternatives,
            label('fixed-failure', i), false, site.source) : alternatives[0]
        return { ...c, tag:label('slot', i) }
    })
    return ctx.publish({ cells }, writes, ctx.failure(table.errors))
}
