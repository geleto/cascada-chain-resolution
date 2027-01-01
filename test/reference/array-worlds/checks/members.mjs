// Distinct cause, payload contribution and structural loss are different
// observations. Ask them at issuance and under both settlement orders.
import assert from 'node:assert/strict'
import { call, edit, query, repair, read, run, sources, traversal, view, views, worlds,
    nativeExport, loopCopy, loopLength, replay, REQUIRED, UNSAFE, failed } from '../index.mjs'
import { E, F, G, W, arr, atOnce, uncertain, specimen, expectErrors, cells, checkSequence, countViews, gaps,
    display } from './helpers.mjs'

const {u}=specimen()
let phases=0
for (const policy of views) {
    for (const same of [true,false]) for (const heldPayload of [false,true]) {
        const cause=same ? F : E
        const rows=worlds({K:[0,1,2,cause],P:[7,F,G]},({K,P}) => {
            const source=view(arr(heldPayload ? 7 : F),policy)
            const item=heldPayload ? P : 7
            const batch=run(source,'splice',[K,0,item])
            const a=batch.after
            const s=call(a,'slice',0,2)
            const owed=failed(K) ? (heldPayload ? [cause] : [F,cause]) :
                heldPayload ? (failed(P) ? [P] : []) : [F]
            for (const member of [a,s]) {
                expectErrors(member,...owed)
                if (owed.length) expectErrors(nativeExport(member),...owed)
            }
            if (failed(K)) {
                expectErrors(batch.result,cause)
                expectErrors(traversal(view(s,'complete')).refused,cause)
                if (heldPayload) expectErrors(call(s,'includes',9),cause)
            }
            return {a,s}
        })
        for (const phase of replay(rows,{
            whole:[r => Boolean(query(r.a)),'error'],
            cut:[r => Boolean(query(r.s)),'error'],
            exact:[r => sources(query(r.s)),'error'],
            hit:[r => display(call(r.a,'includes',9)),'member'],
            clear:[r => !traversal(view(r.s,'complete')).refused,'role']
        })) {
            phases++
            const v=phase.answers
            assert.equal(v.whole.timing,v.cut.timing)
            if (!heldPayload || failed(phase.known.P) || failed(phase.known.K)) {
                assert.equal(v.whole.timing,REQUIRED)
                assert(v.whole.value)
            }
            if (heldPayload && failed(phase.known.K)) {
                assert.equal(v.hit.timing,REQUIRED)
                assert.deepEqual(v.exact.value,sources(cause))
            }
            if (!heldPayload && same) assert.deepEqual(v.exact.value,['F'])
            if (!Object.hasOwn(phase.known,'K')) assert.equal(v.clear.timing,UNSAFE)
        }
    }
    const p=worlds({P:[10,F,E]},({P}) => {
        const start=view(arr('H','A',P),policy)
        const r=run(start,'splice',[1,E])
        const fixed=edit(r.after,'assign',1,0)
        return {r,fixed,copy:call(start,'toSpliced',1,E)}
    })
    for (const pick of [r => r.copy,r => r.r.after]) {
        atOnce(p,r => pick(r).length,'bounds',2)
        atOnce(p,r => Boolean(query(pick(r))),'error',true)
        atOnce(p,r => traversal(view(pick(r),'complete')).refused.error,'role',E.error)
        uncertain(p,r => sources(read(pick(r),1)))
    }
    atOnce(p,r => nativeExport(r.fixed),'relevance',['H',0])
    atOnce(p,r => r.r.result.error,'error',E.error)
    expectErrors(read(p[1].result.r.after,1),E,F)
    expectErrors(read(p[2].result.r.after,1),E)
    const head=worlds({P:[0,F]},({P}) => {
        const older=edit(view(arr('A','B'),policy),'splice',E,0,9)
        const a=edit(edit(older,'unshift','H'),'push',P)
        const prefix=view(a,'prefix')
        return {a,prefix,r:repair(prefix),copy:loopCopy(prefix,arr())}
    })
    atOnce(head,r => countViews(r.a),'count',[5,2,'<E>'])
    atOnce(head,r => read(r.r,4).error,'error',E.error)
    uncertain(head,r => sources(read(r.copy,1)))
    assert.equal(head[1].result.copy.length,2)
    expectErrors(read(head[1].result.copy,1),E,F)
    const moved=worlds({K:[0,1,2,3,E]},({K}) => {
        const a=edit(edit(edit(view(arr('A','B'),policy),'splice',K,0,'X'),'unshift','H'),'push','T')
        const record={ a:view(a,'prefix') }
        return read(arr(record),0).a
    })
    atOnce(moved,a => traversal(a).items[0].value,'credit','H')
    atOnce(moved,a => call(a,'at',-1),'bounds','T')
    const last=moved.at(-1).result
    checkSequence(last,['H','<E>'])
    checkSequence(view(last,'ordered'),['H','A','B','T','<E>'])
    checkSequence(edit(last,'reverse'),['T','<E>'])
    assert.deepEqual(cells(repair(last)),['H','A','B','T','<E>'])
    const inserted=edit(last,'splice',2,0,'M')
    expectErrors(call(inserted,'slice',-3,-2),E)
    assert.deepEqual(nativeExport(call(inserted,'slice',2,3)),['M'])
    for (const op of ['shift','pop']) {
        const endpoints=worlds({K:[0,1,E]},({K}) =>
            run(call(view(arr(7),policy),'slice',0,K),op))
        atOnce(endpoints,r => nativeExport(r.after),'relevance',[])
        atOnce(endpoints,r => r.changed,'identity',true)
        uncertain(endpoints,r => r.result)
        expectErrors(endpoints[2].result.result,E)
    }
}
for (const cause of [F,E]) {
    const a=edit(edit(arr(7,8),'splice',E,0,9),'splice',cause,0,10)
    const s=call(a,'slice',0,1)
    assert.deepEqual(countViews(a),[3,1,cause===E ? '<E>' : '<E+F>'])
    for (const kept of [a,s,edit(a,'fill',0),edit(edit(a,'pop'),'pop')]) {
        const r=repair(kept)
        expectErrors(kept,E,cause)
        expectErrors(read(r,kept.length),E,cause)
        assert.equal(repair(r),r)
        assert.equal(r.length,kept.length+1)
        if (cause===E) assert.equal(query(r).error,E.error)
    }
    expectErrors(call(a,'slice',-2,1))
    expectErrors(edit(a,'resize',0))
    expectErrors(a,E,cause)
}
const single=edit(arr(7),'splice',E,0,9)
for (const a of [u,single,loopCopy(view(single,'prefix'),arr())]) {
    expectErrors(call(a,'join',F),E)
    expectErrors(call(a,'toString'),E)
}
expectErrors(call(repair(single),'join',F),F)
expectErrors(call(edit(single,'assign',0,F),'join',','),E,F)
for (const k of [0,1,E]) {
    const joined=worlds({separator:[F,'|',undefined]},({separator}) => call(call(arr(1),'slice',0,k),'join',separator))
    atOnce(joined,display,'relevance',k===E ? '<E>' : k ? '1' : '')
}
const a=edit(arr(7,8),'splice',E,0,9)
for (const v of [a,call(a,'slice',0),call(arr(7,8),'toSpliced',E,0,9)]) {
    const c=call(arr(),'concat',v,arr('Z'))
    checkSequence(c,[7,8,'Z','<E>'])
    checkSequence(call(c,'concat',v),[7,8,'Z',7,8,'<E>'])
    expectErrors(c,E)
}
for (const [bounds,taken,remaining] of [[[0,1],[0],[0,1]],[[0,0],[],[0,1,2]],
    [[0,2],[0,1],[0]],[[0],[0,1,2],[]],[[0,Infinity],[0,1,2],[]]]) {
    const batch=run(a,'splice',bounds)
    assert.deepEqual(gaps(batch.after),remaining)
    assert.deepEqual(gaps(batch.result),taken)
    assert.deepEqual(gaps(call(a,'toSpliced',...bounds)),remaining)
    if (!remaining.length) expectErrors(edit(batch.after,'push','T'))
    assert.deepEqual(gaps(a),[0,1,2])
}
const terminal=worlds({K:[0,1,2,3,4,W]},({K}) => {
    let a=call(call(arr(1,2,3,4),'slice',0,K),'concat',u)
    a=edit(a,'growTo',4)
    a=edit(edit(a,'splice',3,0,0),'splice',1,0,0)
    return edit(a,'fill',0)
})
for (const {controls,result} of terminal) {
    const i=controls.K
    const position=[0,2,3,5,6][i] ?? 6
    expectErrors(result,E)
    assert.deepEqual(gaps(result),[position])
    assert.equal(loopLength(view(result,'prefix')),position+1)
    expectErrors(edit(result,'resize',0))
}
console.log({memberPhases:phases})
