import assert from 'node:assert/strict'
import { worlds, replay, REQUIRED, UNSAFE, filter, read, query, run, call, edit, view, views, sources,
    repair, loopLength, nativeExport, traversal, Cursor, ascending, hostCall } from '../index.mjs'
import { arr, specimen, E, F, G, W, cells, gaps, uncertain, atOnce, expectErrors } from './helpers.mjs'

const int = x => filter('int',x)
const e = int(E), f = int(F)
const header = a => read(a,0)
const clean = a => nativeExport(call(a,'slice'))
const admitted = a => !traversal(view(a,'complete')).refused

function twice(a, start, count, value = 'X') {
    const first = run(a,'splice',[start,count,value])
    const r = first.result
    const next = run(view(arr('B'),a.policy),'splice',[r,0,'Y'])
    return { first, r, next }
}

function decisions(p) {
    const a = view(arr('A','B'),p)
    const matrix = [[0,true,['E']],[F,false,['E','F']],[f,true,['E','F']],[e,true,['E']],[E,false,['E']]]
    for (const [k,skip,why] of matrix) {
        const { first,r,next } = twice(a,e,k)
        assert(first.veto && first.changed, 'one skippable control vetoes the entire operation')
        assert.deepEqual(first.writes,['rejection'])
        assert.equal(first.after.cells,a.cells)
        assert.equal(first.after.tokens,a.tokens)
        assert.deepEqual(first.actions,[])
        assert.equal(first.after.rejects[0].error,r.error)
        assert.equal(first.after.rejects[0].skip,false)
        assert.deepEqual(sources(r),why)
        assert.equal(r.skip,skip)
        assert.equal(next.veto,skip)
        assert.equal(next.changed,true)
        assert.deepEqual(cells(next.after),['B'])
        assert.equal(next.after.rejects.length,Number(skip))
        assert.deepEqual(gaps(next.after),skip ? [] : [0,1])
        assert.deepEqual(sources(query(call(next.after,'slice'))),skip ? [] : why)
        assert.deepEqual(cells(repair(next.after)),skip ? ['B'] : ['B','<'+why.join('+')+'>'])
        assert.deepEqual(cells(repair(first.after)),['A','B'])
        assert.deepEqual(sources(query(first.after)),why)
        const stored = arr(r,int(r),filter('int',r,0))
        assert.deepEqual(sources(query(stored)),why)
        assert.equal(read(stored,0).skip,skip)
        assert(read(stored,1).skip)
        assert.equal(read(stored,2),0)
    }
    const before = view(arr(G,'B'),p)
    const mixed = twice(before,e,F,int(W))
    expectErrors(mixed.r,E,F)
    expectErrors(mixed.first.after,E,F,G)
    expectErrors(call(mixed.first.after,'slice'),G)
    expectErrors(repair(mixed.first.after),G)
    expectErrors(edit(repair(mixed.first.after),'assign',0,1))
    expectErrors(edit(before,'splice',0,0,int(W)),G,W)
    const ordinary = twice(a,E,F)
    assert(!ordinary.first.veto)
    assert.deepEqual(cells(ordinary.first.after),['<E+F>'])
    assert.deepEqual(gaps(ordinary.first.after),[0,1])
    expectErrors(edit(ordinary.first.after,'assign',0,7),E)
    const ignored = worlds({P:[0,1,2,E,F,f]},({P}) => twice(a,e,P))
    atOnce(ignored,o => clean(o.first.after),'type',['A','B'])
    atOnce(ignored,o => [o.first.changed,o.first.after.status,loopLength(o.first.after)],'count',[true,null,3])
    atOnce(ignored,o => nativeExport(repair(o.first.after)),'assignment',['A','B'])
    uncertain(ignored,o => sources(o.r))
    uncertain(ignored,o => o.next.veto)
    uncertain(ignored,o => clean(o.next.after))
    const cursor = new Cursor(ignored.map(o => o.result.first.after)).grant(0,3)
    const reports = [cursor.request(),cursor.request(),cursor.request()]
    assert(cursor.exhausted)
    assert(reports.some(binding => [...binding.byWorld.values()].every(item => !item.cell)))
    const guaranteed = worlds({P:[0,1,2,E,F]},({P}) => twice(a,e,int(P)))
    atOnce(guaranteed,o => o.next.veto,'type',true)
    atOnce(guaranteed,o => clean(o.next.after),'type',['B'])
    uncertain(guaranteed,o => sources(o.next.result))
    const opposite = worlds({P:[0,1,2,E,F]},({P}) => twice(a,E,int(P)))
    atOnce(opposite,o => o.r.skip,'type',false)
    uncertain(opposite,o => o.first.veto)
    const same = worlds({L:[0,2]},({L}) => {
        const x = read(edit(arr(e,E),'copyWithin',0,1,filter('number',L,0)),0)
        return twice(a,e,x)
    })
    for (const get of [o => o.r,o => query(o.first.after),o => traversal(o.first.after).items.at(-1).value]) {
        atOnce(same,o => get(o).error,'error',E.error)
    }
    uncertain(same,o => o.r.skip)
    uncertain(same,o => admitted(o.next.after))
    const orders = worlds({K:[1,2,E,e],P:[0,1,F,f]},({K,P}) => twice(a,K,P))
    let phases = 0
    for (const {known,selected,settled,answers:v} of replay(orders,{
        veto:[o => o.first.veto,'type'], data:[o => cells(o.first.after),'type'],
        disposition:[o => o.r.skip,'type'], exact:[o => sources(o.r),'error']
    })) {
        if (known.K === e) {
            assert.equal(v.data.timing,REQUIRED)
            assert.deepEqual(v.data.value,['A','B'])
            assert.equal(v.veto.value,true)
            if (!settled) assert.equal(v.exact.timing,UNSAFE)
        } else if (known.K === 2) {
            assert.equal(v.veto.value,false)
            assert.deepEqual(v.data.value,['A','B','X'])
            assert.deepEqual(v.exact.value,[])
        } else if (!settled && [F,f].includes(known.P)) {
            assert.equal(v.veto.timing,UNSAFE)
        }
        if (settled) {
            const {K,P} = selected.controls
            assert.equal(v.veto.value,K === e || K !== 2 && P === f)
            assert.equal(v.disposition.value,K === 2 || K === 1 && (P === 0 || P === 1)
                ? undefined : K !== E && P !== F)
        }
        phases++
    }
    return phases
}

function conversion(p) {
    const a = view(arr('B'),p)
    const cases = [
        [[e],true,['E']], [[e,f],true,['E','F']], [[e,E],false,['E']], [[e,F],false,['E','F']],
        ...[0,4n,{},undefined].map(v => [[e,v],true,['E']])
    ]
    for (const [values,skip,why] of cases) {
        const u = arr(...values)
        const copy = call(u,'slice')
        const newOwner = edit(u,'fill','ok')
        expectErrors(newOwner)
        for (const key of [copy,call(copy,'join',',')]) {
            const r = run(a,'splice',[key,0,'Y'])
            assert.equal(r.veto,skip)
            assert.equal(r.result.skip,skip)
            assert.deepEqual(sources(r.result),why)
            assert.deepEqual(gaps(r.after),skip ? [] : [0,1])
            assert.deepEqual(cells(repair(r.after)),skip ? ['B'] : ['B','<'+why.join('+')+'>'])
        }
        const direct = run(a,'splice',[...values.slice(0,2),'Y'])
        if (values.length > 1) assert(direct.veto)
    }
    for (const value of [Symbol(),Object.create(null)]) {
        const u = arr(e,value)
        for (const explicit of [true,false]) {
            const bound = explicit ? call(u,'join',',') : u
            const r = run(a,'splice',[bound,0,'Y'])
            assert(!r.veto && !r.result.skip)
            expectErrors(r.result,E,explicit ? 'join' : 'splice')
            assert.equal(r.result.error.errors[1].kind,'ScalarConversionFailed')
        }
    }
    for (const typed of [false,true]) {
        const rows = worlds({P:[0,F,E]},({P}) => run(a,'splice',[arr(e,typed ? int(P) : P),0,'Y']))
        atOnce(rows,r => header(r.after),'relevance','B')
        if (typed) atOnce(rows,r => clean(r.after),'type',['B'])
        else uncertain(rows,r => clean(r.after))
        uncertain(rows,r => sources(r.result))
    }
}

function publication(policy) {
    const a = view(arr('A','B'),policy)
    for (const [name,args] of [['sort',[e]],['splice',[e,0,'X']],['fill',['V',e]],
        ['fillCount',['V',0,e]],['setAt',[e,'X']],['deleteAt',[e]],['copyWithin',[0,1,e]],
        ['copyWithinCount',[0,e,1]],...['growBy','growTo','trimBy','trimTo','resize','assign','delete']
            .map(name => [name,[e]])]) {
        const r = run(a,name,args)
        assert(r.veto,name)
        assert.deepEqual(r.writes,['rejection'])
        assert.equal(r.after.cells,a.cells)
        assert.equal(r.after.status,null)
        assert(admitted(r.after))
        const held = query(r.after)
        const append = run(r.after,'push',[7])
        assert.equal(append.result,3)
        expectErrors(append.after,E)
        const fixed = repair(append.after)
        expectErrors(fixed)
        expectErrors(held,E)
        assert.equal(run(fixed,'push',[8]).result,4)
        assert.equal(hostCall(r.after).actions.length,0)
        assert.equal(run(r.after,name,args).changed,true)
    }
    for (const name of ['push','unshift','pop','shift','reverse']) {
        const result = run(a,name,[e,f])
        assert(!result.veto)
        assert.equal(result.after.rejects.length,0)
        if (name.endsWith('push') || name === 'unshift') expectErrors(result.after,E,F)
    }
    const zero = view(arr(),policy)
    assert.deepEqual(cells(edit(zero,'splice',e,0,'X')),['X'])
    const { u } = specimen()
    const kept = run(view(u,policy),'splice',[e,0,'X'])
    assert(kept.veto)
    assert.deepEqual(gaps(kept.after),[0])
    const vetoed = edit(kept.after,'resize',f)
    assert.equal(vetoed.rejects.length,2)
    assert.deepEqual(gaps(vetoed),[0])
    expectErrors(edit(vetoed,'resize',filter('int',E,0)))
    const overlap = edit(edit(a,'growTo',G),'splice',e,F,'X')
    assert.deepEqual(cells(repair(overlap)),['A','B','<G>'])
    expectErrors(overlap,E,F,G)
    const invalid = run(a,'sort',[int(42)])
    assert.equal(invalid.after.status.error.kind,'NotAFunction')
    const pick = call(arr(ascending),'at',e)
    assert(run(a,'sort',[pick]).veto)
    assert(!run(arr(1),'sort',[pick]).veto)
}

export function vetoChecks() {
    let phases = 0
    for (const p of views) {
        phases += decisions(p)
        conversion(p)
        publication(p)
    }
    return { phases, policies:views.length }
}
if (import.meta.main) console.log(vetoChecks())
