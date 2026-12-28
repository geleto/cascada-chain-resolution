import assert from 'node:assert/strict'
import { worlds, view, views, literal, edit, run, call, filter, command, read, query, sources, repair,
    traversal, nativeExport, flatWidth, twoLevels, version, hole, loopCopy } from '../index.mjs'
import { arr, specimen, E, F, G, W, atOnce, uncertain, permitted, expectErrors, sequence, cells, gaps } from './helpers.mjs'

const admitted = a => !traversal(view(a,'complete')).refused
const has = a => !!query(a)
const ordered = a => sequence(view(a,'ordered'))

function beforeAndAfter(p,q) {
    const { u,v,w } = specimen()
    const first = view(edit(arr('A','B'),'splice',E,0,'lost'),q)
    const second = view(edit(arr('C','D'),'splice',F,0,'lost'),q)
    const inputs = [
        call(view(arr('H'),p),'concat',first,arr('M'),second,arr('T')),
        call(view(arr('H',first,'M',second,'T'),p),'flat',1),
        call(view(arr('H'),p),'concat',view(call(arr('A','B'),'toSpliced',E,0,'lost'),q),
            arr('M'),view(call(arr('C','D'),'toSpliced',F,0,'lost'),q),arr('T'))
    ]
    for (const a of inputs) {
        assert.equal(a.policy,p)
        assert.deepEqual(cells(a),['H','A','B','M','C','D','T'])
        assert.deepEqual(ordered(a),['H','<E>','A','B','M','<F>','C','D','T'])
        assert.deepEqual(gaps(a),[1,2,3,4,5,6])
        for (const [bounds,...causes] of [[[0,1]],[[-1]],[[1,2],E],[[3,4],E],[[5,6],F],
            [[-4,-3],F],[[3,-3],E,F],[[-4,4]]]) expectErrors(call(a,'slice',...bounds),...causes)
        const reversed = edit(a,'reverse')
        assert.deepEqual(ordered(reversed),['T','<F>','D','C','M','<E>','B','A','H'])
        assert.deepEqual(cells(repair(a)),ordered(a))
        assert.deepEqual(gaps(a),[1,2,3,4,5,6])
    }
    const empty = view(u,q)
    const f = call(arr(0),'concat',first,W,arr(F))
    assert.deepEqual(ordered(f),[0,'<E>','A','B','<W>','<F>'])
    assert.deepEqual(sequence(view(f,'prefix')),[0,'<E+F+W>'])
    expectErrors(traversal(view(f,'complete')).refused,E,W)
    expectErrors(traversal(view(edit(f,'assign',3,1),'complete')).refused,E)
    expectErrors(traversal(view(repair(f),'complete')).refused,W)
    const stored = loopCopy(view(f,'ordered'),view(arr(),p))
    assert(admitted(stored))
    assert.deepEqual(cells(stored),ordered(f))
    assert(!admitted(call(stored,'flat',1)))
    for (const loss of [E,F]) for (const prior of [true,false]) {
        const part = view(call(arr(),'concat',loss,arr('X')),q)
        const list = prior ? [part,empty] : [empty,part]
        const a = call(view(arr('H'),p),'concat',...list,arr('T'))
        const b = call(view(arr('H',...list,'T'),p),'flat',1)
        for (const target of [a,b]) {
            assert.deepEqual(gaps(target),[prior ? 3 : 1])
            assert.equal(target.cells[1].loss.error,loss.error)
            assert.equal(target.policy,p)
            expectErrors(traversal(view(target,'complete')).refused,E,loss)
            assert.deepEqual(cells(target),['H','<'+loss.error.source+'>','X','T'])
            assert(!admitted(repair(target)))
        }
    }
    const held = view(call(arr(1),'concat',E,arr(9)),q)
    const carrier = view(arr(held),p)
    assert(admitted(carrier))
    assert.equal(read(call(carrier,'flat',0),0),held)
    assert.equal(call(held,'at',-1),9)
    expectErrors(nativeExport(carrier),E)
    const parts = worlds({K:[arr(4),arr(),F]},({K}) => {
        const s = view(call(arr(1),'concat',E,arr(2)),q)
        const t = view(call(arr(3),'concat',K),'complete')
        return call(view(arr(),p),'concat',s,t)
    })
    atOnce(parts,a => sources(query(call(a,'slice',0,2))),'error',['E'])
    atOnce(parts,a => admitted(call(a,'slice',0,2)),'role',false)
    atOnce(parts,a => nativeExport(call(a,'slice',0,1)),'held',[1])
    uncertain(parts,a => sources(query(a)))
    const live = worlds({K:[arr(),arr(5),E]},({K}) => view(call(arr(1),'concat',K,arr(9)),q))
    for (const spread of [s => call(view(arr(0),p),'concat',s,arr(10)),
        s => call(view(arr(0,s,10),p),'flat',1),s => call(view(arr(0),p),'concat',view(s,'complete'),arr(10))]) {
        atOnce(live,s => nativeExport(call(spread(s),'slice',-2)),'held',[9,10])
        assert.deepEqual(cells(spread(live.at(-1).result)),[0,1,'<E>',9,10])
    }
    const outer = view(arr(view(arr(),q),'Z'),p)
    const changed = command(outer,[0],'assign',['length',E],{staticKey:true}).after
    const saved = call(changed,'flat',0)
    assert.equal(read(saved,0).policy,q)
    expectErrors(saved,E)
    const expanded = call(changed,'flat',1)
    assert.deepEqual(cells(expanded),['Z'])
    assert.deepEqual(gaps(expanded),[0])
    const childFixed = command(changed,[0],'repair').after
    const now = call(childFixed,'flat',1)
    assert.deepEqual(cells(now),['<E>','Z'])
    assert(admitted(now))
    assert.deepEqual(gaps(expanded),[0])
    const same = call(view(arr(),p),'concat',first,first)
    assert.deepEqual(ordered(same),['<E>','A','B','<E>','A','B'])
    expectErrors(same,E)
    const pair = call(call(u,'concat',arr(call(w,'concat',arr('A')),'B'),v),'flat',1)
    assert.deepEqual(ordered(pair),['<E+G>','A','B','<F>'])
    expectErrors(call(pair,'slice',1,2))
}

function depth(p) {
    const ordinary = [
        [[ [1,2],3 ],[]],[[ [1,2],[] ],[]],[[[7]]],[[1,2],[]],[[7]]
    ]
    const widths = [[2,2,3],[2,2,2],[1,1,1],[2,2,2],[1,1,1]]
    const approved = [[1,Infinity],[0,Infinity],[0,Infinity],[2,2],[1,1]]
    for (const [i,raw] of ordinary.entries()) {
        const input = view(literal(raw),p)
        const rows = worlds({D:[0,1,2,3,Infinity,F]},({D}) => call(input,'flat',D))
        const size = a => a.length
        assert.deepEqual(twoLevels(input),approved[i])
        for (const {controls:{D},result:b} of rows) {
            if (D === F) {
                assert.equal(b.length,raw.length)
                expectErrors(traversal(view(b,'complete')).refused,F)
                assert(b.cells.every(c => c.loss))
                assert(admitted(edit(b,'fill',0)))
                continue
            }
            assert.equal(b.length,widths[i][Math.min(D,2)])
            assert.deepEqual(nativeExport(b),raw.flat(D))
            if (D !== Infinity) assert.equal(flatWidth(input,D),b.length)
        }
        if (!i) uncertain(rows,size)
        else if (i < 3) permitted(rows,size,'optionalDepth',raw.length)
        else atOnce(rows,size,'expansion',raw.length)
        uncertain(rows,admitted)
    }
    const {u} = specimen()
    const rows = worlds({D:[0,1,F,Symbol(),filter('int',F)]},({D}) => run(view(u,p),'flat',[D]))
    atOnce(rows,r => [r.veto,r.result.length,sources(query(r.result))],'relevance',[false,0,['E']])
    atOnce(rows,r => nativeExport(edit(repair(r.result),'splice',0,1,7,8)),'relevance',[7,8])
    const actual = call(view(u,p),'concat',arr(arr(1,2)),arr('T'))
    const varied = worlds({D:[0,1,F]},({D}) => call(actual,'flat',D))
    uncertain(varied,b => b.length)
    uncertain(varied,b => sources(query(b)))
    atOnce(varied,b => nativeExport(call(b,'slice',-1)),'held',['T'])
    const lost = varied[2].result
    const correct = run(lost,'splice',[-2,1,1,2])
    expectErrors(correct.result,F)
    expectErrors(correct.after,E)
    assert.deepEqual(nativeExport(edit(repair(correct.after),'splice',0,1,7,8)),[7,8,1,2,'T'])
    expectErrors(lost,E,F)
    const required = run(actual,'flat',[filter('int',F)])
    assert(required.veto)
    expectErrors(required.result,F)
    const two = call(view(arr(arr(1,2)),p),'concat',u,arr(arr(3,4)))
    assert.deepEqual(gaps(call(two,'flat',1)),[2])
    assert.deepEqual(gaps(edit(call(two,'flat',F),'fill',1)),[1])
    const child = call(arr(),'concat',F)
    for (const [data,d] of [[arr(E),0],[arr(arr(E)),1]]) {
        const b = view(data,p)
        assert(admitted(call(b,'flat',d)))
        assert(!admitted(call(b,'flat',d+1)))
    }
    const b = call(view(arr(child),p),'flat',G)
    expectErrors(read(b,0),G,F)
    expectErrors(traversal(view(b,'complete')).refused,G)
    assert(admitted(call(arr(child),'flat',0)))
    expectErrors(traversal(view(call(arr(child),'flat',1),'complete')).refused,F)
    const typed = filter('int',E)
    assert.equal(read(call(arr(typed),'flat',F),0),typed)
    const masked = version(arr(hole,'A'),{cells:[{...arr(hole).cells[0],flag:G},arr('A').cells[0]]})
    for (const d of [Infinity,F,filter('int',F)]) {
        const skipped = run(view(masked,p),'flat',[d])
        assert(!skipped.veto)
        assert.deepEqual(nativeExport(skipped.result),['A'],'flat excludes masked holes')
    }
    const mixed = edit(view(masked,p),'push',arr(7))
    const skeleton = call(mixed,'flat',F)
    assert.deepEqual(cells(skeleton),['A','<F>'])
    assert.equal(skeleton.cells[1].loss.error,F.error)
    expectErrors(skeleton,F)
    const veto = run(mixed,'flat',[filter('int',F)])
    assert(veto.veto)
    assert.equal(veto.after,mixed)
    expectErrors(veto.result,F)
    expectErrors(masked,G)
    const nested = edit(u,'unshift','X')
    const choices = worlds({D:[0,1,F]},({D}) => call(view(arr(nested),p),'flat',D))
    atOnce(choices,has,'error',true)
    uncertain(choices,admitted)
    expectErrors(read(choices[2].result,0),F,E)
    expectErrors(traversal(view(choices[2].result,'complete')).refused,F)
}

function cycles(p) {
    const c = ['X']
    c.push(c)
    const a = view(literal(['A',c,'B']),p)
    const b = call(a,'flat',Infinity)
    assert.equal(b.length,4)
    assert.equal(read(b,0),'A')
    assert.equal(read(b,1),'X')
    assert.equal(read(b,3),'B')
    assert.equal(read(b,2).error.kind,'InvalidArrayOperation')
    const normal = arr('X')
    const placed = edit(normal,'push',normal)
    assert.deepEqual(nativeExport(call(view(arr('A',placed,'B'),p),'flat',Infinity)),['A','X','X','B'])
    const self = []
    self.push(self)
    const old = literal(self)
    const copy = edit(old,'push',7)
    const f = call(old,'flat',4)
    const exported = nativeExport({old,a:copy,f})
    assert.equal(exported.a[0],exported.old)
    assert.equal(exported.old[0],exported.old)
    assert.notEqual(exported.old,exported.a)
    assert.equal(exported.f[0],exported.old)
    const both = call(view(literal([self,self]),p),'flat',Infinity)
    assert.equal(both.length,2)
    assert.equal(read(both,0).error,read(both,1).error)
    assert.notEqual(read(both,0).error,read(call(a,'flat',Infinity),2).error)
    for (const P of [E,7]) {
        const raw = []
        raw.push(raw,P,1)
        const r = view(literal(raw),p)
        const result = run(r,'flat',[1],{limit:4,source:'huge'})
        assert.equal(result.result.error.kind,'ArrayCapacityExceeded')
        expectErrors(result.result,'huge')
        assert.equal(flatWidth(r,1),5)
        const list = call(r,'flat',1)
        assert.equal(list.length,5)
        assert.equal(!!list.cells[3].loss,P===E)
        assert.equal(list.cells[1].loss,null)
    }
}

export function expansionChecks() {
    for (const p of views) {
        depth(p)
        cycles(p)
        for (const q of views) beforeAndAfter(p,q)
    }
    return { pairs:views.length**2, depths:5, cycles:3 }
}
if (import.meta.main) console.log(expansionChecks())
