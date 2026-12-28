import assert from 'node:assert/strict'
import { cuts, partition, occurrence, resizeTokens } from '../tokens.mjs'

// A *single* absent item on an otherwise healthy Array. Its coordinate in a
// native result is deliberately never used to place a recovered indexed cell.
export function taggedItemCheck(cut = cuts, reset = resizeTokens) {
    const tag = Symbol('missing'), x = Symbol('inserted')
    let comparisons = 0
    const counts = {}
    function check(ok, n, gap, name, args) {
        counts[name] = (counts[name] || 0) + 1
        comparisons++
        if (!ok) assert.fail([n, gap, name, ...args.map(String)].join(' '))
    }
    for (let n = 0; n <= 4; n++) {
        const cells = Array.from({ length: n }, (_, i) => i)
        const axis = [undefined, NaN, -Infinity, -n - 2, -n - 1, -n - 0.9, -0.5, -0,
            ...Array.from({ length: 2 * n + 3 }, (_, i) => i - n - 1), 0.9, n + 0.4, n + 2, Infinity]
        for (let g = 0; g <= n; g++) {
            const tokens = occurrence('one', 'E', g)
            const a = cells.slice()
            a.splice(g, 0, tag)
            for (let m = 0; m <= n + 2; m++) {
                const b = a.slice()
                b.length = m
                check(Boolean(reset(tokens, m).length) === b.includes(tag), n, g, 'length', [m])
            }
            for (const args of [[], ...axis.map(i => [i])]) {
                for (const name of ['includes', 'indexOf', 'lastIndexOf', 'lastOffsetOf']) {
                    if (name === 'lastOffsetOf' && args.length) continue
                    const { inside } = partition(cells, tokens, cut(n, name, args))
                    const hit = name === 'includes' ? a.includes(tag, ...args)
                        : name === 'indexOf' ? a.indexOf(tag, ...args) !== -1
                            : a.lastIndexOf(tag, ...args) !== -1
                    check(hit === Boolean(inside.length), n, g, name, args)
                }
                for (const request of [args, ...(args.length ? axis.map(j => [...args, j]) : [])]) {
                    for (const name of ['slice', 'sliceCount', 'splice', 'toSpliced']) {
                        const insert = name !== 'slice' && name !== 'sliceCount' && request.length === 2
                        const actual = partition(cells, tokens, cut(n, name, request), insert ? [x] : [])
                        const b = a.slice()
                        const taken = name === 'slice' ? a.slice(...request)
                            : name === 'sliceCount' ? b.splice(request[0], request[1])
                                : b.splice(...request, ...insert ? [x] : [])
                        check(Boolean(actual.inside.length) === taken.includes(tag), n, g, name, request)
                        const selected = name === 'slice' ? cells.slice(...request) :
                            name === 'sliceCount' ? cells.slice().splice(request[0],request[1]) :
                                cells.slice().splice(...request)
                        if (taken.includes(tag)) {
                            // Membership uses the tagged input. Rebase by
                            // counting selected ORIGINAL cells before g.
                            const expected = selected.filter(i => i<g).length
                            check(actual.inside[0].gap===expected,n,g,name+' rebase',request)
                        }
                        if (name === 'slice' || name === 'sliceCount') continue
                        const kept = name === 'toSpliced' ? a.toSpliced(...request, ...insert ? [x] : []) : b
                        check(Boolean(actual.outside.length) === kept.includes(tag), n, g, name + ' complement', request)
                        if (kept.includes(tag)) {
                            // Count surviving originals on the untagged input.
                            // The tagged list decides which side receives X.
                            const before=cells.filter(i => i<g && !selected.includes(i)).length
                            const added=insert && kept.indexOf(x)<kept.indexOf(tag)
                            check(actual.outside[0].gap===before+Number(added),n,g,name+' outside',request)
                        }
                        if (insert && kept.includes(tag)) {
                            check((actual.outside[0].gap <= actual.keep.indexOf(x)) ===
                                (kept.indexOf(tag) < kept.indexOf(x)), n, g, name + ' tie', request)
                        }
                    }
                }
            }
        }
    }
    return { comparisons, counts }
}

if (import.meta.main) console.log(taggedItemCheck())
