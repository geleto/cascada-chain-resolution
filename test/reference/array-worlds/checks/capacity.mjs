import assert from 'node:assert/strict'
import { M, Site, sparse, sparseCount, sparseWrite, sparseRepair, sparsePush, sparseResize, sparseReverse,
    peek, attachTail, overflow, call, run, edit, view, views, literal, nativeExport, read, filter, failed,
    sources, repair, loopLength, worlds, occurrence, marker } from '../index.mjs'
import { arr, specimen, E, F, G, W, gaps, uncertain, atOnce, expectErrors } from './helpers.mjs'

const count = a => sparseCount(a,'ordered')
const capacity = 'ArrayCapacityExceeded'

function sparsePoints(p) {
    let count = 0
    for (const n of [M-1,M]) {
        const input = []
        input.length = n
        input[0] = F
        input[n-1] = 'last'
        const original = sparse(input,p)
        const assignments = worlds({ K:[0,n-1,n,M-1,'0',String(n-1),String(n),String(M-1),M,String(M),
            'length','00',E,filter('int',E)], P:['p',G] },({K,P}) => sparseWrite(original,K,P))
        atOnce(assignments,a => a.length,'bounds',n)
        atOnce(assignments,a => a !== original,'identity',true)
        atOnce(assignments,a => gaps(a),'assignment',[])
        atOnce(assignments,a => peek(a,M),'bounds',undefined)
        atOnce(assignments,a => peek(a,-M-1),'bounds',undefined)
        uncertain(assignments,a => peek(a,0))
        for (const {controls:{K,P},result:a} of assignments) {
            const invalid = [M,String(M),'length','00'].includes(K)
            if (invalid) {
                assert.equal(peek(a,0),F)
                assert.equal(peek(a,-1),'last')
                assert.equal(a.slot(42).present,false)
                assert.equal(a.rejects.length,1)
                assert.equal(a.rejects[0].error.kind,'PropertyValidation')
                if (K === 'length') assert.match(a.rejects[0].error.advice,/resize!/)
            } else if (K === E) {
                expectErrors(peek(a,-1),E)
                expectErrors(peek(a,0),E,F)
                expectErrors(peek(a,42),E)
                assert(a.slot(42).present)
                assert.equal(a.rejects.length,Number(n !== M))
            } else if (failed(K)) {
                assert.equal(peek(a,0),F)
                expectErrors(a.rejects[0],E)
            } else if (Number(K) === n) {
                assert.equal(peek(a,0),F)
                assert.equal(peek(a,-1),'last')
                assert.equal(a.rejects[0].error.address,String(n))
            } else {
                assert.equal(a.rejects.length,0)
                assert.equal(peek(a,Number(K)),P)
            }
            assert.equal(sparseCount(a),n+Number(a.rejects.length>0))
            const fixed = sparseRepair(a)
            assert.equal(fixed.length,n)
            assert.equal(fixed.rejects.length,0)
            assert.deepEqual(peek(fixed,0),peek(a,0))
            assert.equal(sparseRepair(fixed),fixed)
            count++
        }
        assert.deepEqual(Object.keys(input),['0',String(n-1)])
        for (const dense of [false,true]) {
            const a = sparseWrite(original,E,G,{signed:true,dense})
            expectErrors(a.rejects[0],E)
            expectErrors(peek(a,0),E,F)
            const miss = sparseWrite(original,-(2**60),G,{signed:true,dense})
            assert.equal(miss.rejects.length,1)
            assert.equal(miss.slot(42).present,dense)
            assert.equal(peek(miss,42),undefined)
            assert.equal(peek(sparseWrite(original,-n,'first',{signed:true,dense}),0),'first')
        }
        const flagged = { ...original, cuts:[...new Set([...original.cuts,1,2])].sort((a,b) => a-b),slot:i => i === 1 ? marker(W,'old') : original.slot(i) }
        const marked = sparseWrite(flagged,E,G)
        expectErrors(peek(marked,1),E,W)
        expectErrors(sparseCount(marked,'complete'),W)
        const known = sparseWrite(marked,1,'fixed')
        assert.equal(sparseCount(known,'complete'),n+Number(n<M))
        const previous = sparse(input,p,occurrence('preserve',W,0,1,2))
        const failedKey = sparseWrite(previous,E,G)
        assert.deepEqual(gaps(failedKey),[0,1,2])
        expectErrors(sparseCount(failedKey,'complete'),W)
        const truncated = sparseResize(original,E)
        expectErrors(sparseCount(truncated,'complete'),E)
        expectErrors(peek(truncated,0),E,F)
        expectErrors(peek(truncated,100),E)
        const length = sparseResize(original,M+1,{source:'resize'})
        assert.equal(peek(length,-1).error.kind,'InvalidArrayLength')
        assert.equal(peek(length,-1).error.source,'resize')
    }
    return count
}

function realEndpoint(p) {
    let previous
    for (const n of [M-1,M,M]) {
        const a = sparseResize(sparse([],p),n)
        const old = sparseWrite(a,n-1,1)
        assert.equal(peek(old,-1),1)
        assert.equal(peek(old,0),undefined)
        const empty = sparsePush(old,[],new Site('no-items'))
        assert.equal(empty.result,n)
        assert.notEqual(empty.after,old)
        const pushed = sparsePush(empty.after,[2],new Site('push'))
        const grow = sparseResize(old,1,{name:'growBy',source:'growBy'})
        for (const k of [0,1,M,Infinity,E]) if (n === M) {
            assert.equal(sparseResize(old,k,{name:'growTo'}),old)
        }
        assert.equal(sparseResize(old,0,{name:'growBy'}),old)
        assert.equal(sparseResize(old,0,{name:'trimBy'}),old)
        assert.equal(sparseResize(old,1,{name:'trimBy'}).length,n-1)
        assert.notEqual(sparseResize(old,n),old)
        if (n < M) {
            assert.equal(pushed.result,M)
            assert.equal(peek(pushed.after,-1),2)
            assert.equal(grow.length,M)
            assert(!grow.slot(M-1).present)
        } else {
            assert.equal(pushed.result.error.kind,capacity)
            assert.equal(pushed.result.error.source,'push')
            assert.equal(pushed.after.status.error,pushed.result.error)
            assert.notEqual(pushed.result.error,previous)
            previous = pushed.result.error
            const fixed = sparseRepair(pushed.after)
            assert.equal(fixed.length,M)
            assert.equal(peek(fixed,-1),1)
            assert.equal(grow.status.error.kind,capacity)
            assert.equal(grow.status.error.source,'growBy')
        }
        assert.equal(peek(old,-1),1)
    }
}

function tails(p) {
    const native = Array(M)
    native[M-1] = 'A'
    const a = sparse(native,p)
    for (const keep of [M-2,M-1]) {
        const suffix = keep === M-1 ? ['A'] : [,'A']
        const input = view(literal(suffix),p)
        const start = keep
        assert.equal(start + suffix.length,M)
        for (const count of [0,1,E]) {
            const removed = run(input,'splice',[0,count,'X'])
            for (const dense of [true,false]) {
                const tail = dense ? call(input,'toSpliced',0,count,'X') : removed.after
                const site = new Site(dense ? 'copy' : 'mutation')
                const out = attachTail(a,keep,tail,site,M,dense,count === E ? [E] : [])
                if (count === 0 || count === E && keep === M-1) {
                    const status = dense ? out : out.status
                    expectErrors(status,...count === E ? [E,site.source] : [site.source])
                    assert.equal(peek(sparseRepair(out),-1),dense ? out : 'A')
                } else {
                    assert.equal(out.length,M)
                    assert.equal(peek(out,start),'X')
                    assert.equal(out.slot(0).present,dense)
                    if (count === E) expectErrors(peek(out,-1),E)
                    else assert.deepEqual(nativeExport(removed.result),suffix.slice(0,1))
                }
            }
        }
        const compressed = edit(input,'splice',0,E)
        const b = attachTail(a,keep,compressed,new Site('remove'))
        assert.equal(b.length,keep+1)
        const push = sparsePush(b,['X'],new Site('append'))
        if (keep === M-1) assert.equal(push.result.error.kind,capacity)
        else {
            assert.equal(push.result,M)
            assert.equal(peek(push.after,-1),'X')
            expectErrors(peek(push.after,-2),E)
        }
        const {u} = specimen()
        const gap = call(u,'concat',arr(99))
        const lost = call(arr(),'concat',E,arr(99))
        const h = sparse(Array(keep),p)
        for (const tail of [gap,lost]) {
            const out = attachTail(h,keep,tail,new Site('parts'))
            if (tail === lost && keep === M-1) {
                assert.equal(out.status.error.kind,capacity)
                continue
            }
            assert.equal(peek(out,-1),99)
            assert.equal(sparseCount(out,'prefix'),keep+1)
            const fixed = sparseRepair(out)
            if (tail === gap && keep === M-2) {
                assert.equal(sparseCount(fixed,'complete'),M)
                expectErrors(peek(fixed,-1),E)
                assert.equal(peek(fixed,-2),99)
            } else expectErrors(sparseCount(fixed,'complete'),E)
        }
    }
}

function groups(p) {
    for (const max of [3,M]) for (const n of [max-2,max-1,max]) {
        const data = Array(n)
        data[0] = 'head'
        data[n-1] = 'tail'
        const a = sparse(data,p,[...occurrence('left',E,0),...occurrence('right',F,n)])
        for (const reverse of [false,true]) {
            const old = reverse ? sparseReverse(a) : a
            const next = sparseRepair(old,max)
            assert.equal(next !== old,n !== max)
            assert.equal(count(next),n+1)
            assert.equal(count(old),n+1)
            assert.equal(sparseRepair(next,max),next)
            assert.equal(next.length,Math.min(max,n+1))
            assert.equal(next.tokens.length,n===max ? 2 : 0)
            assert.equal(peek(next,0),peek(old,0))
            assert.equal(peek(next,n-1),peek(old,n-1))
            if (n < max) expectErrors(peek(next,-1),E,F)
            else {
                const free = sparseResize(next,1,{name:'trimBy',limit:max})
                assert.equal(free.length,max-1)
                const retry = sparseRepair(free,max)
                assert.equal(retry.length,max)
                assert.equal(retry.tokens.length,0)
                expectErrors(peek(retry,-1),E,F)
            }
            assert.equal(!!overflow(count(old),new Site('loop'),max),n === max)
            const prior = {...old,rejects:[W]}
            const blocked = {...prior,status:G,baseline:prior}
            const cleared = sparseRepair(blocked,max)
            assert.equal(cleared.status,null)
            assert.equal(cleared.rejects.length,0)
            assert.notEqual(cleared,blocked)
        }
        for (const front of [true,false]) {
            const seed = front ? sparse([7,8],p,occurrence('failed',E,0,1,2)) : null
            if (n < 2) continue
            const b = front ? sparseWrite(sparseResize(seed,n),n-1,10) :
                sparse(data,p,occurrence('end',E,n))
            assert.equal(count(b),n+1)
            assert.equal(sparseCount(b,'prefix'),front ? 1 : n+1)
            expectErrors(sparseCount(b,'complete'),E)
            assert.equal(sparseRepair(b,max) === b,n === max)
        }
    }
}

function reduced(p) {
    let clauses = 0
    for (const max of [1,2,3,4]) {
        const limit = {limit:max,source:'producer'}
        for (let n = 0; n <= max; n++) for (const dense of [true,false]) {
            const input = dense ? Array(n).fill('A') : Array(n)
            const a = view(literal(input),p)
            for (let width = n; width <= max+1; width++) {
                const add = Array(width-n).fill('X')
                for (const [name,args,mutates] of [['concat',[literal(add)],false],['push',add,true],
                    ['splice',[n,0,...add],true],['toSpliced',[n,0,...add],false],
                    ['growBy',[add.length],true]]) {
                    if (name === 'growBy' && add.length > max) continue
                    const out = run(a,name,args,limit)
                    assert.equal(out.changed,mutates && (name !== 'growBy' || !!add.length))
                    if (width > max) {
                        assert.equal(out.result.error.kind,capacity)
                        assert.equal(out.result.error.source,'producer')
                        if (mutates) {
                            assert.equal(out.after.status.error,out.result.error)
                            assert.deepEqual(nativeExport(repair(out.after,max)),input)
                        } else assert.equal(out.after,a)
                    } else {
                        assert.equal((mutates ? out.after : out.result).length,width)
                        if (name === 'splice') assert.equal(out.result.length,0)
                    }
                    clauses++
                }
            }
            if (!n) continue
            const leading = n-1
            for (const name of ['splice','toSpliced']) for (const K of [0,1,E,filter('int',E)]) {
                const r = run(a,name,[leading,K,'X'],limit)
                const mutating = name === 'splice'
                if (failed(K) && K.skip) {
                    assert(r.veto)
                    expectErrors(r.result,E)
                    assert.equal(r.after.status,null)
                    assert.equal(r.after.rejects.length,Number(mutating))
                } else if (n === max && K !== 1) {
                    expectErrors(r.result,...K === E ? ['producer',E] : ['producer'])
                    if (mutating) {
                        assert.equal(r.result.error,r.after.status.error)
                        assert.deepEqual(nativeExport(repair(r.after,max)),input)
                    } else assert.equal(r.after,a)
                } else {
                    const b = mutating ? r.after : r.result
                    assert.equal(read(b,leading),'X')
                    assert.equal(b.length,n+Number(K !== 1))
                    if (K === E) {
                        if (mutating) expectErrors(r.result,E)
                        expectErrors(read(b,n),E)
                    } else if (mutating) assert.deepEqual(nativeExport(r.result),input.slice(leading,leading+K))
                }
                clauses++
            }
            if (n !== max) continue
            const actual = sparse(input,p)
            for (const key of [0,max-1,max,E,filter('int',E)]) {
                const old = run(a,'assign',[key,9],limit).after
                const b = sparseWrite(actual,key,9,{limit:max,source:'producer'})
                for (let i = 0; i < n; i++) {
                    assert.deepEqual(read(old,i),peek(b,i,max))
                    assert.equal(old.cells[i].present,b.slot(i).present)
                }
                assert.equal(loopLength(old),sparseCount(b))
            }
            const noItems = run(a,'splice',[E,0],limit)
            assert.deepEqual(nativeExport(noItems.result),[])
            assert.deepEqual(noItems.writes,['length'])
            for (const name of ['splice','toSpliced']) {
                const outcomes = worlds({K:[0,1,E]},({K}) => run(a,name,[K,0,'X'],limit))
                uncertain(outcomes,r => sources(r.result))
                for (const {controls:{K},result:r} of outcomes) {
                    if (K === E) {
                        const result = name === 'splice' ? r.after : r.result
                        assert.equal(result.length,max)
                        assert.deepEqual(gaps(result),Array.from({length:max+1},(_,i) => i))
                        expectErrors(result,E)
                    } else assert.equal(r.result.error.kind,capacity)
                }
            }
        }
    }
    const a = view(arr('A'),p)
    const held = worlds({P:[G,9]},({P}) => run(view(arr(P),p),'splice',[0,E,'X'],{limit:1,source:'C'}))
    atOnce(held,r => sources(r.result),'capacity',['C','E'])
    const x = worlds({K:[0,1,E]},({K}) => run(a,'splice',[filter('int',K),0,'X'],{limit:1}))
    uncertain(x,r => r.after.status)
    assert.equal(loopLength(x[2].result.after),2)
    return clauses
}

export function capacityChecks() {
    let points = 0, counts = 0
    for (const p of views) {
        points += sparsePoints(p)
        realEndpoint(p)
        tails(p)
        groups(p)
        counts += reduced(p)
    }
    return { points, counts, limits:[1,2,3,4,M] }
}
if (import.meta.main) console.log(capacityChecks())
