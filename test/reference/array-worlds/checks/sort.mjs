import assert from 'node:assert/strict'
import { worlds, view, views, literal, edit, run, call, filter, failed, command, read, query, sources,
    repair, traversal, nativeExport, version, hole, ascending, descending, equal, throwing, invalidResult,
    effects, replay, UNSAFE } from '../index.mjs'
import { arr, specimen, E, F, G, atOnce, uncertain, permitted, expectErrors, sequence, cells, gaps } from './helpers.mjs'

const admitted = a => !traversal(view(a,'complete')).refused
const has = a => !!query(a)
const size = a => a.status || a.length
const clear = a => command(a,[1],'repair').after

function comparisons(p,name) {
    const dense = name === 'toSorted'
    const a = view(arr(2,1),p)
    const free = worlds({C:[ascending,42,E,filter('int',E),throwing]},({C}) =>
        run(view(arr(hole,1),p),name,[C]))
    atOnce(free,r => [cells(r.result),r.changed,r.actions.length],'sort',[[1,dense ? undefined : hole],!dense,0])
    const one = worlds({P:[0,undefined,F]},({P}) => call(view(arr(P),p),name,E))
    atOnce(one,r => size(r),'sort',1)
    uncertain(one,r => read(r,0))
    const invalid = worlds({P:[0,undefined,F]},({P}) => run(view(arr(2,1,P),p),name,[42]))
    atOnce(invalid,r => [r.result.error.kind,r.result.error.source,r.actions.length],
        'sort',['NotAFunction',name,0])
    uncertain(invalid,r => sources(query(repair(r.after))))
    const conditional = worlds({P:[2,undefined,F]},({P}) => run(view(arr(1,P),p),name,[42]))
    uncertain(conditional,r => failed(r.result))
    assert.deepEqual(nativeExport(conditional[1].result.result),[1,undefined])
    const demand = worlds({P:[undefined,1,E],C:[ascending,42,throwing,F,filter('int',G)]},({P,C}) =>
        run(view(arr(2,P),p),name,[C]))
    let phases = 0
    for (const {known,answers:v,settled} of replay(demand,{
        called:[r => r.actions.length,'sort'], failed:[r => failed(r.result),'sort'],
        direct:[r => failed(r.result) ? sources(r.result) : cells(r.result),'sort'],
        effect:[r => r.changed,'identity']
    })) {
        if (Object.hasOwn(known,'P') && known.P === undefined) {
            assert.equal(v.called.value,0)
            assert.equal(v.failed.value,false)
            assert.deepEqual(v.direct.value,[2,undefined])
        }
        if (!settled && !Object.hasOwn(known,'P') && known.C === 42) {
            assert.equal(v.failed.timing,UNSAFE)
            assert.equal(v.called.value,0)
        }
        assert.equal(v.effect.value,!dense)
        phases++
    }
    const blocked = worlds({C:[ascending,E]},({C}) => run(a,name,[C]))
    uncertain(blocked,r => failed(r.result) ? r.result : size(r.result))
    if (!dense) {
        uncertain(blocked,r => size(r.after))
        assert.deepEqual(nativeExport(repair(blocked[1].result.after)),[2,1])
        const restored=worlds({C:[ascending,equal,E]},({C}) => repair(run(a,name,[C]).after))
        permitted(restored,size,'optionalSort',2)
        uncertain(restored,r => read(r,0))
        for (const [op,args] of [['pop',[]],['resize',[1]],['fill',[0,1]],['splice',[1,1]]])
            uncertain(restored,r => call(edit(r,op,...args),'includes',2))
        uncertain(restored,r => call(edit(r,'shift'),'includes',1))
        const obstructed=worlds({C:[ascending,42,throwing]},({C}) =>
            repair(run(view(arr(E,1),p),name,[C]).after))
        atOnce(obstructed,cells,'sort',['<E>',1])
    } else atOnce(blocked,r => r.after === a,'identity',true)
    const same = view(arr(2,2),p)
    const tie = run(same,name,[equal])
    assert.equal(tie.actions.length,1)
    assert.equal(tie.result.cells[0].source,same.cells[0].source)
    assert.equal(tie.result.cells[1].source,same.cells[1].source)
    const refs = [{i:0},{i:1},{i:2}]
    const stable = run(view(literal(refs),p),name,[equal])
    for (const [i,v] of refs.entries()) {
        assert.equal(read(stable.result,i),v)
        assert(stable.actions.every(event => event.args.every(x => x !== v)))
    }
    const alias = arr(1)
    const graph = run(view(arr(alias,alias),p),name,[equal])
    assert.equal(graph.actions[0].args[0],graph.actions[0].args[1])
    assert.notEqual(graph.actions[0].args[0],alias)
    for (const [c,kind,calls] of [[throwing,'ControlledCallbackFailed',1],
        [invalidResult,'InvalidCallbackResult',1],[42,'NotAFunction',0]]) {
        const r = run(a,name,[c])
        assert.equal(r.result.error.kind,kind)
        assert.equal(r.actions.length,calls)
        assert.equal(r.changed,!dense)
        if (!dense) assert.equal(r.result.error,r.after.status.error)
        assert.equal(repair(r.after),a)
    }
    const x = filter('int',E)
    const skip = run(a,name,[x])
    assert(skip.veto)
    assert.equal(skip.after.rejects.length,Number(!dense))
    assert.equal(skip.after.status,null)
    const prep = run(view(arr(2,x),p),name,[ascending])
    assert(!prep.veto)
    assert(!prep.result.skip)
    assert.equal(prep.actions.length,0)
    expectErrors(prep.result,E)
    const defaultPrep = run(view(arr(E,F,2),p),name)
    expectErrors(defaultPrep.result,E,F)
    const nested = view(arr({x:F},'B'),p)
    const byDefault = run(nested,name)
    assert(!failed(byDefault.result))
    expectErrors(byDefault.result,F)
    const deep = run(nested,name,[ascending])
    expectErrors(deep.result,F)
    assert.equal(deep.actions.length,0)
    return phases
}

function gapsAndFlags(p,name) {
    const dense = name === 'toSorted'
    const { u } = specimen()
    const old = edit(edit(view(arr(50,70),p),'splice',E,0,90),'unshift',60)
    const out = run(old,name,[descending])
    const sorted = out.result
    assert.deepEqual(cells(sorted),[70,60,50])
    assert(admitted(call(old,'slice',0,1)))
    assert.deepEqual(nativeExport(call(old,'slice',0,1)),[60])
    assert.deepEqual(gaps(sorted),[0,1,2,3])
    assert.deepEqual(sequence(view(sorted,'prefix')),['<E>'])
    for (const args of [[0,1],[-1]]) {
        const b = call(sorted,'slice',...args)
        expectErrors(b,E)
        assert(!admitted(b))
    }
    assert.equal(read(sorted,0),70)
    expectErrors(call(edit(sorted,'unshift','H'),'slice',0,1))
    expectErrors(call(edit(sorted,'push','T'),'slice',-1))
    assert.equal(out.after,dense ? old : sorted)
    const rows = worlds({K:[0,1,2,E]},({K}) => {
        const a = edit(edit(view(arr(50,70),p),'splice',K,0,90),'unshift',60)
        return call(a,name,descending)
    })
    uncertain(rows,a => has(call(a,'slice',0,1)))
    atOnce(rows.slice(0,3),a => read(a,0),'sort',90)
    for (const trailing of [true,false]) {
        const data = view(arr(2,1),p)
        const a = trailing ? call(data,'concat',u) : edit(data,'splice',E,0,'lost')
        const failed = run(a,name,[throwing],{source:'C'})
        expectErrors(failed.result,'C')
        expectErrors(a,E)
        if (!dense) {
            expectErrors(failed.after,'C')
            const corrected = repair(failed.after)
            assert.deepEqual(cells(corrected),[2,1,'<E>'])
            expectErrors(corrected,E)
        } else assert.equal(failed.after,a)
        const ok = run(a,name,[ascending])
        assert.deepEqual(cells(ok.result),[1,2])
        assert.deepEqual(gaps(ok.result),[0,1,2])
        assert.deepEqual(gaps(a),trailing ? [2] : [0,1,2])
    }
    const placed = call(view(arr(2,1),p),'concat',F)
    const blocked = run(placed,name)
    expectErrors(blocked.result,F)
    assert.deepEqual(effects(traversal(view(placed,'prefix')),{breakAt:0}).bodies,[2])
    if (!dense) {
        assert.deepEqual(effects(traversal(blocked.after)).bodies,[])
        assert.deepEqual(cells(repair(blocked.after)),[2,1,'<F>'])
    }
    for (const b of [arr(),arr(hole,hole),arr(hole,'A'),arr(undefined),arr(1)]) {
        const input = call(view(b,p),'concat',u)
        const a = version(input,{cells:input.cells.map((c,i) => !c.present && !i ? {...c,flag:F} : c)})
        const op = run(a,name,[E])
        const write = a.cells.some(c => c.present)
        assert.equal(op.changed,!dense && write)
        assert.equal(op.actions.length,0)
        const expected = dense && a.length || write ? Array.from({length:a.length+1},(_,i) => i) : [a.length]
        assert.deepEqual(gaps(op.result),expected)
        if (b.length === 2 && write) {
            assert.equal(read(op.result,0),'A')
            expectErrors(read(op.result,1),F)
            assert.equal(op.result.cells[1].present,dense)
            assert.equal(clear(op.result).cells[1].present,dense)
            assert.equal(read(clear(op.result),1),undefined)
            expectErrors(read(a,0),F)
        }
    }
}

export function sortChecks() {
    let phases = 0
    for (const p of views) for (const name of ['sort','toSorted']) {
        phases += comparisons(p,name)
        gapsAndFlags(p,name)
    }
    return { phases }
}
if (import.meta.main) console.log(sortChecks())
