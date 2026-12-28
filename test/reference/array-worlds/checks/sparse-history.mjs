// Compare the symbolic representation against the literal lists through
// the next edit, including already damaged, blocked and repaired baselines.
import assert from 'node:assert/strict'
import * as L from '../index.mjs'
const limit = 4, E = L.bad('E'), K = L.filter('int',L.bad('K'))
const ops = [
    ['trimBy',E],['length',E],['growBy',E],['assign',E,7],['setAt',-1,4],
    ['assign',0,8],['assign',1,5],['assign',2,3],['assign',3,6],
    ['assign',K,1],['assign',4,1],['push',9],['push',L.hole,9],['push',9,L.hole],['repair'],['reverse'],
    ['length',0],['length',2],['length',4],['trimBy',1],['trimTo',2],['growBy',1],['growTo',4]
]
const describe = args => args.map(x=>L.failed(x) ? L.sources(x).join('+') : String(x)).join(' ')
function transition(s,[op,...args],opts) {
    switch (op) {
        case 'assign': case 'setAt':
            return L.sparseWrite(s,args[0],args[1],{...opts,signed:op==='setAt'})
        case 'push': return L.sparsePush(s,args,new L.Site(opts.source),limit).after
        case 'reverse': return L.sparseReverse(s)
        case 'repair': return L.sparseRepair(s,limit)
        default: return L.sparseResize(s,args[0],{...opts,name:op})
    }
}

function use(v) {
    return L.failed(v) ? [v.domain,v.skip,L.leaves(v.error).map(e => [e.source,e.kind,e.address]).sort()] : v
}

function observation(a,sparse) {
    if (L.failed(a)) return use(a)
    if (a.status) return {status:use(a.status)}
    return {
        cells:Array.from({length:a.length},(_,i) => {
            const c = sparse ? a.slot(i) : a.cells[i]
            return [c.present,use(c.data),use(c.loss),use(c.flag)]
        }),
        rejects:a.rejects.map(use),
        gaps:a.tokens.map(t => [t.gap,use(L.report(t.causes))]).sort(),
        counts:L.views.map(p => use(sparse ? L.sparseCount(a,p) : L.loopLength(L.view(a,p))))
    }
}

function walk(a,s,history) {
    if (history.length>=3) return 0
    let visits = 0
    for (const command of ops) {
        const [op,...args] = command
        const options = {limit,source:'step'+(history.length+1)}
        const next = L.run(a,op,args,options).after
        const b = transition(s,command,options)
        const trace = history.concat(describe(command))
        assert.deepEqual(observation(b,true),observation(next,false),trace.join(' / '))
        assert.equal(b===s,next===a,'publication '+trace.join(' / '))
        visits += 1+walk(next,b,trace)
    }
    return visits
}

let transitions = 0
for (const n of [0,1,2,3,4]) {
    const input=Array(n)
    if (n>0) input[0]=1
    transitions += walk(L.literal(input),L.sparse(input),[])
    for (const key of [0,-1,'2',{},Symbol(),K,E]) {
        for (const name of ['with','setAt','assign','length','growBy','trimTo']) {
            const options={limit,source:'key',name}
            const out=L.run(L.literal(input),name,[key,9],options)
            const a=L.sparse(input)
            const b=['with','setAt','assign'].includes(name)
                ? L.sparseWrite(a,key,9,{...options,dense:name==='with',signed:name==='setAt'})
                : L.sparseResize(a,key,options)
            assert.deepEqual(observation(b,true),observation(name==='with'?out.result:out.after,false))
        }
    }
}
assert.equal(transitions,5*(ops.length+ops.length**2+ops.length**3))

for (const n of [3,L.M]) {
    const args = [L.hole,'X',undefined,L.hole]
    const full = L.sparsePush(L.sparse(Array(n)),args,new L.Site('push'))
    if (n===L.M) {
        assert.equal(full.result.error.kind,'ArrayCapacityExceeded')
        assert.equal(L.sparseRepair(full.after).length,n)
    } else {
        const reversed = L.sparseReverse(full.after)
        assert.equal(reversed.slot(0).present,false)
        assert.equal(reversed.slot(1).present,true)
        assert.equal(reversed.slot(2).data,'X')
        assert.equal(reversed.slot(3).present,false)
    }
    const damaged = L.sparseResize(L.sparse(Array(n)),E,{name:'trimBy'})
    const changed = L.sparseWrite(L.sparseWrite(damaged,0,9),n-1,8)
    assert.equal(L.sparseCount(changed,'prefix'),2)
    assert.equal(L.sparseCount(changed,'complete').error,E.error)
    assert.equal(L.sparseCount(changed,'complete').domain,L.NUMBER)
    const gap = L.sparse(Array(n),'ordered',L.occurrence('g',E,n-1,n))
    const trimmed = L.sparseResize(gap,1,{name:'trimTo'})
    assert.deepEqual(trimmed.tokens,L.occurrence('g',E,1))
}
console.log({transitions,limit})
