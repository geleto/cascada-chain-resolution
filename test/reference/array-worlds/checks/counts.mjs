// Independent accounting over each completion. Repeated children use a
// new visited set at each indexed position. No query or count helper here.
import assert from 'node:assert/strict'
import { Sequence, call, edit, errorBound, failed, query, read, repair, run, view, views, worlds } from '../index.mjs'
import { E, F, G, W, arr, atOnce, uncertain, specimen, expectErrors } from './helpers.mjs'

function badMember(v, ancestors = []) {
    if (failed(v)) return true
    if (!v || typeof v !== 'object' || ancestors.includes(v)) return false
    const path = [...ancestors,v]
    if (v instanceof Sequence) {
        return Boolean(v.status || v.rejects.length || v.tokens.length ||
            v.cells.some(c => c.loss || c.flag || badMember(c.data,path)))
    }
    return Object.values(v).some(x => badMember(x,path))
}
function direct(a, i) {
    if (failed(a) || a.status) return Infinity
    if (i !== undefined) {
        const c = a.cells[i]
        return c && (c.flag || badMember(c.data)) ? 1 : 0
    }
    const blocked = a.cells.filter(c => c.loss || c.flag || badMember(c.data))
    if (a.rejects.length) blocked.push('rejected')
    if (a.tokens.length) blocked.push('unplaced')
    return blocked.length
}
let comparisons = 0
function check(rows, select = x => x) {
    for (const i of [undefined,0,1,2,8]) {
        const counts = rows.map(r => direct(select(r.result),i))
        for (const c of [0,1,2,3,7]) {
            assert.deepEqual(errorBound(rows,c,select,i),
                [Math.min(c,...counts),Math.min(c,Math.max(...counts))])
            comparisons++
        }
    }
    return rows
}
const { x, u, split, marked, rejected } = specimen()
const child = { one:E, two:F }
child.self = child
const controls = { K:[-5,-2,-1,0,1,2,3,4,5,Infinity,Symbol('invalid'),W] }
const whole = a => Boolean(query(a))
const point = i => a => Boolean(query(read(a,i)))
for (const policy of views) {
    const runK = (a, f) => check(worlds(controls,({K}) => f(view(a,policy),K)))
    for (const source of [arr(child,child),arr(E,F),arr(0,0),arr(child,0),arr(E),x,marked,split,rejected]) {
        for (const [name,args] of [
            ['with',k => [k,0]], ['with',k => [k,E]], ['toSpliced',k => [k,1,0]],
            ['toSpliced',k => [k,0,F]], ['slice',k => [k]], ['sliceCount',k => [1,k]]
        ]) runK(source,(a,k) => call(a,name,...args(k)))
        for (const name of ['copyWithin','fill','delete','assign','length']) {
            runK(source,(a,k) => run(a,name,
                name==='copyWithin' ? [1,0,k] : name==='fill' ? [0,k] :
                    name==='assign' ? [k,F] : [k], { limit:6 }).after)
        }
        const splice = runK(source,(a,k) => edit(a,'splice',k,1,0))
        check(splice, a => call(a,'slice',1))
        check(splice, a => run(a,'splice',[0,1]).result)
        check(splice, a => repair(a,3))
    }
    for (const a of [arr(child,child),arr(E,F),repair(call(u,'concat',arr(E),u))]) {
        const rows = runK(a,(v,k) => call(v,'with',k,0))
        atOnce(rows,whole,'copy',true)
        uncertain(rows,point(0))
        assert.deepEqual(errorBound(rows,1),[1,1])
        assert.equal(errorBound(rows,5)[0],1)
    }
    uncertain(runK(repair(call(u,'concat',u,arr('X'))),(a,k) => call(a,'with',k,0)),whole)
    uncertain(runK(arr(child,0),(a,k) => call(a,'with',k,0)),whole)
    const inserted = check([{result:call(view(arr(E),policy),'toSpliced',1,0,F)}])
    assert.deepEqual(errorBound(inserted,1),[1,1])
    assert.deepEqual(errorBound(inserted,2),[2,2])
    for (const [a,f] of [
        [arr(E), (a,k) => call(a,'toSpliced',k,0,0)],
        [arr(E,F), (a,k) => call(a,'toSpliced',k,1,0)],
        [arr(0,0), (a,k) => call(a,'with',k,E)],
        [arr('A',E,'B'), (a,k) => edit(a,'copyWithin',0,1,k)]
    ]) atOnce(runK(a,f),whole,'copy',true)
    const pointProof = runK(arr('A',E,F,'Z'),(a,k) => edit(a,'copyWithin',1,0,k))
    atOnce(pointProof,whole,'copy',true)
    atOnce(pointProof,point(2),'copy',true)
    uncertain(runK(arr('A',E,'Z'),(a,k) => edit(a,'copyWithin',1,0,k)),whole)
    for (let n=1; n<=8; n++) for (const lost of [false,true]) {
        const a = arr(...Array.from({length:n},(_,i) => i%2 ? F : E),'B')
        if (lost) a.cells[0]=marked.cells[1]
        assert.equal(Boolean(a.cells[0].loss),lost)
        assert.equal(a.cells[0].data,E)
        atOnce(runK(a,(v,k) => edit(v,'copyWithin',0,k,n)),point(0),'copy',true)
    }
    const empty = run(view(u,policy),'assign',[0,1],{source:'R'}).after
    const absent = check([{result:empty}])
    assert.deepEqual(errorBound(absent,3),[2,2])
    assert.deepEqual(errorBound(absent,3,x => x,0),[0,0])
    expectErrors(empty,E,'R')
    const stored = repair(x,2)
    assert.deepEqual(errorBound(check([{result:stored}]),4),[1,1])
    uncertain(runK(repair(call(u,'concat',arr('X'),u)),(a,k) => call(a,'with',k,0)),whole)
    const blocked = check([{result:run(view(arr(1),policy),'at',[0],{bang:true}).after}])
    assert.deepEqual(errorBound(blocked,7,x => x,8),[7,7])
    const root = check([{result:G},{result:u}])
    assert.deepEqual(errorBound(root,7,x => x,0),[0,7])
}
console.log({extrema:comparisons})
