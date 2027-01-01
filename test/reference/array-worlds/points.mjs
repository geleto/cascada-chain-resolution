import { ANY, STRING, BOOLEAN, asUse, failed, report } from './uses.mjs'
import { cell, copy, damage, dense, hole, numeric, occupied, read, visible } from './data.mjs'
import { contract, end, front, integer, occurrence, partition, resizeTokens } from './tokens.mjs'

export function bracket(key, limit, site) {
    if (failed(key)) return key
    if (typeof key === 'number' || typeof key === 'string') {
        const index = Number(key)
        if (Number.isInteger(index) && index >= 0 && index < limit && String(index) === String(key)) {
            return index
        }
    } else return site.failure('InvalidPathSegment')
    return site.failure('PropertyValidation', key === 'length' ? 'read-only length' : 'index')
}

export function target(n, raw, path, limit, site) {
    const key = path ? bracket(raw, limit, site) : numeric(raw, site)
    const offset = failed(key) ? undefined : integer(key)
    const index = offset < 0 ? n + offset : offset
    const nonIndex = path && failed(key) && (typeof raw === 'string' || typeof raw === 'number')
    return { key, index, hit:index >= 0 && index < n, nonIndex }
}

export function point(ctx,methods) {
    const { a, args, name, label, site, limit } = ctx
    const n = a.length
    const remove = name === 'delete' || name === 'deleteAt'
    const path = name === 'assign' || name === 'delete'
    const copying = name === 'with'
    const reserved = name === 'delete' && (args[0] === 'length' || methods.includes(args[0]))
    if (name === 'hasOwnAt' && a.cells.every(c => !c.present)) return ctx.answer(false)
    if (name === 'at' && a.cells.every(c => visible(c) === undefined)) return ctx.answer(undefined)

    const { key, index, hit, nonIndex } = target(n,args[0],path,limit,site)
    const failedName = name === 'delete' && failed(key) && !nonIndex &&
        (key.domain === ANY || key.domain === STRING)
    if (remove && !reserved && !failedName && !a.cells.some(occupied)) return ctx.publish({}, [])
    if (nonIndex) return remove && !reserved ? ctx.publish({}, []) :
        ctx.publish({ rejects:[...a.rejects,report([key])] }, ['rejection'], ctx.failure([key]))
    if (name === 'hasOwnAt') return ctx.answer(failed(key) ? asUse(key, BOOLEAN) : hit && a.cells[index].present)
    if (name === 'at') return ctx.answer(failed(key) ? ctx.failure([key]) : read(a, index, limit))
    if (failed(key) && key.skip) return ctx.veto([key])
    const writes = [], errors = [], rejects = copying ? [] : a.rejects.slice()
    if (failed(key)) errors.push(key)
    if (failedName || !remove && (failed(key) ? !path || n < limit : !hit)) {
        if (!failed(key)) errors.push(site.failure('PropertyValidation', 'bounds:' + key))
        rejects.push(report(errors))
        writes.push('rejection')
    }
    const cells = a.cells.map((c, i) => {
        if ((!failed(key) && i !== index) || (remove && !occupied(c))) return copying ? dense(c) : c
        writes.push('slot:' + i)
        const tag = label('slot', i)
        if (failed(key)) {
            if (remove && !c.present) return { ...c, tag, flag: report([key, c.flag],site,tag) }
            return damage([key], [c], tag, false, site)
        }
        return cell(remove ? hole : args[1], label(remove ? 'delete' : 'set', i),tag)
    })
    if (copying) return ctx.answer(copy(a, cells, a.tokens, rejects))
    return ctx.publish({ cells, rejects }, writes, ctx.failure(errors))
}

// Share conversion, irrelevance and unclamped growth with the sparse
// fragment. A null plan has neither validation nor a prescribed write.
export function extent(n, name, raw, limit, site) {
    const grow = name === 'growBy' || name === 'growTo'
    const trim = name === 'trimBy' || name === 'trimTo'
    if (trim && !n || name === 'growTo' && n === limit) return null
    let m = numeric(raw, site)
    if (!failed(m) && !(Number.isInteger(m) && m >= 0 && m <= limit)) m = site.failure('InvalidArrayLength')
    if (failed(m)) return { grow, trim, error:m }
    const length = name === 'growBy' ? n + m : name === 'growTo' ? Math.max(n, m)
        : name === 'trimBy' ? Math.max(0, n - m) : name === 'trimTo' ? Math.min(n, m) : m
    return length === n && name !== 'resize' ? null : { grow, trim, length }
}

export function resize(ctx) {
    const { a, name, args, label, site, limit } = ctx
    const n = a.length
    const plan = extent(n,name,args[0],limit,site)
    if (!plan) return ctx.publish({}, [])
    const { grow, trim, length, error:m } = plan
    if (failed(m)) {
        if (m.skip) return ctx.veto([m])
        if (grow || n === 0) {
            const tokens = [...a.tokens, ...occurrence(label('growth'), m, n)]
            return ctx.publish({ tokens }, ['gap:' + n], ctx.failure([m]))
        }
        const cells = a.cells.map((c, i) => damage([m], [c], label('trim-loss', i), true, site))
        return ctx.publish({ cells }, cells.map(c => c.source), ctx.failure([m]))
    }
    if (length > limit) return ctx.overflow()
    const cells = a.cells.slice(0, length)
    while (cells.length < length) cells.push(cell(hole, label('grow', cells.length)))
    const tokens = name === 'resize' ? resizeTokens(a.tokens, length)
        : trim ? contract(a.cells, a.tokens, length, n).outside : a.tokens
    const rejects = name === 'resize' && !length ? [] : a.rejects
    return ctx.publish({ cells, tokens, rejects }, ['length'])
}

export function endpoint(ctx) {
    const { a, name, args, label } = ctx
    const n = a.length
    if (name === 'push' || name === 'unshift') {
        const cut = name === 'push' ? end(n) : front
        const batch = args.map((v, i) => cell(v, label('append', i)))
        const { keep, outside } = partition(a.cells, a.tokens, [cut, cut], batch)
        return ctx.publish({ cells: keep, tokens: outside }, ['length', ...batch.map(c => c.source)], keep.length)
    }
    if (name === 'pop' || name === 'shift') {
        const i = name === 'pop' ? n - 1 : 0
        const { keep, outside } = contract(a.cells, a.tokens, i, i + 1)
        return ctx.publish({ cells: keep, tokens: outside }, n ? ['length', 'remove:' + i] : ['length'],
            visible(a.cells[i]))
    }
    const cells = a.cells.toReversed()
    const tokens = a.tokens.toReversed().map(t => ({ ...t, gap: n - t.gap }))
    if (name === 'toReversed') return ctx.answer(copy(a, cells.map(dense), tokens))
    const writes = []
    for (let i = 0; i < n; i++) {
        if (i !== n - 1 - i && (occupied(cells[i]) || occupied(a.cells[i]))) writes.push('slot:' + i)
    }
    if (tokens.some(t => t.gap !== n - t.gap)) writes.push('reverse-gaps')
    return ctx.publish({ cells, tokens }, writes)
}
