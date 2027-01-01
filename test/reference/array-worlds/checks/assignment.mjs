import assert from 'node:assert/strict'
import { worlds, replay, restrict, REQUIRED, UNSAFE, run, edit, call, view, views, literal,
    nativeExport, hostCall, repair, read, query, loopLength, traversal, effects,
    sources, hole, filter, Cursor, report, ascending } from '../index.mjs'
import { arr, cells, sequence, E, F, G, H, W, expectErrors, atOnce, uncertain, specimen } from './helpers.mjs'

const has = a => !!query(a)
const count = a => loopLength(a)
const control = [0,1,2,100,E]
const visibleAt = (a,i) => read(a,i)
const admits = a => !traversal(view(a,'complete')).refused

function throughAppend(policy) {
    const input = view(arr('A','B'),policy)
    let checkpoints = 0
    for (const command of ['assign','delete']) for (const mapping of ['bare','int','default']) {
        const rows = worlds({K:control}, ({K}) => {
            const key = mapping === 'bare' ? K : mapping === 'int' ? filter('int',K) : filter('int',K,0)
            const op = run(input,command,[key,9],{source:'R'})
            const old = op.after
            const pushed = run(old,'push',['T'])
            const a = edit(pushed.after,'assign',0,7)
            const both = edit(a,'assign',1,8)
            const restored = repair(both)
            return { op, old, a, both, pushed, restored }
        })
        const assign = command === 'assign'
        const rejectable = assign || mapping === 'int'
        const projections = {
            ack: [r => r.op.result,'assignment'],
            width: [r => r.old.length,'bounds'], oldEnd:[r => read(r.old,2),'bounds'],
            oldFar:[r => read(r.old,100),'bounds'], pushed:[r => r.pushed.result,'bounds'],
            tail:[r => nativeExport(call(r.pushed.after,'slice',-1)),'relevance'],
            rear:[r => call(r.a,'at',-1),'bounds'], header:[r => nativeExport(call(r.a,'slice',0,1)),'copy'],
            future:[r => read(r.a,100),'bounds'], cleared:[r => nativeExport(r.restored),'assignment'],
            second:[r => read(r.a,1),'held'], error:[r => has(r.a),'error'],
            identity:[r => r.op.changed,'identity'], report:[r => loopLength(r.both),'count'],
            exact:[r => sources(query(r.a)),'error'], all:[r => nativeExport(r.pushed.after),'error']
        }
        const fixed = { ack:undefined, width:2, oldEnd:undefined, oldFar:undefined,
            pushed:3, tail:['T'], rear:'T', header:[7], future:undefined, cleared:[7,8,'T'] }
        for (const { answers:v, name, schedule, settled } of replay(rows,projections)) {
            for (const [k,value] of Object.entries(fixed)) {
                assert.equal(v[k].timing,REQUIRED,k)
                assert.deepEqual(v[k].value,value,k)
            }
            if (!settled) {
                for (const k of ['second','all']) assert.equal(v[k].timing,UNSAFE)
                assert.equal(v.identity.timing,assign ? REQUIRED : UNSAFE)
                assert.equal(v.report.timing,rejectable ? UNSAFE : REQUIRED, 'report depends on a possible miss')
                const risk = rejectable || mapping === 'bare'
                assert.equal(v.error.timing,risk ? UNSAFE : REQUIRED)
                assert.equal(v.exact.timing,risk ? UNSAFE : REQUIRED)
            }
            if (name === 'issue') assert.equal(settled,['sync','ready'].includes(schedule.mode.K))
            checkpoints++
        }
        // Only the successful header or tail handoff can supply K.
        const deliver = atOnce(rows,r => hostCall(call(r.a,'slice',0,1)).actions,'copy',
            [{call:'host',args:[[7]]}])
        for (const K of deliver.value.length ? control : []) {
            const [{result:{ a,old,pushed,both }}] = restrict(rows,{K})
            const replacement = assign ? 9 : hole
            const rejected = K === E && mapping !== 'default'
            const lost = rejected && mapping === 'bare'
            const attempt = rejected && (assign || mapping === 'int') ? ['<E>']
                : assign && (K === 2 || K === 100) ? ['<R>'] : []
            const before = lost ? ['<E>','<E>'] : [
                K === 0 || K === E && mapping === 'default' ? replacement : 'A',
                K === 1 ? replacement : 'B'
            ]
            assert.deepEqual(cells(old),before)
            assert.deepEqual(cells(pushed.after),[...before,'T'])
            const current = [7,before[1],'T']
            assert.deepEqual(cells(a),current)
            assert.deepEqual(sequence(a),[...current.map(x => x === hole ? undefined : x),...attempt])
            assert.deepEqual(sequence(both),[7,8,'T',...attempt])
            assert.equal(hostCall(a).actions.length,Number(!lost && !attempt.length))
            if (assign && K === 100) {
                const cause = query(a).error
                assert.equal(cause.kind,'PropertyValidation')
                assert.equal(cause.address,'100')
                assert.match(cause.advice,/resize!.*push!/)
                assert.equal(cause.source,'R')
            }
        }
    }
    const held = worlds({P:[G,9]}, ({P}) => edit(edit(input,'assign',0,P),'push','T'))
    atOnce(held,a => [a.length, read(a,2), read(a,100)],'bounds',[3,'T',undefined])
    uncertain(held,a => nativeExport(a))
    return checkpoints
}

function independent(policy) {
    const rows = worlds({ K:[0,1,100,E], B:['old',F], P:['placed',G] }, ({K,B,P}) =>
        edit(run(view(arr('A',B),policy),'assign',[K,P],{source:'R'}).after,'assign',0,'X'))
    const check = { any:[has,'error'], point:[a => read(a,1),'held'], exact:[a => sources(query(a)),'error'],
        head:[a => nativeExport(call(a,'slice',0,1)),'copy'] }
    let count = 0
    for (const { answers,known:{ K,B,P } } of replay(rows,check)) {
        assert.deepEqual(answers.head.value,['X'])
        if (K === 1 && P !== undefined || [0,100,E].includes(K) && B !== undefined) {
            assert.equal(answers.point.timing,REQUIRED)
            assert.equal(answers.exact.timing,REQUIRED)
            const expected = K === 1 ? P === G ? ['G'] : [] : [
                ...K === 100 ? ['R'] : K === E ? ['E'] : [], ...B === F ? ['F'] : []].sort()
            assert.deepEqual(answers.exact.value,expected)
        } else if (K !== undefined) {
            assert.equal(answers.exact.timing,UNSAFE)
        }
        if (K === E || K === 100 || B === F && P === G) {
            assert.equal(answers.any.timing,REQUIRED)
            assert.equal(answers.any.value,true)
        }
        count++
    }
    return count
}

function history(policy) {
    const some = (a,i,v,source = 'R') => run(a,'assign',[i,v],{source}).after
    const a = view(arr('A','B'),policy)
    const old = some(a,100,G)
    const retry = some(edit(old,'resize',101),100,9)
    assert.equal(retry.length,101)
    assert.equal(read(retry,100),9)
    assert.equal(call(retry,'hasOwnAt',99),false)
    expectErrors(nativeExport(retry),'R')
    const fixed = repair(retry)
    assert.equal(nativeExport(fixed)[100],9)
    assert(!Object.hasOwn(nativeExport(fixed),99))
    assert.equal(hostCall(old).actions.length,0)
    assert.equal(hostCall(fixed).actions.length,1)
    assert.deepEqual(sequence(old),['A','B','<R>'])
    const twice = some(old,2,G,'another')
    expectErrors(twice,'R','another')
    assert.equal(call(old,'join'),'A,B')
    assert.equal(call(old,'toString'),'A,B')
    assert.equal(call(old,'includes','X'),false)
    const nested = arr(old,'B')
    expectErrors(nativeExport(nested),'R')
    const sorted = run(nested,'sort')
    assert.equal(read(sorted.after,0),old)
    assert.equal(sorted.after.status,null)
    const blocked = run(nested,'sort',[ascending])
    assert.equal(blocked.actions.length,0)
    expectErrors(blocked.after.status,'R')
    assert.equal(repair(blocked.after).cells,nested.cells)
    const held = edit(edit(old,'push','T'),'reverse')
    assert.deepEqual(sequence(held),['T','B','A','<R>'])
    assert.deepEqual(effects(traversal(held),{breakAt:1}).bodies,['T','B'])
    const drained = run(held,'splice',[0])
    assert.deepEqual(sequence(drained.after),['<R>'])
    assert.deepEqual(sequence(drained.result),['T','B','A'])
    for (const p of views) expectErrors(view(old,p),'R')
    for (const name of ['slice','concat','flat','toReversed','toSorted','toSpliced','with']) {
        expectErrors(call(old,name,...name === 'with' ? [0,'X'] : []))
    }
    expectErrors(call(arr(old),'flat',0),'R')
    expectErrors(call(arr(old),'flat',1))
    expectErrors(call(arr(old),'concat'),'R')
    expectErrors(edit(old,'trimTo',0),'R')
    const reset=run(drained.after,'resize',[0])
    assert(reset.changed,'equal resize clears a zero-length rejection')
    assert.equal(reset.result,reset.after)
    expectErrors(reset.after)
    const b = some(view(literal([,'B']),policy),100,9)
    const replaced = edit(b,'setAt',-1,'Z')
    const dense = call(b,'with',-1,'Z')
    assert.deepEqual(cells(replaced),[hole,'Z'])
    assert.deepEqual(cells(dense),[undefined,'Z'])
    assert.equal(read(b,1),'B')
    expectErrors(replaced,'R')
    expectErrors(dense)
    const second = run(b,'with',[5,G],{source:'R2'}).result
    expectErrors(second,'R2')
    assert.deepEqual(cells(second),[undefined,'B'])
    assert.throws(() => [,'B'].with(5,'X'),RangeError)

    const damage = some(view(arr('A',F),policy),E,G)
    const t = edit(some(damage,0,'X'),'push','T')
    assert.deepEqual(sequence(t),['X','<E+F>','T','<E>'])
    assert.deepEqual(cells(repair(t)),['X','<E+F>','T'])
    const twiceBad = some(t,H,G)
    expectErrors(read(twiceBad,1),E,F,H)
    expectErrors(read(twiceBad,0),H)
    expectErrors(report(twiceBad.rejects),E,H)
    for (const name of ['copyWithin','copyWithinCount']) {
        const copied = edit(t,name,0,1,name === 'copyWithin' ? 3 : 2)
        assert.deepEqual(cells(copied),['<E+F>','T','T'])
        expectErrors(call(copied,'slice',0,1),E,F)
        assert.deepEqual(cells(edit(edit(copied,'trimTo',0),'growBy',2)),[hole,hole])
    }
    const moved = run(edit(damage,'reverse'),'splice',[0,1])
    expectErrors(moved.result,E,F)
    expectErrors(moved.after,E)
    assert.deepEqual(sequence(damage),['<E>','<E+F>','<E>'])
    const sparse = edit(literal([1,,3]),'delete',E)
    assert.deepEqual(cells(sparse),['<E>',hole,'<E>'])
    for (const [op,args,rejection] of [['assign',[E,9],true],['setAt',[E,9],true],
        ['delete',[E],false],['deleteAt',[E],false],['fillCount',[9,E,1],false]]) {
        const damaged = edit(a,op,...args)
        assert.deepEqual(cells(repair(damaged)),['<E>','<E>'])
        const clean = edit(damaged,'fill','X')
        assert.deepEqual(sequence(clean),rejection ? ['X','X','<E>'] : ['X','X'])
        expectErrors(call(clean,'slice'))
        assert.equal(call(call(clean,'slice'),'join',','),'X,X')
    }
    const m = edit(view(arr('A','B'),policy),'splice',0,F)
    const marker = some(m,E,G)
    assert.equal(marker.cells[0].loss.error,F.error)
    expectErrors(read(marker,0),E,F)
    expectErrors(traversal(view(marker,'complete')).refused,F)
    assert(admits(some(marker,0,'overwritten')))
}

function groups() {
    const {w} = specimen()
    const base = call(arr(7),'concat',w)
    for (const same of [true,false]) {
        const old = same ? edit(base,'splice',filter('int',G),0,'skip')
            : run(base,'assign',[100,9],{source:'R'}).after
        const both = same ? '<G>' : '<G+R>'
        const rejected = same ? '<G>' : '<R>'
        assert.deepEqual(sequence(old),[7,both])
        assert.equal(traversal(old).items.at(-1).source.errorPosition,1)
        const pushed = edit(old,'push','T')
        assert.deepEqual(sequence(pushed),[7,'T',both])
        assert.deepEqual(cells(repair(old)),[7,'<G>'])
        assert.deepEqual(cells(repair(pushed)),[7,'T','<G>'])
        const drained = run(pushed,'splice',[0])
        assert.deepEqual(sequence(drained.result),[7,'T','<G>'])
        assert.deepEqual(sequence(drained.after),[rejected])
        assert.deepEqual(sequence(view(pushed,'prefix')),[7,both])
        expectErrors(traversal(view(pushed,'complete')).refused,G)
        expectErrors(nativeExport(old),...same ? [G] : [G,'R'])
        const clipped = edit(old,'resize',1)
        assert.deepEqual(sequence(clipped),[7,rejected])
        assert.equal(traversal(clipped).items[1].source.errorPosition,undefined)
        assert.equal(edit(old,'growTo',1),old)
        assert(admits(clipped))
        assert.deepEqual(cells(repair(clipped)),[7])
    }
    const rows = worlds({K:[0,1,F]}, ({K}) => {
        const s = call(edit(arr(),'resize',E),'slice',0,K)
        return { s, marked:edit(s,'assign',E,9) }
    })
    const reader = new Cursor(rows.map(r => r.result.marked)).grant(0,1)
    const item = reader.request()
    reader.close()
    assert.equal(new Cursor(rows.map(r => r.result.s)).request(),null)
    assert.deepEqual([...item.byWorld.values()].map(x => x.source.errorPosition),[undefined,0,0])
    assert.deepEqual(rows.map(r => cells(repair(r.result.marked))),[[],['<E>'],['<E+F>']])
    for (const {result:{marked}} of rows) {
        const drain = run(marked,'splice',[0,1])
        assert.deepEqual(sequence(drain.after),['<E>'])
        assert.equal(drain.result.tokens.length,marked.tokens.length)
        expectErrors(edit(marked,'resize',0))
    }
}

function widths(policy) {
    const empty = view(arr(),policy)
    const rows = worlds({K:[...control,{},'length'],P:[G,9]}, ({K,P}) => {
        const a = edit(empty,'assign',K,P)
        return { a, b:call(empty,'with',K,P), d:edit(empty,'delete',K) }
    })
    for (const key of ['a','b']) {
        atOnce(rows,r => r[key].length,'bounds',0)
        atOnce(rows,r => read(r[key],0),'bounds',undefined)
        atOnce(rows,r => has(r[key]),'assignment',true)
        atOnce(rows,r => count(r[key]),'count',1)
        atOnce(rows,r => nativeExport(repair(r[key])),'assignment',[])
        atOnce(rows,r => nativeExport(call(r[key],'slice',0,0)),'bounds',[])
        assert(new Cursor(rows.map(r => r.result[key])).grant(0,1).request().byWorld)
        uncertain(rows,r => sources(query(r[key])))
    }
    uncertain(rows,r => r.d === empty)
    uncertain(rows,r => has(r.d))
    atOnce(rows,r => r.d.length,'bounds',0)
    atOnce(rows,r => nativeExport(repair(r.d)),'assignment',[])
    const live = worlds({K:[0,1,W]},({K}) => {
        const a = call(view(arr(0),policy),'concat',call(arr(1),'slice',0,K))
        return edit(a,'assign',1,9)
    })
    atOnce(live,count,'count',2)
    atOnce(live,admits,'role',true)
    for (const fn of [a => a.length, a => read(a,1), has]) uncertain(live,fn)
    const singleton = worlds({K:[0,-1,5,W]},({K}) => call(view(arr('old'),policy),'with',K,'new'))
    atOnce(singleton,a => a.length,'bounds',1)
    uncertain(singleton,a => read(a,0))
    uncertain(singleton,count)
    const marked = worlds({K:[0,-1,5,W]},({K}) =>
        call(edit(view(arr('A','B'),policy),'splice',0,F),'with',K,'z'))
    atOnce(marked,a => nativeExport(call(a,'slice',0,0)),'bounds',[])
    uncertain(marked,admits)
    const consumed = worlds({K:[0,1,E]},({K}) => {
        const a = edit(view(arr(arr(),1),policy),'assign',K,9)
        const s = call(call(a,'flat',1),'slice',1)
        return {a, s, sorted:run(edit(s,'push',2),'sort',[ascending])}
    })
    assert.deepEqual(consumed.map(r => cells(r.result.s)),[[1],[],['<E>']])
    assert.deepEqual(consumed.map(r => r.result.sorted.actions.length),[1,0,0])
    uncertain(consumed,r => r.sorted.actions)
    const saved = consumed[2].result
    assert(admits(call(saved.a,'flat',0)))
    assert(!admits(saved.s))
    assert(!admits(call(repair(saved.a),'flat',1)))
    assert(admits(call(edit(saved.a,'fill',3),'flat',1)))
    const impossible = worlds({P:[0,1,2,E],Q:[0,3,F]},({P,Q}) => {
        const a = edit(view(arr(1,2),policy),'splice',0,P)
        return { b:edit(a,'assign',4,'X'), d:edit(a,'delete',99) === a, s:run(a,'splice',[99,Q]) }
    })
    atOnce(impossible,r => [2,3,4].map(i => visibleAt(r.b,i)),'bounds',Array(3).fill(undefined))
    atOnce(impossible,r => [r.b.rejects.length,r.d,r.s.changed,nativeExport(r.s.result)],
        'assignment',[1,true,true,[]])
    uncertain(impossible,r => r.b.length)
}

export function assignmentChecks() {
    let phases = 0
    for (const policy of views) {
        phases += throughAppend(policy) + independent(policy)
        history(policy)
        widths(policy)
    }
    groups()
    return { phases, policies:views.length }
}
if (import.meta.main) console.log(assignmentChecks())
