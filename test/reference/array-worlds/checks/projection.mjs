import assert from 'node:assert/strict'
import { axis, bad, call, edit, run, report, literal, occurrence, version, repair, traversal,
    loopLength, query, sources, read } from '../index.mjs'
import { E, F, G, H, arr, empty, expectErrors, checkSequence, gaps } from './helpers.mjs'

// A second implementation of failed selection based solely on native Array
// requests, before the failure. No shared normalization or token-cut helpers.
function selections() {
    let projections = 0, secondCuts = 0
    for (let n = 0; n <= 4; n++) for (let g = 0; g <= n; g++) {
        const original = Array.from({ length: n }, (_, j) => bad('payload-' + j))
        const old = version(literal(original), { tokens: occurrence('u', H, g) })
        const tag = Symbol('missing')
        const tagged = original.toSpliced(g, 0, tag)
        const valid = axis(n)
        const range = (name, data, i, j) => name === 'slice' ? data.slice(i, j) : data.slice().splice(i, j)
        for (const name of ['slice', 'sliceCount']) {
            const pairs = [[E,F], ...valid.flatMap(i => [[i,F], [E,i]])]
            for (const [left, right] of pairs) {
                const expected = new Set(), suppliers = [], taggedCuts = []
                for (const i of left === E ? valid : [left]) for (const j of right === F ? valid : [right]) {
                    const chosen = range(name, original, i, j)
                    // The marker tests membership. Its native index can
                    // shift a negative start, so count real suppliers.
                    const gap = range(name, tagged, i, j).includes(tag) ?
                        chosen.filter(cell => original.indexOf(cell)<g).length : -1
                    taggedCuts.push({i,j,gap})
                    if (gap>=0) expected.add(gap)
                    for (const [k, item] of chosen.entries()) {
                        suppliers[k] ??= new Set()
                        suppliers[k].add(item)
                    }
                }
                const actual = call(old, name, left, right)
                assert.deepEqual(gaps(actual), [...expected].sort((a,b) => a - b))
                assert.equal(actual.length, suppliers.length)
                for (const token of actual.tokens) {
                    assert.equal(token.id,'u')
                    const depends = coordinate => taggedCuts.some(a => taggedCuts.some(b =>
                        a[coordinate]===b[coordinate] && a.gap===token.gap && b.gap!==token.gap))
                    const extra = suppliers.length ? [] : [left===E && depends('j') && E,
                        right===F && depends('i') && F].filter(Boolean)
                    expectErrors(report(token.causes),H,...extra)
                }
                for (const [i, members] of suppliers.entries()) {
                    const controls = [left,right].filter(x => x === E || x === F)
                    expectErrors(read(actual, i), ...members, ...controls)
                    expectErrors(actual.cells[i].loss, ...controls)
                }
                projections++
                // Test each possible front fragment, including the last gap.
                for (let j = 0; j <= actual.length; j++) {
                    const next = call(actual,'slice',j,j+1)
                    assert.deepEqual(gaps(next), expected.has(j) ? [0] : [])
                    if (next.tokens.length) {
                        const expectedToken=actual.tokens.find(t => t.gap===j)
                        assert.equal(next.tokens[0].id,expectedToken.id)
                        expectErrors(report(next.tokens[0].causes),...expectedToken.causes)
                    }
                    secondCuts++
                }
            }
        }
    }
    return { projections, secondCuts }
}

// Give every old slot a unique Error. Native operations on their integer
// labels reveal exactly which suppliers can reach each destination. A
// failure matters at that destination iff the selected supplier can vary.
function fixedEdits() {
    const totals={}
    for (let n=0;n<=4;n++) {
        const labels=Array.from({length:n},(_,i) => i)
        const old=labels.map(i => bad('payload-'+i))
        const input=version(literal(old),{tokens:occurrence('gap',H,n)})
        const valid=axis(n)
        const inserted='X'
        const operations={
            fill:(i,j) => labels.slice().fill(inserted,i,j),
            copyWithin:(t,i,j) => labels.slice().copyWithin(t,i,j),
            fillCount:(i,m) => {
                const out=labels.slice()
                for (const k of labels.slice(i).slice(0,Math.max(0,m))) out[k]=inserted
                return out
            },
            copyWithinCount:(t,i,m) => {
                const out=labels.slice(), destination=labels.slice(t)
                const from=labels.slice(i).slice(0,Math.max(0,m))
                for (const [k,v] of from.entries()) if (k<destination.length) out[destination[k]]=v
                return out
            }
        }
        for (const [method,apply] of Object.entries(operations)) {
            for (let badAt=0;badAt<apply.length;badAt++) {
                for (const left of valid) for (const right of apply.length===3 ? valid : [0]) {
                    const args=[left,right].slice(0,apply.length-1).toSpliced(badAt,0,E)
                    const outcomes=valid.map(k => apply(...args.with(badAt,k)))
                    const out=run(input,method,method.startsWith('fill') ? [inserted,...args] : args)
                    const writes=[]
                    let sensitive=false
                    for (const i of labels) {
                        const options=[...new Set(outcomes.map(row => row[i]))]
                        if (options.length>1) {
                            expectErrors(read(out.after,i),E,...options.filter(x => x!==inserted).map(x => old[x]))
                            sensitive=true
                        } else assert.equal(read(out.after,i),options[0]===inserted ? inserted : old[options[0]])
                        if (options.length>1 || options[0]!==i) writes.push('slot:'+i)
                        assert.equal(out.after.cells[i].loss,null)
                    }
                    assert.deepEqual(out.writes,writes)
                    assert.deepEqual(out.after.tokens,input.tokens)
                    if (sensitive) expectErrors(out.result,E)
                    else assert.equal(out.result,out.after)
                    totals[method]=(totals[method] ?? 0)+1
                }
            }
        }
    }
    return totals
}

// The native tagged run decides whether the old gap can move or be
// transferred. Compute the failed deletion from the untagged runs only.
function splices() {
    let projections=0,compressed=0,marked=0
    for (let n=0;n<=4;n++) for (let g=0;g<=n;g++) {
        const labels=Array.from({length:n},(_,i) => i)
        const old=labels.map(i => bad('payload-'+i))
        const input=version(literal(old),{tokens:occurrence('old',H,g)})
        const tagged=labels.toSpliced(g,0,'gap')
        for (const items of [[],['X']]) for (const fixed of axis(n)) for (const start of [false,true]) {
            const args=start ? [E,fixed] : [fixed,E]
            const layouts=axis(n).map(k => {
                const [i,j]=args.with(start ? 0 : 1,k)
                const kept=labels.slice(), removed=kept.splice(i,j,...items)
                const marked=tagged.slice(), taken=marked.splice(i,j,...items)
                const follows=items.length && marked.indexOf('X')<marked.indexOf('gap')
                const gap=marked.includes('gap') ? kept.filter(k => k<g).length+Number(follows) : -1
                const transfer=taken.includes('gap') ? removed.filter(k => k<g).length : -1
                return {kept,removed,gap,transfer}
            })
            const changed=new Set(layouts.map(x => JSON.stringify(x))).size>1
            const candidates=[...new Set(layouts.flatMap(x => x.removed))].sort((a,b) => a-b)
            const omit=changed && start && items.length && n>0
            const insert=omit ? [] : items
            let expected=layouts[0].kept
            let gaps=[...new Set(layouts.map(x => x.gap).filter(i => i>=0))].sort((a,b) => a-b)
            let local=changed && layouts.some(row => row.gap!==layouts[0].gap)
            if (omit || changed && candidates.length) {
                const i=omit ? 0 : fixed
                expected=labels.toSpliced(i,0,...insert)
                const pos=tagged.toSpliced(i,0,...insert).indexOf('gap')
                gaps=[pos]
                local=false
                if (candidates.length && layouts.some(x => x.removed.length===candidates.length)) {
                    const at=expected.indexOf(candidates[0])
                    expected.splice(at,candidates.length,candidates)
                    if (pos>=at+candidates.length) gaps=[pos-candidates.length+1]
                    else if (pos>at) gaps=[at,at+1]
                    compressed++
                } else if (candidates.length) {
                    for (const j of candidates) expected[j]=[j]
                    marked++
                }
            }
            for (const method of ['splice','toSpliced']) {
                const out=run(input,method,[...args,...items])
                const a=method==='splice' ? out.after : out.result
                if (method==='splice') {
                    if (changed) expectErrors(out.result,E)
                    else assert.deepEqual(out.result.cells.map(c => c.data),layouts[0].removed.map(i => old[i]))
                } else assert.equal(out.after,input)
                assert.equal(a.length,expected.length)
                for (const [j,key] of expected.entries()) {
                    if (Array.isArray(key)) {
                        expectErrors(read(a,j),E,...key.map(k => old[k]))
                        expectErrors(a.cells[j].loss,E)
                    } else assert.equal(read(a,j),key==='X' ? key : old[key])
                }
                const retained=a.tokens.filter(t => t.id==='old')
                const omitted=a.tokens.filter(t => t.id!=='old')
                assert.deepEqual(retained.map(t => t.gap),gaps)
                for (const t of retained) expectErrors(report(t.causes),H,...local ? [E] : [])
                assert.equal(new Set(omitted.map(t => t.id)).size,Number(Boolean(omit)))
                assert.deepEqual(omitted.map(t => t.gap),omit ? Array.from({length:a.length+1},(_,i) => i) : [])
                for (const t of omitted) expectErrors(report(t.causes),E)
                projections++
            }
        }
    }
    return {splices:projections,compressed,marked}
}

// Enumerate both results of each resize independently at a small limit.
// Growth preserves the old positions. Contraction can lose any slot,
// including a hole. Only an explicit length assignment cuts old evidence.
function widths() {
    let widths=0, skeletons=0
    const limit=4
    for (let n=0;n<=limit;n++) for (let g=0;g<=n;g++) for (let mask=0;mask<2**n;mask++) {
        const original=Array(n)
        for (let i=0;i<n;i++) if (mask & 1<<i) original[i]=bad('payload-'+i)
        const old=version(literal(original),{tokens:occurrence('u',H,g)})
        for (const op of ['length','trimBy','trimTo','growBy','growTo']) {
            const grow=op.startsWith('grow')
            const fixed=grow && op==='growTo' && n===limit || op.startsWith('trim') && !n
            const r=run(old,op,[E],{limit})
            if (fixed) {
                assert.equal(r.result,old)
                assert.equal(r.after,old)
                assert.deepEqual(r.writes,[])
            } else {
                if (op==='length') assert.equal(r.result,undefined)
                else expectErrors(r.result,E)
                const a=r.after
                assert.equal(a.length,n)
                assert.deepEqual(a.tokens.filter(t => t.id==='u'),old.tokens)
                const added=a.tokens.filter(t => t.id!=='u')
                assert.deepEqual(added.map(t => t.gap),grow || !n ? [n] : [])
                for (const token of added) expectErrors(report(token.causes),E)
                if (grow) assert.deepEqual(a.cells,old.cells)
                else for (const [i,c] of a.cells.entries()) {
                    assert(c.present)
                    expectErrors(c.loss,E)
                    expectErrors(c.data,E,original[i])
                }
            }
            // Compare with each valid native width, including a prescribed
            // length write of the existing value and the overflow boundary.
            for (let k=0;k<=limit;k++) {
                const expected=original.slice()
                const m={length:k,trimBy:Math.max(0,n-k),trimTo:Math.min(n,k),
                    growBy:n+k,growTo:Math.max(n,k)}[op]
                const next=run(old,op,[k],{limit})
                if (m>limit) {
                    assert.equal(next.result.error.kind,'ArrayCapacityExceeded')
                    assert.equal(next.after.baseline,old)
                } else {
                    expected.length=m
                    assert.equal(next.changed,op==='length' || m!==n)
                    const a=next.after
                    assert.equal(a.length,m)
                    for (const [i,c] of a.cells.entries()) {
                        assert.equal(c.present,Object.hasOwn(expected,i))
                        assert.equal(c.data,expected[i])
                    }
                    assert.deepEqual(gaps(a),op==='length' && g>=m ? [] : [Math.min(g,m)])
                }
                widths++
            }
        }

        // Depth failure uses the depth-zero list, even where an actual
        // expansion could move the old boundary by multiple cells.
        const items=original.map((e,i) => i%2 ? 'kept' : [e,7,8])
        const nested=version(literal(items),{tokens:old.tokens})
        const actual=call(nested,'flat',E)
        const skeleton=items.flat(0)
        assert.equal(actual.length,skeleton.length)
        assert.deepEqual(gaps(actual),[items.slice(0,g).flat(0).length])
        expectErrors(report(actual.tokens[0].causes),H)
        for (const [i,value] of skeleton.entries()) {
            const c=actual.cells[i]
            assert(c.present)
            if (Array.isArray(value)) {
                expectErrors(c.data,E,value[0])
                expectErrors(c.loss,E)
            } else assert.equal(c.data,value)
        }
        skeletons++
    }
    return {widths,skeletons}
}

function histories() {
    let firstReports = 0, leaves = 0
    for (const n of [1,2,3,7]) for (const shared of [false,true]) {
        let a = arr()
        const e = [], f = []
        for (let i = 0; i < n; i++) {
            e.push(bad('E' + i))
            f.push(shared ? F : bad('F' + i))
            a = edit(a,'unshift','X')
            a = edit(a,'splice',e[i],0,'lost')
            a = edit(a,'splice',i+1,f[i])
        }
        const clip = call(a,'slice',0,n)
        const full = call(a,'slice')
        const positions = traversal(full).items.filter(o => !o.cell)
        const clipped = traversal(clip).items.filter(o => !o.cell)
        assert.equal(loopLength(a), 2*n)
        assert.equal(positions.length, n)
        assert.equal(clipped.length, n)
        let fCount = 0
        for (let i = 0; i < n; i++) {
            const g = n - 1 - i
            expectErrors(positions[g].value, e[i], ...f.slice(i))
            expectErrors(clipped[g].value, e[i])
            assert.equal(positions[g].source.errorPosition, g)
            assert.equal(positions[g].loop.index0, 2*g)
            fCount += sources(positions[g].value).length - 1
            firstReports++
        }
        assert.equal(fCount, shared ? n : n*(n+1)/2)
        assert.equal(sources(query(a)).length, n + (shared ? 1 : n))
        assert.equal(loopLength(edit(a,'reverse')), n+1)
        leaves += fCount
    }
    const before = edit(arr('X'),'splice',E,0,'a')
    const after = edit(before,'splice',1,F)
    const mixed = edit(edit(after,'unshift','H'),'splice',G,0,'b')
    checkSequence(mixed,['<G>','H','<E+F>','X'])
    const partial = repair(mixed,3)
    checkSequence(partial,['<G>','H','<E+F>','X'])
    expectErrors(edit(partial,'assign',0,1), E,F)
    expectErrors(call(edit(after,'sort'),'slice',0,1), E,F)
    const late = edit(edit(edit(before,'unshift','H'),'splice',G,0,'b'),'splice',2,F)
    checkSequence(late,['<F+G>','H','<E+F>','X'])
    for (const leaf of [E,G]) {
        const a = edit(edit(arr('A','B'),'splice',E,0,'lost'),'splice',2,F)
        const joined = call(edit(a,'push','C'),'concat',empty(leaf))
        const stored = repair(edit(joined,'pop'),3)
        assert.deepEqual(gaps(stored), [3])
        expectErrors(read(stored,0), E,F)
        expectErrors(edit(stored,'assign',0,1), leaf)
    }
    return { firstReports, leaves }
}

export function projectionChecks() {
    return { ...selections(), ...fixedEdits(), ...splices(), ...widths(), ...histories() }
}
if (import.meta.main) console.log(projectionChecks())
