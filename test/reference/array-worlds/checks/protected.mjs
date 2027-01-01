// §5.6. A point, a directional miss and a search over a loop copy can
// depend on three different sets of causes, even at the same coordinate.
import assert from 'node:assert/strict'
import { call, edit, run, read, nativeExport, Cursor, query, view, views, worlds, traversal, replay, axis,
    repair, loopLength, loopCopy, effects, restrict, REQUIRED, UNSAFE } from '../index.mjs'
import { E, F, arr, atOnce, uncertain, expectErrors, sequence, cells, checkSequence, countViews, gaps,
    display } from './helpers.mjs'

const controls=[...axis(3),-Infinity,Infinity,Symbol('bad'),E]
const insert=(K,...items) => edit(arr(7,8),'splice',K,0,...items)
const only=a => Boolean(query(a))
let phases=0
for (const n of [1,2]) {
    const rows=worlds({K:controls},({K}) => {
        const batch=run(arr(7,8),'splice',[K,0,...(n===1 ? [9] : [9,10])])
        const a=batch.after
        const s=view(a,'prefix')
        const r=repair(a)
        return {batch,a,s,r,push:run(a,'push',['X'])}
    })
    for (const phase of replay(rows,{
        count:[r => loopLength(r.a),'count'],
        length:[r => r.a.length,'bounds'],
        repairLength:[r => r.r.length,'count'],
        identity:[r => call(arr(r.a),'includes',r.r),'identity'],
        earlier:[r => nativeExport(r.batch.before),'held'],
        hit:[r => call(r.s,'includes',7),'member'],
        eligible:[r => call(r.a,'includes',9),'member'],
        miss:[r => call(r.a,'includes',42),'member'],
        admission:[r => !traversal(view(r.a,'complete')).refused,'role'],
        repaired:[r => !traversal(view(r.r,'complete')).refused,'role'],
        terminal:[r => loopLength(r.s),'count'],
        push:[r => r.push.result,'bounds'],
        last:[r => traversal(r.push.after).items.at(-1).loop.last,'field'],
        rank:[r => traversal(r.push.after).items.at(-1).loop.index0,'field']
    })) {
        phases++
        const v=phase.answers
        for (const k of ['hit','repaired','earlier','last']) assert.equal(v[k].timing,REQUIRED,k)
        for (const k of ['length','push','identity','eligible','miss','admission','terminal']) {
            assert.equal(v[k].timing,phase.settled ? REQUIRED : UNSAFE,k)
        }
        for (const k of ['count','repairLength','rank']) {
            assert.equal(v[k].timing,phase.settled || n===1 ? REQUIRED : UNSAFE,k)
        }
        assert.deepEqual(v.earlier.value,[7,8])
        assert.equal(v.hit.value,true)
    }
    const a=rows.at(-1).result.a, b=a, c=b
    for (const x of [a,b,c]) {
        assert.deepEqual(cells(x),[7,8])
        assert.deepEqual(countViews(x),[3,1,'<E>'])
        assert.deepEqual(sequence(x),[7,8,'<E>'])
        for (const p of views) {
            const saved=view(x,p)
            expectErrors(call(saved,'slice',0,2),E)
            expectErrors(nativeExport(saved),E)
            expectErrors(nativeExport(call(arr(saved),'flat',1)),E)
        }
        assert.equal(read(x,3),undefined)
        assert.equal(call(x,'at',-1),8)
    }
    expectErrors(rows.at(-1).result.batch.result,E)
    checkSequence(repair(a),[7,8,'<E>'])
    const pushed = rows.map(r => r.result.push.after)
    for (const grant of [3,4,5]) {
        const cursor=new Cursor(pushed).grant(0,grant)
        const footer=cursor.offers().find(o => o[0].value==='X')
        assert.equal(Boolean(footer),grant>=3+n)
        if (footer) for (const item of footer) {
            assert.equal(item.loop.last,item.loop.length===item.source.length)
            assert.equal(item.loop.revindex0,item.loop.length-item.source.length)
        }
    }
    assert.deepEqual(effects(traversal(pushed.at(-1)),{breakAt:0}).bodies.map(display),[7])
    assert.equal(new Cursor(rows.map(r => view(r.result.a,'complete'))).request(),null)
    assert.equal(new Cursor(rows.map(r => r.result.s)).request(),null)
    const admitted=new Cursor(rows.map(r => view(r.result.r,'complete'))).grant(0,2)
    assert.deepEqual(admitted.offers().map(o => o[0].value),n===1 ? [7] : [])
}
const ending=worlds({K:controls},({K}) => edit(arr('A','B','END'),'splice',K,0,'X'))
atOnce(ending,loopLength,'count',4)
uncertain(ending,a => call(a,'at',-1))
const end=ending.at(-1).result, b=end, c=b
const list=traversal(end)
assert.deepEqual(list.items.map(i => display(i.value)),['A','B','END','<E>'])
assert.deepEqual(list.items[0].loop,{length:4,index0:0,index:1,first:true,last:false,revindex:4,revindex0:3,
    structuralError:false})
assert.deepEqual(list.items.map(x=>x.loop.structuralError),[false,false,false,true])
assert.equal(list.items.at(-1).loop.last,true)
for (const source of [end,edit(end,'reverse'),edit(repair(b),'reverse'),c]) {
    const copy=loopCopy(source,arr())
    assert.equal(copy.length,4)
    assert(traversal(copy).items.every(x=>!x.loop.structuralError))
    assert.deepEqual(cells(copy),sequence(source))
    assert.equal(query(copy).error,E.error)
    assert.equal(traversal(view(copy,'complete')).refused,null)
    if (source.tokens.length) expectErrors(traversal(view(source,'complete')).refused,E)
}
checkSequence(edit(end,'reverse'),['END','B','A','<E>'])
checkSequence(edit(repair(b),'reverse'),['<E>','END','B','A'])
assert.deepEqual(cells(c),['A','B','END'])

for (const copy of [false,true]) {
    const rows=worlds({K:controls},({K}) => {
        const a=copy ? call(arr(7,8),'toSpliced',K,0,9) : insert(K,9)
        const moved={a:view(a,'prefix')}
        return moved.a
    })
    for (const capture of [r => r,r => call(r,'slice'),r => call(arr(),'concat',r)]) {
        atOnce(rows,r => call(capture(r),'includes',8,1),'member',true)
        atOnce(rows,r => call(call(capture(r),'slice',1),'includes',8),'member',true)
        atOnce(rows,r => call(capture(r),'includes',8,-2),'member',true)
        atOnce(rows,r => call(capture(r),'includes',42,3),'bounds',false)
        atOnce(rows,r => read(call(arr('A','B','C','D'),'concat',capture(r)),3),'bounds','D')
        uncertain(rows,r => call(capture(r),'includes',8,2))
        uncertain(rows,r => call(capture(r),'indexOf',8,1))
        uncertain(rows,r => only(call(capture(r),'slice',2,5)))
        atOnce(rows,r => loopLength(view(call(capture(r),'slice',2,5),'ordered')),'count',1)
        atOnce(rows,r => nativeExport(call(capture(r),'slice',2,2)),'relevance',[])
        atOnce(rows,r => call(edit(capture(r),'reverse'),'includes',8,-3),'member',true)
        atOnce(rows,r => call(repair(capture(r)),'includes',8,1),'member',true)
    }
    const saved=rows.at(-1).result
    const fixed=edit(repair(saved),'push',10)
    assert.deepEqual(cells(fixed),[7,8,'<E>',10])
    expectErrors(edit(fixed,'shift'),E)
    expectErrors(edit(fixed,'delete',2))
    expectErrors(saved,E)
}
// A consumer can release its own producer only from the protected side.
for (const route of ['concat','flat']) {
    const rows=worlds({K:controls},({K}) => {
        const a=insert(K,9)
        return view(route==='concat' ? call(arr(),'concat',a) : call(arr(a),'flat',1),'complete')
    })
    for (const i of [2,3]) {
        const cursor=new Cursor(rows.map(r => call(call(r.result,'slice',i),'concat',arr('ready'))))
        const offer=cursor.request()
        if (i===2) assert.equal(offer,null)
        else assert([...offer.byWorld.values()].every(item => item.value==='ready'))
    }
}
const pair=worlds({K:controls,J:[0,1,2,3,4,5,F]},({K,J}) => {
    const a=edit(edit(arr('A','B'),'splice',K,0,'X'),'push','T')
    return {a, tail:call(a,'slice',-1), b:edit(a,'splice',J,0,'Y')}
})
atOnce(pair,r => nativeExport(r.tail),'bounds',['T'])
atOnce(pair,r => nativeExport(call(r.a,'slice',-1,4)),'bounds',['T'])
atOnce(pair,r => only(call(r.a,'slice',-1,3)),'bounds',false)
uncertain(pair,r => call(r.a,'slice',-1,3).length)
uncertain(pair,r => only(call(r.a,'slice',0,-1)))
for (const [needle,method,answer] of [['Z','includes',false],['Z','indexOf',-1],['T','includes',true]]) {
    atOnce(pair,r => call(r.a,method,needle,-1),'member',answer)
}
uncertain(pair,r => call(r.a,'indexOf','T',-1))
uncertain(pair,r => call(r.a,'includes','Z',2))
uncertain(pair,r => only(call(r.b,'slice',-1)))
uncertain(pair,r => nativeExport(call(r.a,'slice',2,3)))
const rejected=restrict(pair,{J:F})
atOnce(rejected,r => nativeExport(call(r.b,'slice',-1)).error,'error',F.error)
atOnce(rejected,r => call(r.b,'at',-1),'bounds','T')
atOnce(rejected,r => traversal(view(call(r.b,'slice',-1),'complete')).refused.error,'role',F.error)
for (const {result:{a,b}} of restrict(pair,{K:E,J:F})) {
    expectErrors(call(b,'includes','Z'),E,F)
    expectErrors(call(b,'slice',-2),E,F)
    const front=run(a,'splice',[2,1])
    const back=run(a,'splice',[-1,1])
    assert.deepEqual(gaps(front.after),[0,1])
    assert.deepEqual(gaps(back.after),[0,1,2])
    expectErrors(front.result,E)
    expectErrors(back.result)
    assert.equal(read(edit(a,'copyWithin',2,0,1),2),'A')
}
const mirror=worlds({K:controls},({K}) => edit(insert(K,9),'unshift','H'))
atOnce(mirror,a => call(a,'lastIndexOf','Z',0),'member',-1)
atOnce(mirror,a => nativeExport(call(a,'slice',-4,1)),'bounds',['H'])
const payload=worlds({K:controls},({K}) => edit(insert(K,9),'push',F))
atOnce(payload,a => only(call(edit(a,'push','T'),'slice',-1)),'bounds',false)
uncertain(payload,a => only(call(edit(a,'splice',3,0,'T'),'slice',-1)))
atOnce(payload,a => call(a,'includes','Z',-1).error,'error',F.error)
expectErrors(call(payload.at(-1).result,'includes','Z',2),E,F)
console.log({protectedPhases:phases,secondInsertion:pair.length})
