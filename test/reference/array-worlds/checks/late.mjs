import assert from 'node:assert/strict'
import { Proofs, captureGrowth, outer, sparse, sparseResize, sparseWrite, sparseRepair, peek, M,
    call, view, views, nativeExport, query, repair, facts, failed, filter, extract, Site,
    traversal, REQUIRED, UNSAFE, sparsePush, hostCall, command, capture, edit } from '../index.mjs'
import { arr, cells, E, F, G, W, expectErrors } from './helpers.mjs'

const C = 'ArrayCapacityExceeded'
const domains = { K:[0,1,M-2,M-1,M,E] }
const size = k => k === E ? 1 : k
const weight = ({K}) => size(K)+1
const issued = (stage,K) => {
    const t = new Proofs(domains,M,stage === 'ready' ? {K} : {})
    const out = t.produce('r',weight)
    if (stage === 'synchronous') t.refine('callback',{K})
    return [t,out]
}
const ready = (answer,expected) => {
    assert.equal(answer.timing,REQUIRED)
    if (failed(expected)) assert.equal(answer.value.error,expected.error)
    else assert.deepEqual(answer.value,expected)
}

function footer(p) {
    let traces = 0
    for (const stage of ['ready','synchronous','held','never']) for (const K of domains.K) {
        const [t,r] = issued(stage,K)
        const pre = stage === 'ready' || stage === 'synchronous'
        const holder = {a:r}
        const aliases = [r, capture(r), capture(holder,['a']), t.produce('t',() => 1,[r]),
            t.produce('u',x => Math.min(weight(x),2),[r]),t.produce('unread',() => 1,[r])]
        const a = t.observe('footer',() => r.error || 'footer','bounds')
        const s = t.observe('extraction',() => filter('string',r.error || extract(arr())),'type')
        const getLength = x => r.error || weight(x)
        const n = t.observe('length',getLength,'bounds')
        const compare = () => call(arr('text'),'includes',r.error || 1)
        const mismatch = t.observe('mismatch',compare,'type')
        const compatible = t.observe('compatible',x => call(arr(2),'includes',getLength(x)),'type')
        const copy = t.observe('at(0)',() => aliases[3].error || 'footer','held')
        const earlyFailure = pre && K === M
        ready(a,earlyFailure ? r.error : 'footer')
        ready(copy,a.value)
        ready(mismatch,earlyFailure ? r.error : false)
        assert.equal(s.value.error.kind,earlyFailure ? C : 'InvalidExpressionValue')
        assert(s.value.skip)
        const fallback = t.observe('default',() => filter('string',s.value,'fallback'),'type')
        ready(fallback,'fallback')
        const written = failed(a.value) ? arr() : edit(arr(),'push',a.value)
        // The one-cell slice still depends on r, even when its footer
        // was delivered. A completed reset severs this dependency.
        const suffix = captureGrowth(aliases[3],null,view(arr('footer'),p),'value')
        const clear = () => nativeExport(edit(suffix(),'resize',0))
        const reset = t.observe('reset',clear,'held')
        ready(reset,earlyFailure ? r.error : [])
        const replaced = command(holder,[],'assign',['a',view(arr('fresh'),p)]).after
        assert.equal(capture(holder,['a']),r)
        if (!pre) {
            assert.equal(n.timing,UNSAFE)
            assert.equal(compatible.timing,UNSAFE)
            assert.equal(facts(t.rows.map(q => weight(q.controls)),!!t.pending(r).length).guaranteed,false)
            assert.deepEqual(t.pending(aliases[3]),['r'])
            if (stage === 'held') t.refine('deliver K',{K})
        }
        const again = t.observe('footer',() => r.error || 'footer','bounds')
        assert.equal(again,a)
        assert.equal(t.observe('mismatch',compare,'type'),mismatch)
        assert.equal(t.observe('reset',clear,'held'),reset)
        ready(t.observe('fresh reset',clear,'held'),r.error || [])
        ready(t.observe('read replacement',() => nativeExport(capture(replaced,['a'])),'held'),['fresh'])
        if (stage === 'never') continue
        if (K === M) {
            const error = r.error
            assert.equal(error.error.kind,C)
            assert.equal(error.error.source,'r')
            assert.equal(r.proof,stage === 'held' ? 'deliver K' : stage === 'ready' ? 'issue' : 'callback')
            for (const d of aliases) {
                assert.equal(d.error,error)
                assert.deepEqual(t.pending(d),[])
                assert.equal(call(d.error,'slice',0,0),error)
                assert.equal(call(d.error,'repair'),undefined)
                assert.equal(repair(d.error),error)
            }
            assert.equal(query({a:r.error}).error,error.error)
            const after = t.observe('fresh mismatch',compare,'type')
            ready(after,error)
            assert.equal(after.value.error,error.error)
            assert.equal(filter('string',error).error,error.error)
            ready(t.observe('length',getLength,'bounds'),error)
            ready(t.observe('compatible',x => call(arr(2),'includes',getLength(x)),'type'),error)
            assert.deepEqual(nativeExport(written),pre ? [] : ['footer'])
        } else {
            ready(t.observe('length',getLength,'bounds'),size(K)+1)
            ready(t.observe('compatible',x => call(arr(2),'includes',getLength(x)),'type'),size(K) === 1)
            assert.equal(r.error,null)
            for (const d of aliases) assert.deepEqual(t.pending(d),[])
            assert.deepEqual(nativeExport(written),['footer'])
            if (K === E) {
                const b = call(view(arr(),p),'concat',E,arr('footer'))
                assert.deepEqual(cells(b),['<E>','footer'])
                assert.equal(!!traversal(b).refused,p === 'complete')
            }
        }
        traces++
    }
    return traces
}

function afterCapture() {
    let histories = 0
    for (const K of [M-1,M]) for (const P of ['ok',F]) for (const first of ['P','K']) {
        const t = new Proofs({K:[M-1,M],P:['ok',F]})
        const r = t.produce('r',weight)
        const s = t.produce('slice',() => 1,[r])
        const use = {input:'selected P',producer:s,read:x => x.P}
        const independent = {input:'independent P',read:x => x.P}
        const values = () => [
            t.collect('only',[use]),t.collect('both',[use,independent]),
            t.collect('discarded',[use],[G]),t.collect('second holder',[independent]),
            t.collect('queued host',[use]),t.collect('point',[use])
        ]
        for (const a of values()) assert.equal(a.timing,UNSAFE)
        const started = hostCall('prepared')
        assert.equal(started.actions.length,1)
        const actions = []
        const events = first === 'K' ? [{K},{P}] : [{P},{K}]
        let committed
        for (const [j,change] of events.entries()) {
            t.refine(Object.keys(change)[0],change)
            const got = values()
            const [only,both,discarded,live,host,point] = got
            if (host.timing === REQUIRED && !failed(host.value) && !actions.length) actions.push(host.value)
            if (!j && first === 'K') {
                assert.equal(live.timing,UNSAFE)
                assert.equal(both.timing,UNSAFE)
                if (K === M) {
                    for (const answer of [only,point,host]) ready(answer,r.error)
                    assert.deepEqual(both.waits,['independent P'])
                    assert.deepEqual(both.depends,[])
                    expectErrors(discarded.value,G,'r')
                } else {
                    for (const a of got) assert.equal(a.timing,UNSAFE)
                    assert.deepEqual(both.waits,['selected P','independent P'])
                }
            } else if (!j) {
                assert(got.every(a => a.timing === REQUIRED))
                committed = got
            } else {
                assert(got.every(a => a.timing === REQUIRED))
                if (committed) got.forEach((v,i) => assert.equal(v,committed[i]))
                const late = K === M && first === 'K'
                if (late) {
                    ready(only,r.error)
                    expectErrors(both.value,...P === F ? ['r',F] : ['r'])
                } else if (P === F) {
                    expectErrors(only.value,F)
                    expectErrors(both.value,F)
                    expectErrors(discarded.value,G,F)
                } else {
                    ready(only,['ok'])
                    ready(both,['ok','ok'])
                    expectErrors(discarded.value,G)
                }
                assert.equal(actions.length,Number(!late && P !== F))
                assert.equal(started.actions.length,1)
            }
        }
        histories++
    }
    return histories
}

function scope(p) {
    let scenarios = 0
    for (const K of [M-1,M]) for (const broad of [true,false]) {
        for (const time of ['ready','synchronous','before commit','after commit']) {
            const pending = !['ready','synchronous'].includes(time)
            const t = new Proofs(domains,M,time === 'ready' ? {K} : {})
            const pre = t.produce('before',x => size(x.K))
            const growth = t.produce('push',weight,[pre])
            if (time === 'synchronous') t.refine('callback',{K})
            const old = sparseResize(sparse([1,2,3],p),K)
            // Before proof, ask the ordinary layout for the tail and first
            // slot. Test local fit separately, without premature clipping.
            const appended = sparsePush(old,['tail'],new Site('push'),M+1).after
            const candidate = sparseWrite(appended,0,99)
            const own = captureGrowth(growth,old,candidate)
            const value = captureGrowth(growth,old,candidate,'value')
            const strict = captureGrowth(growth,old,candidate,'placement',W)
            const nested = { child:captureGrowth(growth,old,candidate) }
            const y = outer(growth,own,7,broad)
            let x = y
            const siblingRead = x.lookup()
            const calls = []
            if (pending) assert.equal(sparseRepair(own()),candidate)
            const push = t.observe('direct',k => growth.error || weight(k),'bounds')
            const tail = t.observe('tail',() => growth.error || peek(appended,-1),'held')
            const first = t.observe('first',() => peek(own(),0),'held')
            if (pending) {
                assert.equal(push.timing,UNSAFE)
                ready(tail,'tail')
                ready(first,99)
                assert.equal(siblingRead,7)
            }
            const clear = () => {
                const reset = sparseResize(own(),0)
                return reset.status || reset.length
            }
            if (pending) ready(t.observe('reset',clear,'held'),0)
            const holder = {selected:y}
            const replacement = command(holder,[],'assign',['selected',{other:13,arr:sparse([],p)}]).after
            if (time === 'before commit') t.refine(time,{K})
            const next = x.commit(2)
            if (next) {
                calls.push('host')
                x = next
            }
            if (time === 'after commit') t.refine(time,{K})
            assert.equal(pre.error,null)
            assert.equal(peek(old,0),1)
            assert.equal(strict(true),W)
            assert.equal(capture(holder,['selected']),y)
            assert.equal(capture(replacement,['selected','other']),13)
            assert.equal(capture(replacement,['selected','arr','length']),0)
            ready(t.observe('fresh reset',clear,'held'),growth.error || 0)
            assert.equal(y.repair().other,7)
            if (pending) {
                ready(t.observe('reset',clear,'held'),0)
                assert.equal(t.observe('first',() => peek(own(),0),'held').value,99)
            }
            if (K === M) {
                assert.equal(growth.error.error.source,'push')
                ready(t.observe('direct',k => growth.error || weight(k),'bounds'),growth.error)
                assert.equal(peek(x.repair().arr,0),growth.error)
                assert.equal(peek(y.repair().arr,0),growth.error)
                assert.equal(x.status(),broad ? growth.error : null)
                assert.equal(y.status(),broad ? growth.error : null)
                assert.equal(siblingRead,!pending && broad ? growth.error : 7)
                const committed = !broad || time === 'after commit'
                assert.equal(x.repair().other,committed ? 2 : 7)
                assert.equal(calls.length,Number(committed))
                assert.equal(value(true),growth.error)
                assert.equal(peek(nested.child(true),0),1)
                assert.equal(peek(own(true),0),1)
                assert.equal(peek(own(),0),growth.error)
                assert.equal(sparseRepair(own()).length,M)
                assert.equal(sparseRepair(own()).policy,p)
            } else {
                ready(t.observe('direct',k => growth.error || weight(k),'bounds'),M)
                assert.equal(x.repair().other,2)
                assert.equal(y.status(),null)
                assert.equal(peek(own(),0),99)
                assert.equal(own().length,M)
                assert.equal(peek(own(),-1),'tail')
                assert.equal(calls.length,1)
            }
            scenarios++
        }
    }
    return scenarios
}

function conditionalExpansion() {
    for (const D of [0,1]) {
        const t = new Proofs({K:[0,1], D:[0,1]},1)
        const r = t.produce('r',({K}) => K+1)
        const s = t.produce('slice',() => 1,[r])
        const b = t.produce('flat',() => 1,[({D}) => D ? [s] : []])
        const demand = [{producer:b,input:'depth',read:() => 1}]
        ready(t.collect('before',demand),[1])
        t.refine('capacity',{K:1})
        assert.deepEqual(t.pending(b),['r'])
        const held = t.collect('between',demand)
        assert.equal(held.timing,UNSAFE)
        assert.deepEqual(held.waits,['depth'])
        t.refine('depth',{D})
        for (const id of ['between','fresh']) ready(t.collect(id,demand),D ? r.error : [1])
        ready(t.collect('before',demand),[1])
    }
    const t = new Proofs({K:[0,1]},1)
    const parents = ['a','b'].map(name => t.produce(name,({K}) => K+1))
    t.produce('child',() => 1,parents)
    t.refine('both',{K:1})
    assert.deepEqual(t.events.at(-1).sufficient,parents.map(p => p.failure.capacity))
}

export function lateChecks() {
    conditionalExpansion()
    let traces = 0, scopes = 0
    for (const p of views) {
        traces += footer(p)
        scopes += scope(p)
    }
    return { traces, scopes, exports:afterCapture() }
}
if (import.meta.main) console.log(lateChecks())
