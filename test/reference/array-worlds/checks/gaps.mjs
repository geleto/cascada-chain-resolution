import assert from 'node:assert/strict'
import { edit, call, literal, run, query, repair, view, views, loopLength, axis,
    failed, sources, effects, traversal, read, nativeExport, worlds,
    version, occurrence, ascending, filter, command, throwing } from '../index.mjs'
import { E, F, G, H, W, arr, empty, specimen, expectErrors, cells, checkSequence, countViews, gaps, uncertain,
    atOnce } from './helpers.mjs'

function anchors() {
    const { u, x } = specimen()
    const table = [
        [[E,F], [[], [0,2], [-2]], [[0], [0,2]], [[], [-1]]],
        [[E], [[0,1], [0,-1]], [[0,1], [-2,1]], [[0], [-2]]],
        [[F], [[-1], [1]], [[-1,1], [1,1]], []],
        [[], [[-1,1], [1,1], [2]], [[0,0], [2,1]], [[-3]]]
    ]
    for (const [causes, slices, splices, rear] of table) {
        for (const bounds of slices) expectErrors(call(x, 'slice', ...bounds), ...causes)
        for (const bounds of splices) {
            const { result, after } = run(x, 'splice', bounds)
            expectErrors(result, ...causes)
            expectErrors(after, ...[E,F].filter(e => !causes.includes(e)))
            expectErrors(call(x, 'toSpliced', ...bounds), ...[E,F].filter(e => !causes.includes(e)))
        }
        for (const bounds of rear) {
            const result = call(x, 'lastIndexOf', 'absent', ...bounds)
            if (causes.length) expectErrors(result, ...causes)
            else assert.equal(result, -1)
        }
    }
    const tied = call(arr('A'), 'concat', u, arr('B'))
    for (const [i,j] of [[1,-1], [1,1], [-1,-1]]) {
        const part = call(tied, 'slice', i, j)
        assert.equal(part.length, 0)
        expectErrors(part, ...i === j ? [] : [E])
    }
    for (const bounds of [[], [0], [-1]]) expectErrors(call(u, 'slice', ...bounds), E)
    for (const bounds of [[0,0], [1]]) expectErrors(call(u, 'slice', ...bounds))
    for (const [args, kept] of [
        [[], true], [[0,undefined], true], [[1], true], [[Infinity, 1], true],
        [[0], false], [[-1,1], false], [[0,1], false], [[0,Infinity], false]
    ]) {
        const batch = run(u, 'splice', args)
        expectErrors(batch.after, ...kept ? [E] : [])
        expectErrors(batch.result, ...kept ? [] : [E])
    }
    checkSequence(edit(u, 'splice', Infinity, 0, 'X'), ['X', '<E>'])
    checkSequence(edit(u, 'splice', -0, 0, 'X'), ['X', '<E>'])
    const single = run(u,'splice',[F,0,'X'])
    expectErrors(single.result,F)
    assert.deepEqual(gaps(single.after),[0,1])
    checkSequence(single.after,['X','<E+F>'])
    checkSequence(edit(single.after,'reverse'),['X','<E+F>'])
    const moved = edit(u, 'splice', F, 0, 'X', 'Y')
    assert.deepEqual(gaps(moved), [0,2])
    checkSequence(moved, ['X', 'Y', '<E+F>'])
    const both = run(u, 'splice', [F,G,'X'])
    expectErrors(both.result, F,G)
    assert.deepEqual(cells(both.after), ['X'])
    expectErrors(call(both.after, 'slice', 0, 1), E,F)
    expectErrors(call(both.after, 'slice', 1), E,F,G)
    expectErrors(edit(u, 'splice', F,G), E,F,G)
    expectErrors(edit(u, 'splice', 1,G,'X'), E)
    assert.deepEqual(gaps(edit(u, 'splice', F,1,'X')), [0])
    expectErrors(call(u, 'slice', F,G), E,F,G)
    expectErrors(call(u, 'slice', F,0))
    expectErrors(call(u, 'slice', 1,G))
    expectErrors(call(call(u, 'sliceCount', F,1), 'slice', -1,1), E,F)
    const veto = run(u, 'splice', [filter('int', E), 0, 'X'])
    assert.equal(veto.after.length, 0)
    assert.equal(veto.after.rejects.length, 1)
    checkSequence(veto.after, ['<E>'])
    checkSequence(repair(veto.after), ['<E>'])
    const clean = run(arr(), 'splice', [F,G,'X'])
    expectErrors(clean.result)
    assert.deepEqual(nativeExport(clean.after), ['X'])
    const tail = call(arr('A'), 'concat', u)
    for (const name of ['splice','toSpliced']) {
        const result = run(tail, name, [1,F,'T'])
        const edited = name === 'splice' ? result.after : result.result
        checkSequence(edited, ['A','T','<E+F>'])
        if (name === 'splice') expectErrors(result.result, F)
        else assert.equal(result.after, tail)
    }
    expectErrors(call(tail, 'slice', 1,F), E,F)
    expectErrors(call(tail, 'splice', 2,F))
    expectErrors(call(tail, 'slice', G,1), G)
    expectErrors(call(x, 'slice', G,1), E,G)
    expectErrors(call(x, 'slice', -1,G), F,G)
    const removed = run(tail, 'splice', [0])
    expectErrors(removed.after)
    expectErrors(removed.result, E)
    expectErrors(edit(removed.after, 'push', 'T'))
    expectErrors(call(removed.after, 'splice', 0))
}

function transfers() {
    const { u, v, x, split } = specimen()
    // Endpoints and direction after an earlier omission.
    const before = edit(split, 'splice', 1,0,'X')
    const after = edit(split, 'splice', -1,0,'X')
    assert.deepEqual(gaps(before), [0,2,3])
    assert.deepEqual(gaps(after), [0,1,3])
    checkSequence(before, ['A', 'X', 'B', '<E>'])
    const middle = call(before, 'slice', 1,2)
    assert.equal(repair(middle), middle)
    assert.deepEqual(nativeExport(edit(middle, 'push', 'T')), ['X','T'])
    const other = repair(call(after, 'slice', 1,2))
    checkSequence(edit(other, 'push', 'T'), ['X','<E>','T'])
    const clipped = call(before, 'slice', 0,3)
    assert.deepEqual(gaps(clipped), [0,2])
    expectErrors(call(clipped, 'slice', -1))
    expectErrors(call(before, 'slice', -1), E)
    const corrected = edit(repair(before), 'splice', 3,1,'T')
    assert.deepEqual(nativeExport(corrected), ['A','X','B','T'])
    expectErrors(edit(before, 'unshift', 'T'), E)
    expectErrors(split, E)
    // A cut partitions each token, and later expansion never rejoins it.
    const batch = run(split, 'splice', [0,1])
    assert.deepEqual(gaps(batch.result), [0])
    assert.deepEqual(gaps(batch.after), [0,1])
    checkSequence(call(batch.result, 'concat', batch.after), ['A','B','<E>'])
    const head = edit(edit(split, 'unshift','H'), 'push','T')
    const r = run(head, 'splice', [1,2])
    assert.deepEqual(gaps(r.result), [0,1])
    assert.deepEqual(gaps(r.after), [1])
    checkSequence(repair(r.after), ['H','T','<E>'])
    for (const [s,gap] of [[1,2], [-1,1]]) {
        const a = edit(r.after, 'splice', s,0,'M')
        checkSequence(a, ['H','M','T','<E>'])
        assert.equal(traversal(a).items.at(-1).source.errorPosition,gap)
    }
    checkSequence(edit(head, 'splice', 1,2,'M'), ['H','M','T','<E>'])
    // One insertion is fixed before a failed deletion is compressed.
    const long = edit(arr('A','B','C','D'), 'splice', E,0,'lost')
    for (const [start, image] of [[1,[0,2,3]],[-3,[0,1,2,3]]]) {
        const result = run(long, 'splice', [start,F,'X'])
        assert.deepEqual(cells(result.after), ['A','X','<F>'])
        assert.deepEqual(gaps(result.after), image)
        expectErrors(result.result, F)
    }
    const prior = call(arr('A'), 'concat', u, arr('B','C'), v)
    assert.deepEqual(gaps(edit(prior, 'splice', 1,G,'X')), [2,3])
    assert.deepEqual(gaps(edit(prior, 'splice', -2,G,'X')), [1,3])
    const interior = call(arr('A','B'), 'concat', u, arr('C'))
    assert.deepEqual(gaps(edit(interior, 'splice', 1,G,'X')), [2,3])
    const mixed = run(arr('A','B'), 'splice', [E,F,'lost'])
    expectErrors(mixed.result, E,F)
    expectErrors(read(mixed.after, 0), E,F)
    assert.deepEqual(gaps(mixed.after), [0,1])
    expectErrors(edit(mixed.after, 'fill', 0), E)
    assert.deepEqual(cells(edit(arr('A','B','C'), 'splice', E,1)), ['<E>','<E>','<E>'])
    for (const name of ['pop','shift']) {
        const result = run(x, name)
        assert.equal(result.result, 'X')
        checkSequence(result.after, ['<E+F>'])
        assert.equal(result.after.length, 0)
    }
    for (const [i, batchError, retained] of [[0,E,F],[-1,F,E]]) {
        const result = run(x, 'splice', [i,1])
        expectErrors(result.result, batchError)
        expectErrors(result.after, retained)
        expectErrors(call(result.after, 'slice'), retained)
        expectErrors(call(result.after, 'slice', 0,0))
    }
    const dense = call(x, 'toSpliced', 0,1,'Y')
    assert.equal(read(dense, 0), 'Y')
    expectErrors(call(dense, 'slice', 0,1))
    expectErrors(call(dense, 'slice', -1), F)
    assert.deepEqual(nativeExport(call(x, 'toSpliced', 0)), [])
    for (const out of [call(x, 'with', 0,'Y'), edit(x, 'fill', 'Y'), edit(x,'copyWithin',0,0)]) {
        assert.deepEqual(gaps(out), [0,1])
        expectErrors(out, E,F)
    }
    for (const out of [edit(x, 'reverse'), call(x,'toReversed')]) checkSequence(out, ['X','<E+F>'])
    const rejoined = call(call(split,'slice',0,1),'concat',call(split,'slice',1))
    checkSequence(rejoined, ['A','B','<E>'])
    expectErrors(edit(repair(rejoined), 'assign', 0,'T'), E)
}

function searchAndText() {
    const { u, v, x } = specimen()
    const h = call(u, 'concat', literal(Array(1)))
    const tail = call(literal(Array(1)), 'concat', u)
    for (const name of ['includes','indexOf','lastIndexOf']) {
        expectErrors(call(x, name, W,G), G)
        expectErrors(call(x, name, 'absent'), E,F)
        expectErrors(call(u, name, W), E)
        assert.equal(call(x, name, 'X'), name === 'includes' ? true : 0)
        assert.equal(call(u, name, W, name === 'lastIndexOf' ? -2 : 1), name === 'includes' ? false : -1)
        assert.equal(call(arr('A'), name, 'Z', G), name === 'includes' ? false : -1)
        expectErrors(call(arr('A'), name, F,G), F,G)
    }
    expectErrors(call(h, 'indexOf', W), E)
    assert.equal(call(h, 'indexOf', W, -1), -1)
    assert.equal(call(h, 'includes', undefined), true)
    expectErrors(call(tail, 'lastIndexOf', 'Z'), E)
    assert.equal(call(tail, 'lastIndexOf', 'Z', 0), -1)
    expectErrors(call(tail, 'indexOf', W, 1), E)
    assert.equal(call(tail, 'indexOf', W, 2), -1)
    for (const part of [G, arr(G)]) {
        const a = call(u, 'concat', part, arr('X'), v)
        expectErrors(call(a, 'indexOf','X'), G)
        assert.equal(call(a, 'lastIndexOf','X'), 1)
        assert.equal(call(a, 'includes','X'), true)
        expectErrors(call(a, 'includes','Z'), E,F,G)
    }
    const native = new Error('ordinary')
    assert.equal(call(arr(native), 'includes', native), true)
    for (const value of [call(x,'toString'), call(x,'join', W), call(arr(x),'join'),
        call(arr('A','B'),'join',x), call(arr('A','B'),'at',x)]) expectErrors(value, E,F)
    assert.equal(call(arr('A'),'join',x), 'A')
    assert.equal(call(arr(),'at',x), undefined)
    expectErrors(call(arr('A','B'),'splice',x,0))
    assert.equal(call(x,'at',-1), 'X')
    assert.equal(read(x,1), undefined)
    expectErrors(nativeExport(x), E,F)
    const stored = repair(x, 2)
    assert.deepEqual(countViews(stored), [2,2,2], 'stored Error is an ordinary member')
    assert.equal(call(stored, 'indexOf','X'), 0)
    expectErrors(call(stored, 'lastIndexOf','X'), E,F)
    expectErrors(call(stored, 'join', G), G)
    expectErrors(call(stored, 'join', ','), E,F)
    checkSequence(call(x,'toSorted'), ['X','<E+F>'])
    assert.equal(run(arr(x), 'toSorted', [ascending]).actions.length, 0)
    for (const args of [[],[ascending]]) {
        const result = run(arr(x,'A'), 'toSorted', args)
        expectErrors(result.result, E,F)
        assert.equal(result.actions.length, 0)
    }
    for (const [name,args] of [['push',[x]],['unshift',[x]],['splice',[0,0,x]],['fill',[x]],
        ['assign',[0,x]],['with',[0,x]],['toSpliced',[0,0,x]]]) {
        const out = run(arr('keep'), name, args)
        const owner = name === 'with' || name === 'toSpliced' ? out.result : out.after
        assert.equal(call(owner,'includes',x), true)
        assert.equal(call(owner,'indexOf',call(x,'slice')), -1)
        assert.equal(repair(owner), owner)
        expectErrors(nativeExport(owner), E,F)
        expectErrors(edit(owner, 'fill', 1))
    }
}

function localAndSort() {
    const { u, v, x } = specimen()
    const old = edit(arr('A'), 'splice', E,0,'lost')
    const dirty = edit(old,'splice',1,F)
    expectErrors(call(dirty,'slice',0,1), E)
    expectErrors(call(dirty,'slice',1), E,F)
    expectErrors(call(old, 'slice',1), E)
    const cut = run(dirty,'splice',[1,1])
    expectErrors(cut.after, E)
    expectErrors(cut.result, E,F)
    expectErrors(call(edit(call(arr('A'),'concat',u),'splice',0,F), 'slice',1), E)
    expectErrors(call(edit(call(arr('A'),'concat',u),'splice',1,F), 'slice',1), E,F)
    checkSequence(dirty, ['A','<E+F>'])
    expectErrors(call(edit(dirty,'sort'),'slice',0,1), E,F)
    // The terminal deduplicates common leaves without changing later selection.
    for (const common of [false,true]) {
        const older = common ? E : H
        const base = edit(edit(old,'unshift','H'),'push','T')
        const second = edit(base,'splice',older,0,9)
        const end = edit(edit(second,'splice',3,F),'pop')
        checkSequence(end, ['H','A',common ? '<E+F>' : '<E+F+H>'])
        expectErrors(call(end,'slice',0,1), older)
        const sorted = edit(end,'sort')
        expectErrors(call(sorted,'slice',0,1), older,E,F)
        assert.equal(traversal(sorted).items.at(-1).source.errorPosition,0)
    }
    const both = call(u, 'concat', arr('X'), u)
    checkSequence(both, ['X','<E>'])
    checkSequence(edit(both,'sort'), ['X','<E>'])
    const reverse = call(u,'concat',literal(Array(1)),v)
    const turned = edit(reverse,'reverse')
    assert.notEqual(turned, reverse)
    expectErrors(call(turned,'slice',0,1), F)
    expectErrors(call(reverse,'slice',0,1), E)
    const center = call(literal(Array(1)), 'concat', u, literal(Array(1)))
    assert.equal(edit(center,'reverse'), center)
    const flagged = version(literal(Array(1)), { cells: [{ ...literal(Array(1)).cells[0], flag: F }],
        tokens: occurrence('e', E, 1) })
    assert.equal(edit(flagged,'sort'), flagged)
    assert.deepEqual(gaps(call(flagged,'toSorted')), [0,1])
    assert.equal(call(flagged,'toSorted').cells[0].present, true)
    const three = edit(edit(x,'push','b','a'),'sort')
    expectErrors(call(three, 'slice', 1,-1), E,F)
    expectErrors(call(three, 'slice', -2,2))
    const blocked = run(call(x,'concat',arr('A')), 'sort',[42])
    assert(blocked.after.status)
    checkSequence(repair(blocked.after), ['X','A','<E+F>'])
    assert.equal(loopLength(x), 2)
    assert.deepEqual(effects(traversal(x), {breakAt:1}).bodies.map(visibleValue =>
        failed(visibleValue) ? sources(visibleValue).join() : visibleValue), ['X','E,F'])
}

function sequential() {
    const { u, v } = specimen()
    for (const policy of views) {
        const held = [0,1,2,3,E,Symbol('invalid')]
        const covering = worlds({ K: held }, ({K}) => {
            const first = run(view(arr(1,2,3),policy), 'fill',[9,K])
            const old = first.after
            const fixed = edit(old,'fill',9)
            const full = edit(edit(fixed,'push',4),'reverse')
            const part = edit(edit(edit(old,'fill',9,1),'push',4),'reverse')
            return { first, old, fixed, full, part }
        })
        atOnce(covering, r => nativeExport(r.full), 'relevance', [4,9,9,9])
        atOnce(covering, r => r.old === r.fixed, 'identity', false)
        uncertain(covering, r => nativeExport(r.part))
        assert.deepEqual(cells(covering[4].result.old), ['<E>','<E>','<E>'])
        assert.deepEqual(cells(covering[4].result.part), [4,9,9,'<E>'])
        const repeated = worlds({ K: held }, ({K}) => {
            const old = edit(view(arr('A','B'),policy),'splice',K,0,'X')
            const s = call(edit(old,'splice',1,0,'X'),'slice',1,2)
            return [repair(s) === s, nativeExport(edit(repair(s),'push','T'))]
        })
        atOnce(repeated, r => r, 'relevance', [true,['X','T']])
        for (const tail of [v,arr()]) {
            const grouping = worlds({ K: held }, ({K}) => {
                const source = call(call(view(arr(0),policy),'slice',0,K),'concat',u,arr('A'),tail,arr('B'))
                const old = edit(call(source,'slice',1,2),'fill','X')
                const fixed = repair(old)
                return { old, fixed, out: edit(fixed,'assign',1,'T') }
            })
            if (tail === v) {
                atOnce(grouping, r => !!query(r.old), 'error', true)
                atOnce(grouping, r => r.old === r.fixed, 'identity', false)
                atOnce(grouping, r => r.fixed.length, 'bounds', 2)
                atOnce(grouping, r => nativeExport(r.out), 'relevance', ['X','T'])
            } else {
                uncertain(grouping, r => r.old === r.fixed)
                uncertain(grouping, r => nativeExport(r.out))
            }
            uncertain(grouping, r => query(r.old))
            atOnce(grouping, r => read(r.fixed,0), 'bounds', 'X')
            uncertain(grouping, r => read(r.fixed,1))
        }
    }
}

function nextEdit() {
    // Once repair installs the report as a stored Error, a fresh slice
    // must not recreate its gap. The unrepaired version still carries it.
    const empty = edit(arr(),'length',E)
    const stored = repair(empty)
    for (const [source,n] of [[empty,1],[stored,0]]) {
        const selected = call(source,'slice')
        assert.equal(selected.tokens.length,n,'repair consumes its gap')
        assert.equal(loopLength(selected),1)
        assert.equal(selected.length,1-n)
        if (!n) assert.equal(read(selected,0).error,E.error)
        const appended = edit(selected,'push',9)
        assert.equal(call(appended,'at',-1),9)
        assert.equal(loopLength(appended),2)
        expectErrors(appended,E)
    }
    // A failed start with a bounded removal marks each candidate. The
    // loss still blocks Complete after a slice, until the last overwrite.
    let marked = call(edit(arr('A','B','C'),'splice',F,1),'slice',1)
    assert.equal(marked.length,2)
    for (let i=0;i<2;i++) {
        const full = view(marked,'complete')
        assert.equal(traversal(full).refused?.error,F.error,'marked deletion obstructs Complete')
        expectErrors(read(full,i),F)
        marked = edit(marked,'assign',i,i)
    }
    assert.equal(loopLength(view(marked,'complete')),2)
    // A veto adds its own rejection and retains every previous one.
    const clean = arr('A')
    for (const base of [clean,edit(clean,'assign',9,'Y')]) {
        const veto = run(base,'splice',[filter('int',E),1])
        assert(veto.veto)
        const expected = [...base.rejects,E]
        assert.equal(veto.after.rejects.length,expected.length,'veto preserves earlier rejections')
        expectErrors(veto.after,...expected)
        const edited = edit(veto.after,'push','B')
        expectErrors(edited,...expected)
        assert.deepEqual(nativeExport(repair(edited)),['A','B'])
        assert.deepEqual(nativeExport(repair(veto.after)),['A'])
    }
}

// Seed through public operations. A following success, veto, copy,
// shallow repair and zero reset each keep different parts of the damage.
function continuedDamage(policy) {
    const base = view(arr('A','B'),policy)
    const input = view(literal([,'B']),policy)
    const flagged = command(input,[0],'flag',[G]).after
    const blocked = edit(base,'sort',throwing)
    const stored = repair(view(specimen().x,policy),2)
    const table = [
        // receiver, whole, whole copy, overwrite index 0, shallow repair
        [edit(base,'assign',2,9),['assign'],[],['assign'],[]],
        [edit(base,'splice',filter('int',E),1),[E],[],[E],[]],
        [flagged,[G],[G],[],[G]],
        [call(view(arr(),policy),'concat',F,arr('B')),[F],[F],[],[F]],
        [edit(base,'splice',H,0,'X'),[H],[H],[H],[H]],
        [blocked,['sort'],['sort'],['sort'],[]],
        [stored,[E,F],[E,F],[E,F],[E,F]]
    ]
    for (const [a,whole,copied,replaced,restored] of table) {
        expectErrors(a,...whole)
        const copy = call(a,'slice')
        expectErrors(copy,...copied)
        const write = run(a,'assign',[0,'OK'])
        assert.equal(write.changed,a!==blocked)
        expectErrors(write.after,...replaced)
        const veto = run(a,'splice',[filter('int',W),1])
        assert.equal(veto.veto,a!==blocked)
        expectErrors(veto.result,...a===blocked ? whole : [W])
        expectErrors(veto.after,...whole,...a===blocked ? [] : [W])
        const cleared = edit(a,'length',0)
        if (a===blocked) assert.equal(cleared,a)
        else assert.deepEqual(nativeExport(cleared),[])
        const fixed = repair(a)
        expectErrors(fixed,...restored)
        assert.equal(repair(fixed),fixed)
        expectErrors(a,...whole)
    }
    const clean = command(flagged,[0],'repair').after
    assert.deepEqual(nativeExport(clean),[,'B'])
    assert.equal(repair(blocked),base)
    assert.equal(repair(stored,2),stored)
    assert.deepEqual(cells(repair(stored)),['X','<E+F>'])
    return table.length
}

// A repeated leaf and overlapping supports still require just one slot.
function repairTies() {
    const a = version(arr('X','Y','Z'),{tokens:[
        ...occurrence('a0',E,2,3), ...occurrence('a1',F,1,2,3), ...occurrence('a2',G,0,1,2,3),
        ...occurrence('b0',H,3), ...occurrence('b1',W,2,3), ...occurrence('b2',E,1,2,3)
    ]})
    const b = repair(a,4)
    assert.equal(b.length,4)
    expectErrors(read(b,3),E,F,G,H,W)
    assert.deepEqual(b.tokens,[])
    assert.deepEqual(cells(b),cells(repair(a)))
    assert.equal(repair(a,3),a)
    assert.equal(a.tokens.length,15)
}

// A rejection of the first insertion adds a terminal only if none was owed.
// A successful insertion adds one indexed cell. Reversal preserves the count.
function insertionCounts() {
    const held = (a,e) => [...axis(a.length),e].map(k => edit(a,'splice',k,0,'X'))
    let comparisons = 0
    function check(rows,e) {
        const next = []
        for (const a of rows) {
            const values = held(a,e)
            for (const [i,b] of values.entries()) {
                const growth = i < values.length-1 || !a.length || !a.tokens.length
                const expected = loopLength(a) + Number(growth)
                assert.equal(loopLength(b),expected)
                assert.equal(loopLength(edit(b,'reverse')),expected)
                comparisons++
            }
            next.push(...values)
        }
        return next
    }
    for (let n=0;n<=2;n++) for (let mask=0;mask<2**(n+1);mask++) {
        const slots = Array.from({length:n+1},(_,i) => i).filter(i => mask & 2**i)
        const apart = slots.flatMap(i => occurrence(i,E,i))
        for (const tokens of [apart,occurrence('shared',E,...slots)]) {
            const a = version(arr(...Array(n).fill(7)),{tokens})
            const first = check([a],F)
            for (const args of [[],['push',2],['unshift',2],['reverse']]) {
                check(args.length ? first.map(b => edit(b,...args)) : first,G)
            }
        }
    }
    return comparisons
}

// Overlap the two four-cell masks after doubling each input independently.
function repeatedStarts() {
    const zero = arr('X'), one = call(empty(E),'concat',zero)
    const double = a => call(a,'concat',a)
    const layer = (a,mask) => {
        const z = edit(call(a,'concat',mask),'copyWithin',0,a.length,2*a.length)
        return call(call(z,'slice',0,a.length),'flat',1)
    }
    let base = arr('X','X','X','X'), left = arr(one,one,zero,one), right = arr(one,zero,one,one)
    for (let n=1;n<=16;n*=2) {
        const first = layer(base,left)
        for (const mask of [left,right]) {
            const a = layer(first,mask)
            const expected = [...Array(4*n).fill('X'),'<E>']
            assert.equal(new Set(gaps(a)).size,n*(mask===left ? 3 : 4))
            checkSequence(a,expected)
            expectErrors(a,E)
            assert.deepEqual(cells(repair(a)),expected)
        }
        base = double(base)
        left = double(left)
        right = double(right)
    }
}

// Extend a held cut beyond the pilot. The same source offset applies
// to all three gaps, even after an insertion or contraction.
function movingSuffix() {
    const u = empty(E), v = empty(F), w = empty(G)
    for (const [end, cause] of [[-Infinity,G],[-2,G],[-1,F],[0,G],[1,F],[2,E],[Infinity,E],[W,E]]) {
        const head = call(arr(0,1), 'slice', 0, end)
        const base = call(head, 'concat', u, arr('X'), v, arr('X'), w)
        const a = edit(edit(base, 'growTo', 4), 'fill', 'X')
        const b = edit(call(a, 'slice', 2), 'pop')
        const c = call(b, 'slice', 0, 1)
        assert.deepEqual(gaps(c), [0])
        assert.deepEqual(cells(c), ['X'])
        assert.equal(loopLength(c), 2)
        assert.equal(repair(c).length, 2)
        expectErrors(traversal(c).items[1].value, cause)
        expectErrors(loopLength(view(c, 'complete')), cause)
        const inserted = edit(a, 'splice', 1, 0, 'A')
        const replaced = edit(inserted, 'splice', 1, 1, 'T')
        checkSequence(replaced, ['X','T','X','X','X','<E+F+G>'])
        expectErrors(read(repair(replaced),5), E,F,G)
    }
}

export function gapChecks() {
    // One structural payload, even when only one slot is free. The first
    // gap describes the capture, independent of the report's loop rank.
    const { x: pair } = specimen()
    checkSequence(pair, ['X','<E+F>'])
    const [item, terminal] = traversal(pair).items
    assert.equal(item.source.index0, item.loop.index0)
    assert.equal(terminal.source.errorPosition, 0)
    assert.equal(terminal.loop.last, true)
    assert.equal(terminal.source.index0, undefined)
    assert.deepEqual(effects(traversal(pair), {breakAt:0}).bodies, ['X'])
    assert.equal(repair(pair,1), pair)
    const appended = repair(pair,2)
    assert.equal(appended.cells[0],pair.cells[0])
    assert.deepEqual(cells(appended), ['X','<E+F>'])
    assert.equal(appended.tokens.length,0)
    assert.equal(repair(appended),appended)
    assert.equal(traversal(appended).items[1].source.errorPosition,undefined)
    nextEdit()
    repairTies()
    repeatedStarts()
    movingSuffix()
    anchors()
    transfers()
    searchAndText()
    localAndSort()
    sequential()
    const damaged = views.reduce((n,p) => n + continuedDamage(p),0)
    return { damaged, countBounds:insertionCounts(), anchorTable: true, transfer: true, searchAndText: true, localAndSort: true, sequential: true }
}
if (import.meta.main) console.log(gapChecks())
