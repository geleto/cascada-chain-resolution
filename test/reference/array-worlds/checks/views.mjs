import assert from 'node:assert/strict'
import { Sequence, cell, marker, hole, product, loopLength, traversal, effects,
    sources, views, literal, edit, call, view, run, filter, repair, read, nativeExport,
    query, Inspection, worlds, evidence, Cursor, restrict } from '../index.mjs'
import { E, F, G, W, R, arr, specimen, expectErrors, checkSequence, sequence, atOnce, uncertain } from './helpers.mjs'

// A separate scan with no call to firstGroups, role summaries, metadata
// helpers, diagnostic reduction or the evaluator. Structural and member
// evidence are supplied independently by the finite alphabet below.
function reference(cells, tokens, rejects, policy) {
    const indexed = cells.map((c, i) => ({ index: i, present: c.owns, causes: c.read, value: c.value }))
    const items = []
    const structural = cells.flatMap(c => c.loss).concat(tokens.flatMap(t => t.why))
    if (policy === 'complete' && structural.length) return { items, refused: structural }
    const seen = new Set()
    let prefix = false
    for (let i = 0; i <= cells.length; i++) {
        const here = tokens.filter(t => t.gap === i)
        if (policy === 'prefix' && (here.length || cells[i]?.loss.length)) {
            const suffix = cells.slice(i).flatMap(c => [...c.read, ...c.loss])
            items.push({ causes: [...suffix, ...tokens.flatMap(t => t.why), ...rejects] })
            prefix = true
            break
        }
        const causes = []
        for (const t of here) {
            if (seen.has(t.id)) continue
            seen.add(t.id)
            for (const other of tokens) if (other.id === t.id) causes.push(...other.why)
        }
        const position = causes.length ? i : undefined
        if (i === cells.length) causes.push(...rejects)
        if (causes.length) items.push({ position, causes })
        if (i < indexed.length) items.push(indexed[i])
    }
    return { items, prefix }
}

function metadata(got, i, n) {
    assert.equal(got.length, n)
    assert.equal(got.index0, i)
    assert.equal(got.index, i === undefined ? undefined : i + 1)
    assert.equal(got.revindex0, i === undefined ? undefined : n - i - 1)
    assert.equal(got.revindex, i === undefined ? undefined : n - i)
    assert.equal(got.first, i === undefined ? undefined : i === 0)
    assert.equal(got.last, i === undefined ? undefined : i + 1 === n)
}

function verify(a, ref) {
    // Count before opening traversal. Neither a count nor a refusal is a pull.
    const expected = ref.items
    const count = loopLength(a)
    const trace = traversal(a)
    const full = effects(trace)
    if (ref.refused) {
        expectErrors(count, ...ref.refused)
        expectErrors(trace.refused, ...ref.refused)
        assert.deepEqual(full.bodies, [])
        assert.equal(full.targets.length, 1)
        assert.equal(full.otherwise, false)
        return
    }
    assert.equal(count, expected.length)
    assert.equal(trace.refused, null)
    assert.equal(full.bodies.length, count, 'each indexed position consumes one iteration')
    assert.equal(full.otherwise, count === 0)
    assert.equal(full.targets.length, 0)
    for (let rank = 0; rank < expected.length; rank++) {
        const want = expected[rank], item = trace.items[rank]
        metadata(item.loop, rank, expected.length)
        metadata(item.source, want.index, a.length)
        assert.equal(item.source.present, want.present)
        assert.equal(item.source.errorPosition, want.position, 'only structural evidence has a position')
        if (want.causes.length) expectErrors(item.value, ...want.causes)
        else assert.equal(item.value, want.value)
    }
    if (count) {
        const stopped = effects(trace, { breakAt: 0 })
        assert.deepEqual(stopped.bodies, full.bodies.slice(0,1))
        assert.equal(effects(trace,{ returnAt: 0 }).returned, true)
    }
}

function exhaustive() {
    const alphabet = [
        [hole, false, undefined, [], []], [undefined,true,undefined,[],[]],
        ['A',true,'A',[],[]], [E,true,null,[E],[]], [E,true,null,[E],[E]],
        [hole,false,null,[F],[],F], [E,true,null,[F],[E],F], [E,true,null,[F],[],F]
    ]
    let runs = 0, deliveries = 0
    for (let n = 0; n <= 3; n++) for (const word of product(Array(n).fill(alphabet))) {
        const descriptors = word.map(([data, owns, value, read, loss, flag], i) => ({
            cell: cell(data, 'i' + i, 'i' + i, flag, loss[0]), owns, value, read, loss
        }))
        const patterns = [[], [0], [n], [0,n], [n,0,Math.floor(n/2)]]
        for (const places of patterns) for (const rejection of [false,true]) {
            const ref = places.map((gap,i) => ({ gap, id: i % 2, why: [i === 2 ? G : E] }))
            const tokens = ref.map(({ gap, id, why }) => ({ gap, id, causes: why }))
            const rejects = rejection ? [R] : []
            for (const policy of views) {
                const a = new Sequence(descriptors.map(d => d.cell), { tokens, rejects, policy })
                const expected = reference(descriptors, ref, rejects, policy)
                verify(a, expected)
                deliveries += expected.items.length
                runs++
            }
        }
    }
    return { runs, deliveries }
}

function filters() {
    const { marked, rejected, x } = specimen()
    const old = marked, alias = old
    const f = view(old, 'prefix'), other = view(alias, 'prefix')
    assert.notEqual(f, other)
    assert.equal(f, view(f,'prefix'))
    assert.equal(old, alias)
    assert.equal(call(arr(f),'includes',other), false)
    assert.equal(call(arr(f),'includes',view(f,'prefix')), true)
    checkSequence(f, ['A','<E>'])
    const complete = view(f,'complete')
    checkSequence(complete, [], E)
    checkSequence(view(complete,'ordered'), ['A','<E>','B'])
    assert.equal(call(f,'at',-1),'B')
    const fixed = edit(f,'assign',1,9)
    checkSequence(view(fixed,'complete'), ['A',9,'B'])
    assert.equal(read(old,1), E)
    assert.equal(call(f,'slice').policy, 'prefix', 'slice retains the source view')
    assert.equal(call(f,'splice',0).policy,'prefix')
    assert.equal(read(arr(f),0), f)
    const cycle = []
    cycle.push(cycle)
    const original = literal(cycle)
    Object.freeze(original.cells[0])
    Object.freeze(original.cells)
    Object.freeze(original)
    const changed = view(original,'prefix')
    assert.notEqual(changed,original)
    assert.equal(original.policy,'ordered')
    assert.equal(read(original,0),original)
    assert.equal(read(changed,0),original)
    const never = { pending: true }
    const source = arr(never)
    assert.equal(read(view(source,'complete'),0),never)
    const use = Object.freeze(filter('int',E))
    assert.equal(use.skip,true)
    for (const policy of views) assert.equal(view(use,policy),use)
    for (const value of ['s',{},[],(async function* () {})()]) {
        assert.equal(view(value,'prefix').error.kind,'InvalidArrayOperation')
    }
    for (const p of views) {
        checkSequence(view(rejected,p), ['X','<R>'])
        const a = view(x,p)
        const length = run(a, 'loopLength')
        assert.deepEqual(length.actions, [])
        assert.equal(length.changed,false)
        assert.equal(run(a, 'loopLength', [], { bang: true }).after.status.error.kind, 'ObservationCalledAsMutation')
        expectErrors(nativeExport(a), E,F)
        const all = edit(a,'fill',9)
        assert.equal(all.policy,p)
        assert.equal(repair(all).policy,p)
    }
    checkSequence(view(x,'prefix'), ['<E+F>'])
    checkSequence(view(x,'complete'), [], E,F)
    checkSequence(view(repair(x),'complete'), ['<E>','X','<F>'])
    const limited = repair(x,2)
    assert.deepEqual(sequence(limited), sequence(x))
    const [e,,f2] = traversal(limited).items
    assert.equal(e.source.present,true)
    assert.equal(e.source.errorPosition,undefined)
    assert.equal(f2.source.errorPosition,2)
    const two = traversal(x).items[2]
    assert.equal(two.source.errorPosition,1)
    assert.equal(two.loop.index0,2)
    // The marker and the pushed payload have the very same Error.
    const item = traversal(old).items[1]
    const payload = edit(view(arr(),'complete'),'push',item.value)
    checkSequence(payload,['<E>'])
    assert.equal(item.value.error, read(payload,0).error)
    assert.equal(payload.cells[0].loss,null)
    const flagged = new Sequence([cell('hidden','i','i',F),marker(E,'e')])
    const indexed = traversal(flagged).items[0]
    assert.equal(indexed.cell.data,'hidden')
    assert.equal(indexed.value,F)
    assert.equal(indexed.source.present,true)
    assert.equal(traversal(view(flagged,'prefix')).items[1].source.present,undefined)
    checkSequence(view(flagged,'complete'),[],E)
}

function membership() {
    const { u,v } = specimen()
    const result = worlds({ K:[0,1,W] }, ({K}) => {
        let b = call(call(arr(0),'slice',0,K),'concat',v)
        b = edit(edit(b,'growTo',1),'assign',0,'X')
        return call(u,'concat',b)
    })
    const both = worlds({ J:[0,1,G], K:[0,1,W] }, ({J,K}) => call(
        call(u,'concat',call(arr('A'),'slice',0,J),call(arr('B'),'slice',0,K),v,arr('X')),
        'slice',-3,3))
    const bind = rows => {
        const cursor = new Cursor(rows.map(r => r.result)).grant(0,3)
        const first = cursor.request()
        assert(first.byWorld)
        cursor.close()
        return (_,r) => first.byWorld.get(r.id).value
    }
    const first = bind(result), other = bind(both)
    function check(rows, get, certain, possible) {
        const e = evidence(rows, get)
        assert.equal(e.certain,true)
        assert.deepEqual(e.confirmed.map(l => l.source).sort(),certain)
        assert.deepEqual(e.possible.map(l => l.source).sort(),possible)
    }
    check(result,first,['E'],['E','F'])
    check(both,other,[],['E','F'])
    uncertain(result,first)
    uncertain(both,other)
    for (const r of result) {
        const joined = r.controls.K === 0
        const expected = joined ? ['E','F'] : ['E']
        const next = edit(repair(r.result),'assign',0,'Y')
        checkSequence(next, joined ? ['Y','X'] : ['Y','X','<F>'])
        check([r],first,expected,expected)
        expectErrors(first(null,r),...joined ? [E,F] : [E])
    }
    const choices = { J:[0,1,G], K:[0,1,W] }
    for (const id of ['J','K']) {
        for (const value of choices[id]) {
            const remaining = restrict(both,{[id]:value})
            check(remaining,other,value === 0 ? ['E'] : [],['E','F'])
            uncertain(remaining,other)
            const next = id === 'J' ? 'K' : 'J'
            for (const v of choices[next]) {
                // A failed one-slot slice contributes a marker, width one.
                const widths = Number(v !== 0) + Number(value !== 0)
                const expected = [['E','F'],['E'],['F']][widths]
                const settled = restrict(remaining,{[next]:v})
                assert.equal(settled.length,1)
                const [r] = settled
                assert.equal(repair(r.result).tokens.length,0)
                check(settled,other,expected,expected)
                expectErrors(other(null,r),...[[E,F],[E],[F]][widths])
            }
        }
    }
    atOnce(result,a => sources(query(a)),'error',['E','F'])
    uncertain(result,loopLength)
    for (const r of result) expectErrors(traversal(view(r.result,'prefix')).items[0].value,E,F)
    const inspection = new Inspection(new Error('member'))
    // Same source and kind on a carried diagnostic do not turn it into
    // the current operation's own inspection failure.
    const carried = query(new Inspection(new Error('earlier')))
    expectErrors(query(arr(carried,E)),carried,E)
    assert.equal(query(arr(carried,E,inspection)).error.cause,inspection.cause)
    for (const parts of [[inspection,F],[F,inspection]]) {
        const a = call(arr('H'),'concat',E,literal(parts))
        const held = view(a,'prefix')
        const step = new Cursor([held]).grant(0,2)
        step.request()
        const terminal = step.request()
        step.close()
        const error = terminal.byWorld.get(0).value
        expectErrors(error,E,F,'prefix')
        assert.equal(error.error.errors.find(e => e.kind === 'QueryReflectionFailed').cause,inspection.cause)
        expectErrors(traversal(view(a,'complete')).refused,E)
        const own = query(a)
        assert.equal(own.error.kind,'QueryReflectionFailed')
        assert.equal(own.error.cause,inspection.cause)
        const damaged = edit(arr(1,inspection,3),'fill','V',E)
        expectErrors(read(damaged,0),E)
        expectErrors(read(damaged,1),E,'fill')
    }
}

function expandedOccurrences(policy) {
    const base = view(arr(['A']),policy)
    for (const child of [literal(['X'],'x'),read(base,0)]) {
        const outputs = [0,1].map(i => call(edit(base,'splice',i,0,child),'flat',1))
        assert.deepEqual(new Cursor(outputs).grant(0,1).offers(),[])
        const offers = new Cursor(outputs).grant(0,2).offers()
        const value = read(child,0)
        assert.deepEqual(offers.map(xs => xs.map(x => x.value)).sort(),[['A','A'],[value,value]])
    }
    const inner = run(arr(0),'assign',[0,7],{source:'inner'}).after
    const outer = run(arr(0,3),'assign',[0,inner],{source:'outer'}).after
    const rows = [0,1,E].map(depth => call(view(outer,policy),'flat',depth))
    const cursor = new Cursor(rows).grant(0,1)
    const allowed = policy !== 'complete'
    assert.equal(cursor.offers().length,Number(allowed),'flat preserves Complete admission')
    const offers = cursor.grant(0,2).offers()
    assert.equal(offers.length,allowed ? 2 : 0,'flat preserves Complete admission')
    if (allowed) for (const index of [0,1]) {
        const offer = offers.find(xs => xs.every(x => x.source.index0===index))
        assert.deepEqual(offer.map(x => x.value),rows.map(a => read(a,index)))
    }
    const fixed = [0,1].map(k => call(edit(view(arr(1,2),policy),'assign',k,9),'flat',1))
    assert.deepEqual(new Cursor(fixed).grant(0,1).offers().map(xs => xs.map(x => x.value)),[[9,1]])
}

export function viewChecks() {
    for (const p of ['ordered','complete']) expandedOccurrences(p)
    filters()
    membership()
    return exhaustive()
}
if (import.meta.main) console.log(viewChecks())
