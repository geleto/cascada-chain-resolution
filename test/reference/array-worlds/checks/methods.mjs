import assert from 'node:assert/strict'
import { literal, hole, view, views, edit, run, call, read, traversal, repair, nativeExport, failed, sources,
    version, filter, axis, worlds, replay, REQUIRED, UNSAFE, dataArray, signature, ARRAY, NUMBER, BOOLEAN,
    additions, mutators } from '../index.mjs'
import { arr, cells, gaps, countViews, E, F, G, W, atOnce, uncertain, expectErrors, display, sequence,
    specimen } from './helpers.mjs'

const admitted = a => !traversal(view(a,'complete')).refused
const invalid = Symbol('conversion')
const domain = [0,1,2,3,4,invalid,E]
const versionWithFlag = (a,i,flag) => version(a,{
    cells:a.cells.map((c,j) => i === j ? {...c,flag} : c)
})

function directional(p) {
    const a = view(arr('A','B'),p)
    let checkpoints = 0
    for (const name of ['growTo','trimTo','growBy','trimBy']) {
        const grow = name.startsWith('grow')
        const rows = worlds({K:[...domain,-1,2.5,undefined]},({K}) => run(a,name,[K,W]))
        for (const { answers:v,settled,selected:{controls:{K}} } of replay(rows,{
            first:[r => read(r.after,0),'resize'],direct:[r => failed(r.result),'resize'],
            effect:[r => r.changed,'identity'], width:[r => r.after.length,'bounds']
        })) {
            if (!settled) {
                assert.equal(v.first.timing,grow ? REQUIRED : UNSAFE)
                if (grow) assert.equal(v.first.value,'A')
                for (const k of ['direct','effect','width']) assert.equal(v[k].timing,UNSAFE)
            } else assert.equal(v.direct.value,!Number.isInteger(K) || K < 0)
            checkpoints++
        }
        for (const {result:r,controls:{K}} of rows) {
            if (Number.isInteger(K) && K >= 0) {
                const expected = ['A','B']
                expected.length = ({growTo:Math.max(2,K),trimTo:Math.min(2,K),
                    growBy:2+K,trimBy:Math.max(0,2-K)})[name]
                assert.deepEqual(nativeExport(r.after),expected)
                assert.equal(r.result,r.after)
                assert.equal(r.changed,expected.length !== 2)
            } else {
                const cause = K === E ? E : name
                expectErrors(r.result,cause)
                assert.equal(r.result.error.kind,K === E ? 'OperationInputFailed' :
                    K === invalid ? 'ScalarConversionFailed' : 'InvalidArrayLength')
                assert.deepEqual(gaps(r.after),grow ? [2] : [])
                if (!grow) {
                    assert.deepEqual(cells(r.after),Array(2).fill(K === E ? '<E>' : '<'+name+'>'))
                    for (const c of r.after.cells) expectErrors(c.loss,cause)
                    assert.equal(repair(r.after),r.after)
                    expectErrors(edit(edit(r.after,'assign',0,'X'),'trimTo',1))
                } else {
                    assert.deepEqual(cells(r.after),['A','B'])
                    const append = edit(r.after,'push','T')
                    assert.deepEqual(gaps(append),[2])
                    assert.deepEqual(nativeExport(call(append,'sliceCount',-1,1)),['T'])
                }
            }
        }
        const veto = run(a,name,[filter('int',E)])
        assert(veto.veto)
        assert.deepEqual(veto.writes,['rejection'])
        assert.deepEqual(cells(veto.after),['A','B'])
        const clean = grow ? run(a,'growTo',[E],{limit:2}) : run(view(arr(),p),name,[E])
        assert.equal(clean.result,clean.before)
        assert(!clean.changed)
    }
    const loss = edit(a,'growTo',G)
    const old = run(loss,'assign',[10,9],{source:'R'}).after
    const trimmed = edit(old,'trimTo',0)
    assert.deepEqual(gaps(trimmed),[0])
    assert.deepEqual(gaps(old),[2])
    assert.deepEqual(cells(repair(trimmed)),['<G>'])
    assert.deepEqual(nativeExport(edit(trimmed,'resize',0)),[])
    assert.deepEqual(sequence(view(trimmed,'ordered')),['<G+R>'])
    assert.deepEqual(countViews(trimmed),[1,1,'<G>'])
    const small = edit(loss,'trimBy',1)
    assert.deepEqual(gaps(small),[1])
    assert.equal(edit(small,'growTo',1),small)
    assert.equal(edit(small,'trimTo',1),small)
    assert.deepEqual(nativeExport(edit(small,'resize',1)),['A'])
    assert.deepEqual(nativeExport(edit(loss,'resize',1)),['A'])
    const damaged = edit(view(arr(F,hole),p),'trimBy',E)
    expectErrors(read(damaged,0),E,F)
    expectErrors(read(damaged,1),E)
    expectErrors(traversal(view(damaged,'complete')).refused,E)
    const one = view(arr(1),p)
    for (const k of [E,2]) {
        const b = edit(one,'growTo',k)
        const next = edit(b,'fill',undefined,1)
        assert.equal(read(next,1),undefined)
        assert.equal(call(next,'lengthAtLeast',2),k === 2)
        assert.equal(call(next,'hasOwnAt',1),k === 2)
        assert.equal(call(b,'hasOwnAt',1),false)
        if (k === E) {
            assert.equal(next,b)
            expectErrors(read(repair(next),1),E)
        } else assert.notEqual(next,b)
    }
    const widths = worlds({K:domain},({K}) => edit(view(arr('A','B','C','D'),p),'splice',1,K))
    atOnce(widths,a => read(edit(edit(a,'growTo',3),'assign',2,'X'),2),'resize','X')
    atOnce(widths,a => read(edit(a,'trimTo',3),3),'resize',undefined)
    assert.equal(read(edit(widths[0].result,'growTo',3),3),'D')
    return checkpoints
}

function signed(p) {
    const a = view(arr('A','B'),p)
    const data = worlds({K:domain},({K}) =>
        call(view(arr('A'),p),'concat',call(arr('X','Y','Z'),'slice',0,K),arr('B','C','D')))
    for (const [k,v] of [[4,true],[8,false],[Infinity,false],[NaN,false],[-Infinity,true],[0,true]]) {
        atOnce(data,b => call(b,'lengthAtLeast',k,W),'bounds',v)
    }
    uncertain(data,b => call(b,'lengthAtLeast',5))
    atOnce(data,b => call(b,'lastOffsetOf','C',W),'resize',1)
    uncertain(data,b => call(b,'lastIndexOf','C'))
    atOnce(data,b => call(b,'at',-2),'held','C')
    atOnce(data,b => {
        const c = edit(b,'growBy',2)
        return [call(c,'at',-3),call(c,'hasOwnAt',-1),call(c,'hasOwnAt',-2)]
    },'resize',['D',false,false])
    atOnce(data,b => call(edit(b,'trimBy',2),'at',-1),'resize','B')
    atOnce(data,b => call(edit(b,'setAt',-2,'W'),'at',-2),'resize','W')
    atOnce(data,b => call(edit(b,'deleteAt',-2),'hasOwnAt',-2),'resize',false)
    const pending = worlds({P:[1,undefined,F]},({P}) => view(arr(P,hole,undefined),p))
    for (const [i,v] of [[0,true],[1,false],[2,true],[-4,false]]) {
        atOnce(pending,b => call(b,'hasOwnAt',i),'relevance',v)
    }
    const flag = versionWithFlag(view(arr(hole),p),0,F)
    assert.equal(call(flag,'hasOwnAt',E),false)
    expectErrors(call(flag,'at',0),F)
    for (const candidate of [flag,view(arr(hole),p)]) {
        const after = edit(candidate,'assign',E,9)
        assert.equal(call(after,'hasOwnAt',0),true)
        assert.equal(call(repair(after),'hasOwnAt',0),true)
        expectErrors(read(after,0),...candidate === flag ? [E,F] : [E])
        assert.equal(after.cells[0].flag,null)
        const reversed = call(after,'toReversed')
        for (const output of [reversed,call(after,'slice',0,1)]) {
            assert.equal(call(repair(output),'hasOwnAt',0),true)
        }
        assert.equal(call(edit(after,'deleteAt',0),'hasOwnAt',0),false)
    }
    assert.equal(edit(flag,'deleteAt',0).cells[0].flag,null)
    const singleton = view(arr('A'),p)
    const neg = worlds({P:[1,G]},({P}) => run(singleton,'setAt',[-2,P]))
    atOnce(neg,o => sources(o.result),'resize',['setAt'])
    atOnce(neg,o => sequence(edit(o.after,'push','T')),'assignment',['A','T','<setAt>'])
    assert.equal(edit(singleton,'deleteAt',-2),singleton)
    assert.equal(read(edit(singleton,'fillCount',9,-2,1),0),9)
    const original = worlds({K:[0,1,E,invalid]},({K}) =>
        call(a,'concat',call(arr('C'),'slice',0,K)))
    for (const key of [2,-3]) {
        const changed = original.map(row => ({...row,result:run(row.result,'setAt',[key,'Z'])}))
        const hits = [false,true,true,true]
        const deleted = original.map(row => run(row.result,'deleteAt',[key]))
        const copied = original.map(row => call(row.result,'with',key,'Z'))
        if (key === 2) {
            atOnce(changed,r => read(r.after,0),'held','A')
            atOnce(changed,r => admitted(r.after),'role',true)
        } else {
            uncertain(changed,r => read(r.after,0))
            uncertain(changed,r => admitted(r.after))
        }
        uncertain(changed,r => read(r.result,0))
        changed.forEach(({result:r},i) => {
            assert.equal(failed(r.result),!hits[i])
            assert.equal(r.after.rejects.length,Number(!hits[i]))
            assert.equal(deleted[i].changed,hits[i])
            assert.equal(deleted[i].result,deleted[i].after)
            assert.deepEqual(cells(copied[i]),cells(r.after))
            assert.equal(admitted(copied[i]),i < 2 || key === 2)
            assert.equal(admitted(deleted[i].after),i < 2 || key === 2)
            if (hits[i]) assert.equal(read(r.after,key === 2 ? 2 : 0),'Z')
            else assert.equal(r.result.error.kind,'PropertyValidation')
        })
    }
    atOnce(original,a => read(edit(a,'fillCount','X',1,2),1),'copy','X')
    atOnce(original,a => edit(a,'copyWithinCount',5,0,2) === a,'identity',true)
    const widths = worlds({ K:domain },({K}) => call(a,'concat',call(arr('C','D'),'slice',0,K)))
    atOnce(widths,b => read(edit(b,'fillCount','X',-3,2),1),'copy','X')
    uncertain(widths,b => read(edit(b,'fill','X',-3,-1),1))
    for (const n of [2,3]) {
        const sample = view(literal(Array(n)),p)
        assert.equal(call(sample,'lengthAtLeast',2.5),n === 3)
        assert.equal(call(sample,'growBy',2.5).error.kind,'InvalidArrayLength')
        assert.equal(call(sample,'sliceCount',0,2.5).length,2)
    }
    assert.equal(call(literal([undefined,,]),'lastOffsetOf',undefined),1)
    const earlier = worlds({K:domain},({K}) => call(view(arr(1),p),'slice',0,K))
    for (const [first,last] of [[F,'X'],['X',F]]) {
        const versions = earlier.map(row => ({...row,result:edit(row.result,'push',first,last)}))
        atOnce(versions,v => call(v,'includes','X'),'member',true)
        const rear = v => call(v,'lastIndexOf','X')
        const front = v => call(v,'indexOf','X',-2)
        atOnce(versions,a => sources(first === F ? front(a) : rear(a)),'error',['F'])
        uncertain(versions,first === F ? rear : front)
        atOnce(versions,v => display(call(v,'lastOffsetOf','X')),'resize',first === F ? 0 : '<F>')
    }
}

function counted(p) {
    const a = view(arr('A','B','C','D'),p)
    const choices = worlds({K:domain},({K}) => edit(a,'copyWithinCount',0,K,1))
    atOnce(choices,b => cells(b).slice(1),'relevance',['B','C','D'])
    uncertain(choices,b => read(b,0))
    const b = view(arr('A','B'),p)
    const skip = filter('int',E)
    assert.deepEqual(cells(call(b,'sliceCount',-3,1)),['A'])
    assert.deepEqual(cells(call(b,'slice',-3,-2)),[])
    assert.deepEqual(cells(edit(b,'fillCount','X',1,10)),['A','X'])
    assert.equal(edit(b,'fillCount','X',5,1),b)
    for (const k of [skip,E,invalid,undefined]) {
        assert.equal(edit(b,'copyWithinCount',0,0,k),b)
        assert.equal(edit(b,'copyWithinCount',k,F,0),b)
        assert.equal(edit(b,'fillCount',F,k,0),b)
        assert.equal(edit(b,'fillCount',F,2,k),b)
        assert.deepEqual(nativeExport(call(b,'sliceCount',2,k)),[])
        assert.deepEqual(nativeExport(call(b,'sliceCount',k)),[])
    }
    assert(run(b,'fillCount',['X',1,skip]).veto)
    assert.equal(call(b,'sliceCount',1,skip).error,E.error)
    const flag = versionWithFlag(view(arr(hole,hole),p),0,F)
    assert.equal(edit(flag,'copyWithinCount',0,1,1).cells[0].flag,null)
    expectErrors(read(edit(flag,'copyWithinCount',1,0,1),1),F)
    const source = view(arr(F,'B',G),p)
    const result = call(source,'sliceCount',E,2)
    expectErrors(read(result,0),E,F,G)
    expectErrors(read(result,1),E,G)
    expectErrors(read(call(source,'sliceCount',E,1),0),E,F,G)
    const limited = worlds({K:domain},({K}) => call(a,'sliceCount',K,1))
    atOnce(limited,r => read(r,1),'bounds',undefined)
    const {w,x} = specimen()
    const withEnd = call(b,'concat',w)
    const short = call(withEnd,'sliceCount',E,1)
    assert.deepEqual(gaps(short),[0,1])
    assert.deepEqual(gaps(call(call(withEnd,'slice',E),'slice',0,1)),[0])
    assert.deepEqual(gaps(call(short,'slice',-1)),[1])
    const full = call(withEnd,'sliceCount',E,Infinity)
    const usual = call(withEnd,'slice',E)
    assert.deepEqual([cells(full),gaps(full)],[cells(usual),gaps(usual)])
    for (const k of [0,1,E]) {
        const picked = call(view(w,p),'sliceCount',k,1)
        const wanted = k === 1 ? [] : k === 0 ? [G] : [E,G]
        assert.equal(picked.length,0)
        expectErrors(picked,...wanted)
        expectErrors(call(picked,'slice',-1,1),...wanted)
        expectErrors(call(view(w,p),'sliceCount',k,0))
        if (wanted.length) expectErrors(call(picked,'lastOffsetOf',F),...wanted)
        else assert.equal(call(picked,'lastOffsetOf',F),-1)
    }
    const controls = worlds({K:[0,1,E],P:[0,1,2,F]},({K,P}) =>
        call(view(x,p),'sliceCount',K,P))
    let phases = 0
    for (const {answers:v,settled,selected:{result}} of replay(controls,{
        absent:[b => read(b,1),'bounds'], width:[b => b.length,'resize'],
        gaps:[gaps,'relevance'], available:[admitted,'role']
    })) {
        assert.equal(v.absent.timing,REQUIRED)
        if (settled) assert.deepEqual(v.gaps.value,gaps(result))
        phases++
    }
    for (const {result:b} of controls) {
        const earlier = gaps(b)
        const fixed = edit(b,'fill','Z')
        assert.deepEqual(gaps(fixed),earlier)
        assert.equal(admitted(fixed),!earlier.length)
        for (const next of views) assert.deepEqual(gaps(view(b,next)),earlier)
        assert.equal(edit(fixed,'trimTo',0).tokens.length>0,earlier.length>0)
        assert(admitted(repair(fixed)))
        expectErrors(edit(b,'resize',0))
        assert.deepEqual(gaps(b),earlier)
    }
    return phases
}

function nativeRange() {
    let compared = 0
    for (const p of views) for (const sample of [[],[1],[,1,,undefined],[0,1,2,3],Array(3)]) {
        const a = view(literal(sample),p)
        const values = [...axis(a.length),-0,-1.9,0.5,2.5,undefined,NaN,Infinity,-Infinity,2**60,-(2**60)]
        for (const start of values) for (const count of values) {
            const picked = sample.slice().splice(start,count)
            const actual = call(a,'sliceCount',start,count,E)
            assert.deepEqual(dataArray(actual),picked)
            assert.equal(actual.policy,p)
            const left = sample.length - sample.slice(start).length
            const end = left + picked.length
            const output = run(a,'fillCount',['X',start,count,E])
            assert.deepEqual(dataArray(output.after),sample.slice().fill('X',left,end))
            assert.equal(output.changed,picked.length > 0)
            for (const t of [-2,0,1,2,Infinity]) {
                const old = sample.slice()
                const copy = run(a,'copyWithinCount',[t,start,count,F])
                assert.deepEqual(dataArray(copy.after),old.copyWithin(t,left,end))
                assert.equal(copy.result,copy.after)
                // Native writes include self-copy and hole-to-hole. D23
                // excludes both, even when the range is nonempty.
                const target=sample.length-sample.slice(t).length
                const writes=[]
                for (let i=0;i<picked.length && target+i<sample.length;i++) {
                    if (target!==left && (Object.hasOwn(sample,left+i) || Object.hasOwn(sample,target+i))) {
                        writes.push('slot:'+(target+i))
                    }
                }
                assert.deepEqual(copy.writes,writes)
                assert.equal(copy.changed,writes.length!==0)
                assert.equal(copy.after===a,!writes.length)
                compared++
            }
        }
        for (const v of [undefined,0,1,'missing']) {
            const at = sample.lastIndexOf(v)
            assert.equal(call(a,'lastOffsetOf',v),at === -1 ? -1 : sample.length-1-at)
        }
    }
    return compared
}

export function additionalMethods() {
    let phases = 0
    for (const p of views) {
        phases += directional(p)
        signed(p)
        phases += counted(p)
        for (const name of additions) {
            const mode = mutators.has(name)
            const absent = run(view(arr('x'),p),name,[E,F],{bang:!mode})
            assert.equal(absent.changed,!mode)
            assert.equal(absent.result.error.kind,mode ? 'MutationCalledAsObservation' : 'ObservationCalledAsMutation')
            assert.equal(signature(name),mode || name === 'sliceCount' ? ARRAY :
                name === 'lastOffsetOf' ? NUMBER : BOOLEAN)
        }
    }
    return { phases, native:nativeRange() }
}
if (import.meta.main) console.log(additionalMethods())
