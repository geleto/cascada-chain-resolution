import assert from 'node:assert/strict'
import { M, Proofs, sparse, sparsePush, Site, Cursor, REQUIRED, view, views, call, edit, literal, loopCopy,
    append, missing, omit, openings, contribute, worlds, replay, traversal, effects, loopLength, read, query,
    sources, nativeExport, UNSAFE, repair, run } from '../index.mjs'
import { arr, specimen, E, F, G, atOnce, uncertain, expectErrors, cells } from './helpers.mjs'

const admitted = a => !traversal(view(a,'complete')).refused
const tree = (count,...events) => ({ maximumCount:count,events })
const inputs = rows => rows.map(row => ({...row,result:row.result.issued}))

function held() {
    const a = view(arr('A'),'complete')
    for (const mayFail of [true,false]) for (const mayLose of [true,false]) {
        const choices = [omit,append('T'),append(F)]
        if (mayLose) choices.push(missing(E))
        const held = inputs(openings(a,tree(1,tree(1,'nested')),{nested:choices,scope:mayFail ? [null,G] : [null]}))
        const one = new Cursor(held.map(r => r.result)).grant(0,1)
        if (mayFail) {
            uncertain(held,a => read(a,0))
            uncertain(held,a => read(a,2))
        } else {
            atOnce(held,a => read(a,0),'held','A')
            atOnce(held,a => read(a,2),'bounds',undefined)
            atOnce(held,a => view(a,'complete') === a,'identity',true)
        }
        uncertain(held,loopLength)
        const first = one.request()
        if (mayFail || mayLose) {
            assert.equal(first,null)
            uncertain(held,admitted)
        } else {
            assert(first.byWorld)
            assert([...first.byWorld.values()].every(item => item.value === 'A'))
            one.refine(id => held[id].controls.nested.kind === 1)
            assert.equal(one.request(),null)
            one.grant(0,2)
            assert.deepEqual([...one.request().byWorld.values()].map(item => item.value),['T',F])
        }
        for (const {result:b,controls:{nested,scope}} of held) {
            const loop = effects(traversal(b))
            if (scope || nested.kind === 2) {
                assert.deepEqual(loop.bodies,[])
                assert(!loop.otherwise)
                expectErrors(loopLength(b),scope || E)
            } else assert.equal(loopLength(b),nested === omit ? 1 : 2)
        }
    }
}

function sharing(p) {
    const a = view(arr('A'),p)
    let checkpoints = 0
    for (const first of [true,false]) for (const nested of [true,false]) {
        const choices = [append('X'),append(F)]
        const maybe = [omit,missing(E),missing(G)]
        const segment = nested ? tree(1,'possible') : 'possible'
        const issuer = tree(2,...first ? ['actual',segment] : [segment,'actual'])
        const held = openings(a,issuer,{ actual:choices,possible:maybe })
        const rows = inputs(held)
        assert.equal(rows.length,6)
        for (const {result:{remaining},controls:{possible}} of held) {
            assert.equal(remaining,Number(possible === omit))
        }
        for (const phase of replay(rows,{
            length:[b => b.length,'bounds'], past:[b => read(b,3),'bounds'],
            admission:[admitted,'role'], old:[b => read(b,0),'held']
        })) {
            const {answers:v,known} = phase
            assert.equal(v.past.timing,REQUIRED)
            assert.equal(v.past.value,undefined)
            assert.equal(v.old.value,'A')
            assert.equal(v.length.timing,known.possible ? REQUIRED : UNSAFE)
            assert.equal(v.admission.timing,known.possible ? REQUIRED : UNSAFE)
            checkpoints++
        }
        for (const {controls:{actual,possible},result:b} of rows) {
            const mark = possible !== omit
            assert.equal(read(b,first || !mark ? 1 : 2),actual.value)
            if (mark) {
                const i = first ? 2 : 1
                assert.equal(read(b,i).error,possible.value.error)
                assert.equal(b.cells[i].loss.error,possible.value.error)
                assert(!admitted(b))
            } else assert(admitted(b))
            const old = b
            const later = contribute(b,append('parent'))
            assert.equal(later.length,old.length+1)
            assert.equal(read(later,old.length),'parent')
        }
        const sibling = openings(a,tree(2,tree(2,'first','second'),'last'),{
            first:[append(1)],second:[omit,append(2),missing(E)],last:[omit,append(3),missing(F)]})
        assert.equal(sibling.length,5)
        for (const {result:{issued,remaining}} of sibling) {
            assert.equal(issued.length + remaining,3)
            assert.equal(read(issued,3),undefined)
        }
        const exhausted = openings(a,tree(1,'first',tree(1,'last')),{
            first:[append(1)],last:[omit,append(3),missing(F)]})
        assert.equal(exhausted.length,1)
        const one = exhausted[0].result
        assert.equal(one.remaining,0)
        assert(admitted(one.issued))
        assert.equal(edit(one.issued,'delete',1).length,2)
        assert.equal(call(one.issued,'slice',0,1).length,1)
        assert.equal(one.remaining,0)
    }
    return checkpoints
}

function movingContributions() {
    // A nested issuer can omit its append. The following unconditional
    // contribution is the same one at rank 0 or 1 in the two outcomes.
    for (const maybe of [append('X'),missing(E)]) {
        const rows=openings(arr(),tree(2,tree(1,'maybe'),'last'),{maybe:[omit,maybe],last:[append('Y')]})
        const r=new Cursor(rows.map(x => x.result.issued)).grant(0,1)
        assert.equal(r.request(),null)
        const b=r.grant(0,2).request()
        assert.deepEqual([...b.byWorld.values()].map(x => [x.value,x.loop.index0]),[['Y',0],['Y',1]])
        assert.equal(r.request(),null)
        r.refine(i => i===1)
        assert.equal(r.request().byWorld.get(1).value,maybe.value)
        assert(r.request().done)
    }
    const a=contribute(contribute(arr(),missing(E)),missing(F))
    const cursor=new Cursor([a])
    assert.deepEqual(cursor.offers().map(([x]) => x.loop.index0).sort(),[0,1])
}

function copies() {
    const input = arr('A','B'), seed = arr('S')
    const blocked = loopCopy(input,seed,{limit:2})
    assert.equal(blocked.status.error.kind,'ArrayCapacityExceeded')
    assert.deepEqual(nativeExport(repair(blocked,2)),['S','A'])
    assert.equal(contribute(blocked,missing(F),'later',2),blocked)
    assert.equal(repair(run(seed,'push',['A','B'],{limit:2}).after),seed)
    for (const stop of [{breakAt:0},{returnAt:0}]) {
        assert.deepEqual(nativeExport(loopCopy(input,seed,{limit:2,...stop})),['S','A'])
    }
    const before = call(arr('A'),'concat',E,arr('B'))
    for (const p of views) {
        const a = view(before,p)
        const out = loopCopy(a,arr())
        const count = loopLength(a)
        assert.equal(out.length,p === 'complete' ? 1 : count)
        assert.equal(admitted(out),p !== 'complete')
        if (p === 'complete') {
            assert.equal(out.cells[0].loss.error,E.error)
            assert.deepEqual(effects(traversal(a)).bodies,[])
        } else {
            assert.deepEqual(cells(out),p === 'prefix' ? ['A','<E>'] : ['A','<E>','B'])
            assert.deepEqual(nativeExport(loopCopy(a,arr(),{breakAt:0})),['A'])
        }
        const sparse = loopCopy(view(literal(Array(2)),p),arr())
        assert.deepEqual(nativeExport(sparse),[undefined,undefined])
        assert.equal(effects(traversal(view(arr(),p))).otherwise,true)
    }
    const rows = worlds({P:[0,G]},({P}) => view(call(arr(0),'concat',E,arr(P),F),'complete'))
    const c = new Cursor(rows.map(r => r.result))
    assert(c.refused)
    atOnce(rows,r => loopCopy(r,arr(1)).length,'role',2)
    const changing = worlds({Q:[E,F]},({Q}) => view(call(arr(0),'concat',Q),'complete'))
    atOnce(changing,r => loopCopy(r,arr()).length,'role',1)
    atOnce(changing,r => admitted(loopCopy(r,arr())),'role',false)
    uncertain(changing,r => sources(query(loopCopy(r,arr()))))
    const {x} = specimen()
    assert.equal(loopLength(x),3)
    const oversized = loopCopy(x,arr(),{limit:2})
    assert.equal(oversized.status.error.kind,'ArrayCapacityExceeded')
    assert.equal(oversized.status.error.source,'loop')
    assert.equal(loopCopy(x,arr(),{limit:3}).status,null)
    assert.equal(loopCopy(x,arr(),{limit:2,breakAt:1}).status,null)
}

function full() {
    for (const n of [M-1,M]) for (const budget of [0,1]) {
        const data = Array(n)
        data[0] = 'first'
        const a = sparse(data)
        for (const count of budget ? [0,1] : [0]) {
            const t = new Proofs({count:budget ? [0,1] : [0]})
            const node = t.produce('append',x => n+x.count)
            const item = t.observe('first',() => node.error || a.slot(0).data,'held')
            assert.equal(item.value,'first')
            assert.equal(t.observe('length',x => n+x.count,'bounds').timing,budget ? UNSAFE : REQUIRED)
            t.refine('seal',{count})
            assert.equal(!!node.error,n+count>M)
            if (count) {
                const r = sparsePush(a,['last'],new Site('append'))
                assert.deepEqual(r.after.status,node.error)
            }
        }
    }
}

export function openChecks() {
    held()
    let phases = 0
    for (const p of views) phases += sharing(p)
    movingContributions()
    copies()
    full()
    return { phases, budgets:[0,1,2], orders:2 }
}
if (import.meta.main) console.log(openChecks())
