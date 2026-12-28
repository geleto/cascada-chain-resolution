import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { bad, call, edit, literal, failed, sources, leaves, sameLeaf, visible, query, traversal, loopLength,
    specified, diagnostic, REQUIRED, UNSAFE, OPTIONAL, Sequence, hole, view, run } from '../index.mjs'

export const [E, F, G, H, J, R, W] = ['E', 'F', 'G', 'H', 'J', 'R', 'W'].map(name => bad(name))
export function empty(error) {
    return edit(edit(literal(['seed']), 'splice', error, 0, 'lost'), 'pop')
}
export const arr = (...data) => literal(data)
export const gaps = a => a.tokens.map(t => t.gap).sort((a, b) => a - b)
export const display = v => failed(v) ? '<' + sources(v).join('+') + '>' : v
export const sequence = a => traversal(a).items.map(i => display(i.value))
export const cells = a => a.cells.map(c => c.present ? display(visible(c)) : hole)
export const size = a => a.length
export function expectErrors(value, ...expected) {
    const error = value instanceof Sequence ? query(value) : value
    if (!expected.length) return assert.equal(error, null)
    assert(failed(error), 'expected a failure for ' + expected)
    const known = []
    for (const use of expected.filter(failed)) for (const leaf of leaves(use.error)) {
        if (!known.some(other => sameLeaf(other,leaf))) known.push(leaf)
    }
    const named = new Set(expected.filter(x => typeof x === 'string'))
    for (const leaf of known) {
        named.delete(leaf.source)
        assert(leaves(error.error).includes(leaf),'missing representative '+leaf.source)
    }
    const wanted = [...known.map(x => x.source), ...named]
    assert.deepEqual(sources(error), wanted.sort())
    assert.equal(error.error.name === 'CompoundPoisonError', wanted.length > 1)
    if (wanted.length === 1 && known.length) assert.equal(error.error, known[0])
}

export function atOnce(rows, observe, proof, expected, same = isDeepStrictEqual) {
    const v = specified(rows, observe, proof, same)
    if (v.timing !== REQUIRED) assert.fail(JSON.stringify(diagnostic(v)))
    assert.deepEqual(v.value, expected)
    return v
}
export function uncertain(rows, observe, same = isDeepStrictEqual) {
    const v = specified(rows, observe, 'coincidence', same)
    assert.equal(v.timing, UNSAFE, 'expected differing completions for ' + String(observe))
    return v
}
export function permitted(rows, observe, proof, expected) {
    const v = specified(rows, observe, proof)
    assert.equal(v.timing, OPTIONAL)
    assert.deepEqual(v.value, expected)
    return v
}
export function checkSequence(a, expected, ...refuses) {
    assert.deepEqual(sequence(a), expected)
    if (refuses.length) {
        expectErrors(traversal(a).refused, ...refuses)
        expectErrors(loopLength(a), ...refuses)
    } else {
        assert.equal(traversal(a).refused, null)
        assert.equal(loopLength(a), expected.length)
    }
}

export function specimen() {
    const u = empty(E), v = empty(F), w = empty(G)
    const x = call(u, 'concat', arr('X'), v)
    const split = edit(arr('A', 'B'), 'splice', E, 0, 'lost')
    const marked = call(arr('A'), 'concat', E, arr('B'))
    const rejected = run(arr('X'), 'assign', [1, 'miss'], { source: 'R' }).after
    return { u, v, w, x, split, marked, rejected }
}

export function countViews(a) {
    return ['ordered', 'prefix', 'complete'].map(p => display(loopLength(view(a, p))))
}
