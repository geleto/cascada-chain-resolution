import { failed, scalar } from './uses.mjs'
import { Sequence, cell, copy, damage, marker, numeric, visible } from './data.mjs'
import { integer, walk } from './tokens.mjs'

const expandable = c => c.present && !c.flag && !c.loss &&
    c.data instanceof Sequence && !c.data.status

// Independent count for finite depths on small cyclic graphs. For each Array,
// count a constant for non-expansions and a coefficient per child. One state
// accounts for the constant. Exponent bits use Number division, even at 1e300.
export function flatWidth(root, depth, ceiling = Number.MAX_SAFE_INTEGER) {
    if (!Number.isFinite(depth)) throw RangeError('flatWidth takes a finite depth')
    const arrays = [root]
    for (const a of arrays) {
        for (const c of a.cells) if (expandable(c) && !arrays.includes(c.data)) arrays.push(c.data)
    }
    const size = arrays.length + 1
    let matrix = Array.from({ length: size }, () => Array(size).fill(0))
    let state = arrays.map(a => [a.cells.filter(c => c.present).length])
    state.push([1])
    matrix.at(-1)[size - 1] = 1
    for (const [i, a] of arrays.entries()) {
        for (const c of a.cells) if (c.present) {
            matrix[i][expandable(c) ? arrays.indexOf(c.data) : size - 1]++
        }
    }
    function multiply(a, b) {
        return a.map(row => b[0].map((_, j) =>
            Math.min(ceiling, row.reduce((sum, v, k) => sum + v * b[k][j], 0))))
    }
    for (let d = depth; d > 0; d = Math.floor(d / 2)) {
        if (d % 2) state = multiply(matrix, state)
        matrix = multiply(matrix, matrix)
    }
    return state[0][0]
}

// Relative to a classified leaf, only a real expansion or a required discovery
// failure can make depth matter. No hypothetical expansion through a gap.
function sensitive(c) {
    if (!c.present || c.loss) return false
    return c.flag || c.data instanceof Sequence || (failed(c.data) && !scalar(c.data))
}

export function flatBounds(a) {
    const zero = a.cells.filter(c => c.present).length
    let low = 0, high = 0, head, last
    for (const c of a.cells) if (c.present) {
        if (!expandable(c)) {
            low++
            high++
        } else {
            for (const child of c.data.cells) if (child.present) {
                if (expandable(child)) {
                    head ??= low
                    last = low
                    high = Infinity
                } else {
                    low++
                    high++
                }
            }
        }
    }
    return { count:[Math.min(zero, low), Math.max(zero, high)], head, tail:last===undefined ? 0 : low-last }
}

export function twoLevels(a) {
    return flatBounds(a).count
}

const explicitLimit = 10000

// A tiny DAG can expand exponentially even at an ordinary finite depth
// or at Infinity. Count the visited prefix once per (identity,depth).
// At Infinity only vertices *on* a cycle depend on the incoming path.
// A shared acyclic parent of a cycle can still be counted once.
function expansionSize(root,depth,limit) {
    const memo=new Map(), active=[], cyclic=new Set()
    function count(input,left) {
        const first=active.indexOf(input)
        if (first>=0) {
            for (let i=first;i<active.length;i++) cyclic.add(active[i])
            return 1
        }
        let counts=memo.get(input)
        if (!counts) memo.set(input,counts=new Map())
        if (counts.has(left)) return counts.get(left)
        if (left===Infinity) active.push(input)
        let n=0
        for (const c of input.cells) if (c.present) {
            n+=left && expandable(c) ? count(c.data,left-1) : 1
            if (n>limit) break
        }
        if (left===Infinity) active.pop()
        if (!cyclic.has(input)) counts.set(left,n)
        return n
    }
    return count(root,depth)
}

export function expand(ctx) {
    const { a, name, args, label, site } = ctx
    const cells = [], tokens = []
    function emit(c, path) {
        if (!path) return cells.push(c)
        cells.push({ ...c, tag:path + '/' + c.tag })
    }
    function token(t, path) {
        if (name==='flat' && tokens.length===explicitLimit) throw RangeError('Gaps outside the explicit flat grammar')
        tokens.push({ ...t, id: path + '/' + t.id, gap: cells.length })
    }
    function spread(v, path) {
        if (v instanceof Sequence && !v.status) {
            walk(v.cells, v.tokens, c => emit(c, path), t => token(t, path))
            return
        }
        const value = v instanceof Sequence ? v.status : v
        cells.push(failed(value) && !scalar(value) ? marker(value, path) : cell(value, path))
    }
    if (name === 'concat') {
        spread(a, '')
        args.forEach((v, i) => spread(v, label('part', i)))
        return ctx.answer(copy(a, cells, tokens))
    }

    const depth = !a.cells.some(sensitive) ? 0
        : args[0] === undefined ? 1 : numeric(args[0], site)
    if (failed(depth) && depth.skip) return ctx.veto([depth])
    if (failed(depth)) {
        walk(a.cells, a.tokens, (c, i) => {
            if (sensitive(c)) cells.push(damage([depth], [c], label('depth-loss', i), true, site.source))
            else if (c.present) emit(c, label('flat'))
        }, t => token(t, label('flat')))
        return ctx.answer(copy(a, cells, tokens))
    }
    const d = Math.max(0, integer(depth))
    if (d>0 && a.cells.some(expandable)) {
        const width=Number.isFinite(d) && d>32 ?
            flatWidth(a,d,ctx.limit+1) : expansionSize(a,d,ctx.limit)
        if (width>ctx.limit) return ctx.overflow()
        if (width>explicitLimit) throw RangeError('Result outside the explicit flat grammar')
    }
    const active = [], empty = new Map()
    function flatten(input, remaining, path) {
        // Zero width alone is insufficient. A child can emit only gaps.
        if (empty.get(input)?.has(remaining)) return
        const start=cells.length, gaps=tokens.length
        // A view change, slice or other outer copy can add a non-cyclic
        // prefix. Count only the edges on this branch. A sparse ring still
        // has one present edge per node. Skip complete turns only when
        // there is no sibling or gap to emit along that ring.
        if (d > 32 && Number.isFinite(d)) {
            const first = active.indexOf(input)
            if (first >= 0) {
                const ring = active.slice(first)
                const silent = c => expandable(c) && !c.data.tokens.length && !c.data.cells.some(x => x.present)
                if (ring.every(node => !node.tokens.length && node.cells.filter(c => c.present && !silent(c)).length === 1)) {
                    const period = ring.length
                    const offset = (d % period - first % period + period) % period
                    // At the last turn even an empty sibling is data.
                    for (const c of ring[offset].cells) if (c.present) emit(c,path)
                    return
                }
                if (d > 1000) throw RangeError('Use flatWidth for a symbolic-only cycle')
            }
        }
        active.push(input)
        walk(input.cells, input.tokens, c => {
            if (!c.present) return
            const key = path + '/' + c.tag
            if (remaining === 0 || !sensitive(c)) emit(c, path)
            else if (!expandable(c)) {
                const cause = c.data instanceof Sequence && !c.flag ? c.data.status : visible(c)
                cells.push(marker(cause, key + ':failure'))
            } else if (remaining === Infinity && active.includes(c.data)) {
                cells.push(marker(site.failure('InvalidArrayOperation', 'cycle'), key + ':cycle'))
            } else flatten(c.data, remaining - 1, key)
        }, t => token(t, path))
        active.pop()
        if (start===cells.length && gaps===tokens.length) {
            if (!empty.has(input)) empty.set(input,new Set())
            empty.get(input).add(remaining)
        }
    }
    flatten(a, d, label('flat'))
    return ctx.answer(copy(a, cells, tokens))
}
