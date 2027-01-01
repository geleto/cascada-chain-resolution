import assert from 'node:assert/strict'
import { M, Proofs, run, call, view, views, edit, read, nativeExport, traversal, effects, ascending,
    throwing, Cursor, literal, REQUIRED, UNSAFE, captureGrowth, outer, repair } from '../index.mjs'
import { E, F, arr, cells, expectErrors } from './helpers.mjs'

const domain = [0,M-2,M-1,M,E]
const width = x => x === E ? 1 : x
const blocked = d => d.error
function spreadCases(policy) {
    let calls = 0
    for (const phase of ['ready','synchronous','held']) for (const K of domain) {
        for (const widthOfTail of [0,1,2]) for (const ask of [true,false]) {
            const t = new Proofs({K:domain},M,phase === 'ready' ? {K} : {})
            const r = t.produce('r',({K}) => width(K)+2)
            if (phase === 'synchronous') t.refine('callback',{K})
            const dependence = t.produce('captured slice',() => widthOfTail,[r])
            const before = dependence.error
            const selected = before || view(literal([10,2].slice(2-widthOfTail)),policy)
            const a = view(arr(0),policy)
            const concat = call(a,'concat',selected,arr(9))
            const positive = call(view(arr(0,selected,9),policy),'flat',1)
            const retained = call(view(arr(0,selected,9),policy),'flat',0)
            const receiver = call(selected,'concat',arr(9))
            const deps = before ? [] : [dependence]
            const expand = t.produce('spread',() => concat.length,deps)
            const flat = t.produce('flatten',() => positive.length,deps)
            const child = t.produce('retain',() => retained.length)
            const suffix = t.produce('receiver',() => widthOfTail+1,[dependence])
            const immediateD11 = phase !== 'held' && width(K)+2 > M
            assert.equal(!!before,immediateD11)
            assert.deepEqual(cells(concat),cells(positive))
            assert.equal(retained.length,3)
            assert.equal(retained.cells[1].loss,null)
            if (before) {
                assert.equal(read(concat,1).error,r.error.error)
                assert.equal(concat.cells[1].loss.error,r.error.error)
                assert.equal(receiver.error,r.error.error)
            } else assert.equal(read(receiver,widthOfTail),9)
            let sorted, committed, earlierLoop, binding
            if (widthOfTail === 2) {
                const b = call(concat,'slice',2,3)
                const earlier = ask ? read(b,0) : undefined
                committed = edit(b,'push',5)
                // A fixed host outcome per call, throws only on a batch containing 9.
                sorted = run(committed,'sort',[cells(committed).includes(9) ? throwing : ascending])
                assert.equal(sorted.actions.length,1)
                assert.deepEqual(sorted.actions[0].args,[5,before ? 9 : 2])
                assert.equal(!!sorted.after.status,!!before)
                if (ask) assert.equal(earlier,before ? 9 : 2)
                calls++
                const loop = view(b,'complete')
                earlierLoop = effects(traversal(loop)).bodies
                binding = new Cursor([loop]).request().byWorld.get(0)
            }
            const dependent = t.produce('nested edit',() => 2,[expand])
            const local = t.produce('local',() => M-1+concat.length-2,deps)
            const clear = () => expand.error || nativeExport(edit(concat,'resize',0))
            const reset = t.observe('reset',clear,'held')
            assert.equal(reset.timing,REQUIRED)
            assert.deepEqual(reset.value,[])
            if (phase === 'held') {
                assert.deepEqual(t.pending(expand),['r'])
                assert.equal(!!local.error,widthOfTail === 2, 'local capacity proof precedes dependency settlement')
                t.refine('late proof',{K})
            }
            if (r.error) {
                const error = r.error
                assert.equal(error.error.source,'r')
                assert.equal(suffix.error,error)
                if (!before) {
                    for (const producer of [dependence,expand,flat,dependent]) assert.equal(producer.error,error)
                } else for (const d of [expand,flat,dependent]) assert.equal(d.error,null)
                assert.equal(child.error,null)
                const stored = edit(retained,'assign',1,error)
                assert.equal(stored.length,3)
                assert.equal(read(stored,1).error,error.error)
                assert.equal(stored.cells[1].loss,null)
                const fresh = call(a,'concat',error,arr(9))
                assert.deepEqual(cells(fresh),[0,'<r>',9])
                assert.equal(fresh.cells[1].loss.error,error.error)
                if (!before && widthOfTail === 2) {
                    assert.equal(local.error.error.source,'local')
                    assert.equal(local.proof,'issue')
                }
                if (before) assert.equal(local.error,null)
            } else {
                assert(![dependence,expand,flat,dependent,child,suffix].some(blocked))
                for (const d of [r,flat,expand,suffix]) assert.deepEqual(t.pending(d),[])
            }
            assert.equal(t.observe('reset',clear,'held'),reset)
            const freshReset = t.observe('fresh reset',clear,'held')
            assert.equal(freshReset.timing,REQUIRED)
            if (r.error && !before) assert.equal(freshReset.value,r.error)
            else assert.deepEqual(freshReset.value,[])
            if (sorted) {
                assert.equal(sorted.actions.length,1)
                assert.deepEqual(earlierLoop,[before ? 9 : 2])
                assert.equal(binding.source.present,true)
                assert.equal(binding.loop.length,1)
            }
        }
    }
    return calls
}

function depthConditional() {
    for (const order of ['capacity','depth']) for (const D of [0,1,E]) {
        const t = new Proofs({K:[M-2,M],D:[0,1,E]})
        const r = t.produce('r',({K}) => K+2)
        const s = t.produce('s',() => 2,[r])
        const branch = t.produce('flat',({D}) => D === 1 ? 2 : 1,[({D}) => D === 1 ? [s] : []])
        if (order === 'capacity') {
            t.refine('capacity',{K:M})
            assert.equal(branch.error,null)
            assert.deepEqual(t.pending(branch),['r'])
            t.refine('depth',{D})
        } else {
            t.refine('depth',{D})
            assert.deepEqual(t.pending(branch),D === 1 ? ['r'] : [])
            t.refine('capacity',{K:M})
        }
        if (D === 1) assert.equal(branch.error,r.error)
        else {
            assert.equal(branch.error,null)
            const part = call(arr(r.error),'flat',D)
            if (D === 0) {
                assert.equal(part.cells[0].loss,null)
                assert.equal(read(part,0).error,r.error.error)
            } else {
                expectErrors(read(part,0),E,'r')
                expectErrors(part.cells[0].loss,E)
            }
        }
    }
}

function ties() {
    for (const order of ['K','P','both']) {
        const t = new Proofs({K:[M-1,M],P:[M-1,M]})
        const r = t.produce('r',({K}) => K+1)
        const s = t.produce('s',({P}) => P+1)
        const merged = t.produce('two upstreams',() => 1,[r,s])
        const one = t.produce('alias',() => 1,[merged])
        const two = t.produce('other',() => 0,[merged])
        t.refine('first',order === 'both' ? {K:M,P:M} : {[order]:M})
        const selected = merged.error
        assert.equal(merged.proof,'first')
        const sufficient = t.events.find(e => e.producer === 'two upstreams').sufficient
        assert(sufficient.includes(selected))
        assert.deepEqual(sufficient,order === 'both' ? [r.error,s.error] : [order === 'K' ? r.error : s.error])
        t.refine('second',{K:M,P:M})
        for (const d of [one,two,merged]) assert.equal(d.error,selected)
    }
}

function feedback() {
    for (const extra of [false,true]) for (const Q of [0,M-1]) {
        const t = new Proofs(extra ? {Q:[0,M-1]} : {Q:[0]})
        const x = t.produce('x',({Q}) => 1+1+Q)
        const slice = t.produce('slice',() => 1,[x])
        const selected = t.observe('shape',() => 1,'bounds')
        assert.equal(selected.timing,REQUIRED)
        // The resolver supplies the already selected part, including its
        // success edge. Its data and size are not conditional on that edge.
        x.deps.push(slice)
        t.check()
        assert.deepEqual(t.pending(x),extra ? ['x'] : [])
        assert.deepEqual(t.pending(slice),extra ? ['x'] : [])
        if (extra) t.refine('outside',{Q})
        assert.deepEqual(t.pending(x),[])
        if (extra && Q) {
            assert.equal(slice.error,x.error)
            assert.equal(x.error.error.source,'x')
        } else {
            const prefix = call(arr('A'),'slice',0,1)
            const r = call(arr('A'),'concat',prefix,arr())
            assert.deepEqual(nativeExport(r),['A','A'])
            assert.deepEqual(nativeExport(prefix),['A'])
        }
    }
    const a = ['A']
    a.push(a)
    const result = nativeExport(literal(a))
    assert.equal(result,result[1])
}

function earlyCounts() {
    for (const time of ['issue','late']) for (const width of [0,1,2,3,4]) {
        const domain = {n:[0,1,2,3,4]}
        const t = new Proofs(domain,3,time === 'issue' ? {n:width} : {})
        const s = t.produce('input',({n}) => n)
        const r = t.produce('prefix',({n}) => n+1,[s])
        const a = t.observe('first',() => r.error || 'A','held')
        if (time === 'late') {
            assert.equal(a.value,'A')
            t.refine('deferred',{n:width})
        }
        assert.equal(!!r.error,width >= 3)
        if (width > 3) assert.equal(s.error,r.error)
        if (width === 3) assert.equal(r.error.error.source,'prefix')
        assert.equal(r.proof,width >= 3 ? time === 'late' ? 'deferred' : 'issue' : null)
        assert.equal(t.observe('first',() => r.error || 'A','held'),a)
    }
    const t = new Proofs({K:[0,1,E]},1)
    const r = t.produce('splice',({K}) => K === 1 ? 1 : 2,[],({K}) => K === E ? [E] : [])
    assert.deepEqual(t.pending(r),['splice'])
    t.refine('reject',{K:E})
    expectErrors(r.error,E,'splice')
    const no = new Proofs({K:[0,1,E]},1)
    const dropped = no.produce('omitted',({K}) => K === E ? 1 : 2)
    assert.equal(dropped.error,null)
    no.refine('reject',{K:E})
    assert.equal(dropped.error,null)
    assert.deepEqual(no.pending(dropped),[])
}

// At M=1 one insertion can fit. Two cannot, even if the whole predecessor
// is deleted. A required count can add E to the report in both programs.
function diagnosticAfterProof() {
    let runs=0
    for (const policy of views) for (const method of ['splice','toSpliced']) {
        for (const items of [['X'],['X','Y']]) for (const K of [0,1,E]) {
            for (const time of ['ready','callback','held']) {
                const t=new Proofs({K:[0,1,E],P:['A',F]},1,time==='ready' ? {K} : {})
                const r=t.produce(method,({K}) => items.length+Number(K!==1),[],({K}) => K===E ? [E] : [])
                if (time==='callback') t.refine(time,{K})
                const alias=t.produce('slice',() => 1,[r])
                const use={producer:alias,input:'candidate',read:() => 'X'}
                const point=t.collect('old',[use])
                const early=time==='held' && items.length===1
                if (time==='held' && items.length===2) {
                    assert.equal(r.proof,'issue')
                    assert.equal(alias.proof,'issue')
                    assert.equal(point.timing,UNSAFE)
                    assert(point.evidence.certain)
                    const capacity=r.failure.capacity.error
                    assert.deepEqual(point.evidence.confirmed,[capacity])
                    assert.deepEqual(point.evidence.possible,[capacity,E.error])
                    assert.deepEqual(t.pending(alias),[])
                    const discarded=t.collect('discarded',[{producer:r,input:'P',read:() => assert.fail()}])
                    assert.deepEqual(discarded.waits,[])
                    const joint=t.collect('shared',[use,{input:'P',read:c => c.P}])
                    assert.deepEqual(joint.waits,['P'])
                    if (method==='splice') {
                        const prior=view(arr('A'),policy)
                        const child=captureGrowth(r,prior,arr('X','Y'))
                        const scope=outer(r,child,1,true)
                        assert.equal(scope.commit(2),null)
                        assert.equal(child(true),prior)
                        for (const {controls:c} of t.rows) {
                            const status=scope.lookup(c)
                            expectErrors(status,method,...c.K===E ? [E] : [])
                            assert.equal(scope.repair(c).arr.status,status)
                        }
                    }
                }
                if (early) {
                    assert.equal(r.proof,null)
                    assert.deepEqual(point.value,['X'])
                }
                if (time==='held') t.refine(time,{K})
                const fits=items.length===1 && K===1
                const fresh=t.collect('fresh',[use])
                assert.equal(fresh.timing,REQUIRED)
                assert.equal(alias.error,r.error)
                assert.equal(r.proof,fits ? null : time==='ready' || items.length===2 ? 'issue' : time)
                if (fits) assert.deepEqual(fresh.value,['X'])
                else {
                    expectErrors(fresh.value,method,...K===E ? [E] : [])
                    assert.equal(fresh.value.error,r.error.error)
                }
                const old=t.collect('old',[use])
                if (early) assert.equal(old,point)
                else assert.deepEqual(old.value,fresh.value)
                // Vary the unused predecessor member independently. Compare
                // with ordinary complete execution and its repair baseline.
                for (const P of ['A',F]) {
                    const input=view(arr(P),policy)
                    const o=run(input,method,[0,K,...items],{limit:1})
                    if (method==='toSpliced') assert.equal(o.after,input)
                    if (fits) {
                        assert.equal(read(method==='splice' ? o.after : o.result,0),'X')
                        if (method==='splice') assert.equal(read(o.result,0),P)
                    } else {
                        expectErrors(o.result,method,...K===E ? [E] : [])
                        if (method==='splice') {
                            assert.equal(o.after.status.error,o.result.error)
                            assert.equal(read(repair(o.after,1),0),P)
                        }
                    }
                }
                runs++
            }
        }
    }
    return runs
}

export function producerChecks() {
    let calls = 0
    for (const p of views) calls += spreadCases(p)
    depthConditional()
    ties()
    feedback()
    earlyCounts()
    return { calls, ties:3, conditional:6, diagnostics:diagnosticAfterProof() }
}
if (import.meta.main) console.log(producerChecks())
