// Claims split out of test/array-membership-history.test.js at 4699554.
// Use explicit mutations on new holders for the former transform calls.
import assert from 'node:assert/strict'
import { call, edit, query, repair, read, run, sources, view, views, worlds, restrict, nativeExport, marker,
    version, cell, loopLength, specified, UNSAFE, axis } from '../index.mjs'
import { E, F, G, W, arr, atOnce, uncertain, expectErrors, cells } from './helpers.mjs'

const starts=[...axis(3),E]
const has=a => Boolean(query(a))
for (const name of ['reverse','splice']) {
    const invalid=run(arr('A'),name,[E],{bang:false})
    assert.equal(invalid.result.error.kind,'MutationCalledAsObservation')
    assert.equal(invalid.changed,false)
}
for (const p of views) {
    const head=view(arr(F,7),p)
    const reversed=worlds({P:[arr(),arr(G),arr(1),G]},({P}) => edit(call(head,'concat',P),'reverse'))
    atOnce(reversed,has,'member',true)
    atOnce(reversed,a => has(call(a,'join')),'member',true)
    uncertain(reversed,a => has(read(a,0)))
    uncertain(reversed,a => sources(query(a)))
    const count=worlds({K:starts,J:[0,1,2,W]},({K,J}) => edit(head,'splice',K,J,0))
    uncertain(count,has)
    for (const J of [0,1]) {
        const second=restrict(count,{J})
        if (J) uncertain(second,has)
        else atOnce(second,has,'copy',true)
        uncertain(second,a => sources(query(a)))
        for (const K of [0,E]) {
            const a=restrict(second,{K})[0].result
            expectErrors(a,...K===E ? [E,F] : J ? [] : [F])
        }
    }
    for (const m of ['toSpliced','splice']) {
        const open=worlds({P:[arr(),arr(G),G],K:starts},({K,P}) => {
            const a=call(head,'concat',P)
            const item=m==='splice' ? edit(a,m,K,0,0) : call(a,m,K,0,0)
            return call(arr(7),'at',item)
        })
        atOnce(open,has,'member',true)
        uncertain(open,a => sources(query(a)))
        expectErrors(open.find(r => r.controls.P.length===0 && r.controls.K===1).result,F)
    }
}
for (const flagged of [false,true]) {
    const base=version(arr('A'),{cells:[cell('A','A','A',flagged ? G : null),marker(F,'marker')]})
    const rows=worlds({K:starts,P:['X',W]},({K,P}) => call(base,'toSpliced',K,0,P))
    atOnce(rows,has,'error',true)
    const after=restrict(rows,{P:'X'})
    // A surviving marker proves the Boolean, but a rejected start adds E.
    uncertain(after,a => sources(query(a)))
    for (const {controls:{K},result:a} of after) {
        expectErrors(a,F,...flagged ? [G] : [],...K===E ? [E] : [])
        expectErrors(nativeExport(a),F,...flagged ? [G] : [],...K===E ? [E] : [])
    }
}
let accepted=arr('A'),omitted=accepted,older=accepted
for (let i=0; i<80; i++) {
    const no=run(omitted,'splice',[E,0,i])
    const yes=run(accepted,'splice',[Infinity,0,i])
    expectErrors(no.result,E)
    assert.deepEqual(nativeExport(yes.result),[])
    assert(yes.changed && no.changed)
    omitted=no.after
    accepted=yes.after
    const parallel=[{controls:{all:'accepted'},result:accepted},{controls:{all:'omitted'},result:omitted}]
    uncertain(parallel,has)
    uncertain(parallel,a => sources(query(a)))
    assert.equal(omitted.length,1)
    assert.equal(loopLength(omitted),2)
}
assert.deepEqual(cells(accepted),['A',...Array.from({length:80},(_,i) => i)])
assert.deepEqual(nativeExport(older),['A'])
expectErrors(nativeExport(omitted),E)
assert.deepEqual(cells(repair(omitted)),['<E>','A'])
for (const existing of [false,true]) {
    const rows=worlds({P:['A',F],K:[0,1,E]},({P,K}) =>
        edit(arr(existing ? P : 'A'),'splice',K,0,existing ? 'X' : P))
    uncertain(rows,has)
    uncertain(restrict(rows,{P:'A'}),has)
    atOnce(restrict(rows,{P:F}),has,'error',true)
    uncertain(restrict(rows,{P:F}),a => sources(query(a)))
    atOnce(restrict(rows,{K:0,P:'A'}),has,'settled',false)
}
for (const p of views) {
    const count=worlds({K:[0,1,E]},({K}) => edit(view(arr('A','B'),p),'splice',1,K,'X'))
    const insert=worlds({K:[0,1,E]},({K}) => edit(view(arr('A'),p),'splice',K,0,'X'))
    for (const set of [count,insert]) {
        uncertain(set,has)
        atOnce(restrict(set,{K:E}),has,'settled',true)
    }
    const crop=worlds({K:[0,1,E]},({K}) => call(edit(view(arr('A'),p),'splice',K,0,F),'slice',0,1))
    uncertain(crop,has)
    assert.deepEqual(crop.map(r => has(r.result)),[true,false,true])
}
// Reduced-limit instance of the capacity test. At full width a valid start
// overflows and a failed start leaves a gap. The causes are different.
const capacity=worlds({N:[0,1,2],K:[0,1,E]},({N,K}) =>
    run(arr(...Array(N).fill(1)),'splice',[K,0,'X'],{limit:2}).after)
uncertain(capacity,has)
atOnce(restrict(capacity,{N:0}),has,'bounds',false)
atOnce(restrict(capacity,{N:2}),has,'capacity',true)
uncertain(restrict(capacity,{N:2}),a => sources(query(a)))

// Ranges after the first delivery. Compare parked and fresh, including
// rejection and a cropped healthy version surrounded by obstructed cells.
let early=0,negative=0,waits=0
for (const start of [-5,-3,-1,0,1,3]) for (const end of [-3,-1,2,4,6,undefined]) {
    const crop=({K,J}) => {
        const a=call(arr('A'),'concat',call(arr('B','C'),'slice',0,K),call(arr('D','E'),'slice',0,J),arr(E))
        return call(a,'slice',start,end)
    }
    const initial=worlds({K:[0,1,2,F],J:[0,1,2,G]},crop)
    const parked=restrict(initial,{K:2})
    const fresh=worlds({K:[2],J:[0,1,2,G]},crop)
    const a=specified(parked,has,'bounds')
    const b=specified(fresh,has,'bounds')
    assert.deepEqual(a,b)
    if (a.timing===UNSAFE) waits++
    else if (a.value) early++
    else negative++
    // Resolve each prefix with native cuts. A failed J marks both
    // potentially retained cells of the second prefix.
    const expected=[0,1,2,G].map(J => {
        const part=J===G ? [G,G] : ['D','E'].slice(0,J)
        return ['A','B','C',...part,E].slice(start,end).some(v => v===E || v===G)
    })
    for (const live of [parked,fresh]) assert.deepEqual(live.map(r => has(r.result)),expected)
    if (expected.every(v => v===expected[0])) atOnce(parked,has,'bounds',expected[0])
    else uncertain(parked,has)
}
console.log({pendingInsertions:80,obstructed:early,healthy:negative,waits})
