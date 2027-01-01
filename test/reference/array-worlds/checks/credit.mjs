import assert from 'node:assert/strict'
import { worlds, Cursor, call, view, edit, run, filter, loopLength, views,
    traversal, effects, repair, read, nativeExport, sources } from '../index.mjs'
import { E, F, G, W, arr, specimen, expectErrors, display, atOnce, uncertain, sequence } from './helpers.mjs'

const options = (rows, first = 0, end = Infinity) => new Cursor(rows.map(r => r.result)).grant(first,end)
const labels = cursor => cursor.offers().map(o => o[0].cell ? display(o[0].value) : 'report')
const get = (binding, fn) => [...binding.byWorld.values()].map(fn)
const values = binding => get(binding, item => display(item.value))
const firstReport = offers => offers.find(items => !items[0].cell)

function parkedAndFresh() {
    let orders = 0
    for (const command of ['delete','assign']) for (const policy of views) {
        const rows = worlds({ I:[0,1,W], J:[0,1,2,E] }, ({I,J}) => {
            const a = edit(view(arr('A'),policy),'splice',filter('int', I,0),0,'X')
            return edit(a,command,J,1)
        })
        const prefix = policy === 'prefix'
        const one = options(rows,0,1)
        const offered = one.request()
        if (prefix) {
            assert(offered.byWorld)
            assert(get(offered,i => i.source.index0).every(i => i === 0))
            assert.equal(one.request(),null)
        } else {
            assert.equal(offered,null, 'credit restricts every possible rank')
            assert.equal(options(rows,0,2).request(),null)
        }
        for (const name of ['I','J']) for (const chosen of name === 'I' ? [0,1,W] : [0,2]) {
            const keep = id => rows[id].controls[name] === chosen
            const fresh = rows.filter(r => keep(r.id))
            const parked = options(rows,0,1)
            const before = parked.request()
            parked.refine(keep)
            const reader = options(fresh,0,1)
            if (!prefix) assert.deepEqual(labels(parked),labels(reader))
            if (name === 'J' && chosen === 2 && !prefix) {
                assert.equal(parked.request(),null)
                parked.grant(0,2)
                reader.grant(0,2)
                assert.deepEqual(labels(parked).sort(),['A','X'])
                assert.deepEqual(labels(reader).sort(),['A','X'])
                const first = parked.request(), second = parked.request()
                for (const binding of [first,second]) {
                    assert.equal(new Set(values(binding)).size,1)
                    assert.equal(new Set(get(binding,i => i.loop.index0)).size,2)
                }
                assert.notDeepEqual(values(first),values(second))
                if (command === 'assign') {
                    assert.equal(parked.request(),null)
                    parked.grant(0,3)
                    const terminal = parked.request()
                    assert(get(terminal,i => i.loop.index0).every(i => i === 2))
                    assert(get(terminal,i => i.loop.structuralError).every(Boolean))
                    assert(get(terminal,i => i.source.errorPosition).every(i => i === undefined))
                }
                assert(parked.exhausted)
            } else {
                const b = before || parked.request()
                assert(b.byWorld)
                assert(get(b,i => i.source.index0).every(i => i === 0))
                const freshFirst = reader.request()
                assert(freshFirst.byWorld)
                if (name === 'J' && chosen === 0) {
                    assert(values(freshFirst).every(v => v === (command === 'assign' ? 1 : undefined)))
                    assert(get(freshFirst,i => i.source.present).every(v => v === (command === 'assign')))
                }
                for (const id of b.byWorld.keys()) if (keep(id)) {
                    const item = b.byWorld.get(id)
                    assert.equal(item.source.present,rows[id].result.cells[0].present)
                }
                parked.refine(id => id === fresh[0].id)
                parked.grant(0,Infinity)
                while (!parked.exhausted) {
                    const next = parked.request().byWorld.get(fresh[0].id)
                    assert.notEqual(next.source.index0,0, 'wider credit excludes issued positions')
                }
            }
            orders++
        }
        const bare = worlds({ I:[0,1,E] }, ({I}) =>
            edit(edit(view(arr('A'),policy),'splice',I,0,'X'),command,0,1))
        assert.equal(!!options(bare,0,1).request(),policy === 'ordered')
        const ready = options(bare,0,2).request()
        if (policy !== 'ordered') assert.equal(ready,null)
        else {
            assert(ready.byWorld)
            assert.deepEqual(get(ready,i => i.loop.index0),[0,0,0])
            assert(get(ready,i => i.source.index0).every(i => i === 0))
        }
        const missed = worlds({ I:[0,1,E] }, ({I}) =>
            edit(edit(view(arr('A'),policy),'splice',I,0,'X'),command,2,1))
        if (policy === 'ordered') {
            assert.equal(options(missed,0,1).request(),null)
            assert.deepEqual(values(options(missed,0,2).request()), ['A','A','A'])
        }
    }
    return orders
}

function heldDeletion() {
    for (const policy of views) {
        const rows = worlds({ K:[0,1,W] }, ({K}) => {
            const old = call(view(arr('A'),policy),'slice',0,K)
            return { old, a: run(edit(old,'delete',0),'push',['B'],{ordinal:3}).after }
        })
        const a = rows.map(r => ({ ...r, result: r.result.a }))
        const saved = new Cursor(rows.map(r => r.result.old))
        if (policy === 'complete') assert.equal(saved.request(),null)
        const cursor = options(a,0,1)
        const firstRank = cursor.request()
        if (policy === 'prefix') {
            assert.deepEqual(get(firstRank,i => i.source.index0),[0,0,0])
            assert.deepEqual(values(firstRank),['B',undefined,undefined])
        } else assert.equal(firstRank,null)
        cursor.grant(0,2)
        const step = cursor.request()
        if (policy === 'prefix') {
            assert.equal(step,null)
        } else {
            assert.deepEqual(values(step), ['B','B','B'])
            for (const item of step.byWorld.values()) {
                for (const p of [item.source,item.loop]) {
                    assert(p.last)
                    assert.equal(p.revindex0,0)
                    assert.equal(p.revindex,1)
                }
                assert(item.source.present)
            }
            assert.deepEqual(get(step,i => i.loop.index0),[0,1,1])
            assert.deepEqual(get(step,i => i.source.length),[1,2,2])
        }
        cursor.refine(id => id === 2)
        if (policy === 'prefix') assert.deepEqual(values(cursor.request()),['B'])
        else assert.deepEqual(get(cursor.request(), i => i.source.present), [false])
        assert(cursor.exhausted)
        const before = rows[2].result.old
        if (policy === 'complete') expectErrors(traversal(before).refused,W)
        const output = effects(traversal(rows[2].result.a))
        assert.deepEqual(output.bodies,[undefined,'B'])
        assert.deepEqual(effects(traversal(rows[2].result.a),{ breakAt:0 }).bodies,[undefined])
        const choices = worlds({ K:[0,1,W] }, ({K}) => edit(view(arr(undefined),policy),'delete',K))
        const held = options(choices,0,1)
        const selected = held.request()
        held.close()
        assert.deepEqual(get(selected,i => i.source.present),[false,true,true])
        assert.deepEqual(values(selected),[undefined,undefined,'<W>'])
        assert(get(selected,i => i.source.last).every(Boolean))
        assert.deepEqual(get(selected,i => i.loop.last),[true,true,false])
        assert.deepEqual(sequence(choices[2].result),['<W>','<W>'])
        const owner = view(arr('A','B'),policy)
        const beforeShift = new Cursor([owner])
        const firstOld = beforeShift.request()
        const current = edit(owner,'shift')
        assert.deepEqual(values(firstOld),['A'])
        assert.deepEqual(get(firstOld,i => i.source.length),[2])
        assert.deepEqual(values(beforeShift.request()),['B'])
        assert.equal(read(current,0),'B')
    }
}

function terminalCredit() {
    const { u,v,w } = specimen()
    const rows = worlds({ K:[0,1,E] }, ({K}) =>
        call(edit(arr('A'),'splice',K,0,'X'),'concat',v))
    const wide = options(rows,0,3)
    const first = wide.request(firstReport)
    assert.deepEqual(values(first),['<F>','<F>','<E+F>'])
    assert.deepEqual(get(first,i => i.loop.index0),[2,2,1])
    assert.deepEqual(get(first,i => i.loop.last),[true,true,true])
    assert.deepEqual(values(wide.request()),['A','A','A'])
    assert.equal(wide.request(),null)
    wide.refine(id => id === 2)
    assert(wide.exhausted)
    // The certified prefix already includes the terminal in one world.
    const jump = options(rows,2,3)
    assert.equal(jump.request(),null)
    jump.refine(id => id !== 2)
    assert.deepEqual(values(jump.request()),['<F>','<F>'])
    assert(jump.exhausted)
    const group = worlds({ K:[0,1,G] }, ({K}) => call(u,'concat',
        run(edit(call(call(arr(0),'slice',0,K),'concat',v),'growTo',1),'assign',[0,'X'],{ordinal:4}).after))
    const one = options(group,0,1)
    assert.deepEqual(values(one.request()),['X','X','X'])
    assert.equal(one.request(),null)
    one.grant(1,2)
    const bound = one.request()
    assert.deepEqual(values(bound),['<E+F>','<E+F>','<E+F>'])
    assert(get(bound,i => i.source.errorPosition).every(i => i === 0))
    assert(one.exhausted)
    const both = worlds({ J:[0,1,G], K:[0,1,W] }, ({J,K}) => {
        let s = call(call(call(arr(0),'slice',0,K),'concat',u,arr('A'),v,arr('B'),w,arr('C')),'slice',1,3)
        s = edit(s,'fill','X')
        return call(call(arr('p'),'slice',0,J),'concat',s)
    })
    for (const end of [2,3,4]) {
        const fresh = options(both,0,end)
        assert.equal(fresh.offers().some(row => !row[0].cell),end === 4)
        fresh.grant(0,4)
        const b = fresh.request(firstReport)
        assert.deepEqual(get(b,i => i.source.errorPosition),[0,0,0,1,1,1,1,1,1])
        assert.deepEqual(get(b,i => i.loop.index0),[2,2,2,3,3,3,3,3,3])
        assert.deepEqual(values(b).slice(0,3),['<F+G>','<E+F>','<E+F>'])
        assert(!fresh.offers().some(row => !row[0].cell))
        fresh.close()
        assert.deepEqual(values(b).slice(0,3),['<F+G>','<E+F>','<E+F>'])
    }
    const cut = worlds({J:[0,1],K:[0,1]},({J,K}) => call(call(u,'concat',
        call(arr('A'),'slice',0,J),call(arr('B'),'slice',0,K),v,arr('X')),'slice',-3,3))
    for (const key of ['J','K']) {
        const c = options(cut,0,4)
        const b = c.request(firstReport)
        assert.deepEqual(values(b),['<E+F>','<E+F>','<E+F>','<F>'])
        c.refine(id => cut[id].controls[key] === (key === 'J' ? 1 : 0))
        c.refine(id => id === 2)
        assert.equal(display(b.byWorld.get(2).value),'<E+F>')
        assert(!c.offers().some(row => !row[0].cell))
    }
}

function capturedAndPaced() {
    const { u,v } = specimen()
    for (const K of [0,1,W]) {
        const x = edit(edit(call(call(arr(0),'slice',0,K),'concat',u),'growTo',1),'assign',0,'X')
        const before = traversal(x)
        const now = edit(x,'assign',0,'Y')
        assert.deepEqual(sequence(now),['Y','<E>'])
        assert.equal(before.items.find(i => i.cell).value,'X')
    }
    const x = worlds({ K:[0,1,W] }, ({K}) =>
        run(edit(call(call(arr(0),'slice',0,K),'concat',u),'growTo',1),'assign',[0,'X'],{ordinal:4}).after)
    const c = options(x,0,1)
    assert.deepEqual(labels(c),['X'])
    c.grant(0,2)
    assert.deepEqual(labels(c).sort(),['X','report'])
    const reader = options(x,0,2)
    const item = reader.request(offers => offers.find(row => row[0].cell))
    reader.close()
    assert(get(item,i => i.source.first && i.source.last && i.source.present).every(Boolean))
    assert.deepEqual(get(item,i => i.loop.index0),[0,0,0])
    const warning = c.request(firstReport)
    assert.deepEqual(get(warning,i => i.source.errorPosition),[0,1,1])
    assert.deepEqual(values(c.request()),['X','X','X'])
    for (const r of x) {
        const actual = effects(traversal(r.result), { breakAt:0 })
        assert.equal(display(actual.bodies[0]),'X')
        assert.equal(actual.bodies.length,1)
    }
    // A close does not cancel the sole outstanding request, even with no
    // earlier body ready to supply credit.
    const request = options(x,0,1)
    assert.deepEqual(values(request.request()),['X','X','X'])
    assert.equal(request.request(),null)
    request.close()
    request.grant(0,2)
    assert(request.request().byWorld)
    assert(request.request().done)

    const tied = worlds({K:[0,1,W]}, ({K}) => {
        const a = edit(call(call(arr('A'),'slice',0,K),'concat',v),'resize',1)
        return run(a,'assign',[2,'miss'],{source:'R'}).after
    })
    const terminal = options(tied,0,2).request(firstReport)
    assert.deepEqual(values(terminal),['<F+R>','<R>','<R>'])
    assert.deepEqual(get(terminal,i => i.source.errorPosition),[0,undefined,undefined])
    assert.deepEqual(get(terminal,i => i.loop.structuralError),[true,true,true])
    const conditional = worlds({K:[0,1]},({K}) => {
        const kept = call(v,'slice',0,K)
        return run(call(arr('X'),'concat',kept),'assign',[5,'x'],{source:'R'}).after
    })
    const report = options(conditional,0,2).request(firstReport)
    assert.deepEqual(get(report, i => i.loop.index0),[1,1])
    assert.deepEqual(get(report, i => i.source.errorPosition),[undefined,1])
    assert.deepEqual(values(report),['<R>','<F+R>'])
}

function repeatedDestinations() {
    let runs = 0
    for (const policy of views) {
        const owner = edit(view(arr('A','B'),policy),'assign',0,'C')
        for (const [name,args] of [['assign',k => [k,1]],['delete',k => [k]],
            ['fill',k => ['X',k]],['copyWithin',k => [0,1,k]]]) {
            const rows = worlds({ K:[0,1,2,E] },({K}) => edit(owner,name,...args(K)))
            for (const place of [a => a, a => call(arr(),'concat',a), a => call(a,'slice',0,1)]) {
                const cases = rows.map(r => ({...r,result:place(r.result)}))
                const reader = options(cases,0,1)
                const bound = reader.request()
                assert(bound?.byWorld,policy+' '+name)
                for (const {id,result} of cases) {
                    const item = bound.byWorld.get(id)
                    assert.equal(item.source.index0,0)
                    assert.equal(item.source.present,result.cells[0].present)
                    assert.equal(item.value,read(result,0))
                }
                reader.refine(id => id===0)
                const next = reader.request()
                assert(next===null || next.done)
                runs++
            }
        }
        // Two unresolved writes can both leave slot zero alone. Neither
        // the earlier data nor a firm presence can be inferred at binding.
        const both = worlds({ J:[0,1], K:[0,1] },({J,K}) =>
            edit(edit(owner,'assign',J,1),'delete',K))
        const binding = options(both,0,1).request()
        assert.deepEqual(values(binding),[undefined,1,undefined,'C'])
        assert.deepEqual(get(binding,item => item.source.present),[false,true,false,true])
        // Replacing A before a moving insertion cannot pin it to rank zero.
        const moving = worlds({ I:[0,1], J:[0,1,2] },({I,J}) =>
            edit(edit(call(owner,'slice',0,1),'splice',I,0,'X'),'assign',J,1))
        const cursor = options(moving,0,1)
        const first = cursor.request()
        if (policy==='prefix') assert(first?.byWorld)
        else {
            assert.equal(first,null)
            cursor.refine(id => moving[id].controls.J===2)
            cursor.grant(0,2)
            assert.deepEqual(labels(cursor).sort(),['C','X'])
        }
    }
    return runs
}

function repeatedSurvivors() {
    // All five values are equal. Each occurrence still needs its own
    // binding across all three placements of the insertion.
    for (const policy of ['ordered','complete']) {
        const a=view(arr('X','X','X','X'),policy)
        const c=new Cursor([0,2,4].map(i => edit(a,'splice',i,0,'X'))).grant(0,4)
        const ranks=() => c.offers().map(xs => xs.map(x => x.loop.index0)).sort((a,b) => a[0]-b[0])
        const initial=[[1,0,0],[2,1,1],[3,3,2]]
        assert.deepEqual(ranks(),initial)
        c.grant(0,5)
        assert.deepEqual(ranks(),[[0,2,4],...initial,[4,4,3]])
    }
}

function repairedOccurrences() {
    // A new repair appends even if reversal put its gap before a stored Error.
    const first=repair(edit(arr(),'growBy',E))
    const second=edit(edit(first,'growBy',F),'reverse')
    for (const policy of views) {
        const a=run(view(second,policy),'repair').after
        const c=new Cursor([a])
        assert.deepEqual(labels(c).sort(),policy==='prefix' ? ['<E>'] : ['<E>','<F>'])
        for (const rank of [0,1]) {
            const b=c.request(offers => offers.find(([x]) => x.loop.index0===rank))
            assert.equal(b.byWorld.get(0).value.error,rank ? F.error : E.error)
            assert.equal(b.byWorld.get(0).loop.structuralError,false)
        }
        assert(c.request().done)
    }
    // The appended cell can move with the indexed length of a held cut.
    const rows=[0,1].map(k => {
        const a=edit(call(arr('A'),'slice',0,k),'growBy',E)
        return run(a,'repair',[],{ordinal:3}).after
    })
    const reader=new Cursor(rows).grant(0,1)
    assert.equal(reader.request(),null)
    const b=reader.grant(0,2).request()
    assert.deepEqual(values(b),['<E>','<E>'])
    assert.deepEqual(get(b,x => x.loop.index0),[0,1])
    reader.refine(id => id===1)
    assert.deepEqual(values(reader.request()),['A'])
    assert(reader.request().done)
}

function overlappingSelections() {
    // Shift two equal-width slices. Every occurrence in their intersection
    // survives, even when several other bindings still have no known value.
    const letters='ABCDEFGHIJK'
    for (const policy of ['ordered','complete']) {
        const a=view(arr(...letters),policy)
        for (let width=2; width<=6; width++) for (let shift=1; shift<width; shift++) {
            const starts=[0,shift]
            const c=new Cursor(starts.map(i => call(a,'slice',i,i+width))).grant(0,1)
            assert.equal(c.request(),null)
            c.grant(0,width)
            const common=[...letters.slice(shift,width)]
            const stable=c.offers().filter(([x,y]) => x.value===y.value)
            assert.deepEqual(stable.map(([x]) => x.value).sort(),common)
            const delivered=[]
            for (const letter of common.toReversed()) {
                const b=c.request(offers => offers.find(xs => xs.every(x => x.value===letter)))
                assert.deepEqual(get(b,x => x.loop.index0),starts.map(i => letters.indexOf(letter)-i))
                delivered.push(b)
            }
            for (let j=0; j<shift; j++) {
                const b=c.request()
                assert(b?.byWorld,'bind the unissued slots after moving survivors')
                delivered.push(b)
            }
            assert(c.request().done)
            for (const [id,start] of starts.entries()) {
                const items=delivered.map(b => b.byWorld.get(id)).sort((x,y) => x.loop.index0-y.loop.index0)
                assert.deepEqual(items.map(x => x.value),[...letters.slice(start,start+width)])
                items.forEach((x,i) => {
                    assert.equal(x.loop.index0,i)
                    assert.equal(x.source.index0,i)
                    assert.equal(x.loop.length,width)
                })
            }
        }
        // ABCDE or CDEFG. With four credits E can still move outside the
        // grant. Crossing out C and D permits B/F without consuming E.
        const c=new Cursor([0,2].map(i => call(a,'slice',i,i+5))).grant(0,4)
        assert.deepEqual(labels(c).sort(),['C','D'])
        const take=letter => c.request(offers => offers.find(xs => xs[0].value===letter))
        take('D')
        take('C')
        assert.deepEqual(values(c.request()),['B','F'])
        assert.equal(c.request(),null)
        c.grant(0,5)
        assert.deepEqual(values(take('E')),['E','E'])
        c.refine(id => id===1)
        assert.deepEqual(values(c.request()),['G'])
        assert(c.request().done)

        // Add an in-credit D30 diagnostic to both outcomes. It can go
        // before, between or after the indexed bindings.
        const rows=[0,2].map(i => edit(call(a,'slice',i,i+5),'assign',8,'X'))
        const mixed=new Cursor(rows).grant(0,6)
        for (const x of 'CDE') mixed.request(offers => offers.find(([i]) => i.cell && i.value===x))
        assert.deepEqual(labels(mixed).sort(),['A','B','report'])
        const pair=mixed.request(offers => offers.find(([i]) => i.cell && i.value==='B'))
        assert.deepEqual(values(pair),['B','G'])
        assert.deepEqual(get(pair,i => i.loop.index0),[1,4])
        assert.deepEqual(get(mixed.request(firstReport),i => i.loop.index0),[5,5])
        assert.deepEqual(values(mixed.request()),['A','F'])
        assert(mixed.request().done)
    }
}

function ambiguousSelections() {
    for (const policy of views) {
        const a=view(arr('A','B','C','D'),policy)
        const cuts=starts => starts.map(i => call(a,'slice',i,i+2))
        const disjoint=new Cursor(cuts([0,2])).grant(0,1)
        assert.deepEqual(values(disjoint.request()),['A','C'])
        assert.equal(disjoint.request(),null)
        assert.deepEqual(values(disjoint.grant(0,2).request()),['B','D'])

        const overlap=new Cursor(cuts([0,1])).grant(0,1)
        const triangle=[0,1,2].map(i => edit(call(a,'slice',0,3),'splice',i,1))
        if (policy==='prefix') {
            assert.deepEqual(values(overlap.request()),['A','B'])
            assert.deepEqual(values(overlap.grant(0,2).request()),['B','C'])
            const next=new Cursor(triangle).grant(0,2)
            assert.deepEqual(values(next.request()),['B','A','A'])
            assert.deepEqual(values(next.request()),['C','C','B'])
            continue
        }
        // Both ranks must fit the grant, including after a parked pull.
        assert.equal(overlap.request(),null)
        const survivor=overlap.grant(0,2).request()
        assert.deepEqual(values(survivor),['B','B'])
        assert.deepEqual(get(survivor,i => i.loop.index0),[1,0])
        const other=overlap.request()
        assert.deepEqual(values(other),['A','C'])
        assert.deepEqual(get(other,i => i.loop.index0),[0,1])
        assert(overlap.request().done)

        // Every pair of deletions leaves a different guaranteed
        // survivor. Two eager promises cannot preserve all three.
        for (const [keep,letter] of ['A','B','C'].entries()) {
            const c=new Cursor(triangle).grant(0,2)
            assert.equal(c.request(),null)
            c.refine(i => i!==keep)
            const common=c.request(offers => offers.find(xs => xs.every(x => x.value===letter)))
            const rest=c.request()
            for (const [i,item] of common.byWorld) {
                const delivered=[item,rest.byWorld.get(i)].sort((a,b) => a.loop.index0-b.loop.index0)
                assert.deepEqual(delivered.map(x => x.value),['A','B','C'].toSpliced(i,1))
            }
            assert(c.request().done)
        }
    }
}

function gates() {
    const rows = worlds({ K:[0,1,2,E] }, ({K}) => {
        const first = run(arr(1,2,3),'splice',[1,K])
        const resized = edit(first.after,'resize',2)
        const fixed = edit(resized,'assign',1,'X')
        return { first, resized, fixed }
    })
    atOnce(rows,r => loopLength(view(r.resized,'prefix')),'count',2)
    uncertain(rows,r => loopLength(view(r.resized,'complete')))
    atOnce(rows,r => loopLength(view(r.fixed,'complete')),'count',2)
    atOnce(rows,r => nativeExport(r.fixed),'relevance',[1,'X'])
    const q = worlds({ P:['B', F] }, ({P}) => call(arr('H'),'concat',E,arr(P)))
    atOnce(q,a => loopLength(view(a,'prefix')),'count',2)
    atOnce(q,a => sources(loopLength(view(a,'complete'))),'role',['E'])
    const prefix = new Cursor(q.map(r => view(r.result,'prefix')))
    assert.deepEqual(values(prefix.request()),['H','H'])
    assert.deepEqual(values(prefix.request()),['<E>','<E+F>'])
    for (const p of views) {
        const a = view(arr('A','B'),p)
        const b = call(a,'concat',filter('int',E),arr('T'))
        assert.deepEqual(sequence(b),['A','B','<E>','T'])
        const absent = edit(a,'splice',filter('int',E),0,'X')
        assert.deepEqual(sequence(absent),['A','B','<E>'])
        const fixed = repair(absent)
        assert.deepEqual(sequence(fixed),['A','B'])
    }
}

function selectedRoot() {
    let runs=0
    for (const policy of views) for (const reversed of [true,false]) {
        const a=view(arr('A','B'),policy)
        const inputs=[filter('int',E),0]
        if (reversed) inputs.reverse()
        const rows=inputs.map(k => call(a,'slice',k))
        for (const [chosen,k] of inputs.entries()) {
            const pending=new Cursor(rows)
            assert.equal(pending.request(),null)
            pending.refine(i => i===chosen)
            const fresh=new Cursor([rows[chosen]])
            assert.deepEqual(labels(pending),labels(fresh))
            if (k===0) {
                assert.deepEqual(labels(pending),policy==='prefix' ? ['A'] : ['A','B'])
                assert.deepEqual(values(pending.request()),['A'])
                assert.deepEqual(values(pending.request()),['B'])
                assert(pending.request().done)
            } else {
                assert.deepEqual(labels(pending),[])
                expectErrors(pending.request().failures[0],E)
            }
            runs++
        }
    }
    const root=arr('A','B')
    for (const alternatives of [[root,view(root,'prefix')],[view(root,'prefix'),root]]) {
        const reader=new Cursor(alternatives)
        assert.deepEqual(labels(reader),['A'])
        reader.refine(i => alternatives[i]===root)
        assert.deepEqual(labels(reader),['A','B'])
        runs++
    }
    return runs
}

export function creditChecks() {
    const orders = parkedAndFresh()
    heldDeletion()
    terminalCredit()
    capturedAndPaced()
    repeatedSurvivors()
    repairedOccurrences()
    overlappingSelections()
    ambiguousSelections()
    gates()
    return { orders, heldDeletion: true, terminal: true, close: true, repeated: repeatedDestinations(), roots:selectedRoot() }
}
if (import.meta.main) console.log(creditChecks())
