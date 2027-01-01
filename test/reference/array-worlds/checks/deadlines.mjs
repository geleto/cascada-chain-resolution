// §5.16. An independent legal early observation is compared with two
// proposals, delivery and delay. The caller only releases a held value on
// delivery. Running the observation after settlement closes the control.
import assert from 'node:assert/strict'
import { bad, filter, call, edit, run, read, nativeExport, Cursor, REQUIRED, OPTIONAL, UNSAFE, specified, diagnostic, legal, report,
    query, view, worlds, traversal, isDeepStrictEqual, axis, sameGraph, sameReport } from '../index.mjs'
import { E, F, arr, atOnce, uncertain, specimen, expectErrors } from './helpers.mjs'
import { jointCopy } from '../progress.mjs'
import { prepare, questions, decide } from '../questions.mjs'

// Selected Errors, collected reports and detached graphs have distinct
// equality rules. Every fixture below agrees under a value-only comparison.
function project(method,choices,make) {
    const rows = worlds({K:choices},({K}) => {
        const [base,...args] = make(K)
        const action = run(base,method,args)
        return {action,owner:method==='flat' ? action.result : action.after,args}
    })
    prepare(rows,method)
    return decide(rows,questions(method,rows))
}
{
    const x = report([E,F]), y = report([F,E])
    assert.notEqual(x.error,y.error)
    assert(sameReport(x,y))
    const result = project('at',[0,1,E],K => [edit(call(arr(1),'slice',0,K),'push',x,y),1])
    for (const q of ['directUse','point.1','direct']) assert.equal(result[q].timing,UNSAFE)
    const child = {}, a = arr(child,{})
    const snapshots = project('fill',[1,2],end => [a,child,1,end])
    assert.equal(snapshots.export.timing,UNSAFE)
    const [left,right] = snapshots.export.pair.map(p => p.answer)
    assert.deepEqual(left,right)
    assert(!sameGraph(left,right))
    assert(!sameGraph(right,left))
    for (const graph of [left,right]) {
        graph.push(graph)
        assert(sameGraph(graph,structuredClone(graph)))
    }
    assert(!sameGraph([,],[undefined]))
    const records=project('fill',[{a:1,b:2},{b:2,a:1}],item => [arr(0),item])
    assert.equal(records.export.timing,UNSAFE)
    assert.deepEqual(records.export.pair.map(p => Object.keys(p.answer[0])),[['a','b'],['b','a']])
    const depth = project('flat',[0,1,2,Infinity,E],d => [arr([[7]]),d])
    assert.equal(depth.indexed.value,1)
    assert.equal(depth.indexed.timing,OPTIONAL)
}

// Choosing the same visible leaf can still select two different uses.
{
    const origin=bad('same','OperationInputFailed','one')
    const alias=bad('same','OperationInputFailed','one')
    for (const [left,right,type,origins] of [
        [filter('int',E),E,UNSAFE,REQUIRED],
        [origin,report([origin,alias]),REQUIRED,UNSAFE]
    ]) {
        const a=arr(left,right)
        const result=project('copyWithin',[0,2],end => [a,0,1,end])
        assert.equal(result['point.0'].timing,REQUIRED)
        assert.equal(result['pointUse.0'].timing,UNSAFE)
        assert.equal(result['pointType.0'].timing,type)
        assert.equal(result['pointPermission.0'].timing,type)
        assert.equal(result['pointOrigins.0'].timing,origins)
    }
}

// The last Error proves the whole Boolean but a slice discards it.
// In the first three slots neither an Error nor a position is common.
for (const end of [3,4]) {
    const input=arr(E,'A',F,bad('outside'))
    const rows=worlds({K:axis(4)},({K}) => {
        const copy=run(input,'copyWithin',[K,1,3])
        const args=[0,end]
        const action=run(copy.after,'slice',args)
        return {action,args,owner:action.result,trace:[{method:'copyWithin',action:copy},{method:'slice',action}]}
    })
    prepare(rows,'slice')
    const {has}=decide(rows,questions('slice',rows,{history:true}))
    assert.equal(has.value,true)
    assert.equal(has.timing,end===3 ? OPTIONAL : REQUIRED)
}
// A duplicated leaf can make the exact report coincide too. The
// erasure budget belongs to one predecessor layout at a time.
{
    const v=project('copyWithin',[0,1,2],k => [arr(E,'A',E),k,1,3])
    for (const q of ['has','diagnostic','export']) assert.equal(v[q].timing,OPTIONAL)
    const layouts=[
        [arr(E,'A'),0,0,1],
        [arr('A',E,F,bad('third')),2,0,2]
    ].map(([a,...args]) => {
        const action=run(a,'copyWithin',args)
        return {action,owner:action.after}
    })
    assert.equal(jointCopy(layouts),false)
}
const examples = {}
// The first two successes already disprove early delivery. The remaining
// choices establish what can still be learned about this particular Error.
const trial=worlds({K:[0,1,E,F,report([E,F])]},({K}) => K)
const facts=rows => decide(rows,{result:['error',x => x]}).result.evidence
const possible=[E.error,F.error]
assert.deepEqual(facts(trial),{certain:false,possible,confirmed:[]})
assert.deepEqual(facts(trial.slice(2)),{certain:true,possible,confirmed:[]})
assert.deepEqual(facts([trial[2],trial[4]]),{certain:true,possible,confirmed:[E.error]})
assert.deepEqual(facts(trial.slice(4)),{certain:true,possible,confirmed:possible})
function challenge(id,rows,read,rule,answer,deadline) {
    const initial=specified(rows,read,rule,isDeepStrictEqual)
    examples[id]=diagnostic(initial)
    assert.equal(initial.timing,deadline,id)
    for (const deliver of [true,false]) {
        const accepted=legal(initial,deliver,answer,isDeepStrictEqual)
        assert.equal(accepted,deliver ? deadline!==UNSAFE : deadline!==REQUIRED,id)
        if (!accepted || !deliver) continue
        for (const row of rows) {
            const settled=specified([row],read,rule,isDeepStrictEqual,true)
            assert(legal(settled,true,answer,isDeepStrictEqual))
            assert(!legal(settled,false))
        }
    }
    if (deadline===UNSAFE) assert.equal(initial.pair.length,2)
}
const keys = [0,1,2,3,4,99,'length',{},E]
const numbers = [...axis(4),Infinity,-Infinity,Symbol('bad'),E]
const remove = worlds({K:keys},({K}) => edit(arr(1,2,3),'delete',K))
challenge('delete a[K]; a.length',remove,a => a.length,'bounds',3,REQUIRED)
challenge('delete a[K]; a[0]',remove,a => read(a,0),'relevance',1,UNSAFE)
challenge('delete; push; rear',remove,a => call(edit(a,'push','x'),'at',-1),'bounds','x',REQUIRED)
const length=worlds({K:[0,1,2,3,4,5,-1,Symbol(),E]},({K}) => edit(arr('A'),'resize',K))
challenge('length = K; slice(0,0)',length,a => nativeExport(call(a,'slice',0,0)),'bounds',[],REQUIRED)
uncertain(length,a => read(a,0))
const copy=worlds({K:numbers},({K}) => edit(arr('b','b'),'copyWithin',1,0,K))
assert(copy.filter(r => typeof r.controls.K==='number').every(r => read(r.result,1)==='b'))
challenge('equal payload, conditional write',copy,a => read(a,1),'relevance','b',UNSAFE)
const counted=worlds({K:numbers},({K}) => edit(arr(E,'A',F),'copyWithin',K,1,3))
challenge('joint copy count',counted,a => Boolean(query(a)),'optionalCopy',true,OPTIONAL)
const origin=arr('S')
const search=worlds({condition:[false,true]},({condition}) => {
    const updated=edit(origin,'assign',0,'S')
    return arr(condition ? origin : updated,condition ? updated : origin)
})
for (const i of [0,1]) uncertain(search,a => read(a,i)===origin)
challenge('complementary entries',search,a => call(a,'includes',origin),'optionalSearch',true,OPTIONAL)
// The generic projection must discover the concession from the available
// evidence, without a fixture supplying the expected verdict.
function classify(inputs,method,program,q) {
    const rows=worlds(inputs,c => {
        const [a,...args]=program(c)
        const action=run(a,method,args)
        return {action,args,owner:action.after}
    })
    prepare(rows,method)
    const probes=questions(method,rows)
    for (const row of rows) assert.equal(decide([row],probes)[q].timing,REQUIRED)
    return decide(rows,probes)[q].timing
}
assert.equal(classify({K:numbers},'copyWithin',({K}) => [arr(E,'A',F),K,1,3],'has'),OPTIONAL)
assert.equal(classify({K:numbers},'copyWithin',({K}) => [arr('A',E,'B'),0,1,K],'has'),REQUIRED)
assert.equal(classify({K:numbers},'copyWithin',({K}) => [arr('A',E,'Z'),1,0,K],'has'),UNSAFE)
assert.equal(classify({i:[0,1]},'includes',({i}) => [search[i].result,origin],'direct'),OPTIONAL)
assert.equal(classify({K:numbers},'includes',({K}) =>
    [edit(arr('A','B'),'splice',K,0,'X'),'A'],'direct'),REQUIRED)
const inserts=worlds({K:numbers},({K}) => run(arr('A','B'),'splice',[K,0,'X']))
for (const end of [1,2,3]) {
    const cursor=new Cursor(inserts.map(r => r.result.after)).grant(0,end)
    if (end===1) {
        assert.equal(cursor.request(),null)
        const rejected=inserts.find(r => r.controls.K===E)
        cursor.refine(id => id===rejected.id)
        assert.equal(cursor.request().byWorld.get(rejected.id).value,'A')
        cursor.grant(1,3)
        expectErrors(cursor.request().byWorld.get(rejected.id).value,E)
    } else {
        const first=cursor.request(items => items.find(xs => xs[0].value==='A'))
        assert(first,'windowEnd 2 must release K with A')
        const bindings=inserts.map(r => ({...r,result:first.byWorld.get(r.id)}))
        challenge('E6 windowEnd '+end,bindings,item => item.value,'credit','A',REQUIRED)
        uncertain(bindings,item => item.loop.index0)
        if (end===2) assert.equal(cursor.request(),null)
        else assert([...cursor.request().byWorld.values()].every(o => o.value==='B'))
        cursor.close()
        for (const {result:i} of bindings) assert.equal(i.source.present,true)
    }
}
const splice=worlds({K:numbers},({K}) => run(arr(1),'splice',[K,0]))
atOnce(splice,r => nativeExport(r.result),'relevance',[])
atOnce(splice,r => r.writes,'identity',['length'])
atOnce(splice,r => call(arr(r.before),'includes',r.after),'identity',false)
for (const [name,args] of [['fill',[0,1,1]],['copyWithin',[0,0]]]) {
    const r=run(arr(1),name,args)
    assert.equal(r.after,r.before)
    assert.equal(r.result,r.before)
}
const {u}=specimen()
for (const a of [u,arr()]) {
    const rows=worlds({K:numbers},({K}) => run(a,'splice',[K,0,'X']))
    atOnce(rows,r => r.after.length,'bounds',1)
    atOnce(rows,r => read(r.after,0),'bounds','X')
    atOnce(rows,r => r.after===a,'identity',false)
    atOnce(rows,r => call(r.after,'loopLength'),'count',a===u ? 2 : 1)
    if (a===u) {
        uncertain(rows,r => nativeExport(r.result))
        uncertain(rows,r => Boolean(query(call(r.after,'slice',1))))
    } else atOnce(rows,r => nativeExport(r.result),'relevance',[])
}
const batch=worlds({K:numbers},({K}) => edit(arr('A','B','C','D'),'splice',1,K))
atOnce(batch,a => read(a,5),'bounds',undefined)
atOnce(batch,a => call(a,'at',-6),'bounds',undefined)
atOnce(batch,a => nativeExport(call(a,'slice',5)),'bounds',[])
atOnce(batch,a => call(a,'indexOf','Z',4),'bounds',-1)
atOnce(batch,a => call(a,'includes','Z',4),'bounds',false)
for (const op of ['shift','pop']) {
    atOnce(batch,a => read(edit(a,op),3),'bounds',undefined)
    uncertain(batch,a => read(edit(a,op),2))
}
for (const [i,v] of [[4,undefined],[0,'v']]) {
    atOnce(batch,a => read(edit(a,'assign',i,'v'),i),'assignment',v)
}
uncertain(batch,a => read(edit(a,'assign',1,'v'),1))

// Probe42. Complete admission concerns only structural loss. With one credit
// and no moving order, the first slot is usable even with a pending payload.
let admissions=0
for (const [op,args] of [
    ['copyWithin',k => [1,0,k]],['copyWithin',k => [k,0]],['fill',k => ['V',1,k]],
    ['fill',k => ['V',k]],['delete',k => [k]],['assign',k => [k,'v']],
    ['splice',k => [k,0]],['splice',k => [3,k]],['push',k => [k]],['with',k => [k,'z']]
]) {
    const arrays=(['delete','assign'].includes(op) ? keys : numbers).map(k => {
        const result=run(view(arr(1,2,3),'complete'),op,args(k))
        return op==='with' ? result.result : result.after
    })
    for (const a of arrays) {
        assert.equal(traversal(a).refused,null)
        assert.equal(new Cursor([edit(a,'resize',0)]).request().done,true)
    }
    const first=new Cursor(arrays).grant(0,1).request()
    assert(first?.byWorld,op)
    for (const item of first.byWorld.values()) assert.equal(item.source.index0,0)
    admissions++
}
for (const prepare of [
    k => edit(arr(1,2,3),'splice',k,0,'x'),
    k => edit(arr(1,2,3),'splice',1,k),
    k => call(arr(arr(1,2),arr()),'flat',k),
    k => edit(arr(1,2),'resize',k),
    k => call(arr(1,2),'concat',k)
]) {
    const arrays=[0,1,E].map(k => view(prepare(k),'complete'))
    assert.equal(new Cursor(arrays).request(),null)
    assert.equal(Boolean(traversal(arrays[0]).refused),false)
    expectErrors(traversal(arrays[2]).refused,E)
}
const guarded=worlds({K:[0,1,2,3,E]},({K}) => edit(edit(arr(1,2,3),'splice',1,F),'resize',K))
uncertain(guarded,a => Boolean(query(a)))
uncertain(guarded,a => Boolean(traversal(view(a,'complete')).refused))
const cut=worlds({K:[0,1,2,E]},({K}) => {
    const p=call(arr('A','B'),'slice',0,K)
    return edit(edit(p,'push',9),'fill',0)
})
for (const i of [0,-1]) atOnce(cut,a => call(a,'at',i),'bounds',0)
uncertain(cut,a => call(edit(a,'assign',0,7),'at',-1))
const span=worlds({K:[0,1,2,3,4,E]},({K}) => {
    let a=call(call(arr(1,2,3,4),'slice',0,K),'concat',u)
    a=edit(a,'growTo',4)
    for (const start of [3,1]) a=edit(a,'splice',start,0,0)
    return edit(a,'fill',0)
})
atOnce(span,a => a.length,'bounds',6)
atOnce(span,a => call(a,'loopLength'),'count',7)
atOnce(span,a => query(a).error,'error',E.error)
assert.deepEqual(span.map(r => call(view(r.result,'prefix'),'loopLength')),[1,3,4,6,7,7])
assert(span.every(({result:a}) => a.cells.every(c => c.data===0)))
if (process.argv.includes('--show')) console.log(JSON.stringify(examples,null,2))
console.log({timingChallenges:Object.keys(examples).length,admissions})
